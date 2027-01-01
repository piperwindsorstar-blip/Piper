import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  addCoupleChangeRequest,
  coupleBySlug,
  createBooking,
  saveCouplePlanning,
  savePortalDeskFields,
} from './store.server.ts'
import {
  blankPlanning,
  mergeCoupleSave,
  openChangeRequests,
  planContentChanged,
  planningFromUnknown,
} from './planning.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

const seed = {
  coupleNames: 'Nora & Ellis',
  email: 'nora@example.com',
  phone: '555-0100',
  weddingDate: '2028-08-12',
  venueName: 'The Hall',
}

describe('stored change requests (Pass 4)', { skip: liveBook }, () => {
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

  it('a request is stored open on the booking, and a second one joins it', async () => {
    const booking = await makeBooking()
    const first = await addCoupleChangeRequest(
      booking.slug,
      'Move the first dance earlier.',
    )
    assert.equal(first.planChangeRequests.length, 1)
    assert.equal(first.planChangeRequests[0].note, 'Move the first dance earlier.')
    assert.equal(first.planChangeRequests[0].done, false)
    assert.ok(Number.isFinite(Date.parse(first.planChangeRequests[0].at)))
    // A request is bookkeeping, not a plan edit.
    assert.equal(first.planUpdatedAt, '')

    const second = await addCoupleChangeRequest(
      booking.slug,
      'Add a second shooter song.',
    )
    assert.equal(second.planChangeRequests.length, 2)
    assert.equal(openChangeRequests(second).length, 2)

    const page = await coupleBySlug(booking.slug)
    assert.equal(page?.planning.planChangeRequests.length, 2)
  })

  it("a couple save can neither create nor clear requests", async () => {
    const booking = await makeBooking()
    await addCoupleChangeRequest(booking.slug, 'Kept request.')
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const saved = await saveCouplePlanning(
      booking.slug,
      {
        ...loaded.planning,
        planChangeRequests: [
          { note: 'Forged request.', at: '2028-01-01T00:00:00.000Z', done: true },
        ],
        ceremonyAddress: '99 Other Road',
      },
      { baseVersion: loaded.planning.planVersion },
    )
    assert.equal(saved.planChangeRequests.length, 1)
    assert.equal(saved.planChangeRequests[0].note, 'Kept request.')
    assert.equal(saved.planChangeRequests[0].done, false)
  })

  it('Done closes only the named request; reopening closes none', async () => {
    const booking = await makeBooking()
    const first = await addCoupleChangeRequest(booking.slug, 'First request.')
    await new Promise((resolve) => setTimeout(resolve, 15))
    const second = await addCoupleChangeRequest(booking.slug, 'Second request.')
    const firstAt = first.planChangeRequests[0].at
    assert.notEqual(second.planChangeRequests[1].at, firstAt)

    const closed = await savePortalDeskFields(booking.slug, {
      unlock: false,
      closeChangeRequestAt: firstAt,
    })
    assert.equal(closed.planChangeRequests[0].done, true)
    assert.equal(closed.planChangeRequests[1].done, false)
    assert.equal(openChangeRequests(closed).length, 1)

    const reopened = await savePortalDeskFields(booking.slug, {
      unlock: false,
      reopen: true,
    })
    assert.equal(reopened.planReopened, true)
    assert.equal(openChangeRequests(reopened).length, 1)
    assert.equal(reopened.planChangeRequests[1].done, false)
  })

  it('the stored list reads tolerantly and never counts as content', () => {
    const parsed = planningFromUnknown(
      {
        ...blankPlanning(seed),
        planChangeRequests: [
          { note: 'Real one.', at: '2028-08-01T12:00:00.000Z', done: false },
          { note: '', at: '2028-08-01T12:00:00.000Z', done: false },
          { at: '2028-08-01T12:00:00.000Z' },
          'junk',
          null,
        ],
      },
      seed,
    )
    assert.equal(parsed.planChangeRequests.length, 1)
    assert.equal(parsed.planChangeRequests[0].note, 'Real one.')

    const blank = blankPlanning(seed)
    assert.equal(
      planContentChanged(blank, {
        ...blank,
        planChangeRequests: [
          { note: 'New.', at: '2028-08-01T12:00:00.000Z', done: false },
        ],
      }),
      false,
    )
    // mergeCoupleSave keeps the stored list against any incoming one.
    const stored = {
      ...blank,
      planChangeRequests: [
        { note: 'Stored.', at: '2028-08-01T12:00:00.000Z', done: false },
      ],
    }
    const merged = mergeCoupleSave(stored, blank, {
      eventDate: seed.weddingDate,
      venueName: seed.venueName,
    })
    assert.equal(merged.planChangeRequests.length, 1)
    assert.equal(merged.planChangeRequests[0].note, 'Stored.')
  })

  it('the request handler stores before it emails, and never gates on delivery', () => {
    const source = readFileSync(
      new URL('../portal/portal.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = source.slice(
      source.indexOf('export const requestPortalChange'),
      source.indexOf('export const searchSongs'),
    )
    const store = handler.indexOf('addCoupleChangeRequest')
    assert.ok(store > 0, 'the handler stores the request')
    assert.ok(
      store < handler.indexOf('emailOwner'),
      'the store write lands before the alert email',
    )
    assert.ok(
      !handler.includes('mailed.delivered'),
      'an undelivered email no longer fails the request',
    )
    assert.ok(
      handler.includes('Tell Piper what should change first.'),
      'an empty note is refused server-side',
    )
  })
})
