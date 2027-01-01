import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import {
  bookingForStripePayment,
  claimStripeSession,
  clearEtransferPending,
  finishStripeSession,
  invoiceMoneyFlags,
  listBookingMoneyFlags,
  noteOpenCheckoutSession,
  openCheckoutSession,
  setEtransferPending,
  setInvoicePayLock,
} from './store.server.ts'
import { passcodeMatchesSlug } from '../portal/session.server.ts'

/**
 * The portal Payments page's store state, against the live dialect
 * (the SQLite Book stub): the e-transfer pending claim, the
 * invoice-being-updated lock, the open-checkout registry the
 * webhook settles, and the step-up's passcode check.
 */
const db = new DatabaseSync(':memory:')

db.exec(`
CREATE TABLE bookings (
  id integer PRIMARY KEY AUTOINCREMENT,
  slug text NOT NULL UNIQUE,
  portal_passcode text NOT NULL DEFAULT ''
);
CREATE TABLE invoices (
  id integer PRIMARY KEY AUTOINCREMENT,
  booking_id integer NOT NULL,
  slug text NOT NULL DEFAULT ''
);
INSERT INTO bookings (id, slug, portal_passcode) VALUES (10, 'pay-test', 'ROSE42');
INSERT INTO invoices (id, booking_id, slug) VALUES (100, 10, 'inv-10');
`)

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
    statements.map((statement) =>
      runSql(statement.sql, statement.params ?? []),
    ),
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

describe('portal payments store state', () => {
  it('flags start clear: no lock, nothing pending', async () => {
    assert.deepEqual(await invoiceMoneyFlags(10), {
      payLock: false,
      etransferPendingCents: 0,
      etransferPendingAt: '',
    })
  })

  it('an e-transfer claim holds the amount until cleared', async () => {
    await setEtransferPending(10, 120000)
    const flags = await invoiceMoneyFlags(10)
    assert.equal(flags.etransferPendingCents, 120000)
    assert.notEqual(flags.etransferPendingAt, '')
    await clearEtransferPending(10)
    assert.equal((await invoiceMoneyFlags(10)).etransferPendingCents, 0)
  })

  it('the pay lock turns on and off', async () => {
    await setInvoicePayLock(10, true)
    assert.equal((await invoiceMoneyFlags(10)).payLock, true)
    await setInvoicePayLock(10, false)
    assert.equal((await invoiceMoneyFlags(10)).payLock, false)
  })

  it('the Desk list carries the same flags per booking', async () => {
    await setEtransferPending(10, 5000)
    const rows = await listBookingMoneyFlags()
    const mine = rows.find((row) => row.bookingId === 10)
    assert.equal(mine?.etransferPendingCents, 5000)
    await clearEtransferPending(10)
  })

  it('the open-session registry replaces, reads back, and settles', async () => {
    assert.equal(await noteOpenCheckoutSession(10, 'cs_first'), null)
    assert.equal(await noteOpenCheckoutSession(10, 'cs_second'), 'cs_first')
    assert.equal((await openCheckoutSession(10))?.sessionId, 'cs_second')
    // The webhook settling the session clears the registry row, so
    // the Payments page stops saying a payment is on its way.
    await claimStripeSession({
      sessionId: 'cs_second',
      bookingId: 10,
      paymentId: 'pi_second',
      kind: 'balance',
      baseCents: 1000,
      hstCents: 0,
      live: false,
    })
    await finishStripeSession('cs_second', 'recorded')
    assert.equal(await openCheckoutSession(10), null)
  })

  it('a Stripe payment intent resolves back to its booking', async () => {
    assert.equal(await bookingForStripePayment('pi_second'), 10)
    assert.equal(await bookingForStripePayment('pi_unknown'), null)
  })

  it('an overpayment note on the session row reaches the Desk list', async () => {
    await claimStripeSession({
      sessionId: 'cs_over',
      bookingId: 10,
      paymentId: 'pi_over',
      kind: 'balance',
      baseCents: 80000,
      hstCents: 0,
      live: false,
    })
    await finishStripeSession(
      'cs_over',
      'recorded',
      'Paid $150.00 over the balance — recorded in full.',
    )
    const rows = await listBookingMoneyFlags()
    const mine = rows.find((row) => row.bookingId === 10)
    assert.ok(
      mine?.stripeFlags.some((flag) => flag.includes('over the balance')),
    )
  })
})

describe('payments step-up passcode check', () => {
  it("only the plan's own passcode matches", async () => {
    assert.equal(await passcodeMatchesSlug('pay-test', 'ROSE42'), true)
    assert.equal(await passcodeMatchesSlug('pay-test', 'rose42'), true)
    assert.equal(await passcodeMatchesSlug('pay-test', 'WRONG'), false)
    assert.equal(await passcodeMatchesSlug('pay-test', ''), false)
    assert.equal(await passcodeMatchesSlug('no-such-plan', 'ROSE42'), false)
  })
})
