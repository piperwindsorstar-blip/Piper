import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  insertCoupleQuestion,
  listCoupleQuestions,
  replyCoupleQuestion,
} from './store.server.ts'

/**
 * The live Book is a SQLite database behind the edge stub, while local
 * tests run on PGlite (Postgres). Round 2's reply_author migration used
 * Postgres-only ADD COLUMN IF NOT EXISTS: green locally, a syntax error
 * on every live dashboard load. This suite drives the real store through
 * a SQLite-backed stub so the dialect gap is covered.
 */
const db = new DatabaseSync(':memory:')

// The table as it existed live before the reply_author column: seven
// columns and one legacy reply whose author was never recorded.
db.exec(`
CREATE TABLE rsvp_questions (
  id text PRIMARY KEY,
  slug text NOT NULL,
  couple text NOT NULL DEFAULT '',
  question text NOT NULL,
  asked_at text NOT NULL,
  reply text NOT NULL DEFAULT '',
  replied_at text NOT NULL DEFAULT ''
)`)
db.prepare(
  `INSERT INTO rsvp_questions (id, slug, couple, question, asked_at, reply, replied_at)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
).run(
  'legacy-q',
  'legacy-wedding',
  'Legacy & Couple',
  'Can we add a song?',
  '2026-10-01T12:00:00.000Z',
  'Of course.',
  '2026-10-01T13:00:00.000Z',
)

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

describe('couple questions on the SQLite book (live dialect)', () => {
  it('loads questions from a table with no reply_author column yet', async () => {
    const questions = await listCoupleQuestions('legacy-wedding')
    assert.equal(questions.length, 1)
    assert.equal(questions[0]?.text, 'Can we add a song?')
    // A reply saved before authorship was recorded keeps '' — never Martin.
    assert.equal(questions[0]?.replyAuthor, '')
    const columns = (
      db.prepare('PRAGMA table_info(rsvp_questions)').all() as {
        name: string
      }[]
    ).map((row) => row.name)
    assert.ok(columns.includes('reply_author'))
  })

  it('stores and reads back a reply author', async () => {
    const question = await insertCoupleQuestion({
      slug: 'legacy-wedding',
      couple: 'Legacy & Couple',
      text: 'What time is dinner?',
      askedAt: '2026-10-02T12:00:00.000Z',
    })
    const replied = await replyCoupleQuestion(
      'legacy-wedding',
      question.id,
      'Six o’clock.',
      '2026-10-02T13:00:00.000Z',
      'martin',
    )
    assert.equal(replied?.replyAuthor, 'martin')
    const questions = await listCoupleQuestions('legacy-wedding')
    assert.equal(questions.length, 2)
  })
})
