import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { emptySeating } from './seating.ts'
import type { SeatingPlan } from './seating.ts'
import { emptyTimeline } from './timeline.ts'
import {
  PlanConflictError,
  readFloorImage,
  readSeating,
  readTimeline,
  saveCoupleFloorImage,
  saveCoupleSeating,
  saveCoupleTimeline,
  updateSeating,
  writeFloorImage,
  writeSeating,
  writeTimeline,
} from './plans.server.ts'

/**
 * Stage 4: the seating record's own overwrite guard, against a real
 * SQLite Book — the wedding record's guard matrix (guard tests in
 * atomicity-sqlite / guard-refusal-sqlite) replayed for the plans
 * store: two sessions interleaved, the stale one refused; an
 * unstamped couple save refused outright; a legacy record's first
 * guarded write landing as version 1; a landed save adopted on its
 * retry. The timeline shares the store's shape, so it takes the same
 * seam; the floor-plan picture is guarded on its own version column.
 */
const db = new DatabaseSync(':memory:')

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

/** A plan whose room width is the marker a test reads back. */
function markedPlan(width: number): SeatingPlan {
  const plan = emptySeating()
  return { ...plan, room: { ...plan.room, width } }
}

function widen(width: number) {
  return (fresh: SeatingPlan): SeatingPlan | null => ({
    ...fresh,
    room: { ...fresh.room, width },
  })
}

async function seedLegacySeating(slug: string): Promise<void> {
  // A record written before the guard existed: no version fields at all.
  const legacy = JSON.parse(JSON.stringify(markedPlan(400))) as Record<
    string,
    unknown
  >
  delete legacy.version
  delete legacy.lastSaveId
  await writeSeating(slug, legacy as unknown as SeatingPlan)
}

describe('the seating record guard', () => {
  it('a legacy record reads as version 0 and its first guarded write lands as version 1', async () => {
    await seedLegacySeating('legacy')
    const before = await readSeating('legacy')
    assert.equal(before.version, 0)
    assert.equal(before.lastSaveId, '')
    const saved = await saveCoupleSeating(
      'legacy',
      { baseVersion: 0, saveId: 'save-first' },
      widen(420),
    )
    assert.equal(saved.wrote, true)
    assert.equal(saved.value.version, 1)
    assert.equal(saved.value.lastSaveId, 'save-first')
    const after = await readSeating('legacy')
    assert.equal(after.version, 1)
    assert.equal(after.room.width, 420)
  })

  it('two sessions interleaved: the stale save is refused and nothing is lost', async () => {
    await seedLegacySeating('race')
    const first = await saveCoupleSeating(
      'race',
      { baseVersion: 0, saveId: 'save-a1' },
      widen(420),
    )
    // Both sessions loaded version 1. Session A saves; session B's
    // save, still stamped 1, must be refused — and A's width stands.
    const sessionA = await saveCoupleSeating(
      'race',
      { baseVersion: first.value.version, saveId: 'save-a2' },
      widen(440),
    )
    assert.equal(sessionA.value.version, 2)
    await assert.rejects(
      saveCoupleSeating(
        'race',
        { baseVersion: first.value.version, saveId: 'save-b1' },
        widen(999),
      ),
      (error: unknown) =>
        error instanceof PlanConflictError &&
        (error as PlanConflictError).code === 'RSVP_CONFLICT',
    )
    const stored = await readSeating('race')
    assert.equal(stored.version, 2)
    assert.equal(stored.room.width, 440)
  })

  it('an unstamped couple save is refused and writes nothing', async () => {
    await seedLegacySeating('unstamped')
    await assert.rejects(
      saveCoupleSeating('unstamped', { saveId: 'save-half' }, widen(500)),
      (error: unknown) => error instanceof PlanConflictError,
    )
    await assert.rejects(
      saveCoupleSeating('unstamped', {}, widen(500)),
      (error: unknown) => error instanceof PlanConflictError,
    )
    const stored = await readSeating('unstamped')
    assert.equal(stored.version, 0)
    assert.equal(stored.room.width, 400)
  })

  it('a landed save retried with the same save id is adopted, not refused', async () => {
    await seedLegacySeating('adopt')
    const landed = await saveCoupleSeating(
      'adopt',
      { baseVersion: 0, saveId: 'save-lost-response' },
      widen(460),
    )
    assert.equal(landed.value.version, 1)
    const retry = await saveCoupleSeating(
      'adopt',
      { baseVersion: 0, saveId: 'save-lost-response' },
      widen(460),
    )
    assert.equal(retry.adopted, true)
    assert.equal(retry.value.version, 1)
    const stored = await readSeating('adopt')
    assert.equal(stored.version, 1, 'the retry wrote nothing new')
  })

  it('the system road re-reads and re-applies over a couple save', async () => {
    await seedLegacySeating('system')
    await saveCoupleSeating(
      'system',
      { baseVersion: 0, saveId: 'save-couple' },
      widen(420),
    )
    // The load-time prune's road: no stamp, applies onto the fresh record.
    const applied = await updateSeating('system', (fresh) => ({
      ...fresh,
      notices: [
        {
          id: 'n1',
          kind: 'declined' as const,
          text: 'A guest was taken off their seat.',
          at: '2026-12-16T00:00:00.000Z',
        },
      ],
    }))
    assert.equal(applied.value.version, 2)
    assert.equal(applied.value.room.width, 420, 'the couple save survived')
    assert.equal(applied.value.notices.length, 1)
  })

  it("a brand-new couple's first save creates the record at version 1", async () => {
    const saved = await saveCoupleSeating(
      'brand-new',
      { baseVersion: 0, saveId: 'save-new' },
      widen(380),
    )
    assert.equal(saved.value.version, 1)
    const stored = await readSeating('brand-new')
    assert.equal(stored.room.width, 380)
  })
})

describe('the timeline record guard', () => {
  it('shares the seam: legacy first write lands, a stale save is refused', async () => {
    const legacy = JSON.parse(JSON.stringify(emptyTimeline())) as Record<
      string,
      unknown
    >
    delete legacy.version
    delete legacy.lastSaveId
    await writeTimeline('tl', legacy as never)
    const before = await readTimeline('tl')
    assert.equal(before.version, 0)
    const saved = await saveCoupleTimeline(
      'tl',
      { baseVersion: 0, saveId: 'save-t1' },
      (fresh) => ({ ...fresh, manualOrder: true }),
    )
    assert.equal(saved.value.version, 1)
    assert.equal(saved.value.manualOrder, true)
    await assert.rejects(
      saveCoupleTimeline(
        'tl',
        { baseVersion: 0, saveId: 'save-t2' },
        (fresh) => ({ ...fresh, manualOrder: false }),
      ),
      (error: unknown) => error instanceof PlanConflictError,
    )
    await assert.rejects(
      saveCoupleTimeline('tl', {}, (fresh) => fresh),
      (error: unknown) => error instanceof PlanConflictError,
    )
    const stored = await readTimeline('tl')
    assert.equal(stored.version, 1)
    assert.equal(stored.manualOrder, true)
  })
})

describe('the floor-plan picture guard', () => {
  it('a created picture reads as version 0; stamped saves land, stale and unstamped are refused', async () => {
    await writeFloorImage('pic', 'data:image/png;base64,AAAA')
    const before = await readFloorImage('pic')
    assert.equal(before.version, 0)
    const saved = await saveCoupleFloorImage(
      'pic',
      { baseVersion: 0, saveId: 'save-p1' },
      'data:image/png;base64,BBBB',
    )
    assert.equal(saved.version, 1)
    await assert.rejects(
      saveCoupleFloorImage(
        'pic',
        { baseVersion: 0, saveId: 'save-p2' },
        'data:image/png;base64,CCCC',
      ),
      (error: unknown) => error instanceof PlanConflictError,
    )
    await assert.rejects(
      saveCoupleFloorImage('pic', {}, 'data:image/png;base64,CCCC'),
      (error: unknown) => error instanceof PlanConflictError,
    )
    const stored = await readFloorImage('pic')
    assert.equal(stored.data, 'data:image/png;base64,BBBB')
    assert.equal(stored.version, 1)
  })

  it('removing the picture is a guarded write too, and the version survives it', async () => {
    await writeFloorImage('pic2', 'data:image/png;base64,AAAA')
    const removed = await saveCoupleFloorImage(
      'pic2',
      { baseVersion: 0, saveId: 'save-rm' },
      '',
    )
    assert.equal(removed.version, 1)
    const stored = await readFloorImage('pic2')
    assert.equal(stored.data, '')
    assert.equal(stored.version, 1)
    // The next upload stamps the post-removal version and lands.
    const again = await saveCoupleFloorImage(
      'pic2',
      { baseVersion: 1, saveId: 'save-up' },
      'data:image/png;base64,DDDD',
    )
    assert.equal(again.version, 2)
  })
})
