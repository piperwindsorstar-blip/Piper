import { PUBLIC_EMAIL } from '../crm/defaults.ts'
import type { Letter } from '../crm/mail-copy.ts'
import { emailLetter, emailOwner } from '../crm/mail.server.ts'
import type { MailResult } from '../crm/mail.server.ts'
import {
  sendSesEmail,
  sesConfigured,
  sesStreamEnabled,
} from '../crm/ses.server.ts'
import type { SesStream } from '../crm/ses.server.ts'
import { query } from '../db.server.ts'
import { torontoToday } from '../piper/rules.ts'
import type { RsvpEmailKind } from './emails.ts'
import { coupleTitle } from './model.ts'
import type { RsvpWedding } from './model.ts'
import { newToken, readRsvp } from './store.server.ts'

export type RsvpEmailRecord = {
  id: string
  slug: string
  partyId: string
  kind: RsvpEmailKind
  /** For a test send, which email was tested ("reminder", "invitation"…). */
  testOf: string
  to: string
  subject: string
  delivered: boolean
  detail: string
  /** Which road carried the send: the Gmail SMTP path or Amazon SES. */
  transport: 'gmail' | 'ses'
  sentAt: string
}

const TABLE = `
CREATE TABLE IF NOT EXISTS rsvp_emails (
  id text PRIMARY KEY,
  slug text NOT NULL,
  party_id text NOT NULL DEFAULT '',
  kind text NOT NULL,
  to_address text NOT NULL,
  subject text NOT NULL,
  delivered integer NOT NULL DEFAULT 0,
  detail text NOT NULL DEFAULT '',
  sent_at text NOT NULL
)`

/**
 * One row per email that is going out right now. A second send of the same
 * email to the same party inside the window is refused, so a double click, a
 * retry or two open tabs can never mail a guest twice.
 */
const GUARD = `
CREATE TABLE IF NOT EXISTS rsvp_send_guard (
  key text PRIMARY KEY,
  at bigint NOT NULL
)`

/** How long one email to one party blocks the same email again. */
export const SEND_GUARD_MS = 60_000

/**
 * Failed automatic sends, counted per wedding, stream and Toronto day.
 * This is the durable half of the failure alert: the sends themselves
 * record here, and a flush (end of a reminder round, or right away for
 * a one-off confirmation) turns the day's count into ONE email to
 * Martin. Before this table a failed automatic send sat in the log
 * and nobody was told.
 */
const ALERTS = `
CREATE TABLE IF NOT EXISTS rsvp_mail_alerts (
  key text PRIMARY KEY,
  slug text NOT NULL,
  stream text NOT NULL,
  day text NOT NULL,
  failures integer NOT NULL DEFAULT 0,
  first_detail text NOT NULL DEFAULT '',
  alerted integer NOT NULL DEFAULT 0,
  alert_detail text NOT NULL DEFAULT '',
  updated_at text NOT NULL DEFAULT ''
)`

let ready = false

async function ensure(): Promise<void> {
  if (ready) return
  await query(TABLE)
  await query(
    'CREATE INDEX IF NOT EXISTS rsvp_emails_slug ON rsvp_emails (slug)',
  )
  await query(GUARD)
  await query(ALERTS)
  ready = true
}

function flag(value: unknown): boolean {
  return (
    value === true ||
    value === 1 ||
    value === '1' ||
    value === 'true' ||
    value === 't'
  )
}

type Row = {
  id: string
  slug: string
  party_id: string
  kind: string
  to_address: string
  subject: string
  delivered: unknown
  detail: string
  sent_at: unknown
}

function record(row: Row): RsvpEmailRecord {
  const test = row.kind.startsWith('test')
  // The transport rides in the stored detail as a short prefix, so the
  // log's shape never changed; it is stripped back off here, and the
  // detail every reader sees is the one the mailer produced.
  const ses = row.detail.startsWith('[ses] ')
  return {
    id: row.id,
    slug: row.slug,
    partyId: row.party_id,
    kind: (test ? 'test' : row.kind) as RsvpEmailKind,
    testOf: test ? row.kind.slice(5) : '',
    to: row.to_address,
    subject: row.subject,
    delivered: flag(row.delivered),
    detail: ses ? row.detail.slice(6) : row.detail,
    transport: ses ? 'ses' : 'gmail',
    sentAt:
      row.sent_at instanceof Date
        ? row.sent_at.toISOString()
        : String(row.sent_at ?? ''),
  }
}

/** The desk's record of every email sent for one RSVP. Newest first. */
export async function listRsvpEmails(slug: string): Promise<RsvpEmailRecord[]> {
  await ensure()
  const rows = await query<Row>(
    'SELECT * FROM rsvp_emails WHERE slug = $1 ORDER BY sent_at DESC, id DESC',
    [slug],
  )
  return rows.map(record)
}

async function remember(input: {
  slug: string
  partyId: string
  kind: string
  to: string
  subject: string
  result: MailResult
}): Promise<void> {
  await ensure()
  await query(
    `INSERT INTO rsvp_emails
       (id, slug, party_id, kind, to_address, subject, delivered, detail, sent_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      newToken(),
      input.slug,
      input.partyId,
      input.kind,
      input.to,
      input.subject,
      input.result.delivered ? 1 : 0,
      (input.result.transport === 'ses'
        ? `[ses] ${input.result.detail}`
        : input.result.detail
      ).slice(0, 500),
      new Date().toISOString(),
    ],
  )
}

/** The guard key for one email type to one party (or one test type). */
export function sendKey(slug: string, kind: string, target: string): string {
  return `${slug}|${kind}|${target}`.slice(0, 200)
}

/**
 * Takes the send slot for this key. False means the same email to the same
 * party started less than SEND_GUARD_MS ago. A guard that cannot be read never
 * blocks a send.
 */
export async function claimSend(key: string, now = Date.now()): Promise<boolean> {
  try {
    await ensure()
    const rows = await query<{ key: string }>(
      `INSERT INTO rsvp_send_guard (key, at) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET at = EXCLUDED.at
       WHERE rsvp_send_guard.at < $3
       RETURNING key`,
      [key, now, now - SEND_GUARD_MS],
    )
    return rows.length > 0
  } catch {
    return true
  }
}

/** Frees the slot after a failed send, so the couple can retry at once. */
async function releaseSend(key: string): Promise<void> {
  try {
    await query('DELETE FROM rsvp_send_guard WHERE key = $1', [key])
  } catch {
    // The slot runs out on its own.
  }
}

export type RsvpSendResult = MailResult & { duplicate?: boolean }

export const DUPLICATE_DETAIL =
  'That email went out moments ago, so it was not sent twice.'

/* ------------------------------------------------------------------ */
/* SES streams                                                         */
/* ------------------------------------------------------------------ */

/**
 * Which SES stream owns an email kind, if any. Kinds with no stream —
 * the welcome, the notes to Piper, the couple's own test sends — stay
 * on the Gmail path in this build; each stream below flips separately,
 * by its own switch, in a later step. The deadline summary rides the
 * reminders switch: it is the deadline machinery's other half.
 */
export function streamForKind(kind: RsvpEmailKind): SesStream | null {
  switch (kind) {
    case 'confirmation':
      return 'CONFIRMATIONS'
    case 'reply-notice':
      return 'REPLY_NOTICES'
    case 'reminder':
    case 'deadline-summary':
    case 'deletion-reminder':
      return 'REMINDERS'
    case 'invitation':
      return 'INVITATIONS'
    case 'sign-in':
      return 'SIGNIN'
    default:
      return null
  }
}

/** Kinds a guest's or the system's own motion sends, with nobody watching. */
const AUTOMATIC_KINDS: ReadonlySet<string> = new Set([
  'confirmation',
  'reply-notice',
  'reminder',
  'deadline-summary',
  'deletion-reminder',
])

/** The alert stream a kind reports under (the summary counts apart). */
export function alertStreamForKind(kind: RsvpEmailKind): string | null {
  if (!AUTOMATIC_KINDS.has(kind)) return null
  switch (kind) {
    case 'confirmation':
      return 'guest confirmations'
    case 'reply-notice':
      return 'reply notices'
    case 'reminder':
      return 'reminders'
    case 'deadline-summary':
      return 'deadline summary'
    case 'deletion-reminder':
      return 'deletion reminders'
    default:
      return null
  }
}

function validAddresses(values: (string | undefined)[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    const address = (value ?? '').trim()
    if (!address.includes('@')) continue
    const folded = address.toLowerCase()
    if (seen.has(folded)) continue
    seen.add(folded)
    out.push(address)
  }
  return out
}

/**
 * The From name and Reply-To an SES send of this kind carries. Only SES
 * sends change: the From address becomes the house SES address (the
 * name pattern is the letter's own), and replies follow Martin's
 * ruling — guest-facing mail replies to the couple (both partners
 * when a partner email is set), while mail that belongs to the house
 * (reply notices, the deadline summary, sign-in links) replies to
 * Martin. The Gmail path is untouched by all of this.
 */
/** The SES configuration set that carries Guest-List Rescue guest mail. */
export const RESCUE_CONFIGURATION_SET = 'piper-rescue'

export function sesAddressing(
  kind: RsvpEmailKind,
  wedding:
    | (Pick<RsvpWedding, 'email' | 'partnerEmail'> & { rescue?: boolean })
    | null,
  letter: Letter,
): {
  fromName?: string
  replyTo: string[]
  configurationSet?: string
} {
  const guestFacing =
    kind === 'invitation' || kind === 'reminder' || kind === 'confirmation'
  const couple = wedding
    ? validAddresses([wedding.email, wedding.partnerEmail])
    : []
  return {
    fromName: letter.fromName,
    replyTo:
      guestFacing && couple.length > 0 ? couple : [PUBLIC_EMAIL],
    // A rescue job's guest mail rides its own configuration set, so a
    // spam complaint on a rescue list stays contained (Dec 30, 2026).
    ...(guestFacing && wedding?.rescue
      ? { configurationSet: RESCUE_CONFIGURATION_SET }
      : {}),
  }
}

/** Sends one letter on the road its kind's stream switch selects. */
async function deliverRsvpLetter(input: {
  slug: string
  kind: RsvpEmailKind
  to: string
  email: Letter
}): Promise<MailResult> {
  const stream = streamForKind(input.kind)
  if (stream && sesStreamEnabled(stream) && sesConfigured()) {
    const wedding = await readRsvp(input.slug).catch(() => null)
    return sendSesEmail({
      to: input.to,
      letter: input.email,
      ...sesAddressing(input.kind, wedding, input.email),
    })
  }
  return emailLetter(input.to, input.email)
}

/* ------------------------------------------------------------------ */
/* Failure alerts                                                      */
/* ------------------------------------------------------------------ */

export type MailFailureAlert = {
  slug: string
  stream: string
  day: string
  failures: number
  firstDetail: string
  alerted: boolean
  alertDetail: string
}

type AlertRow = {
  slug: string
  stream: string
  day: string
  failures: number
  first_detail: string
  alerted: unknown
  alert_detail: string
}

function alertKey(slug: string, stream: string, day: string): string {
  return `${slug}|${stream}|${day}`.slice(0, 200)
}

/** Counts one failed automatic send against its stream and day. */
export async function noteMailFailure(input: {
  slug: string
  kind: RsvpEmailKind
  detail: string
  day?: string
}): Promise<void> {
  const stream = alertStreamForKind(input.kind)
  if (!stream) return
  const day = input.day ?? torontoToday()
  try {
    await ensure()
    await query(
      `INSERT INTO rsvp_mail_alerts
         (key, slug, stream, day, failures, first_detail, alerted, alert_detail, updated_at)
       VALUES ($1, $2, $3, $4, 1, $5, 0, '', $6)
       ON CONFLICT (key) DO UPDATE
         SET failures = rsvp_mail_alerts.failures + 1,
             updated_at = EXCLUDED.updated_at`,
      [
        alertKey(input.slug, stream, day),
        input.slug,
        stream,
        day,
        input.detail.slice(0, 500),
        new Date().toISOString(),
      ],
    )
  } catch {
    // The alert bookkeeping must never break the send it watches.
  }
}

/** The failure counts on the book for one wedding, newest day first. */
export async function listMailFailureAlerts(
  slug: string,
): Promise<MailFailureAlert[]> {
  await ensure()
  const rows = await query<AlertRow>(
    'SELECT slug, stream, day, failures, first_detail, alerted, alert_detail FROM rsvp_mail_alerts WHERE slug = $1 ORDER BY day DESC, stream',
    [slug],
  )
  return rows.map((row) => ({
    slug: row.slug,
    stream: row.stream,
    day: row.day,
    failures: Number(row.failures) || 0,
    firstDetail: row.first_detail,
    alerted: flag(row.alerted),
    alertDetail: row.alert_detail,
  }))
}

const STREAM_LABEL: Record<string, string> = {
  'guest confirmations': 'Guest confirmation',
  'reply notices': 'Reply notice',
  reminders: 'Reminder',
  'deadline summary': 'Deadline summary',
}

/**
 * Turns today's unalerted failure counts for one wedding into ONE
 * email to Martin per stream, over the Gmail road (emailOwner), so the
 * alert still arrives when SES is the thing that is down. A count is
 * only marked alerted when the alert itself was delivered; otherwise
 * the next flush tries again. Never throws.
 */
export async function flushFailureAlerts(
  slug: string,
  send: (letter: Letter) => Promise<MailResult> = emailOwner,
): Promise<void> {
  try {
    await ensure()
    const day = torontoToday()
    const rows = await query<AlertRow>(
      `SELECT slug, stream, day, failures, first_detail, alerted, alert_detail
         FROM rsvp_mail_alerts
        WHERE slug = $1 AND day = $2 AND alerted = 0 AND failures > 0
        ORDER BY stream`,
      [slug, day],
    )
    if (rows.length === 0) return
    const wedding = await readRsvp(slug).catch(() => null)
    const couple = wedding ? coupleTitle(wedding) : slug
    for (const row of rows) {
      const label = STREAM_LABEL[row.stream] ?? row.stream
      const failures = Number(row.failures) || 0
      let result: MailResult
      try {
        result = await send({
          subject: `RSVP mail problem · ${label} · ${couple}`,
          text: [
            `Automatic RSVP mail is failing for ${couple} (/rsvp/${slug}).`,
            '',
            `Stream: ${label}`,
            `Failed today: ${failures} send${failures === 1 ? '' : 's'}`,
            `First failure: ${row.first_detail}`,
            '',
            'The sends are recorded in the Desk email log for this RSVP. Guests and the couple have not been told anything beyond what their own screens showed.',
          ].join('\n'),
        })
      } catch (error) {
        result = {
          delivered: false,
          detail:
            error instanceof Error ? error.message : 'The alert did not send.',
        }
      }
      await query(
        `UPDATE rsvp_mail_alerts
            SET alerted = $2, alert_detail = $3, updated_at = $4
          WHERE key = $1`,
        [
          alertKey(slug, row.stream, day),
          result.delivered ? 1 : 0,
          result.detail.slice(0, 500),
          new Date().toISOString(),
        ],
      ).catch(() => undefined)
    }
  } catch {
    // An alert must never throw into the send path.
  }
}

/**
 * One SES test send, fired on demand (the bots API's send_ses_test
 * action) so the SES road can be proven end to end — headers and all —
 * without flipping any stream. Logged in the Desk email log like any
 * other send, under the ses-test slug.
 */
export async function sendSesTestEmail(to: string): Promise<MailResult> {
  const letter: Letter = {
    subject: 'SES test · Piper P RSVP mail',
    text: [
      'This is a test of the Piper P RSVP mail move to Amazon SES.',
      '',
      'If this arrived in your inbox with the right sender (RSVP by DJ Piper P, from rsvp@piperpweddingdj.services), the new road is working.',
      '',
      'RSVP by DJ Piper P',
    ].join('\n'),
    fromName: 'RSVP by DJ Piper P',
  }
  const result = await sendSesEmail({
    to,
    letter,
    fromName: letter.fromName,
    replyTo: [PUBLIC_EMAIL],
  })
  try {
    await remember({
      slug: 'ses-test',
      partyId: '',
      kind: 'test:ses',
      to,
      subject: letter.subject,
      result,
    })
  } catch {
    // The send's own result is the answer; the log is a courtesy.
  }
  return result
}

/**
 * Sends one RSVP email and writes it to the desk's log. The log write never
 * breaks the send: a missing table still returns the delivery result.
 *
 * With `guard`, the same email to the same party cannot go out twice inside
 * SEND_GUARD_MS. `testOf` records which email a test send was.
 */
export async function sendRsvpEmail(input: {
  slug: string
  kind: RsvpEmailKind
  to: string
  email: Letter
  partyId?: string
  guard?: string
  testOf?: string
}): Promise<RsvpSendResult> {
  if (input.guard && !(await claimSend(input.guard))) {
    return { delivered: false, duplicate: true, detail: DUPLICATE_DETAIL }
  }
  const result = await deliverRsvpLetter(input)
  if (input.guard && !result.delivered) await releaseSend(input.guard)
  if (!result.delivered) {
    // A failed automatic send used to sit in the log in silence. Now it
    // is counted for the failure alert: one-off streams flush at once;
    // reminder rounds flush once, at the round's end (reminders.server),
    // so a bad round is one alert with the full count, not fifty.
    await noteMailFailure({
      slug: input.slug,
      kind: input.kind,
      detail: result.detail,
    })
    if (input.kind === 'confirmation' || input.kind === 'reply-notice') {
      await flushFailureAlerts(input.slug)
    }
  }
  try {
    await remember({
      slug: input.slug,
      partyId: input.partyId ?? '',
      kind:
        input.kind === 'test' && input.testOf
          ? `test:${input.testOf}`.slice(0, 40)
          : input.kind,
      to: input.to,
      subject: input.email.subject,
      result,
    })
  } catch {
    return {
      delivered: result.delivered,
      detail: `${result.detail} The desk log was not written.`,
    }
  }
  return result
}
