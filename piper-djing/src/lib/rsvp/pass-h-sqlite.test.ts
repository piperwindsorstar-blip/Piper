import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  addTestParty,
  blankWedding,
  deleteParty,
  overviewStats,
  testPartyOf,
} from './model.ts'
import type { RsvpWedding } from './model.ts'
import { readRsvp, updateRsvpWedding, writeRsvp } from './store.server.ts'

/**
 * Pass H (Dec 17, 2026), claim 11 at the store seam: the test party
 * is added and removed through the same guarded writes as every other
 * couple save — it lands on the stored record with its flag, reads
 * back flagged, and comes off cleanly, leaving the real parties and
 * the count exactly as they were.
 */
const db = new DatabaseSync(':memory:')

db.exec(`
CREATE TABLE rsvp_weddings (
  slug text PRIMARY KEY,
  email text NOT NULL DEFAULT '',
  paid integer NOT NULL DEFAULT 0,
  sample integer NOT NULL DEFAULT 0,
  price_cents integer NOT NULL DEFAULT 3000,
  body text NOT NULL DEFAULT '{}'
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

let seq = 0
const fresh = () => `tok-${(seq += 1)}`

async function seed(): Promise<RsvpWedding> {
  const wedding = blankWedding({
    slug: 'pass-h-store',
    partnerOne: 'Jess',
    partnerTwo: 'Brett',
    email: 'jess@example.com',
    eventDate: '2027-06-19',
    venue: 'The Barn',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'PASSH1',
  })
  wedding.paid = true
  await writeRsvp(wedding)
  return wedding
}

describe('the test party at the store seam', () => {
  it('lands flagged, reads back flagged, and removes cleanly', async () => {
    const wedding = await seed()
    const added = await updateRsvpWedding(wedding.slug, (freshRecord) =>
      addTestParty(freshRecord, fresh).wedding,
    )
    assert.equal(added.wrote, true)
    const stored = await readRsvp(wedding.slug)
    assert.ok(stored)
    const test = testPartyOf(stored)
    assert.ok(test)
    assert.equal(test.name, 'Test party')
    assert.equal(overviewStats(stored, Date.now()).parties, 0)

    const removed = await updateRsvpWedding(wedding.slug, (freshRecord) =>
      deleteParty(freshRecord, test.id),
    )
    assert.equal(removed.wrote, true)
    const after = await readRsvp(wedding.slug)
    assert.ok(after)
    assert.equal(testPartyOf(after), null)
    assert.equal(after.parties.length, 0)
  })
})
