import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { blankPlanning } from './planning.ts'
import type { Planning, PlanningSeed } from './planning.ts'
import {
  PlanConflictError,
  lockCouplePlan,
  saveCouplePlanningResult,
} from './store.server.ts'

/**
 * Save-id adoption against the live dialect (the SQLite Book stub from
 * plan-atomicity.test.ts: separate calls interleave, a batch is one
 * call). The shape under test is the ambiguous failure: a couple save
 * lands, its response is lost, and the autosaver retries naming the
 * version it started from. The stored plan's last-applied save id is
 * the retry's own, so the store adopts the retry instead of refusing
 * it as a conflict — while any other session's stale save, whose id
 * can never match, still refuses.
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
    await tick()
    return runSql(sql, params)
  },
  batch: async (statements: { sql: string; params?: unknown[] }[]) =>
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
  coupleNames: 'Retry and Test',
  email: 'retry@example.com',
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
    'Retry',
    'Test',
    'retry@example.com',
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

describe('save-id adoption (SQLite book, live dialect)', () => {
  it('a retry of a landed save is adopted; queued edits then land against the adopted version', async () => {
    insertBooking('adopt-retry')
    const first = await saveCouplePlanningResult(
      'adopt-retry',
      snapshot({ genres: 'Disco' }),
      { baseVersion: 0, saveId: 'save-first' },
    )
    assert.equal(first.adopted, false)
    assert.equal(first.planning.planVersion, 1)
    assert.equal(storedPlan('adopt-retry').lastSaveId, 'save-first')

    // The response was lost, so the saver retries from base 0 with
    // the same save id, now carrying a queued edit. The store adopts
    // the retry: no conflict, and the returned plan is the stored one
    // — the queued edit is NOT smuggled in by the adoption itself.
    const retry = await saveCouplePlanningResult(
      'adopt-retry',
      snapshot({ genres: 'Disco', mood: '', mc: 'Queued edit' }),
      { baseVersion: 0, saveId: 'save-first' },
    )
    assert.equal(retry.adopted, true)
    assert.equal(retry.planning.planVersion, 1)
    assert.equal(retry.planning.genres, 'Disco')
    assert.equal(storedPlan('adopt-retry').planVersion, 1)

    // The follow-up save sends the queued edits against the adopted
    // version, under a fresh save id, and lands normally.
    const follow = await saveCouplePlanningResult(
      'adopt-retry',
      snapshot({ genres: 'Disco', mc: 'Queued edit' }),
      { baseVersion: 1, saveId: 'save-second' },
    )
    assert.equal(follow.adopted, false)
    assert.equal(follow.planning.planVersion, 2)
    assert.equal(storedPlan('adopt-retry').mc, 'Queued edit')
    assert.equal(storedPlan('adopt-retry').lastSaveId, 'save-second')
  })

  it("a different session's stale save still conflicts — its id never matches", async () => {
    insertBooking('adopt-stranger')
    await saveCouplePlanningResult(
      'adopt-stranger',
      snapshot({ genres: 'Disco' }),
      { baseVersion: 0, saveId: 'save-first' },
    )
    await assert.rejects(
      saveCouplePlanningResult(
        'adopt-stranger',
        snapshot({ genres: 'Overwrite attempt' }),
        { baseVersion: 0, saveId: 'save-someone-else' },
      ),
      PlanConflictError,
    )
    // And a stale save carrying no id at all refuses the same way.
    await assert.rejects(
      saveCouplePlanningResult(
        'adopt-stranger',
        snapshot({ genres: 'Overwrite attempt' }),
        { baseVersion: 0 },
      ),
      PlanConflictError,
    )
    assert.equal(storedPlan('adopt-stranger').genres, 'Disco')
    assert.equal(storedPlan('adopt-stranger').planVersion, 1)
  })

  it('another writer landing in between clears the id, so the lost-response retry then conflicts honestly', async () => {
    insertBooking('adopt-cleared')
    await saveCouplePlanningResult(
      'adopt-cleared',
      snapshot({ genres: 'Disco' }),
      { baseVersion: 0, saveId: 'save-first' },
    )
    // A version-less writer (the plan lock) lands: it bumps the
    // version and clears the last-applied save id.
    await lockCouplePlan('adopt-cleared')
    assert.equal(storedPlan('adopt-cleared').lastSaveId, '')
    // The first save's retry can no longer adopt — the plan really
    // did change somewhere else. (It also meets the lock first, which
    // is its own refusal; either way it is not adopted and not saved.)
    await assert.rejects(
      saveCouplePlanningResult(
        'adopt-cleared',
        snapshot({ genres: 'Disco' }),
        { baseVersion: 0, saveId: 'save-first' },
      ),
    )
    assert.equal(storedPlan('adopt-cleared').planVersion, 2)
  })
})
