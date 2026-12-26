import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { query } from './db.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('local cold start', { skip: liveBook, concurrency: 1 }, () => {
  it('shares one local database across a parallel cold burst', async () => {
    // These inserts are the first queries this process makes, fired in
    // parallel against a cold client. If each caller opened its own
    // in-memory database, the writes would scatter across them and only
    // the inserts that landed on the database `opened` settles on would
    // still be visible afterwards.
    const names = Array.from(
      { length: 8 },
      (_, index) => `Cold Burst Venue ${index}`,
    )
    await Promise.all(
      names.map((name) =>
        query('INSERT INTO venues (name) VALUES ($1)', [name]),
      ),
    )
    const rows = await query<{ name: string }>(
      "SELECT name FROM venues WHERE name LIKE 'Cold Burst Venue %'",
    )
    assert.deepEqual(rows.map((row) => row.name).sort(), [...names].sort())
    // The schema seed ran against that same shared database.
    const terms = await query('SELECT body FROM terms WHERE id = 1')
    assert.equal(terms.length, 1)
  })
})
