import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { incomeTotals } from '../fin/fin.ts'
import { readFinancials } from '../fin/fin.server.ts'
import { SEED_INCOME } from '../fin/seed.ts'
import { listRsvpEmails } from './mailer.server.ts'
import { blankWedding } from './model.ts'
import type { RsvpPurchase } from './purchase.ts'
import { fulfilRsvpPurchase } from './purchase.server.ts'
import { writeRsvp } from './store.server.ts'

/**
 * A paid RSVP purchase posts its own Financials income row, once. The
 * whole fulfil is driven through a SQLite-backed stub like the registry
 * and footer suites — the claim statement and the ledger writes must
 * behave in the dialect production actually runs.
 */
const db = new DatabaseSync(':memory:')

const stub = {
  query: async (sql: string, params: unknown[] = []) => {
    const statement = db.prepare(sql)
    if (/^\s*(select|with)/i.test(sql) || /\breturning\b/i.test(sql)) {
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

function torontoToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((piece) => piece.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

const markMya: RsvpPurchase = {
  partnerOne: 'Mark',
  partnerTwo: 'Mya',
  email: 'mark.mya@example.com',
  eventDate: '2028-11-15',
  bookingRef: '',
}

async function saleRows(name: string) {
  const fin = await readFinancials()
  return fin.income.filter((row) => row.name === name)
}

describe('RSVP sales in Financials, through the real fulfil (SQLite book)', () => {
  it('a paid standalone sale posts one piper income row with what was paid', async () => {
    const result = await fulfilRsvpPurchase({
      sessionId: 'cs_test_created',
      paymentId: 'pi_created',
      live: false,
      purchase: markMya,
      priceKind: 'standalone',
      baseCents: 7900,
      hstCents: 0,
    })
    assert.equal(result.outcome, 'created')
    const welcomes = (await listRsvpEmails(result.slug)).filter(
      (row) => row.kind === 'welcome',
    )
    assert.equal(welcomes.length, 1)
    assert.equal(welcomes[0]?.to, markMya.email)
    assert.equal(
      welcomes[0]?.subject,
      'Your RSVP page is live · Mark & Mya',
    )
    const rows = await saleRows('$79.00 — RSVP page · Mark & Mya')
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.cents, 7900)
    assert.equal(rows[0]?.category, 'piper')
    assert.equal(rows[0]?.date, torontoToday())
    const fin = await readFinancials()
    assert.equal(fin.income.length, SEED_INCOME.length + 1)
    assert.equal(
      incomeTotals(fin.income).total,
      incomeTotals(SEED_INCOME.map((row, id) => ({ ...row, id }))).total + 7900,
    )
  })

  it('fulfilling the same session again posts nothing more', async () => {
    const result = await fulfilRsvpPurchase({
      sessionId: 'cs_test_created',
      paymentId: 'pi_created',
      live: false,
      purchase: markMya,
      priceKind: 'standalone',
      baseCents: 7900,
      hstCents: 0,
    })
    assert.equal(result.outcome, 'attached')
    assert.equal((await saleRows('$79.00 — RSVP page · Mark & Mya')).length, 1)
    assert.equal((await readFinancials()).income.length, SEED_INCOME.length + 1)
  })

  it('a second paid session is a second payment: a second row, once', async () => {
    const input = {
      sessionId: 'cs_test_second',
      paymentId: 'pi_second',
      live: false,
      purchase: markMya,
      priceKind: 'standalone' as const,
      baseCents: 7900,
      hstCents: 0,
    }
    assert.equal((await fulfilRsvpPurchase(input)).outcome, 'attached')
    assert.equal((await saleRows('$79.00 — RSVP page · Mark & Mya')).length, 2)
    assert.equal((await fulfilRsvpPurchase(input)).outcome, 'attached')
    assert.equal((await saleRows('$79.00 — RSVP page · Mark & Mya')).length, 2)
  })

  it('a needs-check collision still posts: the money did arrive', async () => {
    await writeRsvp(
      blankWedding({
        slug: 'ava-and-noah',
        partnerOne: 'Ava',
        partnerTwo: 'Noah',
        email: 'someone@else.ca',
        eventDate: '2027-06-19',
        venue: '',
        priceCents: 7900,
        priceKind: 'standalone',
        inviteCode: 'TESTCODE',
      }),
    )
    const result = await fulfilRsvpPurchase({
      sessionId: 'cs_test_needscheck',
      paymentId: 'pi_needscheck',
      live: false,
      purchase: {
        partnerOne: 'Ava',
        partnerTwo: 'Noah',
        email: 'ava@example.com',
        eventDate: '2027-06-19',
        bookingRef: '',
      },
      priceKind: 'standalone',
      baseCents: 7900,
      hstCents: 0,
    })
    assert.equal(result.outcome, 'needs-check')
    const rows = await saleRows('$79.00 — RSVP page · Ava & Noah')
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.cents, 7900)
    assert.equal(rows[0]?.category, 'piper')
  })

  it("a Piper couple's free claim posts nothing", async () => {
    const before = (await readFinancials()).income.length
    const result = await fulfilRsvpPurchase({
      sessionId: 'free-piper.couple@example.com',
      paymentId: '',
      live: true,
      purchase: {
        partnerOne: 'Piper',
        partnerTwo: 'Couple',
        email: 'piper.couple@example.com',
        eventDate: '2027-09-01',
        bookingRef: '',
      },
      priceKind: 'piper',
      baseCents: 0,
      hstCents: 0,
    })
    assert.equal(result.outcome, 'created')
    assert.equal((await saleRows('Free with your Piper booking — RSVP page · Piper & Couple')).length, 0)
    assert.equal((await readFinancials()).income.length, before)
  })
})
