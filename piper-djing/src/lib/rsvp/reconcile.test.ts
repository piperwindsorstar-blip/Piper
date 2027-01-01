import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  orphanAlertLetter,
  orphanPurchases,
  sessionDay,
  weddingDay,
} from './reconcile.ts'
import type { StripeSessionLike } from './reconcile.ts'
import { checkOrphanPurchases } from './reconcile.server.ts'
import type { OrphanCheckDeps } from './reconcile.server.ts'

/** A paid $79 standalone RSVP session, as Stripe's list API returns it. */
function rsvpSession(overrides: Partial<StripeSessionLike> = {}): StripeSessionLike {
  return {
    id: 'cs_live_orphan1',
    payment_status: 'paid',
    amount_total: 7900,
    currency: 'cad',
    livemode: true,
    // 2026-07-01T00:00:00Z — still Jun 30 in Toronto.
    created: 1782864000,
    metadata: {
      purpose: 'rsvp',
      priceKind: 'standalone',
      baseCents: '7900',
      hstCents: '0',
      partnerOne: 'Ava',
      partnerTwo: 'Noah',
      email: 'ava@example.com',
      eventDate: '2027-06-19',
    },
    ...overrides,
  }
}

/** A paid Piper invoice session: not an RSVP purchase at all. */
function invoiceSession(): StripeSessionLike {
  return {
    id: 'cs_live_invoice1',
    payment_status: 'paid',
    amount_total: 50000,
    currency: 'cad',
    livemode: true,
    created: 1782864000,
    metadata: { bookingId: '12', baseCents: '50000', hstCents: '0', kind: 'deposit' },
  }
}

describe('orphan purchase rules', () => {
  it('flags a paid RSVP session the desk has never heard of', () => {
    const orphans = orphanPurchases([rsvpSession()], new Set())
    assert.equal(orphans.length, 1)
    const orphan = orphans[0]!
    assert.equal(orphan.sessionId, 'cs_live_orphan1')
    assert.equal(orphan.couple, 'Ava & Noah')
    assert.equal(orphan.email, 'ava@example.com')
    assert.equal(orphan.eventDate, '2027-06-19')
    assert.equal(orphan.amountCents, 7900)
    assert.equal(orphan.live, true)
    assert.equal(orphan.paidDay, '30 June 2026')
  })

  it('stays silent when the purchase is already recorded', () => {
    const recorded = new Set(['cs_live_orphan1'])
    assert.deepEqual(orphanPurchases([rsvpSession()], recorded), [])
  })

  it('ignores sessions that are not paid RSVP purchases', () => {
    const sessions = [
      invoiceSession(),
      rsvpSession({ id: 'cs_live_unpaid', payment_status: 'unpaid' }),
      // Purpose says RSVP but the metadata would not build a purchase.
      rsvpSession({
        id: 'cs_live_broken',
        metadata: { purpose: 'rsvp', baseCents: '0', hstCents: '0' },
      }),
      rsvpSession({ id: undefined }),
    ]
    assert.deepEqual(orphanPurchases(sessions, new Set()), [])
  })

  it('names the day in Toronto, not UTC', () => {
    assert.equal(sessionDay(1782864000), '30 June 2026')
    assert.equal(weddingDay('2027-06-19'), '19 June 2027')
    assert.equal(weddingDay('not a date'), 'not a date')
  })

  it('writes the owner letter in the webhook letters\u2019 style', () => {
    const letter = orphanAlertLetter(orphanPurchases([rsvpSession()], new Set())[0]!)
    assert.equal(letter.subject, 'RSVP purchase needs a look')
    assert.match(letter.text, /Ava & Noah \(ava@example\.com\) paid \$79\.00 on 30 June 2026/)
    assert.match(letter.text, /wedding on 19 June 2027/)
    assert.match(letter.text, /checkout session cs_live_orphan1/)
    assert.match(letter.text, /make them a site by hand/)
  })
})

function fakeDeps(
  sessions: StripeSessionLike[],
  recorded: string[] = [],
): {
  deps: OrphanCheckDeps
  letters: { subject: string; text: string }[]
  alerted: Set<string>
} {
  const letters: { subject: string; text: string }[] = []
  const alerted = new Set<string>()
  return {
    letters,
    alerted,
    deps: {
      sessions: async () => sessions,
      recordedIds: async () => new Set(recorded),
      alertedIds: async () => new Set(alerted),
      markAlerted: async (orphan) => {
        alerted.add(orphan.sessionId)
      },
      alert: async (letter) => {
        letters.push(letter)
      },
    },
  }
}

describe('the daily orphan check', () => {
  it('a paid session with a matching purchase row stays silent', async () => {
    const { deps, letters } = fakeDeps([rsvpSession()], ['cs_live_orphan1'])
    const result = await checkOrphanPurchases(deps)
    assert.deepEqual(result, { off: false, found: 0, alerted: 0, alreadyKnown: 0 })
    assert.equal(letters.length, 0)
  })

  it('a paid session with no purchase row gets exactly one alert', async () => {
    const { deps, letters, alerted } = fakeDeps([rsvpSession()])
    const result = await checkOrphanPurchases(deps)
    assert.deepEqual(result, { off: false, found: 1, alerted: 1, alreadyKnown: 0 })
    assert.equal(letters.length, 1)
    assert.equal(letters[0]!.subject, 'RSVP purchase needs a look')
    assert.deepEqual([...alerted], ['cs_live_orphan1'])
  })

  it('a repeat run does not email about the same orphan again', async () => {
    const { deps, letters } = fakeDeps([rsvpSession()])
    await checkOrphanPurchases(deps)
    const second = await checkOrphanPurchases(deps)
    assert.deepEqual(second, { off: false, found: 1, alerted: 0, alreadyKnown: 1 })
    assert.equal(letters.length, 1)
  })

  it('non-RSVP sessions never alert', async () => {
    const { deps, letters } = fakeDeps([invoiceSession()])
    const result = await checkOrphanPurchases(deps)
    assert.deepEqual(result, { off: false, found: 0, alerted: 0, alreadyKnown: 0 })
    assert.equal(letters.length, 0)
  })

  it('a failed send is not remembered, and the other orphans still go out', async () => {
    const { deps, letters, alerted } = fakeDeps([
      rsvpSession(),
      rsvpSession({ id: 'cs_live_orphan2' }),
    ])
    let calls = 0
    deps.alert = async (letter) => {
      calls += 1
      if (calls === 1) throw new Error('SMTP is having an afternoon')
      letters.push(letter)
    }
    const result = await checkOrphanPurchases(deps)
    assert.deepEqual(result, { off: false, found: 2, alerted: 1, alreadyKnown: 0 })
    assert.equal(letters.length, 1)
    assert.deepEqual([...alerted], ['cs_live_orphan2'])
  })
})
