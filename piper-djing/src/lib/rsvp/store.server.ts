import { randomBytes } from 'node:crypto'
import { query, queryBatch } from '../db.server.ts'
import { FIXTURE_SLUGS, fixtureWedding, sampleWedding } from './demo.ts'
import type { RsvpFixtureKind } from './demo.ts'
import { deletePlans } from './plans.server.ts'
import {
  blankWedding,
  bookingForWedding,
  coupleSlug,
  parseWedding,
  quoteRsvp,
  registryHref,
} from './model.ts'
import type { CoupleBooking, PriceQuote, RsvpWedding } from './model.ts'
import { parsePlanning } from '../crm/planning.ts'
import { chunkBase64, decodeBase64, encodeBase64, joinBase64 } from './photo.ts'
import type { RsvpPhoto } from './templates.ts'
import type { CoupleQuestion } from './questions.ts'

const TABLE = `
CREATE TABLE IF NOT EXISTS rsvp_weddings (
  slug text PRIMARY KEY,
  email text NOT NULL DEFAULT '',
  paid integer NOT NULL DEFAULT 0,
  sample integer NOT NULL DEFAULT 0,
  price_cents integer NOT NULL DEFAULT 3000,
  body text NOT NULL DEFAULT '{}'
)`

const PHOTOS = `
CREATE TABLE IF NOT EXISTS rsvp_photos (
  slug text PRIMARY KEY,
  mime text NOT NULL,
  shape text NOT NULL DEFAULT 'full',
  version text NOT NULL,
  width integer NOT NULL DEFAULT 0,
  height integer NOT NULL DEFAULT 0,
  bytes integer NOT NULL DEFAULT 0,
  updated_at text NOT NULL
)`

const PHOTO_PARTS = `
CREATE TABLE IF NOT EXISTS rsvp_photo_parts (
  slug text NOT NULL,
  idx integer NOT NULL,
  data text NOT NULL,
  PRIMARY KEY (slug, idx)
)`

/** The retired shaped renditions, kept only so leftovers can be cleared. */
const PHOTO_CROPS = `
CREATE TABLE IF NOT EXISTS rsvp_photo_crops (
  slug text PRIMARY KEY,
  shape text NOT NULL,
  version text NOT NULL,
  bytes integer NOT NULL DEFAULT 0,
  updated_at text NOT NULL
)`

const PHOTO_CROP_PARTS = `
CREATE TABLE IF NOT EXISTS rsvp_photo_crop_parts (
  slug text NOT NULL,
  idx integer NOT NULL,
  data text NOT NULL,
  PRIMARY KEY (slug, idx)
)`

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function flag(value: unknown): boolean {
  return (
    value === true ||
    value === 1 ||
    value === '1' ||
    value === 'true' ||
    value === 't'
  )
}

function whole(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.round(number)
}

export async function ensureRsvp(): Promise<void> {
  await query(TABLE)
  await query(
    'CREATE INDEX IF NOT EXISTS rsvp_weddings_email ON rsvp_weddings (lower(email))',
  )
}

export function newToken(): string {
  return randomBytes(9).toString('base64url')
}

export function newInviteCode(): string {
  const bytes = randomBytes(6)
  let code = ''
  for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length] ?? 'R'
  return code
}

export async function readRsvp(slug: string): Promise<RsvpWedding | null> {
  const clean = slug.trim().toLowerCase()
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean)) return null
  await ensureRsvp()
  const rows = await query<{ body: string }>(
    'SELECT body FROM rsvp_weddings WHERE slug = $1',
    [clean],
  )
  if (rows.length === 0) return null
  try {
    return parseWedding(JSON.parse(rows[0].body) as unknown, clean)
  } catch {
    return null
  }
}

export async function writeRsvp(wedding: RsvpWedding): Promise<void> {
  await ensureRsvp()
  await query(
    `INSERT INTO rsvp_weddings (slug, email, paid, sample, price_cents, body)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (slug) DO UPDATE SET
       email = EXCLUDED.email,
       paid = EXCLUDED.paid,
       sample = EXCLUDED.sample,
       price_cents = EXCLUDED.price_cents,
       body = EXCLUDED.body`,
    [
      wedding.slug,
      wedding.email,
      wedding.paid ? 1 : 0,
      wedding.sample ? 1 : 0,
      wedding.priceCents,
      JSON.stringify(wedding),
    ],
  )
}

export async function listRsvps(): Promise<RsvpWedding[]> {
  await ensureRsvp()
  const rows = await query<{ slug: string; body: string }>(
    'SELECT slug, body FROM rsvp_weddings ORDER BY slug',
  )
  return rows.flatMap((row) => {
    try {
      const wedding = parseWedding(JSON.parse(row.body) as unknown, row.slug)
      return wedding ? [wedding] : []
    } catch {
      return []
    }
  })
}

/** The wedding a sign-in token belongs to, while it is still live. */
async function rsvpSignInWedding(token: string): Promise<RsvpWedding | null> {
  const clean = token.trim()
  if (!clean) return null
  const wedding = (await listRsvps()).find((item) => item.signInToken === clean)
  if (!wedding) return null
  if (Date.parse(wedding.signInExpires) < Date.now()) return null
  return wedding
}

/**
 * Looks at a sign-in link WITHOUT spending it: the slug when the link
 * is live, null when it is spent, expired, or unknown. Opening the
 * emailed link lands on a page first — mail scanners and link
 * checkers fetch links on their own, and a fetch must never use up
 * the couple's one-time sign-in. The real open (below) happens only
 * when a person taps the button on the page the link lands on.
 */
export async function peekRsvpSignInToken(
  token: string,
): Promise<string | null> {
  const wedding = await rsvpSignInWedding(token)
  return wedding?.slug ?? null
}

/**
 * Opens a sign-in link: the slug it belongs to, once. The token is
 * cleared as it is spent, so a link can never be replayed.
 */
export async function openRsvpSignInToken(
  token: string,
): Promise<string | null> {
  const wedding = await rsvpSignInWedding(token)
  if (!wedding) return null
  wedding.signInToken = ''
  wedding.signInExpires = ''
  await writeRsvp(wedding)
  return wedding.slug
}

export async function deleteRsvp(slug: string): Promise<void> {
  await ensureRsvpDesk()
  await removeRsvpPhoto(slug)
  await query('DELETE FROM rsvp_questions WHERE slug = $1', [slug])
  await deletePlans(slug)
  await query('DELETE FROM rsvp_weddings WHERE slug = $1', [slug])
}

const QUESTIONS = `
CREATE TABLE IF NOT EXISTS rsvp_questions (
  id text PRIMARY KEY,
  slug text NOT NULL,
  couple text NOT NULL DEFAULT '',
  question text NOT NULL,
  asked_at text NOT NULL,
  reply text NOT NULL DEFAULT '',
  replied_at text NOT NULL DEFAULT ''
)`

type QuestionRow = {
  id: string
  slug: string
  couple: string
  question: string
  asked_at: string
  reply: string
  replied_at: string
  reply_author: string
}

let replyAuthorColumnReady = false

/**
 * The reply_author column, added once per Worker. The live Book speaks
 * SQLite, which has no ADD COLUMN IF NOT EXISTS (Postgres does — the
 * original statement passed every local test and failed live), so probe
 * for the column and add it plainly, the way the CRM store migrates.
 * Replies saved before authorship was recorded keep '' — never Martin.
 */
async function ensureReplyAuthorColumn(): Promise<void> {
  if (replyAuthorColumnReady) return
  try {
    await query('SELECT reply_author FROM rsvp_questions LIMIT 0')
    replyAuthorColumnReady = true
    return
  } catch {
    // Missing: add it below.
  }
  try {
    await query(
      `ALTER TABLE rsvp_questions ADD COLUMN reply_author text NOT NULL DEFAULT ''`,
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!/duplicate column|already exists/i.test(message)) throw error
  }
  replyAuthorColumnReady = true
}

async function ensureRsvpDesk(): Promise<void> {
  await ensureRsvp()
  await query(QUESTIONS)
  await ensureReplyAuthorColumn()
  await query(
    'CREATE INDEX IF NOT EXISTS rsvp_questions_slug ON rsvp_questions (slug)',
  )
}

function questionFrom(row: QuestionRow): CoupleQuestion {
  return {
    id: row.id,
    rsvpId: row.slug,
    couple: row.couple,
    text: row.question,
    askedAt: row.asked_at,
    reply: row.reply,
    repliedAt: row.replied_at,
    replyAuthor: row.reply_author ?? '',
  }
}

export async function listCoupleQuestions(
  slug?: string,
  openOnly = false,
): Promise<CoupleQuestion[]> {
  await ensureRsvpDesk()
  const columns =
    'id, slug, couple, question, asked_at, reply, replied_at, reply_author'
  if (slug) {
    const rows = await query<QuestionRow>(
      `SELECT ${columns} FROM rsvp_questions WHERE slug = $1 ORDER BY asked_at`,
      [slug],
    )
    return rows.map(questionFrom)
  }
  const rows = await query<QuestionRow>(
    openOnly
      ? `SELECT ${columns} FROM rsvp_questions WHERE trim(reply) = '' ORDER BY asked_at`
      : `SELECT ${columns} FROM rsvp_questions ORDER BY asked_at`,
  )
  return rows.map(questionFrom)
}

export async function insertCoupleQuestion(input: {
  slug: string
  couple: string
  text: string
  askedAt: string
}): Promise<CoupleQuestion> {
  await ensureRsvpDesk()
  const question: CoupleQuestion = {
    id: newToken(),
    rsvpId: input.slug,
    couple: input.couple,
    text: input.text,
    askedAt: input.askedAt,
    reply: '',
    repliedAt: '',
    replyAuthor: '',
  }
  await query(
    `INSERT INTO rsvp_questions (id, slug, couple, question, asked_at, reply, replied_at)
     VALUES ($1, $2, $3, $4, $5, '', '')`,
    [
      question.id,
      question.rsvpId,
      question.couple,
      question.text,
      question.askedAt,
    ],
  )
  return question
}

export async function replyCoupleQuestion(
  slug: string,
  id: string,
  text: string,
  repliedAt: string,
  author = '',
): Promise<CoupleQuestion | null> {
  await ensureRsvpDesk()
  const found = await query<{ id: string }>(
    'SELECT id FROM rsvp_questions WHERE id = $1 AND slug = $2',
    [id, slug],
  )
  if (found.length === 0) return null
  // Only an explicit 'martin' is stored as Martin; anything else is the team.
  const storedAuthor = author === 'martin' ? 'martin' : 'team'
  await query(
    'UPDATE rsvp_questions SET reply = $1, replied_at = $2, reply_author = $3 WHERE id = $4 AND slug = $5',
    [text, repliedAt, storedAuthor, id, slug],
  )
  const rows = await query<QuestionRow>(
    `SELECT id, slug, couple, question, asked_at, reply, replied_at, reply_author
     FROM rsvp_questions WHERE id = $1 AND slug = $2`,
    [id, slug],
  )
  if (rows.length === 0) return null
  return questionFrom(rows[0])
}

let bookingsPlanColumn: Promise<void> | null = null

/** The bookings.planning column, probed the way the CRM store probes it. */
function ensureBookingsPlanColumn(): Promise<void> {
  bookingsPlanColumn ??= (async () => {
    try {
      await query('SELECT planning FROM bookings LIMIT 0')
    } catch {
      await query(
        `ALTER TABLE bookings ADD COLUMN planning text NOT NULL DEFAULT ''`,
      )
    }
  })()
  return bookingsPlanColumn
}

/**
 * The gift registry link for the guest invitation page. The wedding's
 * own record is the couple's current word: a link pasted in RSVP
 * Manage wins, and a value stored there that is not a web address
 * shows nothing (it is what the couple last saved, not an absence).
 * Only when the wedding record carries no value at all does this fall
 * back to the link the couple pasted into their portal plan before
 * the registry moved to RSVP Manage (Dec 16, 2026) — '' unless a
 * booking matches this wedding (bookingForWedding's folded name +
 * date rule) and its plan holds a valid web address. The plan is
 * parsed with the CRM's own parser, so the guest page reads exactly
 * what the couple saved.
 */
export async function coupleRegistryUrl(
  wedding: Pick<
    RsvpWedding,
    'partnerOne' | 'partnerTwo' | 'eventDate' | 'registryUrl'
  >,
): Promise<string> {
  if (wedding.registryUrl.trim()) return registryHref(wedding.registryUrl)
  await ensureBookingsPlanColumn()
  const rows = await query<{
    slug: string
    partner_one: string
    partner_two: string
    event_date: string
    sample: unknown
    planning?: string
  }>(
    'SELECT slug, partner_one, partner_two, event_date, sample, planning FROM bookings',
  )
  const booking = bookingForWedding(
    wedding,
    rows.map((row) => ({
      slug: row.slug,
      partnerOne: row.partner_one,
      partnerTwo: row.partner_two,
      eventDate: row.event_date,
      sample: flag(row.sample),
      planning: row.planning ?? '',
    })),
  )
  if (!booking) return ''
  const { planning } = parsePlanning(booking.planning, {
    coupleNames: '',
    email: '',
    phone: '',
    weddingDate: booking.eventDate,
    venueName: '',
  })
  return registryHref(planning.registryUrl)
}

const FOOTER_CLICKS = `
CREATE TABLE IF NOT EXISTS rsvp_footer_clicks (
  slug text PRIMARY KEY,
  clicks integer NOT NULL DEFAULT 0,
  last_at text NOT NULL DEFAULT ''
)`

/**
 * The guest pages close with a small "RSVP by DJ Piper P" credit that
 * points at the standalone RSVP page. The link rides a first-party
 * redirect (/rsvp/by) that counts the tap here — one row per wedding,
 * so the Desk glance can say which weddings' guests ever follow it.
 * Nothing else is stored: no guest identity, no timestamp trail beyond
 * the most recent tap.
 */
export async function noteRsvpFooterClick(slug: string): Promise<void> {
  const clean = slug.trim().toLowerCase().slice(0, 120)
  if (!clean) return
  await query(FOOTER_CLICKS)
  await query(
    `INSERT INTO rsvp_footer_clicks (slug, clicks, last_at)
     VALUES ($1, 1, $2)
     ON CONFLICT (slug) DO UPDATE SET clicks = rsvp_footer_clicks.clicks + 1, last_at = EXCLUDED.last_at`,
    [clean, new Date().toISOString()],
  )
}

/** Every wedding whose guests have followed the footer credit. */
export async function rsvpFooterClicks(): Promise<
  { slug: string; clicks: number; lastAt: string }[]
> {
  await query(FOOTER_CLICKS)
  const rows = await query<{
    slug: string
    clicks: unknown
    last_at: string
  }>('SELECT slug, clicks, last_at FROM rsvp_footer_clicks ORDER BY slug')
  return rows.map((row) => ({
    slug: row.slug,
    clicks: whole(row.clicks),
    lastAt: row.last_at,
  }))
}

export async function coupleBookings(): Promise<CoupleBooking[]> {
  const rows = await query<{
    partner_one: string
    partner_two: string
    email: string
    event_date: string
    sample: unknown
  }>('SELECT partner_one, partner_two, email, event_date, sample FROM bookings')
  return rows.map((row) => ({
    partnerOne: row.partner_one,
    partnerTwo: row.partner_two,
    email: row.email,
    eventDate: row.event_date,
    sample: flag(row.sample),
  }))
}

export async function quoteRsvpPrice(email: string): Promise<PriceQuote> {
  const rows = await query<{
    email: string
    sample: unknown
    status: string
    received_cents: unknown
  }>(
    `SELECT bookings.email AS email, bookings.sample AS sample, bookings.status AS status,
      (SELECT received_cents FROM invoices WHERE invoices.booking_id = bookings.id) AS received_cents
     FROM bookings`,
  )
  return quoteRsvp(
    email,
    rows.map((row) => ({
      email: row.email,
      sample: flag(row.sample),
      status: row.status,
      receivedCents: whole(row.received_cents),
    })),
  )
}

export async function createRsvpWedding(input: {
  partnerOne: string
  partnerTwo: string
  email: string
  eventDate: string
  venue: string
}): Promise<RsvpWedding> {
  const quote = await quoteRsvpPrice(input.email)
  const base = coupleSlug(input.partnerOne, input.partnerTwo)
  let slug = base
  for (let extra = 2; extra < 40; extra += 1) {
    const existing = await readRsvp(slug)
    if (!existing) break
    slug = `${base}-${extra}`
  }
  const wedding = blankWedding({
    slug,
    partnerOne: input.partnerOne,
    partnerTwo: input.partnerTwo,
    email: input.email,
    eventDate: input.eventDate,
    venue: input.venue,
    priceCents: quote.cents,
    priceKind: quote.kind,
    inviteCode: newInviteCode(),
  })
  wedding.slug = slug
  wedding.replyEmail = input.email.trim().slice(0, 120)
  // Free with a Piper booking, so nothing to wait for.
  if (quote.cents === 0) wedding.paid = true
  await writeRsvp(wedding)
  return wedding
}

// --- the couple's photo, kept in the site's own storage --------------------

export async function ensureRsvpPhotos(): Promise<void> {
  await ensureRsvp()
  await query(PHOTOS)
  await query(PHOTO_PARTS)
  // The shaped renditions of the retired crop tool. Nothing writes them any
  // more; the tables stay so an older photo's leftover rows can be cleared.
  await query(PHOTO_CROPS)
  await query(PHOTO_CROP_PARTS)
}

/**
 * Stores the trimmed JPEG the browser produced. The base64 is written in rows,
 * so a photo never has to fit in one row on either database.
 */
export async function saveRsvpPhoto(input: {
  slug: string
  mime: string
  bytes: Uint8Array
  width: number
  height: number
}): Promise<RsvpPhoto> {
  await ensureRsvpPhotos()
  const slug = input.slug.trim().toLowerCase()
  const version = String(Date.now())
  const rows = chunkBase64(encodeBase64(input.bytes))
  const statements = [
    { sql: 'DELETE FROM rsvp_photo_parts WHERE slug = $1', params: [slug] },
    // A photo saved while the crop tool existed can still have a shaped
    // rendition beside it. It goes with the new upload, so no shape can ever
    // be served again.
    {
      sql: 'DELETE FROM rsvp_photo_crop_parts WHERE slug = $1',
      params: [slug],
    },
    { sql: 'DELETE FROM rsvp_photo_crops WHERE slug = $1', params: [slug] },
    ...rows.map((data, index) => ({
      sql: 'INSERT INTO rsvp_photo_parts (slug, idx, data) VALUES ($1, $2, $3)',
      params: [slug, index, data],
    })),
    {
      sql: `INSERT INTO rsvp_photos
              (slug, mime, shape, version, width, height, bytes, updated_at)
            VALUES ($1, $2, 'full', $3, $4, $5, $6, $7)
            ON CONFLICT (slug) DO UPDATE SET
              mime = EXCLUDED.mime,
              shape = 'full',
              version = EXCLUDED.version,
              width = EXCLUDED.width,
              height = EXCLUDED.height,
              bytes = EXCLUDED.bytes,
              updated_at = EXCLUDED.updated_at`,
      params: [
        slug,
        input.mime,
        version,
        Math.round(input.width),
        Math.round(input.height),
        input.bytes.length,
        new Date().toISOString(),
      ],
    },
  ]
  await queryBatch(statements)
  return {
    version,
    width: Math.round(input.width),
    height: Math.round(input.height),
    bytes: input.bytes.length,
  }
}

/**
 * The whole photo, reassembled from its rows. There is only ever one photo
 * stored, and it is never trimmed, so this is the one image the site serves.
 */
export async function readRsvpPhoto(
  slug: string,
): Promise<{ mime: string; version: string; bytes: Uint8Array } | null> {
  await ensureRsvpPhotos()
  const rows = await query<{ mime: string; version: string }>(
    'SELECT mime, version FROM rsvp_photos WHERE slug = $1',
    [slug.trim().toLowerCase()],
  )
  if (rows.length === 0) return null
  const parts = await query<{ data: string }>(
    'SELECT data FROM rsvp_photo_parts WHERE slug = $1 ORDER BY idx',
    [slug.trim().toLowerCase()],
  )
  if (parts.length === 0) return null
  const bytes = decodeBase64(joinBase64(parts.map((row) => row.data)))
  if (!bytes || bytes.length === 0) return null
  return { mime: rows[0].mime, version: rows[0].version, bytes }
}

export async function removeRsvpPhoto(slug: string): Promise<void> {
  await ensureRsvpPhotos()
  const clean = slug.trim().toLowerCase()
  await query('DELETE FROM rsvp_photo_parts WHERE slug = $1', [clean])
  await query('DELETE FROM rsvp_photo_crop_parts WHERE slug = $1', [clean])
  await query('DELETE FROM rsvp_photo_crops WHERE slug = $1', [clean])
  await query('DELETE FROM rsvp_photos WHERE slug = $1', [clean])
}

export async function ensureSampleRsvp(): Promise<RsvpWedding> {
  const existing = await readRsvp('sarah-and-michael')
  if (existing) return existing
  const wedding = sampleWedding()
  await writeRsvp(wedding)
  return wedding
}

/** Creates one of the review fixture weddings (demo.ts) if it is missing. */
export async function ensureFixtureRsvp(
  kind: RsvpFixtureKind,
): Promise<RsvpWedding> {
  const existing = await readRsvp(FIXTURE_SLUGS[kind])
  if (existing) return existing
  const wedding = fixtureWedding(kind)
  await writeRsvp(wedding)
  return wedding
}
