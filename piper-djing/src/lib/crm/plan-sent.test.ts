import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  coupleBySlug,
  createBooking,
  markCouplePlanSent,
  saveCouplePlanning,
} from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('the plan sent marker, end to end in the store', { skip: liveBook }, () => {
  async function makeBooking() {
    return createBooking({
      partnerOne: 'Nora',
      partnerTwo: 'Ellis',
      email: 'nora@example.com',
      phone: '555-0100',
      eventDate: '2028-08-12',
      stagDate: null,
      packageId: 'full',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: 'The Hall',
      venueStreet: '12 Chapel Lane',
      venueTwoName: '',
      venueTwoStreet: '',
      sample: true,
      notes: '',
    })
  }

  it('a delivered send stamps the plan, and the stamp survives a couple save', async () => {
    const booking = await makeBooking()
    const before = await coupleBySlug(booking.slug)
    assert.ok(before)
    assert.equal(before.planning.planSentAt, '')

    const sent = await markCouplePlanSent(booking.slug)
    assert.notEqual(sent.planSentAt, '')
    assert.ok(Number.isFinite(Date.parse(sent.planSentAt)))
    // A marker write is not a content change.
    assert.equal(sent.planUpdatedAt, '')

    // The couple keeps editing after the send; their save can
    // neither clear the stamp nor move it.
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const saved = await saveCouplePlanning(
      booking.slug,
      { ...loaded.planning, planSentAt: '', ceremonyAddress: '99 Other Road' },
      { baseVersion: loaded.planning.planVersion },
    )
    assert.equal(saved.planSentAt, sent.planSentAt)
  })

  it('a second send moves the stamp to the newer send', async () => {
    const booking = await makeBooking()
    const first = await markCouplePlanSent(booking.slug)
    await new Promise((resolve) => setTimeout(resolve, 15))
    const second = await markCouplePlanSent(booking.slug)
    assert.ok(second.planSentAt > first.planSentAt)
    const page = await coupleBySlug(booking.slug)
    assert.equal(page?.planning.planSentAt, second.planSentAt)
  })

  it('the send handler only reaches the stamp after a send survives its refusals', () => {
    const source = readFileSync(
      new URL('../portal/portal.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = source.slice(
      source.indexOf('export const sendPortalPlan'),
      source.indexOf('export const sharePortalPlan'),
    )
    const stamp = handler.indexOf('markCouplePlanSent')
    assert.ok(stamp > 0, 'the handler stamps the send')
    // The finalized refusal and the undelivered return both stand
    // between the door and the stamp: a refused send writes nothing.
    assert.ok(handler.indexOf('This plan is finalized') < stamp)
    assert.ok(handler.indexOf('!mailed.delivered') < stamp)
    // And the letter learns it is an update from the standing stamp.
    assert.ok(handler.includes("updated: page.planning.planSentAt !== ''"))
  })
})
