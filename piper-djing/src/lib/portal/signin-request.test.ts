import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  openCoupleSignInToken,
  peekCoupleSignInToken,
} from '../crm/store.server.ts'
import {
  issuePortalSignInForRequest,
  pickSignInBooking,
  requestPortalSignInByEmail,
} from './signin-request.server.ts'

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
  insertBookingFor(slug, 'cap@example.com', '2028-06-10')
}

function insertBookingFor(slug: string, email: string, eventDate: string): void {
  db.prepare(
    `INSERT INTO bookings (
      slug, partner_one, partner_two, email, phone, event_date, package_id,
      venue_name, status, total_cents, deposit_cents, planning
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    slug,
    'Cap',
    'Test',
    email,
    '555-0100',
    eventDate,
    'full',
    'The Hall',
    'open',
    165000,
    40000,
    '',
  )
}

function storedToken(slug: string): string {
  const row = db
    .prepare('SELECT portal_signin_token FROM bookings WHERE slug = ?')
    .get(slug) as { portal_signin_token: string } | undefined
  return row?.portal_signin_token ?? ''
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

  it('the gate handler hands the typed email to the request core', () => {
    const source = readFileSync(
      new URL('./portal.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = source.slice(
      source.indexOf('export const requestPortalSignInLink'),
      source.indexOf('export const checkPortalSignInLink'),
    )
    assert.ok(
      handler.includes('requestPortalSignInByEmail(data.email, clientKey())'),
    )
    assert.ok(
      !handler.includes('issueCoupleSignInToken('),
      'the handler must not issue around the request core',
    )
  })

  it('the request core issues through the booking cap', () => {
    const source = readFileSync(
      new URL('./signin-request.server.ts', import.meta.url),
      'utf8',
    )
    assert.ok(source.includes('issuePortalSignInForRequest(pick.slug)'))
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

describe('picking the booking for an email with more than one', () => {
  const match = (slug: string, eventDate: string) => ({
    slug,
    email: 'shared@example.com',
    eventDate,
  })

  it('no bookings, no pick', () => {
    assert.equal(pickSignInBooking([], '2026-12-15'), null)
  })

  it('the nearest wedding still to come wins, over later and past ones', () => {
    const pick = pickSignInBooking(
      [
        match('later', '2099-06-01'),
        match('past', '2001-01-01'),
        match('nearest', '2099-03-01'),
      ],
      '2026-12-15',
    )
    assert.equal(pick?.slug, 'nearest')
  })

  it("the wedding day itself counts as still to come", () => {
    const pick = pickSignInBooking(
      [match('yesterday', '2026-12-14'), match('today', '2026-12-15')],
      '2026-12-15',
    )
    assert.equal(pick?.slug, 'today')
  })

  it('when all are past, the most recent one wins', () => {
    const pick = pickSignInBooking(
      [match('older', '2001-05-01'), match('recent', '2002-06-01')],
      '2026-12-15',
    )
    assert.equal(pick?.slug, 'recent')
  })

  it('a tie on the day goes to the lower slug, in either input order', () => {
    const rows = [match('b-slug', '2099-03-01'), match('a-slug', '2099-03-01')]
    assert.equal(pickSignInBooking(rows, '2026-12-15')?.slug, 'a-slug')
    assert.equal(
      pickSignInBooking(rows.slice().reverse(), '2026-12-15')?.slug,
      'a-slug',
    )
  })
})

describe('portal sign-in requests by email', () => {
  it('a matching email issues a link for its booking, whatever case it was typed in', async () => {
    insertBookingFor('email-match-a', 'match-a@example.com', '2099-06-10')
    const request = await requestPortalSignInByEmail(
      ' Match-A@Example.com ',
      '192.0.2.1',
    )
    assert.equal(request.answer, 'issued')
    if (request.answer !== 'issued') return
    assert.equal(request.slug, 'email-match-a')
    assert.equal(request.email, 'match-a@example.com')
    assert.equal(await peekCoupleSignInToken(request.token), 'email-match-a')
  })

  it('an email with no booking is a miss, and nothing is written', async () => {
    insertBookingFor('email-miss-a', 'someone@example.com', '2099-06-10')
    const request = await requestPortalSignInByEmail(
      'nobody@example.com',
      '192.0.2.2',
    )
    assert.deepEqual(request, { answer: 'miss' })
    assert.equal(storedToken('email-miss-a'), '')
  })

  it('a non-email is invalid before anything is counted or written', async () => {
    assert.deepEqual(
      await requestPortalSignInByEmail('not-an-email', '192.0.2.3'),
      { answer: 'invalid' },
    )
  })

  it('a shared email resolves by the multi-match rule', async () => {
    insertBookingFor('email-multi-past', 'multi@example.com', '2001-01-01')
    insertBookingFor('email-multi-later', 'multi@example.com', '2099-06-01')
    insertBookingFor('email-multi-near', 'multi@example.com', '2099-03-01')
    const request = await requestPortalSignInByEmail(
      'multi@example.com',
      '192.0.2.4',
    )
    assert.equal(request.answer, 'issued')
    if (request.answer !== 'issued') return
    assert.equal(request.slug, 'email-multi-near')
  })

  it('a shared email with only past weddings resolves to the most recent', async () => {
    insertBookingFor('email-past-older', 'gone@example.com', '2001-05-01')
    insertBookingFor('email-past-recent', 'gone@example.com', '2002-06-01')
    const request = await requestPortalSignInByEmail(
      'gone@example.com',
      '192.0.2.5',
    )
    assert.equal(request.answer, 'issued')
    if (request.answer !== 'issued') return
    assert.equal(request.slug, 'email-past-recent')
  })

  it('the email cap stops a flood from rotating addresses — and writes nothing', async () => {
    insertBookingFor('email-flood-a', 'flood@example.com', '2099-06-10')
    let lastToken = ''
    for (let index = 0; index < 5; index += 1) {
      const request = await requestPortalSignInByEmail(
        'flood@example.com',
        `198.51.100.${index + 1}`,
      )
      assert.equal(request.answer, 'issued', `request ${index + 1} should issue`)
      if (request.answer === 'issued') lastToken = request.token
    }
    const capped = await requestPortalSignInByEmail(
      'flood@example.com',
      '198.51.100.99',
    )
    assert.deepEqual(capped, { answer: 'capped' })
    // The capped request issued nothing over the live link: the
    // token live when the cap tripped still opens.
    assert.equal(await peekCoupleSignInToken(lastToken), 'email-flood-a')
  })

  it('the address cap stops a flood across different emails — and writes nothing', async () => {
    for (const letter of ['a', 'b', 'c', 'd', 'e']) {
      insertBookingFor(
        `email-ip-${letter}`,
        `ip-${letter}@example.com`,
        '2099-06-10',
      )
      const request = await requestPortalSignInByEmail(
        `ip-${letter}@example.com`,
        '203.0.113.9',
      )
      assert.equal(request.answer, 'issued', `request ${letter} should issue`)
    }
    insertBookingFor('email-ip-f', 'ip-f@example.com', '2099-06-10')
    const capped = await requestPortalSignInByEmail(
      'ip-f@example.com',
      '203.0.113.9',
    )
    assert.deepEqual(capped, { answer: 'capped' })
    assert.equal(storedToken('email-ip-f'), '')
  })
})
