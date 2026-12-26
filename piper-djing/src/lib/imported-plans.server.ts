import { query, queryBatch } from './db.server.ts'
import {
  importedPlanCounts,
  normalizeImportedPlans,
  songPlanFromImported,
} from './imported-plans.ts'
import type { ImportedPlanRecord } from './imported-plans.ts'
import type { SongPlan } from './portal/song-insights.ts'

/**
 * The imported-plans store: one row per couple whose song picks came
 * from a historical planning form rather than the portal. Fed through
 * the Bots API (POST replaces the whole set), read back into the Songs
 * page aggregation alongside real bookings' plans.
 */

const CREATE = `CREATE TABLE IF NOT EXISTS imported_plans (
  key text PRIMARY KEY,
  couple text NOT NULL,
  event_date text NOT NULL,
  value text NOT NULL,
  updated_at text NOT NULL
)`

let ready = false

async function ensureImportedPlans(): Promise<void> {
  if (ready) return
  await query(CREATE)
  ready = true
}

export type ImportedPlansSnapshot = {
  records: ImportedPlanRecord[]
  updatedAt: string
}

export async function readImportedPlans(): Promise<ImportedPlansSnapshot> {
  await ensureImportedPlans()
  const rows = await query<{ value: string; updated_at: string }>(
    'SELECT value, updated_at FROM imported_plans ORDER BY event_date, couple',
  )
  const records: ImportedPlanRecord[] = []
  let updatedAt = ''
  for (const row of rows) {
    if (row.updated_at > updatedAt) updatedAt = row.updated_at
    try {
      const parsed = normalizeImportedPlans([JSON.parse(row.value)])
      if (parsed[0]) records.push(parsed[0])
    } catch {
      // A row that no longer parses is skipped, never fatal.
    }
  }
  return { records, updatedAt }
}

/** Replace the whole imported set with a fresh payload; returns the store. */
export async function replaceImportedPlans(
  value: unknown,
): Promise<ImportedPlansSnapshot> {
  const records = normalizeImportedPlans(value)
  await ensureImportedPlans()
  const updatedAt = new Date().toISOString()
  await query('DELETE FROM imported_plans')
  if (records.length) {
    await queryBatch(
      records.map((record) => ({
        sql: `INSERT INTO imported_plans (key, couple, event_date, value, updated_at)
               VALUES ($1, $2, $3, $4, $5)`,
        params: [
          record.key,
          record.couple,
          record.eventDate,
          JSON.stringify(record),
          updatedAt,
        ],
      })),
    )
  }
  return { records, updatedAt }
}

/**
 * The imported records as Songs-page plans. Imported plans carry
 * negative booking ids so they can never collide with a real booking.
 * A store that cannot be read yields no plans: the Songs page keeps
 * working from real bookings alone.
 */
export async function listImportedSongPlans(): Promise<SongPlan[]> {
  try {
    const { records } = await readImportedPlans()
    return records.map((record, index) =>
      songPlanFromImported(record, -(index + 1)),
    )
  } catch {
    return []
  }
}

export { importedPlanCounts }
