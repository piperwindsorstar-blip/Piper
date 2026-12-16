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

  it('a content save after confirming lapses it and stamps the change', async () => {
    const booking = await makeBooking()
    await confirmCouplePlan(booking.slug)
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const saved = await saveCouplePlanning(
      booking.slug,
      { ...loaded.planning, genres: 'New picks' },
      { baseVersion: loaded.planning.planVersion },
    )
    assert.equal(saved.planConfirmedAt, '')
    assert.equal(saved.planConfirmStale, true)
    assert.notEqual(saved.planUpdatedAt, '')
    assert.equal(handshakeStateOf(saved).kind, 'stale')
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
})
