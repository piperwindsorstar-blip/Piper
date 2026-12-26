import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { invoiceLines } from '../crm/invoice-lines.ts'
import { buildPaymentsView } from './payments.ts'
import type { PortalPaymentsFlags, PortalPaymentsInvoice } from './payments.ts'

/**
 * The portal Payments page's view model: it arranges the invoice's
 * own figures and labels the history — it never calculates. These
 * tests pin that: the lines ARE invoiceLines' output, the totals
 * are the invoice's stored totals, and the due date is the
 * booking's set date or the wedding day.
 */

const INVOICE: PortalPaymentsInvoice = {
  packageId: 'full',
  packageName: 'Full wedding day',
  nonWedding: false,
  eventType: '',
  lockedTotal: false,
  withStag: false,
  totalCents: 165000,
  discountCents: 10000,
  uplights: 0,
  venueTwoName: '',
  travelFeeCents: 0,
  distanceFeeCents: 0,
  lineItems: [{ label: 'Extra hour', cents: 10000 }],
  status: 'sent',
  depositCents: 50000,
  receivedCents: 45000,
  balanceCents: 120000,
  balanceDueOn: '',
  eventDate: '2028-06-10',
}

const FLAGS: PortalPaymentsFlags = {
  payLock: false,
  etransferPendingCents: 0,
  processing: false,
  cardDueCents: 120000,
  cardDueLabel: 'Balance · Full wedding day',
  cardChargeCents: 123600,
  cardHstCents: 0,
  cardFeeCents: 3600,
}

describe('portal payments view', () => {
  it('the lines are the invoice lines, untouched', () => {
    const view = buildPaymentsView({
      invoice: INVOICE,
      payments: [],
      flags: FLAGS,
    })
    assert.deepEqual(
      view.lines,
      invoiceLines(INVOICE).map(([label, cents]) => ({ label, cents })),
    )
    // Lines + discount add back to the stored total: the sum the
    // Desk invoice shows, arrived at the same way.
    const sum =
      view.lines.reduce((total, line) => total + line.cents, 0) -
      view.discountCents
    assert.equal(sum, INVOICE.totalCents)
    assert.equal(view.totalCents, INVOICE.totalCents)
    assert.equal(view.balanceCents, INVOICE.balanceCents)
    assert.equal(view.receivedCents, INVOICE.receivedCents)
  })

  it('the due date is the set date, else the wedding day', () => {
    const unset = buildPaymentsView({
      invoice: INVOICE,
      payments: [],
      flags: FLAGS,
    })
    assert.equal(unset.dueDate, '2028-06-10')
    const set = buildPaymentsView({
      invoice: { ...INVOICE, balanceDueOn: '2028-05-27' },
      payments: [],
      flags: FLAGS,
    })
    assert.equal(set.dueDate, '2028-05-27')
  })

  it('paid in full is a state, not a button', () => {
    const view = buildPaymentsView({
      invoice: { ...INVOICE, receivedCents: 165000, balanceCents: 0 },
      payments: [],
      flags: { ...FLAGS, cardDueCents: null, cardChargeCents: null },
    })
    assert.equal(view.paidInFull, true)
    assert.equal(view.balanceCents, 0)
  })

  it('a void invoice owes nothing', () => {
    const view = buildPaymentsView({
      invoice: { ...INVOICE, status: 'void' },
      payments: [],
      flags: FLAGS,
    })
    assert.equal(view.voided, true)
    assert.equal(view.balanceCents, 0)
    assert.equal(view.paidInFull, false)
  })

  it('history labels methods and marks refunds as their own kind', () => {
    const view = buildPaymentsView({
      invoice: INVOICE,
      payments: [
        {
          id: 1,
          cents: 50000,
          note: '',
          paidOn: '2026-01-05',
          method: 'e-transfer',
        },
        {
          id: 2,
          cents: -5000,
          note: 'Stripe pi_x · refund',
          paidOn: '2026-02-01',
          method: 'card',
        },
        { id: 3, cents: 10000, note: '', paidOn: '', method: '' },
      ],
      flags: FLAGS,
    })
    assert.deepEqual(view.history, [
      {
        id: 1,
        date: '2026-01-05',
        cents: 50000,
        kind: 'payment',
        label: 'E-transfer',
      },
      {
        id: 2,
        date: '2026-02-01',
        cents: -5000,
        kind: 'refund',
        label: 'Refund',
      },
      { id: 3, date: '', cents: 10000, kind: 'payment', label: 'Payment' },
    ])
  })

  it('flags pass through: lock, pending, processing, the card quote', () => {
    const view = buildPaymentsView({
      invoice: INVOICE,
      payments: [],
      flags: {
        payLock: true,
        etransferPendingCents: 120000,
        processing: true,
        cardDueCents: 50000,
        cardDueLabel: 'Deposit · Full wedding day',
        cardChargeCents: 51500,
        cardHstCents: 0,
        cardFeeCents: 1500,
      },
    })
    assert.equal(view.payLock, true)
    assert.equal(view.etransferPendingCents, 120000)
    assert.equal(view.processing, true)
    assert.equal(view.cardDueCents, 50000)
    assert.equal(view.cardChargeCents, 51500)
    assert.equal(view.cardFeeCents, 1500)
  })
})

const SRC = join(process.cwd(), 'src')
const read = (path: string) => readFileSync(join(SRC, path), 'utf8')

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* walk(path)
    else if (/\.tsx?$/.test(name)) yield path
  }
}

describe('portal payments: the wiring pins', () => {
  it('the step-up is checked before any money is read', () => {
    const source = read('lib/portal/portal.functions.ts')
    const block = source.slice(
      source.indexOf('export const getPortalPayments'),
      source.indexOf('export const verifyPortalPaymentsPasscode'),
    )
    assert.ok(block.includes('paymentsVerifiedSlug'))
    assert.ok(
      block.indexOf('paymentsVerifiedSlug') < block.indexOf('invoiceBySlug'),
      'the verified check must come before the invoice read',
    )
    // The unverified answer carries no view at all.
    assert.ok(block.includes('return { verified: false as const }'))
    // Both money actions re-check the marker server-side.
    for (const fn of ['startPortalCardPayment', 'claimPortalEtransfer']) {
      const at = source.indexOf(`export const ${fn}`)
      assert.ok(
        at > 0 && source.slice(at, at + 900).includes('paymentsVerifiedSlug'),
        fn,
      )
    }
  })

  it('signing in sets the payments marker; signing out clears it', () => {
    const source = read('lib/portal/session.server.ts')
    assert.ok(source.includes("const PAY_COOKIE = 'piper_couple_pay'"))
    const remember = source.slice(
      source.indexOf('export async function rememberCoupleSlug'),
      source.indexOf('const PAY_COOKIE'),
    )
    assert.ok(remember.includes('markPaymentsVerified'))
    const forget = source.slice(
      source.indexOf('export async function forgetCoupleSlug'),
      source.indexOf('const HINT_COOKIE'),
    )
    assert.ok(forget.includes('PAY_COOKIE'))
    // The session cookie is SameSite=Lax, so a couple returning from
    // Stripe is still signed in: no cookie change was needed.
    assert.ok(source.includes("sameSite: 'lax'"))
  })

  it('the portal checkout reads the live invoice and lives 30 minutes', () => {
    const source = read('lib/crm/stripe.server.ts')
    const block = source.slice(
      source.indexOf('export async function startPortalCheckout'),
      source.indexOf('async function expireSession'),
    )
    assert.ok(block.includes('cardContextBySlug'))
    assert.ok(block.includes('cardQuote('))
    assert.ok(block.includes('invoiceMoneyFlags'))
    assert.ok(block.includes("form.set('expires_at'"))
    assert.ok(block.includes('noteOpenCheckoutSession'))
    // No amount ever arrives from the browser on this path.
    assert.ok(!block.includes('amountCents'))
    // The return URL carries only the session id.
    assert.ok(
      block.includes(
        "publicUrl('/pay/return')}?session_id={CHECKOUT_SESSION_ID}",
      ),
    )
    assert.ok(!block.includes('portal/open'))
  })

  it('the return page records nothing and shows no amounts', () => {
    const source = read('routes/pay/return.tsx')
    assert.ok(source.includes('Payment received, thank you.'))
    assert.ok(!source.includes('addPayment'))
    assert.ok(!source.includes('balanceCents'))
  })

  it('money renders on no other portal, share, or RSVP surface', () => {
    const moneyPattern =
      /\b(balanceCents|receivedCents|totalCents|depositCents)\b|invoiceLines|buildPaymentsView|getPortalPayments/
    const allowed = /(^|\/)payments(-screen)?\.tsx?$|(^|\/)pay\/return\.tsx$/
    const offenders: string[] = []
    for (const dir of [
      'components/portal',
      'routes/portal',
      'routes/share',
      'components/rsvp',
      'routes/rsvp',
    ]) {
      for (const file of walk(join(SRC, dir))) {
        if (file.endsWith('.test.ts') || allowed.test(file)) continue
        if (moneyPattern.test(readFileSync(file, 'utf8'))) {
          offenders.push(file.replace(`${SRC}/`, ''))
        }
      }
    }
    assert.deepEqual(offenders, [])
  })

  it('the Card total row renders only when it differs from the amount due', () => {
    // With no card fee (Dec 15, 2026) and no card HST, the total IS the
    // amount due — showing both rows would print the same number twice.
    // The row earns its place only when HST (or a fee) makes them differ.
    const screen = read('components/portal/payments-screen.tsx')
    const at = screen.indexOf('<dt>Card total</dt>')
    assert.ok(at > 0, 'payments screen keeps a Card total row')
    assert.ok(
      screen
        .slice(Math.max(0, at - 320), at)
        .includes('(view.cardChargeCents ?? 0) !=='),
      'the payments Card total row is gated on charge !== due',
    )
    const page = read('routes/p/$slug.tsx')
    const pageAt = page.indexOf('<dt>Card total</dt>')
    assert.ok(pageAt > 0, 'the public invoice page keeps a Card total row')
    assert.ok(
      page
        .slice(Math.max(0, pageAt - 320), pageAt)
        .includes('shown.chargeCents !== shown.baseCents'),
      'the invoice page Card total row is gated on charge !== base',
    )
  })

  it('the menu entry is a plain link — no badge, no amounts', () => {
    const chrome = read('components/portal/portal-chrome.tsx')
    assert.ok(chrome.includes('to="/portal/payments"'))
    assert.ok(!chrome.includes('balanceCents'))
    assert.ok(!chrome.includes('receivedCents'))
  })
})
