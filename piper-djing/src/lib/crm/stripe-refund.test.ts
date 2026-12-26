import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { recordMoney } from './booking-rules.ts'
import type { BookingState, InvoiceState } from './booking-rules.ts'
import { stripeSignature } from './card-pay.ts'
import { processStripeWebhook } from './stripe-webhook.ts'
import type { WebhookDeps } from './stripe-webhook.ts'

const SECRET = 'whsec_test_piper'
const NOW = 1_760_000_000_000

/**
 * Refund sync and the overpayment flag. A refund made in Stripe
 * comes back as charge.refunded; it must land on the booking that
 * took the payment, once per refund id, as a negative payment —
 * and a session that pays over the balance is recorded in full
 * with the overage written where the Desk can see it.
 */

function fakeBook() {
  const book = {
    booking: {
      partnerOne: 'Mark',
      partnerTwo: 'Mya',
      eventDate: '2028-11-15',
      stagDate: null,
      packageId: 'full',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: '',
      venueStreet: '',
      sample: false,
      discountCents: 0,
      status: 'booked',
      totalCents: 165000,
      depositCents: 50000,
      holdStartedOn: null,
      stagReleased: false,
    } as BookingState,
    invoice: {
      status: 'sent',
      totalCents: 165000,
      depositCents: 50000,
      receivedCents: 165000,
    } as InvoiceState,
    payments: [] as { cents: number; note: string }[],
    claimed: new Set<string>(),
    finished: new Map<string, { status: string; detail: string }>(),
    ownerMail: [] as string[],
  }
  const deps: WebhookDeps = {
    webhookSecret: SECRET,
    now: NOW,
    today: () => '2026-10-13',
    claim: async ({ sessionId }) => {
      if (book.claimed.has(sessionId)) return false
      book.claimed.add(sessionId)
      return true
    },
    finish: async (sessionId, status, detail = '') => {
      book.finished.set(sessionId, { status, detail })
    },
    release: async (sessionId) => {
      book.claimed.delete(sessionId)
    },
    record: async ({ cents, note, paidOn }) => {
      const next = recordMoney(book.booking, book.invoice, cents)
      book.booking = next.booking
      book.invoice = next.invoice
      book.payments.push({ cents, note })
      void paidOn
      return {
        paymentId: book.payments.length,
        receivedCents: book.invoice.receivedCents,
        totalCents: book.invoice.totalCents,
      }
    },
    emailOwner: async (letter) => {
      book.ownerMail.push(letter.subject)
    },
    emailReceipt: async () => undefined,
    refundTarget: async (paymentIntentId) =>
      paymentIntentId === 'pi_original' ? 10 : null,
    recordRefund: async ({ cents, note }) => {
      const next = recordMoney(book.booking, book.invoice, -cents)
      book.booking = next.booking
      book.invoice = next.invoice
      book.payments.push({ cents: -cents, note })
      return { paymentId: book.payments.length }
    },
  }
  return { book, deps }
}

async function signed(body: unknown): Promise<Request> {
  const payload = JSON.stringify(body)
  const t = Math.floor(NOW / 1000)
  const sig = await stripeSignature(payload, t, SECRET)
  return new Request('https://piperpweddingdj.services/api/stripe/webhook', {
    method: 'POST',
    headers: { 'stripe-signature': `t=${t},v1=${sig}` },
    body: payload,
  })
}

function refundEvent(
  refunds: { id: string; amount: number; status?: string }[],
  paymentIntent = 'pi_original',
) {
  return {
    type: 'charge.refunded',
    data: {
      object: {
        id: 'ch_original',
        payment_intent: paymentIntent,
        currency: 'cad',
        livemode: false,
        refunds: { data: refunds },
      },
    },
  }
}

describe('Stripe webhook: refunds', () => {
  it('a dashboard refund lands as a negative payment and lowers what was received', async () => {
    const { book, deps } = fakeBook()
    const response = await processStripeWebhook(
      await signed(
        refundEvent([{ id: 're_1', amount: 20000, status: 'succeeded' }]),
      ),
      deps,
    )
    assert.equal(response.status, 200)
    assert.deepEqual(book.payments, [
      { cents: -20000, note: 'Stripe pi_original (test) · refund' },
    ])
    assert.equal(book.invoice.receivedCents, 145000)
    assert.equal(book.finished.get('refund:re_1')?.status, 'recorded')
  })

  it('the same refund event delivered twice records once', async () => {
    const { book, deps } = fakeBook()
    const event = refundEvent([
      { id: 're_1', amount: 20000, status: 'succeeded' },
    ])
    await processStripeWebhook(await signed(event), deps)
    await processStripeWebhook(await signed(event), deps)
    assert.equal(book.payments.length, 1)
    assert.equal(book.invoice.receivedCents, 145000)
  })

  it('two refunds on one charge each record once', async () => {
    const { book, deps } = fakeBook()
    await processStripeWebhook(
      await signed(
        refundEvent([
          { id: 're_1', amount: 20000, status: 'succeeded' },
          { id: 're_2', amount: 5000, status: 'succeeded' },
        ]),
      ),
      deps,
    )
    assert.equal(book.payments.length, 2)
    assert.equal(book.invoice.receivedCents, 140000)
  })

  it('a refund on a payment this book never took is ignored', async () => {
    const { book, deps } = fakeBook()
    const response = await processStripeWebhook(
      await signed(
        refundEvent(
          [{ id: 're_9', amount: 20000, status: 'succeeded' }],
          'pi_someone_else',
        ),
      ),
      deps,
    )
    assert.equal(response.status, 200)
    assert.equal(book.payments.length, 0)
  })

  it('a refund that has not succeeded yet is not recorded', async () => {
    const { book, deps } = fakeBook()
    await processStripeWebhook(
      await signed(
        refundEvent([{ id: 're_1', amount: 20000, status: 'pending' }]),
      ),
      deps,
    )
    assert.equal(book.payments.length, 0)
  })
})

describe('Stripe webhook: overpayment flag', () => {
  it('paying over the balance records in full and writes the flag', async () => {
    const { book, deps } = fakeBook()
    book.invoice.receivedCents = 100000
    const body = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_over',
          payment_status: 'paid',
          amount_total: 80000,
          currency: 'cad',
          livemode: false,
          payment_intent: 'pi_over',
          metadata: {
            bookingId: '10',
            invoiceSlug: 'inv-10',
            kind: 'balance',
            baseCents: '80000',
            hstCents: '0',
            feeCents: '0',
            couple: 'Mark & Mya',
          },
        },
      },
    }
    const response = await processStripeWebhook(await signed(body), deps)
    assert.equal(response.status, 200)
    // 100,000 already in + 80,000 = 180,000 against a 165,000 total.
    assert.equal(book.invoice.receivedCents, 180000)
    const finished = book.finished.get('cs_over')
    assert.equal(finished?.status, 'recorded')
    assert.match(finished?.detail ?? '', /over the balance/)
    assert.deepEqual(book.ownerMail, ['Card payment went over the balance'])
  })
})
