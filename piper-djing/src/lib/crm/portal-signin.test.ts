import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  issueCoupleSignInToken,
  openCoupleSignInToken,
  peekCoupleSignInToken,
} from './store.server.ts'

/**
 * The emailed portal sign-in link, against the live dialect (the
 * SQLite Book stub from plan-atomicity.test.ts). The link used to be
 * spent by the page load itself — the route's loader opened it — so
 * a mail scanner fetching the link (Outlook Safe Links and its kin)
 * used up the couple's one-time sign-in before they ever tapped it.
 * Now the load only peeks; the token is spent by the Sign in button's
 * open, exactly once.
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
  portal_share_on integer NOT NULL DEFAULT 0,
  portal_signin_token text NOT NULL DEFAULT '',
  portal_signin_expires text NOT NULL DEFAULT ''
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

function insertBooking(slug: string): void {
  db.prepare(
    `INSERT INTO bookings (
      slug, partner_one, partner_two, email, phone, event_date, package_id,
      venue_name, status, total_cents, deposit_cents, planning
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    slug,
    'Link',
    'Test',
    'link@example.com',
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

describe('portal sign-in link: peek does not spend, open spends once', () => {
  it('a bare fetch of the link leaves the token live; the open spends it exactly once', async () => {
    insertBooking('link-peek')
    const issued = await issueCoupleSignInToken('link-peek')
    assert.ok(issued)

    // The scanner's fetch, and the page load behind it: peeks only.
    assert.equal(await peekCoupleSignInToken(issued.token), 'link-peek')
    assert.equal(await peekCoupleSignInToken(issued.token), 'link-peek')

    // The button's open spends it — once.
    assert.equal(await openCoupleSignInToken(issued.token), 'link-peek')
    assert.equal(await openCoupleSignInToken(issued.token), null)
    assert.equal(await peekCoupleSignInToken(issued.token), null)
  })

  it('an expired link neither peeks nor opens', async () => {
    insertBooking('link-expired')
    const issued = await issueCoupleSignInToken('link-expired')
    assert.ok(issued)
    db.prepare(
      'UPDATE bookings SET portal_signin_expires = ? WHERE slug = ?',
    ).run('2020-01-01T00:00:00.000Z', 'link-expired')
    assert.equal(await peekCoupleSignInToken(issued.token), null)
    assert.equal(await openCoupleSignInToken(issued.token), null)
  })

  it('an unknown token neither peeks nor opens', async () => {
    assert.equal(await peekCoupleSignInToken('no-such-token'), null)
    assert.equal(await openCoupleSignInToken('no-such-token'), null)
    assert.equal(await peekCoupleSignInToken(''), null)
    assert.equal(await openCoupleSignInToken(''), null)
  })

  it('issuing answers null for a stale hint, and a link for a live booking', async () => {
    // A hint pointing at a booking that is gone (or never was): the
    // request flow gets null, sends nothing, and the gate's wording
    // stays conditional — it never promised an email.
    assert.equal(await issueCoupleSignInToken('no-such-booking'), null)

    // A booking with no email on it cannot be sent a link either.
    insertBooking('link-no-email')
    db.prepare('UPDATE bookings SET email = ? WHERE slug = ?').run(
      '',
      'link-no-email',
    )
    assert.equal(await issueCoupleSignInToken('link-no-email'), null)

    // A live booking with an email: the link is issued to that
    // address and nowhere else, and it peeks live.
    insertBooking('link-live')
    const issued = await issueCoupleSignInToken('link-live')
    assert.ok(issued)
    assert.equal(issued.email, 'link@example.com')
    assert.equal(await peekCoupleSignInToken(issued.token), 'link-live')
  })
})
