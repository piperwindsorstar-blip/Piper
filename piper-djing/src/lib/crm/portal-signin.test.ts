import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  coupleByPasscode,
  ensureCouplePasscode,
  issueCoupleSignInToken,
  openCoupleSignInToken,
  peekCoupleSignInToken,
} from './store.server.ts'
import { rememberCoupleSlug } from '../portal/session.server.ts'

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

/**
 * The button's full call sequence, not just the token pair (live
 * failure, Dec 15, 2026): the store tests above passed while the
 * shipped flow rejected every fresh link. The spend succeeded; the
 * session step after it — rememberCoupleSlug — threw, because its
 * seal is made from the plan's passcode and a fresh booking has
 * none: passcodes are minted lazily (the Desk portals list, letters
 * that carry one), and a couple arriving by emailed link may never
 * have triggered either. The handler read the throw as "link used
 * or expired" — after the token was already spent, so the couple
 * could not even retry.
 *
 * rememberCoupleSlug's cookie half (getRequest/setCookie) cannot
 * run in this DOM-less suite — there is no request context — so the
 * sequence below pins everything up to that wall: the passcode
 * precondition the real session module checks first, exercised
 * against the real store and the real session module.
 */
describe('portal sign-in link: the button sequence on a fresh booking', () => {
  it('the incident: spend lands, then the session step throws on the missing passcode', async () => {
    insertBooking('link-fresh-broken')
    const issued = await issueCoupleSignInToken('link-fresh-broken')
    assert.ok(issued)
    assert.equal(
      await peekCoupleSignInToken(issued.token),
      'link-fresh-broken',
    )
    const slug = await openCoupleSignInToken(issued.token)
    assert.equal(slug, 'link-fresh-broken')
    // The handler's next step, verbatim — this is the throw the
    // couple saw as "that link has been used or has expired".
    await assert.rejects(
      () => rememberCoupleSlug(slug as string),
      /no passcode yet/,
    )
    // And the spent token gives them no way back in.
    assert.equal(await peekCoupleSignInToken(issued.token), null)
  })

  it('the fixed sequence: ensure a passcode between the spend and the session', async () => {
    insertBooking('link-fresh-fixed')
    const issued = await issueCoupleSignInToken('link-fresh-fixed')
    assert.ok(issued)
    assert.equal(await peekCoupleSignInToken(issued.token), 'link-fresh-fixed')
    assert.equal(await peekCoupleSignInToken(issued.token), 'link-fresh-fixed')
    const slug = await openCoupleSignInToken(issued.token)
    assert.equal(slug, 'link-fresh-fixed')

    // The fix, in the handler's order: mint the passcode now.
    const passcode = await ensureCouplePasscode(slug as string)
    assert.ok(passcode.length > 0)
    // Minted once: a second ensure hands back the same passcode,
    // and it is a real one — the passcode gate accepts it.
    assert.equal(await ensureCouplePasscode(slug as string), passcode)
    assert.equal(await coupleByPasscode(passcode), 'link-fresh-fixed')

    // The session step's own first check — the passcode — now
    // passes. Anything it throws past this point in this suite is
    // the missing request context (its cookie half), never the
    // passcode error the couple hit live.
    let thrown: unknown = null
    try {
      await rememberCoupleSlug(slug as string)
    } catch (error) {
      thrown = error
    }
    assert.ok(
      !(thrown instanceof Error) || !/no passcode yet/.test(thrown.message),
      `rememberCoupleSlug still failed on the passcode: ${String(thrown)}`,
    )
  })

  it('two ensures racing on one booking mint ONE passcode, shared by both callers', async () => {
    insertBooking('link-mint-race')
    // The stub's query yields between calls, so the two ensures
    // interleave exactly as two Book RPCs would: both read the empty
    // column before either writes. A read-then-write mint would hand
    // the callers two different codes and store the second; the
    // insert-if-missing mint must land one code and return it to both.
    const [first, second] = await Promise.all([
      ensureCouplePasscode('link-mint-race'),
      ensureCouplePasscode('link-mint-race'),
    ])
    assert.ok(first)
    assert.equal(second, first)
    assert.equal(await coupleByPasscode(first), 'link-mint-race')
    // And a later ensure is a read, not a rotation.
    assert.equal(await ensureCouplePasscode('link-mint-race'), first)
  })

  it('an ensure never rotates a passcode the booking already has', async () => {
    insertBooking('link-mint-keep')
    db.prepare('UPDATE bookings SET portal_passcode = ? WHERE slug = ?').run(
      'KEPT42',
      'link-mint-keep',
    )
    assert.equal(await ensureCouplePasscode('link-mint-keep'), 'KEPT42')
  })

  it('the handler is wired to ensure the passcode before remembering the slug', () => {
    const source = readFileSync(
      new URL('../portal/portal.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = source.slice(
      source.indexOf('export const openPortalSignInLink'),
      source.indexOf('export const signOutPortal'),
    )
    const ensureAt = handler.indexOf('await ensureCouplePasscode(slug)')
    const rememberAt = handler.indexOf('await rememberCoupleSlug(slug)')
    assert.ok(ensureAt !== -1, 'openPortalSignInLink never ensures a passcode')
    assert.ok(rememberAt !== -1, 'openPortalSignInLink never starts the session')
    assert.ok(
      ensureAt < rememberAt,
      'the passcode must exist before the session seal is made from it',
    )
  })

  it('the handler runs peek, mint, spend, seal — in that order', () => {
    const source = readFileSync(
      new URL('../portal/portal.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = source.slice(
      source.indexOf('export const openPortalSignInLink'),
      source.indexOf('export const signOutPortal'),
    )
    const peekAt = handler.indexOf('await peekCoupleSignInToken(data.token)')
    const mintAt = handler.indexOf('await ensureCouplePasscode(slug)')
    const spendAt = handler.indexOf('await openCoupleSignInToken(data.token)')
    const sealAt = handler.indexOf('await rememberCoupleSlug(slug)')
    assert.ok(peekAt !== -1, 'the open never peeks first')
    assert.ok(mintAt !== -1, 'the open never mints the passcode')
    assert.ok(spendAt !== -1, 'the open never spends the token')
    assert.ok(sealAt !== -1, 'the open never seals the session')
    assert.ok(
      peekAt < mintAt && mintAt < spendAt && spendAt < sealAt,
      'no step after the spend may fail for a missing passcode, so the mint must precede the spend',
    )
  })

  it('only a truly dead token is reported dead; anything else is an error, logged', () => {
    const source = readFileSync(
      new URL('../portal/portal.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = source.slice(
      source.indexOf('export const openPortalSignInLink'),
      source.indexOf('export const signOutPortal'),
    )
    assert.ok(
      handler.includes("reason: 'dead' as const"),
      'the dead-link answer exists for spent/expired/unknown tokens',
    )
    assert.ok(
      handler.includes("reason: 'error' as const"),
      'internal failures get their own answer',
    )
    const catchAt = handler.indexOf('} catch (error) {')
    assert.ok(catchAt !== -1, 'the handler catches its failures')
    const caught = handler.slice(catchAt)
    assert.ok(
      caught.includes('console.error'),
      'the real cause is logged server-side',
    )
    assert.ok(
      caught.includes("reason: 'error' as const"),
      'a caught failure is reported as an error',
    )
    assert.ok(
      !caught.includes("reason: 'dead'"),
      'a caught failure must never be mislabelled a dead link — that mislabel hid the passcode bug',
    )
  })

  it('the link check reports a different-plan session as a mismatch', () => {
    const source = readFileSync(
      new URL('../portal/portal.functions.ts', import.meta.url),
      'utf8',
    )
    const check = source.slice(
      source.indexOf('export const checkPortalSignInLink'),
      source.indexOf('export const openPortalSignInLink'),
    )
    assert.ok(check.includes('coupleSlugFromCookie'), 'the check reads the session')
    assert.ok(check.includes('mismatch'), 'the check reports the mismatch')
    assert.ok(
      check.includes('current !== slug'),
      'same-plan sessions are not a mismatch',
    )
  })
})
