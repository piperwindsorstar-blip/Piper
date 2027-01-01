import { query } from './db.server.ts'

/**
 * Hub feed: small key/value snapshots pushed into the Desk through the
 * Bots API so the Today page can mirror what Vows keeps elsewhere. The
 * first key is 'gigday', the Gig Day snapshot. Values are JSON, stored
 * as text; the Desk only ever reads the latest one per key.
 */

const CREATE = `CREATE TABLE IF NOT EXISTS hub_feed (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at text NOT NULL
)`

let ready = false

async function ensureHubFeed(): Promise<void> {
  if (ready) return
  await query(CREATE)
  ready = true
}

export type HubFeedEntry = { value: unknown; updatedAt: string }

export async function readHubFeed(key: string): Promise<HubFeedEntry | null> {
  await ensureHubFeed()
  const rows = await query<{ value: string; updated_at: string }>(
    'SELECT value, updated_at FROM hub_feed WHERE key = $1',
    [key],
  )
  const row = rows[0]
  if (!row) return null
  try {
    return { value: JSON.parse(row.value) as unknown, updatedAt: row.updated_at }
  } catch {
    return null
  }
}

export type HubGig = {
  date: string
  title: string
  venue: string
  lane: string
  timeLabel: string
  collectLabel: string
}

export type GigDaySnapshot = { refreshedAt: string; gigs: HubGig[] }

const text = (value: unknown): string =>
  typeof value === 'string' ? value : ''

/** The 'gigday' snapshot shape the Today tile renders; null when unusable. */
export function gigDaySnapshot(value: unknown): GigDaySnapshot | null {
  if (!value || typeof value !== 'object') return null
  const gigs = (value as { gigs?: unknown }).gigs
  if (!Array.isArray(gigs)) return null
  return {
    refreshedAt: text((value as { refreshedAt?: unknown }).refreshedAt),
    gigs: gigs
      .filter(
        (gig): gig is Record<string, unknown> =>
          !!gig && typeof gig === 'object',
      )
      .map((gig) => ({
        date: text(gig.date),
        title: text(gig.title),
        venue: text(gig.venue),
        lane: text(gig.lane),
        timeLabel: text(gig.timeLabel),
        collectLabel: text(gig.collectLabel),
      }))
      .filter((gig) => gig.date && gig.title),
  }
}

export async function writeHubFeed(
  key: string,
  value: unknown,
): Promise<string> {
  await ensureHubFeed()
  const updatedAt = new Date().toISOString()
  await query(
    `INSERT INTO hub_feed (key, value, updated_at) VALUES ($1, $2, $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value,
       updated_at = EXCLUDED.updated_at`,
    [key, JSON.stringify(value ?? {}), updatedAt],
  )
  return updatedAt
}
