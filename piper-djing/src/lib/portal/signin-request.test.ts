import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  openCoupleSignInToken,
  peekCoupleSignInToken,
} from '../crm/store.server.ts'
import { issuePortalSignInForRequest } from './signin-request.server.ts'

/**
 * The portal sign-in request's second cap (Dec 15, 2026), against
 * the live dialect (the SQLite Book stub from
 * crm/portal-signin.test.ts). The gate already counted the caller's
 * address; a rotated address defeated it, so the booking counts its
 * own requests in the same five-in-fifteen shape. A capped request
 * issues NOTHING — issuing replaces the booking's stored token, so
 * a flood past the cap would keep killing the link the couple
 * already holds. The token live when the cap trips still opens.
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
    'Cap',
    'Test',
    'cap@example.com',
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

describe('portal sign-in requests: the booking cap', () => {
  it('five requests issue; the capped flood after them issues nothing, and the live link still opens', async () => {
    insertBooking('cap-booking-a')
    let lastToken = ''
    for (let index = 0; index < 5; index += 1) {
      const issued = await issuePortalSignInForRequest('cap-booking-a')
      assert.ok(issued, `request ${index + 1} should issue`)
      lastToken = issued.token
    }

    // Past the cap — the count is the booking's own, so this holds
    // no matter which addresses the requests arrive from (this
    // function's only input is the booking; there is no address
    // left to rotate).
    assert.equal(await issuePortalSignInForRequest('cap-booking-a'), null)
    assert.equal(await issuePortalSignInForRequest('cap-booking-a'), null)

    // Nothing was issued over the live token: it still peeks, and
    // it still opens.
    assert.equal(await peekCoupleSignInToken(lastToken), 'cap-booking-a')
    assert.equal(await openCoupleSignInToken(lastToken), 'cap-booking-a')
  })

  it("one booking's cap is not another's", async () => {
    insertBooking('cap-booking-b')
    const issued = await issuePortalSignInForRequest('cap-booking-b')
    assert.ok(issued)
    assert.equal(issued.email, 'cap@example.com')
  })

  it('a stale hint issues nothing, exactly as a capped one does not', async () => {
    assert.equal(await issuePortalSignInForRequest('cap-no-such-booking'), null)
    assert.equal(await issuePortalSignInForRequest(''), null)
  })

  it('the gate handler issues through the capped path', () => {
    const source = readFileSync(
      new URL('./portal.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = source.slice(
      source.indexOf('export const requestPortalSignInLink'),
      source.indexOf('export const checkPortalSignInLink'),
    )
    assert.ok(handler.includes('issuePortalSignInForRequest(data.slug)'))
    assert.ok(
      !handler.includes('issueCoupleSignInToken('),
      'the handler must not issue around the booking cap',
    )
  })
})

describe('the portal dead-link page offers the way back in', () => {
  const page = readFileSync(
    new URL('../../routes/portal_.open.$token.tsx', import.meta.url),
    'utf8',
  )

  it('the error state carries an Open my plan link to the portal', () => {
    assert.ok(page.includes('Open my plan'))
    assert.ok(page.includes('to="/portal"'))
  })

  it('the link rides with the shared error rendering — dead and went-wrong alike', () => {
    const errorAt = page.indexOf('{error ? (')
    assert.ok(errorAt !== -1)
    const block = page.slice(errorAt, page.indexOf(') : null}', errorAt))
    assert.ok(block.includes('DEAD_LINK_MESSAGE') || block.includes('{error}'))
    assert.ok(block.includes('Open my plan'))
  })
})
