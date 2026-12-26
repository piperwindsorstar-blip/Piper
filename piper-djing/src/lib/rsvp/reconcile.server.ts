import { query } from '../db.server.ts'
import { emailOwner } from '../crm/mail.server.ts'
import { orphanAlertLetter, orphanPurchases } from './reconcile.ts'
import type { OrphanPurchase, StripeSessionLike } from './reconcile.ts'

/**
 * The daily half of the webhook-miss safety net (rules in
 * reconcile.ts). The rsvp:daily task runs this every morning: list
 * Stripe's recent Checkout sessions, keep the paid RSVP purchases the
 * desk has never heard of, and email the owner once per orphan. No
 * site is ever opened from here — detection and alert only; making
 * the couple's site stays a human step, like the webhook's other
 * exception paths.
 *
 * Dedupe: an alert is remembered in rsvp_orphan_alerts the moment it
 * goes out, so a session is emailed about exactly once, ever. If
 * Martin sorts the purchase out by hand, a purchase row appears and
 * the session stops being an orphan on its own. A send that throws is
 * not remembered, so the next morning tries that one again.
 */

const ALERTS = `CREATE TABLE IF NOT EXISTS rsvp_orphan_alerts (
  session_id text PRIMARY KEY,
  alerted_at text NOT NULL DEFAULT '',
  detail text NOT NULL DEFAULT ''
)`

/**
 * How far back each run looks. Stripe retries a failed webhook for
 * about three days; a month of sessions makes the net wide enough
 * that a check that itself missed some mornings still catches up.
 */
const WINDOW_DAYS = 30
const MAX_PAGES = 10

export type OrphanCheckDeps = {
  sessions: () => Promise<StripeSessionLike[]>
  recordedIds: () => Promise<Set<string>>
  alertedIds: () => Promise<Set<string>>
  markAlerted: (orphan: OrphanPurchase) => Promise<void>
  alert: (letter: { subject: string; text: string }) => Promise<void>
}

export type OrphanCheckResult =
  | { off: true }
  | { off: false; found: number; alerted: number; alreadyKnown: number }

/** One run of the net against whatever the deps hand it. */
export async function checkOrphanPurchases(
  deps: OrphanCheckDeps,
): Promise<OrphanCheckResult> {
  const [sessions, recorded, alerted] = await Promise.all([
    deps.sessions(),
    deps.recordedIds(),
    deps.alertedIds(),
  ])
  const orphans = orphanPurchases(sessions, recorded)
  let sent = 0
  let known = 0
  for (const orphan of orphans) {
    if (alerted.has(orphan.sessionId)) {
      known += 1
      continue
    }
    try {
      await deps.alert(orphanAlertLetter(orphan))
    } catch (error) {
      // Not remembered, so tomorrow tries again; the rest still run.
      console.error('[rsvp:orphan-check] alert failed', orphan.sessionId, error)
      continue
    }
    await deps.markAlerted(orphan)
    sent += 1
  }
  return { off: false, found: orphans.length, alerted: sent, alreadyKnown: known }
}

/**
 * Every session id the desk already knows: a row in the purchase
 * ledger, or a claim in the webhook's table (recorded there, or the
 * owner already emailed about it). A table that does not exist yet
 * means nothing was ever recorded in it, so it reads as empty.
 */
export async function recordedSessionIds(): Promise<Set<string>> {
  const ids = new Set<string>()
  for (const table of ['rsvp_purchases', 'stripe_payments']) {
    const rows = await query<{ session_id: string }>(
      `SELECT session_id FROM ${table}`,
    ).catch(() => [] as { session_id: string }[])
    for (const row of rows) {
      if (row.session_id) ids.add(row.session_id)
    }
  }
  return ids
}

/** The sessions already emailed about, so none is ever emailed twice. */
export async function alertedSessionIds(): Promise<Set<string>> {
  await query(ALERTS)
  const rows = await query<{ session_id: string }>(
    'SELECT session_id FROM rsvp_orphan_alerts',
  )
  return new Set(rows.map((row) => row.session_id))
}

export async function markOrphanAlerted(orphan: OrphanPurchase): Promise<void> {
  await query(ALERTS)
  await query(
    `INSERT INTO rsvp_orphan_alerts (session_id, alerted_at, detail)
     VALUES ($1, $2, $3)
     ON CONFLICT (session_id) DO NOTHING`,
    [
      orphan.sessionId,
      new Date().toISOString(),
      `${orphan.couple} · ${orphan.email}`,
    ],
  )
}

type StripeListPage = {
  data?: StripeSessionLike[]
  has_more?: boolean
}

/** Stripe's Checkout sessions since the given epoch, newest first. */
async function listRecentSessions(
  key: string,
  sinceEpoch: number,
): Promise<StripeSessionLike[]> {
  const sessions: StripeSessionLike[] = []
  let after = ''
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      limit: '100',
      'created[gte]': String(sinceEpoch),
    })
    if (after) params.set('starting_after', after)
    const response = await fetch(
      `https://api.stripe.com/v1/checkout/sessions?${params.toString()}`,
      { headers: { authorization: `Bearer ${key}` } },
    )
    if (!response.ok) {
      throw new Error(`Stripe session list failed: ${response.status}`)
    }
    const body = (await response.json()) as StripeListPage
    const data = body.data ?? []
    sessions.push(...data)
    const last = data.at(-1)?.id
    if (!body.has_more || !last) break
    after = last
  }
  return sessions
}

/**
 * The wired run, called by the daily task. Off (and silent) when no
 * Stripe secret is set — the same switch that turns card payments
 * off. A clean run emails nothing.
 */
export async function runRsvpOrphanCheck(
  now: number = Date.now(),
): Promise<OrphanCheckResult> {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? ''
  if (!key) return { off: true }
  const since = Math.floor(now / 1000) - WINDOW_DAYS * 86_400
  return checkOrphanPurchases({
    sessions: () => listRecentSessions(key, since),
    recordedIds: recordedSessionIds,
    alertedIds: alertedSessionIds,
    markAlerted: markOrphanAlerted,
    alert: async (letter) => {
      await emailOwner(letter)
    },
  })
}
