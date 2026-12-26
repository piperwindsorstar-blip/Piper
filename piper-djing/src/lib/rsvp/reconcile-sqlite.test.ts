import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  alertedSessionIds,
  markOrphanAlerted,
  recordedSessionIds,
} from './reconcile.server.ts'
import type { OrphanPurchase } from './reconcile.ts'

/**
 * The orphan check's memory lives in the live Book, so its record
 * sets are driven through a SQLite-backed stub like the registry and
 * footer suites — the union and the upsert must behave in the dialect
 * production actually runs. The two source tables are stood up with
 * just the column the check reads.
 */
const db = new DatabaseSync(':memory:')
db.exec('CREATE TABLE rsvp_purchases (session_id text)')
db.exec('CREATE TABLE stripe_payments (session_id text)')

const stub = {
  query: async (sql: string, params: unknown[] = []) => {
    const statement = db.prepare(sql)
    if (/^\s*select/i.test(sql)) {
      return statement.all(...(params as never[])) as unknown[]
    }
    statement.run(...(params as never[]))
    return []
  },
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

const orphan: OrphanPurchase = {
  sessionId: 'cs_live_orphan1',
  couple: 'Ava & Noah',
  email: 'ava@example.com',
  eventDate: '2027-06-19',
  amountCents: 7900,
  currency: 'cad',
  live: true,
  paidDay: 'Jun 30, 2026',
}

describe('orphan check records on the SQLite book (live dialect)', () => {
  it('starts with nothing recorded and nothing alerted', async () => {
    assert.deepEqual([...(await recordedSessionIds())], [])
    assert.deepEqual([...(await alertedSessionIds())], [])
  })

  it('knows a session from either the purchase ledger or the webhook claims', async () => {
    db.prepare('INSERT INTO rsvp_purchases (session_id) VALUES (?)').run(
      'cs_live_bought',
    )
    db.prepare('INSERT INTO stripe_payments (session_id) VALUES (?)').run(
      'cs_live_claimed',
    )
    const recorded = await recordedSessionIds()
    assert.deepEqual(
      [...recorded].sort(),
      ['cs_live_bought', 'cs_live_claimed'],
    )
  })

  it('remembers an alert once, however often it is marked', async () => {
    await markOrphanAlerted(orphan)
    await markOrphanAlerted(orphan)
    assert.deepEqual([...(await alertedSessionIds())], ['cs_live_orphan1'])
  })
})
