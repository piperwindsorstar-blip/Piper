import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { handshakeStateOf } from './planning.ts'
import {
  clearCouplePlanChangeFlag,
  confirmCouplePlan,
  coupleBySlug,
  createBooking,
  flagCouplePlanChange,
  listCouplePortals,
  lockCouplePlan,
  saveCouplePlanning,
  saveDeskPlanning,
  updateBooking,
} from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('the portal handshake, end to end in the store', { skip: liveBook }, () => {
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

  it('confirm records the handshake, and the Desk list reads it back', async () => {
    const booking = await makeBooking()
    const confirmed = await confirmCouplePlan(booking.slug)
    assert.notEqual(confirmed.planConfirmedAt, '')
    assert.deepEqual(handshakeStateOf(confirmed), {
      kind: 'confirmed',
      at: confirmed.planConfirmedAt,
    })
    const { portals } = await listCouplePortals()
    const mine = portals.find((portal) => portal.slug === booking.slug)
    assert.equal(mine?.handshake.kind, 'confirmed')
    // A marker write is not a content change: the freshness stamp
    // stays where it was (empty on a plan nobody has edited).
    assert.equal(confirmed.planUpdatedAt, '')
  })

  it('a save that moves a card fact lapses it and stamps the change', async () => {
    const booking = await makeBooking()
    await confirmCouplePlan(booking.slug)
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const saved = await saveCouplePlanning(
      booking.slug,
      { ...loaded.planning, ceremonyAddress: '99 Other Road' },
      { baseVersion: loaded.planning.planVersion },
    )
    assert.equal(saved.planConfirmedAt, '')
    assert.equal(saved.planConfirmStale, true)
    assert.notEqual(saved.planUpdatedAt, '')
    assert.equal(handshakeStateOf(saved).kind, 'stale')
  })

  it('an unrelated save keeps the confirmation and still stamps the change', async () => {
    const booking = await makeBooking()
    const confirmed = await confirmCouplePlan(booking.slug)
    const saved = await saveCouplePlanning(
      booking.slug,
      { ...confirmed, genres: 'New picks' },
      { baseVersion: confirmed.planVersion },
    )
    // The confirmation stands — genres is not a fact on the
    // handshake card — but the freshness stamp still moves: the
    // plan changed, the confirmed facts just didn't.
    assert.equal(saved.planConfirmedAt, confirmed.planConfirmedAt)
    assert.equal(saved.planConfirmStale, false)
    assert.notEqual(saved.planUpdatedAt, '')
    assert.equal(handshakeStateOf(saved).kind, 'confirmed')
  })

  it("a Desk save changing an unrelated field keeps the confirmation", async () => {
    const booking = await makeBooking()
    const confirmed = await confirmCouplePlan(booking.slug)
    const saved = await saveDeskPlanning(
      booking.slug,
      { ...confirmed, dedications: 'One for Grandma' },
      { baseVersion: confirmed.planVersion },
    )
    assert.equal(saved.planConfirmedAt, confirmed.planConfirmedAt)
    assert.equal(saved.planConfirmStale, false)
    assert.equal(handshakeStateOf(saved).kind, 'confirmed')
  })

  it('a save that changes nothing keeps the confirmation standing', async () => {
    const booking = await makeBooking()
    const confirmed = await confirmCouplePlan(booking.slug)
    const saved = await saveCouplePlanning(
      booking.slug,
      { ...confirmed },
      { baseVersion: confirmed.planVersion },
    )
    assert.equal(saved.planConfirmedAt, confirmed.planConfirmedAt)
    assert.equal(saved.planConfirmStale, false)
    assert.equal(saved.planUpdatedAt, '')
  })

  it('flag, Desk clear, and a later Looks right clearing the flag', async () => {
    const booking = await makeBooking()
    const flagged = await flagCouplePlanChange(booking.slug)
    assert.notEqual(flagged.planChangeFlaggedAt, '')
    assert.equal(handshakeStateOf(flagged).kind, 'flagged')
    const { portals } = await listCouplePortals()
    assert.equal(
      portals.find((portal) => portal.slug === booking.slug)?.handshake.kind,
      'flagged',
    )
    const cleared = await clearCouplePlanChangeFlag(booking.slug)
    assert.equal(cleared.planChangeFlaggedAt, '')
    assert.equal(handshakeStateOf(cleared).kind, 'open')
    await flagCouplePlanChange(booking.slug)
    const reconfirmed = await confirmCouplePlan(booking.slug)
    assert.equal(reconfirmed.planChangeFlaggedAt, '')
    assert.equal(handshakeStateOf(reconfirmed).kind, 'confirmed')
  })

  it('the handshake writes ride the version machinery', async () => {
    const booking = await makeBooking()
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const confirmed = await confirmCouplePlan(booking.slug)
    assert.equal(confirmed.planVersion, loaded.planning.planVersion + 1)
    const flagged = await flagCouplePlanChange(booking.slug)
    assert.equal(flagged.planVersion, confirmed.planVersion + 1)
  })

  it('confirm and flag still land on a locked plan', async () => {
    const booking = await makeBooking()
    await lockCouplePlan(booking.slug)
    const confirmed = await confirmCouplePlan(booking.slug)
    assert.equal(confirmed.planLocked, true)
    assert.notEqual(confirmed.planConfirmedAt, '')
    const flagged = await flagCouplePlanChange(booking.slug)
    assert.equal(flagged.planLocked, true)
    assert.notEqual(flagged.planChangeFlaggedAt, '')
  })

  // A booking edit is not a plan save: the date and the venue
  // live on the booking, and the card reads them from there. The
  // edits below are the Desk's own write (updateBooking, the one
  // road the Desk, the Bots API and the Desk REST all travel).
  const editInput = {
    partnerOne: 'Nora',
    partnerTwo: 'Ellis',
    email: 'nora@example.com',
    phone: '555-0100',
    eventDate: '2028-08-12',
    stagDate: null,
    packageId: 'full',
    withStag: false,
    uplights: 0,
    venueKm: [] as number[],
    venueName: 'The Hall',
    venueStreet: '12 Chapel Lane',
    venueTwoName: '',
    venueTwoStreet: '',
    sample: true,
    notes: '',
  }

  async function edit(
    booking: { id: number },
    overrides: Partial<typeof editInput>,
  ) {
    return updateBooking({ ...editInput, id: booking.id, ...overrides })
  }

  async function planOf(slug: string) {
    const loaded = await coupleBySlug(slug)
    assert.ok(loaded)
    return loaded.planning
  }

  it('a booking date change lapses a standing confirmation', async () => {
    const booking = await makeBooking()
    const confirmed = await confirmCouplePlan(booking.slug)
    await edit(booking, { eventDate: '2028-08-19' })
    const plan = await planOf(booking.slug)
    assert.equal(plan.planConfirmedAt, '')
    assert.equal(plan.planConfirmStale, true)
    assert.equal(handshakeStateOf(plan).kind, 'stale')
    // A lapse is a marker write: the freshness stamp stays where
    // the confirmation left it (nothing here ever edited content).
    assert.equal(plan.planUpdatedAt, confirmed.planUpdatedAt)
  })

  it('a booking venue rename lapses it when the venue feeds the card', async () => {
    const booking = await makeBooking()
    // Clear the plan's own address answers and stop them reading
    // "from your inquiry", so the places on the card fall back to
    // the venue name — the booking's own value.
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    await saveCouplePlanning(
      booking.slug,
      {
        ...loaded.planning,
        ceremonyAddress: '',
        receptionAddress: '',
        fromInquiry: loaded.planning.fromInquiry.filter(
          (id) => id !== 'ceremonyAddress' && id !== 'receptionAddress',
        ),
      },
      { baseVersion: loaded.planning.planVersion },
    )
    await confirmCouplePlan(booking.slug)
    await edit(booking, { venueName: 'The Manor' })
    const plan = await planOf(booking.slug)
    assert.equal(plan.planConfirmedAt, '')
    assert.equal(plan.planConfirmStale, true)
    assert.equal(handshakeStateOf(plan).kind, 'stale')
  })

  it('a booking venue street change lapses it while the places read from the booking', async () => {
    const booking = await makeBooking()
    await confirmCouplePlan(booking.slug)
    await edit(booking, { venueStreet: '99 Other Road' })
    const plan = await planOf(booking.slug)
    assert.equal(plan.planConfirmedAt, '')
    assert.equal(plan.planConfirmStale, true)
  })

  it('a booking venue rename leaves it standing when the plan carries its own places', async () => {
    const booking = await makeBooking()
    const confirmed = await confirmCouplePlan(booking.slug)
    // The plan's places still read from the booking's streets,
    // which this edit does not touch; the name alone never
    // reaches the card.
    await edit(booking, { venueName: 'The Manor' })
    const plan = await planOf(booking.slug)
    assert.equal(plan.planConfirmedAt, confirmed.planConfirmedAt)
    assert.equal(plan.planConfirmStale, false)
    assert.equal(handshakeStateOf(plan).kind, 'confirmed')
  })

  it('a booking edit touching neither date nor venue runs no check', async () => {
    const booking = await makeBooking()
    const confirmed = await confirmCouplePlan(booking.slug)
    await edit(booking, { notes: 'A new note', phone: '555-0199' })
    const plan = await planOf(booking.slug)
    assert.equal(plan.planConfirmedAt, confirmed.planConfirmedAt)
    assert.equal(plan.planConfirmStale, false)
    // No planning write happened at all: the version never moved.
    assert.equal(plan.planVersion, confirmed.planVersion)
  })

  it('a booking date change on an unconfirmed plan is a no-op', async () => {
    const booking = await makeBooking()
    const view = await edit(booking, { eventDate: '2028-08-19' })
    assert.equal(view.eventDate, '2028-08-19')
    const plan = await planOf(booking.slug)
    assert.equal(plan.planConfirmedAt, '')
    assert.equal(plan.planConfirmStale, false)
    assert.equal(handshakeStateOf(plan).kind, 'open')
  })

  it('hiding the ceremony moment lapses the confirmation, end to end', async () => {
    const booking = await makeBooking()
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const timed = await saveCouplePlanning(
      booking.slug,
      {
        ...loaded.planning,
        timeline: loaded.planning.timeline.map((row) =>
          row.presetKey === 'bride-processional'
            ? { ...row, time: '3:00 PM' }
            : row,
        ),
      },
      { baseVersion: loaded.planning.planVersion },
    )
    const confirmed = await confirmCouplePlan(booking.slug)
    const saved = await saveCouplePlanning(
      booking.slug,
      {
        ...timed,
        timeline: timed.timeline.map((row) =>
          row.presetKey === 'bride-processional'
            ? { ...row, hidden: true }
            : row,
        ),
      },
      { baseVersion: confirmed.planVersion },
    )
    assert.equal(saved.planConfirmedAt, '')
    assert.equal(saved.planConfirmStale, true)
    assert.equal(handshakeStateOf(saved).kind, 'stale')
  })
})
