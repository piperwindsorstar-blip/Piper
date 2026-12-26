import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { coupleBySlug, saveCouplePlanning } from './store.server.ts'

/**
 * The cross-couple bleed, at the store level: CJ & Laura's stored
 * planning JSON carries Cobi & Cameron's names and wedding date
 * (a bad seed from the transfer era). Interleaved reads of the two
 * couples — the portal's own read path — must give each couple only
 * their own identity, and a save of CJ & Laura's plan must persist
 * the repaired identity so the stored record itself heals. Same
 * SQLite stub dialect model as the atomicity suite.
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
);
CREATE TABLE invoices (
  id integer PRIMARY KEY AUTOINCREMENT,
  slug text NOT NULL UNIQUE,
  booking_id integer NOT NULL UNIQUE,
  status text NOT NULL,
  total_cents integer NOT NULL,
  deposit_cents integer NOT NULL,
  received_cents integer NOT NULL DEFAULT 0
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

const CJ_SLUG = 'gECt-_pXZZnf'
const COBI_SLUG = '9NbhZM5y1FRI'

function insertCouple(
  slug: string,
  one: string,
  two: string,
  email: string,
  eventDate: string,
  venue: string,
  planning: Record<string, unknown>,
): void {
  db.prepare(
    `INSERT INTO bookings (
      slug, partner_one, partner_two, email, phone, event_date, package_id,
      venue_name, status, total_cents, deposit_cents, planning
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    slug,
    one,
    two,
    email,
    '',
    eventDate,
    'custom',
    venue,
    'booked',
    100000,
    30000,
    JSON.stringify(planning),
  )
}

insertCouple(
  CJ_SLUG,
  'CJ',
  'Laura',
  'cjmccowell@gmail.com',
  '2027-03-12',
  'Rivers Edge',
  {
    // The contaminated record, as exported from the live Book.
    coupleNames: 'Cobi and Cameron',
    weddingDate: '17 July 2027',
    email: 'cjmccowell@gmail.com',
    venueName: 'Rivers Edge',
    genres: 'Punk, FutureFunk',
    guestCount: '50',
  },
)
insertCouple(
  COBI_SLUG,
  'Cobi',
  'Cameron',
  'c.c.taylor4464@gmail.com',
  '2027-07-17',
  'The Lavender Farm',
  {
    coupleNames: 'Cobi and Cameron',
    weddingDate: '17 July 2027',
    email: 'c.c.taylor4464@gmail.com',
    venueName: 'The Lavender Farm',
  },
)

describe('cross-couple identity (SQLite book, live dialect)', () => {
  it('interleaved reads give each couple only their own names and date', async () => {
    const [cjFirst, cobi, cjAgain] = await Promise.all([
      coupleBySlug(CJ_SLUG),
      coupleBySlug(COBI_SLUG),
      coupleBySlug(CJ_SLUG),
    ])
    assert.ok(cjFirst && cobi && cjAgain)
    assert.equal(cjFirst.planning.coupleNames, 'CJ and Laura')
    assert.equal(cjFirst.planning.weddingDate, '12 March 2027')
    assert.equal(cjAgain.planning.coupleNames, 'CJ and Laura')
    assert.equal(cjAgain.planning.weddingDate, '12 March 2027')
    assert.equal(cobi.planning.coupleNames, 'Cobi and Cameron')
    assert.equal(cobi.planning.weddingDate, '17 July 2027')
    // CJ & Laura's own answers ride through the guard untouched.
    assert.equal(cjFirst.planning.genres, 'Punk, FutureFunk')
    assert.equal(cjFirst.planning.guestCount, '50')
  })

  it("a save of CJ & Laura's plan persists the repaired identity", async () => {
    const view = await coupleBySlug(CJ_SLUG)
    assert.ok(view)
    await saveCouplePlanning(CJ_SLUG, view.planning, {
      baseVersion: view.planning.planVersion,
    })
    const row = db
      .prepare('SELECT planning FROM bookings WHERE slug = ?')
      .get(CJ_SLUG) as { planning: string }
    const stored = JSON.parse(row.planning) as Record<string, unknown>
    assert.equal(stored.coupleNames, 'CJ and Laura')
    assert.equal(stored.weddingDate, '12 March 2027')
  })
})
