import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { blankPlanning } from './planning.ts'
import type { Planning, PlanningSeed } from './planning.ts'
import {
  PlanConflictError,
  lockCouplePlan,
  saveCouplePlanning,
  saveDeskPlanning,
  savePortalDeskFields,
} from './store.server.ts'

/**
 * The overwrite guard's atomicity, proven against the live dialect.
 * The Book is a SQLite database behind a Durable Object: a single
 * query is one object call, and a batch is one object call whose
 * statements run back to back with no awaits between them — but two
 * separate calls can interleave freely. This stub models exactly
 * that: query yields to the event loop before it runs (so racing
 * saves interleave read-for-read), while batch runs synchronously
 * (so nothing can slip between a compare-and-swap and its read-back).
 * Before the fix, saveCouplePlanning read on one call, compared in
 * the Worker, and wrote on another: two saves carrying the same base
 * version both passed the check and the second silently overwrote
 * the first. These races are the regression test for that.
 */
const db = new DatabaseSync(':memory:')

db.exec(`
CREATE TABLE bookings (
  id integer PRIMARY KEY AUTOINCREMENT,
  slug text NOT NULL UNIQUE,
  partner_one text NOT NULL,
  partner_two text NOT NULL,
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  event_date text NOT NULL,
  stag_date text,
  package_id text NOT NULL,
  with_stag integer NOT NULL DEFAULT 0,
  uplights integer NOT NULL DEFAULT 0,
  venue_km text NOT NULL DEFAULT '[]',
  venue_name text NOT NULL DEFAULT '',
  venue_street text NOT NULL DEFAULT '',
  venue_two_name text NOT NULL DEFAULT '',
  venue_two_street text NOT NULL DEFAULT '',
  sample integer NOT NULL DEFAULT 0,
  status text NOT NULL,
  total_cents integer NOT NULL,
  deposit_cents integer NOT NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  hold_started_on text,
  stag_released integer NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  planning text NOT NULL DEFAULT '',
  portal_passcode text NOT NULL DEFAULT '',
  portal_share text NOT NULL DEFAULT '',
  portal_share_on integer NOT NULL DEFAULT 0
)`)

function runSql(sql: string, params: unknown[]): unknown[] {
  const statement = db.prepare(sql)
  if (/^\s*select/i.test(sql)) {
    return statement.all(...(params as never[])) as unknown[]
  }
  statement.run(...(params as never[]))
  return []
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve))

const stub = {
  query: async (sql: string, params: unknown[] = []) => {
    // A separate object call: another request's calls may run first.
    await tick()
    return runSql(sql, params)
  },
  batch: async (statements: { sql: string; params?: unknown[] }[]) =>
    // One object call: the statements run back to back, like the
    // Durable Object's own batch, so nothing interleaves inside it.
    statements.map((statement) => runSql(statement.sql, statement.params ?? [])),
}

const book = {
  idFromName: (name: string) => name,
  get: () => stub,
}

const global = globalThis as { __env__?: unknown }
const previousEnv = global.__env__
global.__env__ = { BOOK: book }

after(() => {
  global.__env__ = previousEnv
  db.close()
})

const SEED: PlanningSeed = {
  coupleNames: 'Race and Test',
  email: 'race@example.com',
  phone: '555-0100',
  weddingDate: '2028-06-10',
  venueName: 'The Hall',
}

function insertBooking(slug: string): void {
  db.prepare(
    `INSERT INTO bookings (
      slug, partner_one, partner_two, email, phone, event_date, package_id,
      venue_name, status, total_cents, deposit_cents, planning
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    slug,
    'Race',
    'Test',
    'race@example.com',
    '555-0100',
    '2028-06-10',
    'full',
    'The Hall',
    'open',
    165000,
    40000,
    '',
  )
}

function snapshot(patch: Partial<Planning>): Planning {
  return { ...blankPlanning(SEED), ...patch }
}

function storedPlan(slug: string): Record<string, unknown> {
  const row = db
    .prepare('SELECT planning FROM bookings WHERE slug = ?')
    .get(slug) as { planning: string } | undefined
  assert.ok(row)
  return JSON.parse(row.planning) as Record<string, unknown>
}

describe('planning writes are atomic (SQLite book, live dialect)', () => {
  it('two couple saves racing on the same base version: exactly one lands', async () => {
    insertBooking('race-couple')
    const results = await Promise.allSettled([
      saveCouplePlanning('race-couple', snapshot({ genres: 'A-side' }), {
        baseVersion: 0,
      }),
      saveCouplePlanning('race-couple', snapshot({ genres: 'B-side' }), {
        baseVersion: 0,
      }),
    ])
    const landed = results.filter((result) => result.status === 'fulfilled')
    const refused = results.filter((result) => result.status === 'rejected')
    assert.equal(landed.length, 1)
    assert.equal(refused.length, 1)
    const reason = (refused[0] as PromiseRejectedResult).reason
    assert.ok(reason instanceof PlanConflictError)
    const stored = storedPlan('race-couple')
    assert.equal(stored.planVersion, 1)
    assert.equal(
      stored.genres,
      results[0]?.status === 'fulfilled' ? 'A-side' : 'B-side',
    )
  })

  it('two Desk saves racing on the same base version: exactly one lands', async () => {
    insertBooking('race-desk')
    const results = await Promise.allSettled([
      saveDeskPlanning('race-desk', snapshot({ genres: 'Desk A' }), {
        baseVersion: 0,
      }),
      saveDeskPlanning('race-desk', snapshot({ genres: 'Desk B' }), {
        baseVersion: 0,
      }),
    ])
    const landed = results.filter((result) => result.status === 'fulfilled')
    const refused = results.filter((result) => result.status === 'rejected')
    assert.equal(landed.length, 1)
    assert.equal(refused.length, 1)
    const reason = (refused[0] as PromiseRejectedResult).reason
    assert.ok(reason instanceof PlanConflictError)
    const stored = storedPlan('race-desk')
    assert.equal(stored.planVersion, 1)
    assert.equal(
      stored.genres,
      results[0]?.status === 'fulfilled' ? 'Desk A' : 'Desk B',
    )
  })

  it('a stale Desk save is refused after a couple save; a fresh one lands', async () => {
    insertBooking('desk-stale')
    await saveCouplePlanning('desk-stale', snapshot({ genres: 'Couple' }), {
      baseVersion: 0,
    })
    await assert.rejects(
      saveDeskPlanning('desk-stale', snapshot({ genres: 'Stale desk' }), {
        baseVersion: 0,
      }),
      PlanConflictError,
    )
    assert.equal(storedPlan('desk-stale').genres, 'Couple')
    const fresh = await saveDeskPlanning(
      'desk-stale',
      snapshot({ genres: 'Fresh desk' }),
      { baseVersion: 1 },
    )
    assert.equal(fresh.planVersion, 2)
    assert.equal(storedPlan('desk-stale').genres, 'Fresh desk')
  })

  it('version-less writers racing keep both writes: unlock and a Desk edit', async () => {
    insertBooking('race-fields')
    await lockCouplePlan('race-fields')
    assert.equal(storedPlan('race-fields').planVersion, 1)
    assert.equal(storedPlan('race-fields').planLocked, true)
    await Promise.all([
      savePortalDeskFields('race-fields', { unlock: true }),
      saveDeskPlanning('race-fields', snapshot({ mc: 'Sam the MC' })),
    ])
    const stored = storedPlan('race-fields')
    assert.equal(stored.planLocked, false)
    assert.equal(stored.mc, 'Sam the MC')
    assert.equal(stored.planVersion, 3)
  })
})
