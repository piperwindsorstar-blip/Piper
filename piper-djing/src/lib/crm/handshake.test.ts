import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { query } from '../db.server.ts'
import { handshakeFacts, handshakeStateOf } from './planning.ts'
import type { Planning } from './planning.ts'
import {
  HandshakeFactsChangedError,
  clearCouplePlanChangeFlag,
  confirmCouplePlan,
  coupleBySlug,
  createBooking,
  flagCouplePlanChange,
  handshakeRefusalNote,
  listCouplePortals,
  lockCouplePlan,
  saveCouplePlanning,
  saveDeskPlanning,
  updateBooking,
} from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

/** The booking the fixtures below all make, for state readings. */
const BOOKING = { eventDate: '2028-08-12', venueName: 'The Hall' }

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
    assert.deepEqual(handshakeStateOf(confirmed, BOOKING), {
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
    assert.equal(handshakeStateOf(saved, BOOKING).kind, 'stale')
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
    assert.equal(handshakeStateOf(saved, BOOKING).kind, 'confirmed')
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
    assert.equal(handshakeStateOf(saved, BOOKING).kind, 'confirmed')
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
    assert.equal(handshakeStateOf(flagged, BOOKING).kind, 'flagged')
    const { portals } = await listCouplePortals()
    assert.equal(
      portals.find((portal) => portal.slug === booking.slug)?.handshake.kind,
      'flagged',
    )
    const cleared = await clearCouplePlanChangeFlag(booking.slug)
    assert.equal(cleared.planChangeFlaggedAt, '')
    assert.equal(handshakeStateOf(cleared, BOOKING).kind, 'open')
    await flagCouplePlanChange(booking.slug)
    const reconfirmed = await confirmCouplePlan(booking.slug)
    assert.equal(reconfirmed.planChangeFlaggedAt, '')
    assert.equal(handshakeStateOf(reconfirmed, BOOKING).kind, 'confirmed')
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
    assert.equal(handshakeStateOf(plan, BOOKING).kind, 'stale')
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
    assert.equal(handshakeStateOf(plan, BOOKING).kind, 'stale')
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
    assert.equal(handshakeStateOf(plan, BOOKING).kind, 'confirmed')
  })

  it('a booking edit touching neither date nor venue writes nothing', async () => {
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
    assert.equal(handshakeStateOf(plan, BOOKING).kind, 'open')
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
    assert.equal(handshakeStateOf(saved, BOOKING).kind, 'stale')
  })

  // --- The bulletproofing: snapshot on confirm, read-time staleness ---

  /** The facts as a couple's card would show them for this booking. */
  async function shownFacts(slug: string) {
    const loaded = await coupleBySlug(slug)
    assert.ok(loaded)
    return {
      loaded,
      facts: handshakeFacts(
        loaded.planning,
        loaded.eventDate,
        loaded.venueName,
      ),
    }
  }

  function stateOf(loaded: {
    planning: Planning
    eventDate: string
    venueName: string
  }) {
    return handshakeStateOf(loaded.planning, {
      eventDate: loaded.eventDate,
      venueName: loaded.venueName,
    })
  }

  /**
   * A write no store path ever sees: the stored plan (or booking)
   * changed directly in the book, the way a bypassed or failed
   * write-time lapse would leave it. Only the read can catch it.
   */
  async function rewriteStoredPlan(
    slug: string,
    shape: (plan: Planning) => Planning,
  ) {
    const loaded = await coupleBySlug(slug)
    assert.ok(loaded)
    await query('UPDATE bookings SET planning = $1 WHERE slug = $2', [
      JSON.stringify(shape(loaded.planning)),
      slug,
    ])
  }

  it('a confirm carrying the shown facts records them as the snapshot', async () => {
    const booking = await makeBooking()
    const { facts } = await shownFacts(booking.slug)
    const confirmed = await confirmCouplePlan(booking.slug, facts)
    assert.notEqual(confirmed.planConfirmedAt, '')
    assert.deepEqual(confirmed.planConfirmedFacts, facts)
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    assert.deepEqual(loaded.planning.planConfirmedFacts, facts)
    assert.equal(stateOf(loaded).kind, 'confirmed')
  })

  it('a confirm carrying stale facts is refused and records nothing', async () => {
    const booking = await makeBooking()
    const { loaded, facts } = await shownFacts(booking.slug)
    // The day moves after the card was opened: a ceremony time
    // appears that the shown facts do not have.
    await saveCouplePlanning(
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
    const refusal = await confirmCouplePlan(booking.slug, facts).then(
      () => null,
      (error: unknown) => error,
    )
    assert.ok(refusal instanceof HandshakeFactsChangedError)
    // The refusal carries the refreshed facts — the ceremony time
    // the tap never saw — and the stored plan, untouched.
    assert.notEqual(refusal.facts.ceremonyTime, '')
    assert.equal(refusal.planning.planConfirmedAt, '')
    const after = await planOf(booking.slug)
    assert.equal(after.planConfirmedAt, '')
    assert.equal(after.planConfirmedFacts, null)
    assert.equal(after.planConfirmStale, false)
  })

  it('a repeat refusal on identical shown facts is counted, and a landed confirm clears it', async () => {
    const booking = await makeBooking()
    const { loaded, facts } = await shownFacts(booking.slug)
    // The day moves after the card was opened, so the shown set
    // is stale and every tap carrying it is refused.
    await saveCouplePlanning(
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
    const refuse = (shown: typeof facts) =>
      confirmCouplePlan(booking.slug, shown).then(
        () => null,
        (error: unknown) => error,
      )
    const first = await refuse(facts)
    assert.ok(first instanceof HandshakeFactsChangedError)
    // The refusal hands the booking back with it, so the portal's
    // header can re-read the date and venue the card refreshed to.
    assert.deepEqual(first.booking, {
      eventDate: '2028-08-12',
      venueName: 'The Hall',
    })
    // One refusal is a race; the note just starts the count.
    assert.equal((await handshakeRefusalNote(booking.slug))?.refusals, 1)
    // The SAME shown set refused again: the deterministic
    // mismatch pattern, counted as such.
    const second = await refuse(facts)
    assert.ok(second instanceof HandshakeFactsChangedError)
    assert.equal((await handshakeRefusalNote(booking.slug))?.refusals, 2)
    // A refusal on a different stale set is a new race, not the
    // same bug: the count restarts.
    const other = await refuse({ ...facts, ceremonyTime: '5:00 pm' })
    assert.ok(other instanceof HandshakeFactsChangedError)
    assert.equal((await handshakeRefusalNote(booking.slug))?.refusals, 1)
    // A landed confirmation clears the note entirely.
    const { facts: current } = await shownFacts(booking.slug)
    await confirmCouplePlan(booking.slug, current)
    assert.equal(await handshakeRefusalNote(booking.slug), null)
  })

  it('the read path catches a plan change that bypassed every lapse', async () => {
    const booking = await makeBooking()
    const { facts } = await shownFacts(booking.slug)
    await confirmCouplePlan(booking.slug, facts)
    await rewriteStoredPlan(booking.slug, (plan) => ({
      ...plan,
      timeline: plan.timeline.map((row) =>
        row.presetKey === 'bride-processional'
          ? { ...row, time: '4:00 PM' }
          : row,
      ),
    }))
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    // The stored markers still claim a live confirmation — no
    // write-time lapse ever ran. The read alone reads stale, on
    // the couple's surface and in the Desk list alike.
    assert.notEqual(loaded.planning.planConfirmedAt, '')
    assert.equal(loaded.planning.planConfirmStale, false)
    assert.equal(stateOf(loaded).kind, 'stale')
    const { portals } = await listCouplePortals()
    assert.equal(
      portals.find((portal) => portal.slug === booking.slug)?.handshake.kind,
      'stale',
    )
  })

  it('the read path catches a booking change that bypassed the Desk hook', async () => {
    const booking = await makeBooking()
    const { facts } = await shownFacts(booking.slug)
    await confirmCouplePlan(booking.slug, facts)
    await query('UPDATE bookings SET event_date = $1 WHERE slug = $2', [
      '2028-08-19',
      booking.slug,
    ])
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    assert.notEqual(loaded.planning.planConfirmedAt, '')
    assert.equal(stateOf(loaded).kind, 'stale')
    const { portals } = await listCouplePortals()
    assert.equal(
      portals.find((portal) => portal.slug === booking.slug)?.handshake.kind,
      'stale',
    )
  })

  it('a legacy confirmation without a snapshot follows its stored flag', async () => {
    const booking = await makeBooking()
    const { facts } = await shownFacts(booking.slug)
    await confirmCouplePlan(booking.slug, facts)
    // Strip the snapshot and move a fact, the shape of a
    // confirmation recorded before snapshots existed.
    await rewriteStoredPlan(booking.slug, (plan) => ({
      ...plan,
      planConfirmedFacts: null,
      timeline: plan.timeline.map((row) =>
        row.presetKey === 'bride-processional'
          ? { ...row, time: '4:00 PM' }
          : row,
      ),
    }))
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    assert.equal(loaded.planning.planConfirmedFacts, null)
    assert.equal(stateOf(loaded).kind, 'confirmed')
    const { portals } = await listCouplePortals()
    assert.equal(
      portals.find((portal) => portal.slug === booking.slug)?.handshake.kind,
      'confirmed',
    )
  })

  it('the snapshot survives saves, and a save cannot forge it', async () => {
    const booking = await makeBooking()
    const { facts } = await shownFacts(booking.slug)
    const confirmed = await confirmCouplePlan(booking.slug, facts)
    const forged = { ...facts, ceremonyPlace: 'Forged Hall' }
    const saved = await saveCouplePlanning(
      booking.slug,
      { ...confirmed, genres: 'New picks', planConfirmedFacts: forged },
      { baseVersion: confirmed.planVersion },
    )
    assert.deepEqual(saved.planConfirmedFacts, facts)
    assert.equal(saved.planConfirmedAt, confirmed.planConfirmedAt)
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    assert.equal(stateOf(loaded).kind, 'confirmed')
  })

  it('re-confirming after a lapse replaces the snapshot', async () => {
    const booking = await makeBooking()
    const first = await shownFacts(booking.slug)
    await confirmCouplePlan(booking.slug, first.facts)
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const lapsed = await saveCouplePlanning(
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
    assert.equal(lapsed.planConfirmStale, true)
    assert.equal(lapsed.planConfirmedFacts, null)
    const second = await shownFacts(booking.slug)
    assert.notDeepEqual(second.facts, first.facts)
    const reconfirmed = await confirmCouplePlan(booking.slug, second.facts)
    assert.deepEqual(reconfirmed.planConfirmedFacts, second.facts)
    const after = await coupleBySlug(booking.slug)
    assert.ok(after)
    assert.equal(stateOf(after).kind, 'confirmed')
  })

  it('an unrelated booking edit runs the check and leaves a snapshotted confirmation standing', async () => {
    const booking = await makeBooking()
    const { facts } = await shownFacts(booking.slug)
    const confirmed = await confirmCouplePlan(booking.slug, facts)
    await edit(booking, { notes: 'A new note', phone: '555-0199' })
    const plan = await planOf(booking.slug)
    // The comparison ran (every booking update runs it now) and
    // found nothing moved: no write, snapshot intact.
    assert.equal(plan.planVersion, confirmed.planVersion)
    assert.deepEqual(plan.planConfirmedFacts, facts)
    assert.equal(plan.planConfirmedAt, confirmed.planConfirmedAt)
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    assert.equal(stateOf(loaded).kind, 'confirmed')
  })
})
