import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { noteRsvpFooterClick, rsvpFooterClicks } from './store.server.ts'

/**
 * The footer-credit count is one row per wedding in the live Book, so it
 * is driven through a SQLite-backed stub like the registry suite — the
 * upsert must behave in the dialect production actually runs.
 */
const db = new DatabaseSync(':memory:')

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

describe('rsvp footer clicks on the SQLite book (live dialect)', () => {
  it('starts empty', async () => {
    assert.deepEqual(await rsvpFooterClicks(), [])
  })

  it('counts taps per wedding and keeps the latest time', async () => {
    await noteRsvpFooterClick('vows-and-tester')
    await noteRsvpFooterClick('vows-and-tester')
    await noteRsvpFooterClick('mark-and-mya')
    const rows = await rsvpFooterClicks()
    assert.equal(rows.length, 2)
    const tester = rows.find((row) => row.slug === 'vows-and-tester')
    const mark = rows.find((row) => row.slug === 'mark-and-mya')
    assert.equal(tester?.clicks, 2)
    assert.equal(mark?.clicks, 1)
    assert.ok(tester?.lastAt)
  })

  it('cleans the slug the same way the redirect does', async () => {
    await noteRsvpFooterClick('  Vows-and-Tester ')
    const rows = await rsvpFooterClicks()
    assert.equal(rows.find((row) => row.slug === 'vows-and-tester')?.clicks, 3)
  })

  it('an empty slug records nothing', async () => {
    await noteRsvpFooterClick('   ')
    assert.equal((await rsvpFooterClicks()).length, 2)
  })
})
