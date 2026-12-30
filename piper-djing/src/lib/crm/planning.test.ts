import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { query } from '../db.server.ts'
import {
  coupleBySlug,
  couplePortalForDesk,
  createBooking,
  listCouplePortals,
  listPlanProgress,
  lockCouplePlan,
  saveCouplePlanning,
  savePortalDeskFields,
  updateBooking,
} from './store.server.ts'
import {
  TIMELINE,
  blankPlanning,
  djArrivalTime,
  essentialsPlanApplies,
  isPlanLocked,
  isPlanLockedAt,
  mergeCoupleSave,
  planFinishBy,
  planLockState,
  planningFromUnknown,
} from './planning.ts'
import { torontoToday } from '../piper/rules.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('planning form', { skip: liveBook }, () => {
  it('gives each couple a blank copy and fills the venue street from the booking', async () => {
    const booking = await createBooking({
      partnerOne: 'Nora',
      partnerTwo: 'Ellis',
      email: 'nora@example.com',
      phone: '555-0100',
      eventDate: '2028-08-12',
      stagDate: null,
      packageId: 'reception',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: 'The Hall',
      venueStreet: '12 Chapel Lane',
      venueTwoName: '',
      venueTwoStreet: '',
      sample: true,
      notes: '39 Butcher Crescent stays off the page.',
    })
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    assert.equal(page.planningSaved, false)
    assert.equal(page.planning.coupleNames, 'Nora and Ellis')
    assert.equal(page.planning.email, 'nora@example.com')
    assert.equal(page.planning.venueName, 'The Hall')
    assert.equal(page.planning.ceremonyAddress, '12 Chapel Lane')
    assert.equal(page.planning.receptionAddress, '12 Chapel Lane')
    assert.ok(page.planning.fromInquiry.includes('ceremonyAddress'))
    assert.equal(page.planning.timeline.length, TIMELINE.length + 2)
    assert.equal(page.planning.timeline[0]?.activity, 'Guest arrival & seating')
    assert.equal(page.planning.timeline[4]?.activity, 'Recessional')
    assert.equal(page.planning.timeline.find((row) => row.presetKey === 'first-dance')?.activity, 'First dance')
    const printed = JSON.stringify(page.planning)
    assert.match(printed, /Chapel/)
    assert.doesNotMatch(printed, /Butcher/)

    const saved = await saveCouplePlanning(booking.slug, {
      ...page.planning,
      mustPlay: 'At Last',
      tableForDj: 'Yes',
      ceremonyAddress: '12 Chapel Lane',
      timeline: page.planning.timeline.map((row) =>
        row.presetKey === 'first-dance'
          ? { ...row, song: 'At Last', artist: 'Etta James' }
          : row,
      ),
    })
    assert.equal(saved.mustPlay, 'At Last')
    assert.equal(saved.tableForDj, 'Yes')
    assert.equal(saved.timeline.find((row) => row.presetKey === 'first-dance')?.song, 'At Last')
    assert.equal(saved.timeline.find((row) => row.presetKey === 'first-dance')?.activity, 'First dance')
    assert.equal(saved.planLocked, false)

    const again = await coupleBySlug(booking.slug)
    assert.ok(again)
    assert.equal(again.planningSaved, true)
    assert.equal(again.planning.mustPlay, 'At Last')
    assert.equal(again.planning.tableForDj, 'Yes')
    await assert.rejects(
      () => saveCouplePlanning('missing-page', { mustPlay: 'Nope' }),
      /not found/,
    )
  })

  it('locks a sent plan; the desk can unlock it', async () => {
    const booking = await createBooking({
      partnerOne: 'Nora',
      partnerTwo: 'Ellis',
      email: 'nora-lock@example.com',
      phone: '555-0101',
      eventDate: '2028-09-12',
      stagDate: null,
      packageId: 'reception',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: 'The Hall',
      venueStreet: '',
      venueTwoName: '',
      venueTwoStreet: '',
      sample: true,
      notes: '',
    })
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    const locked = await lockCouplePlan(booking.slug)
    assert.equal(locked.planLocked, true)
    await assert.rejects(
      () =>
        saveCouplePlanning(booking.slug, {
          ...page.planning,
          mustPlay: 'Nope',
        }),
      /locked/,
    )
    const opened = await savePortalDeskFields(booking.slug, {
      unlock: true,
    })
    assert.equal(opened.planLocked, false)
    const relocked = await lockCouplePlan(booking.slug)
    assert.equal(relocked.planLocked, true)
    await assert.rejects(
      () => saveCouplePlanning(booking.slug, relocked),
      /locked/,
    )
  })
})

describe('planning values', () => {
  const seed = {
    coupleNames: 'Ada and Lin',
    email: 'ada@example.com',
    phone: '555',
    weddingDate: '14 June 2028',
    venueName: 'The Hall',
  }

  it('keeps DJ fields on the couple save and moves a pasted link out of notes', () => {
    const existing = blankPlanning(seed)
    const incoming = {
      ...existing,
      planLocked: true,
      dueDate: '2020-01-01',
      djName: 'Someone else',
      arrivalTime: '9:00',
      mustPlay: 'Stay',
    }
    const merged = mergeCoupleSave(existing, incoming, {
      eventDate: seed.weddingDate,
      venueName: seed.venueName,
    })
    assert.equal(merged.planLocked, false)
    assert.equal(merged.dueDate, '')
    assert.equal(merged.djName, '')
    assert.equal(merged.arrivalTime, '')
    assert.equal(merged.mustPlay, 'Stay')
    assert.equal(
      isPlanLocked({ ...existing, planLocked: true }),
      true,
    )
    assert.equal(
      isPlanLocked({ ...existing, planLocked: false }),
      false,
    )
    const parsed = planningFromUnknown(
      {
        timeline: [
          { notes: 'https://open.spotify.com/track/abc', song: 'At Last' },
        ],
      },
      seed,
    )
    assert.equal(parsed.timeline[0]?.link, 'https://open.spotify.com/track/abc')
    assert.equal(parsed.timeline[0]?.notes, '')
    assert.equal(parsed.timeline[0]?.song, 'At Last')
    assert.equal(parsed.timeline[0]?.activity, 'Guest arrival & seating')
    assert.equal(parsed.timeline.length, TIMELINE.length + 2)
  })

  it('finish-by is 5 days before, and arrival is 3 hours before the ceremony', () => {
    assert.equal(planFinishBy('2027-03-12'), '2027-03-07')
    assert.equal(planFinishBy(''), '')
    const planning = blankPlanning(seed)
    assert.equal(djArrivalTime(planning), '')
    const timed = {
      ...planning,
      timeline: planning.timeline.map((row) =>
        row.presetKey === 'guest-arrival'
          ? { ...row, time: '4:00 PM' }
          : row.presetKey === 'bride-processional'
            ? { ...row, time: '4:30 PM' }
            : row,
      ),
    }
    assert.equal(djArrivalTime(timed), '1:00 PM')
    const hidden = {
      ...timed,
      timeline: timed.timeline.map((row) =>
        row.presetKey === 'guest-arrival'
          ? { ...row, hidden: true }
          : row.presetKey === 'recessional'
            ? { ...row, time: '17:00' }
            : row,
      ),
    }
    assert.equal(djArrivalTime(hidden), '1:30 PM')
  })
})

describe('plan finalizes by date', { skip: liveBook }, () => {
  const shift = (date: string, days: number) => {
    const day = new Date(`${date}T00:00:00Z`)
    day.setUTCDate(day.getUTCDate() + days)
    return day.toISOString().slice(0, 10)
  }
  const inputFor = (eventDate: string) => ({
    partnerOne: 'Pia',
    partnerTwo: 'Noor',
    email: 'pia@example.com',
    phone: '555-0100',
    eventDate,
    stagDate: null,
    packageId: 'reception',
    withStag: false,
    uplights: 0,
    venueKm: [] as number[],
    venueName: 'The Hall',
    venueStreet: '',
    venueTwoName: '',
    venueTwoStreet: '',
    sample: true,
    notes: '',
  })

  it('derives the lock from the flag or the finish-by date, never from a send or a confirmation', () => {
    const today = torontoToday()
    const open = blankPlanning({
      coupleNames: 'Pia and Noor',
      email: 'pia@example.com',
      phone: '555',
      weddingDate: '14 June 2028',
      venueName: 'The Hall',
    })
    // 10 days out, finish-by is 5 days away: open. 6 days out,
    // finish-by is tomorrow: still open.
    assert.equal(isPlanLockedAt(open, shift(today, 10), today), false)
    assert.equal(isPlanLockedAt(open, shift(today, 6), today), false)
    // 5 days out, today IS the finish-by date: finalized. 4 days
    // out, finish-by has passed: finalized.
    assert.equal(isPlanLockedAt(open, shift(today, 5), today), true)
    assert.equal(isPlanLockedAt(open, shift(today, 4), today), true)
    // The same plan read against a later wedding date is open again:
    // a date move reopens a date-locked plan on its own.
    assert.equal(isPlanLockedAt(open, shift(today, 30), today), false)
    // A confirmation is not a lock: a confirmed plan stays editable
    // until its finish-by date.
    const confirmed = {
      ...open,
      planConfirmedAt: new Date().toISOString(),
    }
    assert.equal(isPlanLockedAt(confirmed, shift(today, 10), today), false)
    assert.equal(isPlanLockedAt(confirmed, shift(today, 5), today), true)
    // The stored flag locks at any distance, and stays locked.
    const flagged = { ...open, planLocked: true }
    assert.equal(isPlanLockedAt(flagged, shift(today, 60), today), true)
    assert.equal(isPlanLocked(flagged), true)
    // No readable wedding date, no date lock.
    assert.equal(isPlanLockedAt(open, '', today), false)
  })

  it('gives a booking made inside the final five days the essentials plan, not a finalized empty one', () => {
    const today = torontoToday()
    const open = blankPlanning({
      coupleNames: 'Pia and Noor',
      email: 'pia@example.com',
      phone: '555',
      weddingDate: '14 June 2028',
      venueName: 'The Hall',
    })
    const eventDate = shift(today, 4) // finish-by was yesterday
    // Booked today, inside the window: essentials apply.
    assert.equal(essentialsPlanApplies(open, eventDate, today, today), true)
    assert.equal(planLockState(open, eventDate, today, today), 'essentials')
    // Booked before the window (finish-by is eventDate - 5): no.
    assert.equal(
      essentialsPlanApplies(open, eventDate, shift(today, -10), today),
      false,
    )
    assert.equal(
      planLockState(open, eventDate, today, shift(today, -10)),
      'finalized-date',
    )
    // No booked_on on file: no.
    assert.equal(essentialsPlanApplies(open, eventDate, null, today), false)
    // Confirmed, manually locked or reopened plans are out of the
    // exemption — each already has its own state.
    const confirmed = { ...open, planConfirmedAt: new Date().toISOString() }
    assert.equal(essentialsPlanApplies(confirmed, eventDate, today, today), false)
    assert.equal(
      essentialsPlanApplies({ ...open, planLocked: true }, eventDate, today, today),
      false,
    )
    assert.equal(
      planLockState({ ...open, planLocked: true }, eventDate, today, today),
      'finalized-manual',
    )
    assert.equal(
      essentialsPlanApplies({ ...open, planReopened: true }, eventDate, today, today),
      false,
    )
    // A wedding still outside its window never reads as essentials.
    assert.equal(
      essentialsPlanApplies(open, shift(today, 30), today, today),
      false,
    )
  })

  it('refuses couple saves once the finish-by date arrives, and allows them again when the wedding moves later', async () => {
    const today = torontoToday()
    const input = inputFor(shift(today, 4))
    const booking = await createBooking(input)
    // This couple booked ten days ago, before the window: backdate
    // booked_on so the plan is the calendar's, not the essentials
    // exemption's. (A booking made inside the window gets the
    // essentials plan instead — covered by its own test below.)
    await query('UPDATE bookings SET booked_on = $1 WHERE id = $2', [
      shift(today, -10),
      booking.id,
    ])
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    // Never sent, never flagged — the calendar alone locks it.
    assert.equal(page.planning.planLocked, false)
    await assert.rejects(
      () =>
        saveCouplePlanning(booking.slug, {
          ...page.planning,
          mustPlay: 'Nope',
        }),
      /locked/,
    )
    // The wedding moves later: the plan reopens with no flag to clear.
    await updateBooking({ ...input, id: booking.id, eventDate: shift(today, 30) })
    const reopened = await coupleBySlug(booking.slug)
    assert.ok(reopened)
    const saved = await saveCouplePlanning(booking.slug, {
      ...reopened.planning,
      mustPlay: 'Yes',
    })
    assert.equal(saved.mustPlay, 'Yes')
  })

  it('lets a couple booked inside the final five days save their essentials', async () => {
    const today = torontoToday()
    const input = inputFor(shift(today, 4))
    // createBooking stamps booked_on with the day the booking lands —
    // today, inside this wedding's final window.
    const booking = await createBooking(input)
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    assert.equal(page.bookedOn, today)
    const saved = await saveCouplePlanning(booking.slug, {
      ...page.planning,
      mustPlay: 'Yes',
    })
    assert.equal(saved.mustPlay, 'Yes')
  })

  it('keeps couple saves open before the finish-by date', async () => {
    const today = torontoToday()
    const booking = await createBooking(inputFor(shift(today, 6)))
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    const saved = await saveCouplePlanning(booking.slug, {
      ...page.planning,
      mustPlay: 'Yes',
    })
    assert.equal(saved.mustPlay, 'Yes')
  })
})

describe('plan reopen override', { skip: liveBook }, () => {
  const shift = (date: string, days: number) => {
    const day = new Date(`${date}T00:00:00Z`)
    day.setUTCDate(day.getUTCDate() + days)
    return day.toISOString().slice(0, 10)
  }
  const inputFor = (eventDate: string) => ({
    partnerOne: 'Pia',
    partnerTwo: 'Noor',
    email: 'pia@example.com',
    phone: '555-0100',
    eventDate,
    stagDate: null,
    packageId: 'reception',
    withStag: false,
    uplights: 0,
    venueKm: [] as number[],
    venueName: 'The Hall',
    venueStreet: '',
    venueTwoName: '',
    venueTwoStreet: '',
    sample: true,
    notes: '',
  })
  const seed = {
    coupleNames: 'Pia and Noor',
    email: 'pia@example.com',
    phone: '555',
    weddingDate: '14 June 2028',
    venueName: 'The Hall',
  }

  it('reads the reopen override over the flag and the calendar alike', () => {
    const today = torontoToday()
    const open = blankPlanning(seed)
    const reopened = { ...open, planReopened: true }
    // Past the finish-by date, the override alone keeps it editable.
    assert.equal(isPlanLockedAt(reopened, shift(today, 4), today), false)
    assert.equal(planLockState(reopened, shift(today, 4), today), 'reopened')
    // And over a manually finalized plan, at any distance.
    const reopenedFlag = { ...open, planLocked: true, planReopened: true }
    assert.equal(isPlanLockedAt(reopenedFlag, shift(today, 60), today), false)
    assert.equal(planLockState(reopenedFlag, shift(today, 60), today), 'reopened')
    // An override with nothing to override reads as plain open.
    assert.equal(isPlanLockedAt(reopened, shift(today, 30), today), false)
    assert.equal(planLockState(reopened, shift(today, 30), today), 'open')
    // The four states by name.
    assert.equal(planLockState(open, shift(today, 30), today), 'open')
    assert.equal(planLockState(open, shift(today, 4), today), 'finalized-date')
    assert.equal(
      planLockState({ ...open, planLocked: true }, shift(today, 30), today),
      'finalized-manual',
    )
  })

  it("keeps the override out of the couple's hands", () => {
    const booking = { eventDate: seed.weddingDate, venueName: seed.venueName }
    const standing = { ...blankPlanning(seed), planReopened: true }
    const cleared = mergeCoupleSave(
      standing,
      { ...blankPlanning(seed), planReopened: false },
      booking,
    )
    assert.equal(cleared.planReopened, true)
    const claimed = mergeCoupleSave(
      blankPlanning(seed),
      { ...blankPlanning(seed), planReopened: true },
      booking,
    )
    assert.equal(claimed.planReopened, false)
    // And it round-trips through the tolerant parser.
    assert.equal(planningFromUnknown({ planReopened: true }, seed).planReopened, true)
    assert.equal(planningFromUnknown({}, seed).planReopened, false)
  })

  it("keeps the sent marker out of the couple's hands", () => {
    const booking = { eventDate: seed.weddingDate, venueName: seed.venueName }
    const stamp = '2028-06-01T12:00:00.000Z'
    const standing = { ...blankPlanning(seed), planSentAt: stamp }
    // A save cannot clear a delivered send's stamp…
    const cleared = mergeCoupleSave(
      standing,
      { ...blankPlanning(seed), planSentAt: '' },
      booking,
    )
    assert.equal(cleared.planSentAt, stamp)
    // …and cannot forge one either.
    const claimed = mergeCoupleSave(
      blankPlanning(seed),
      { ...blankPlanning(seed), planSentAt: stamp },
      booking,
    )
    assert.equal(claimed.planSentAt, '')
    // The parser keeps a real timestamp and drops anything else.
    assert.equal(planningFromUnknown({ planSentAt: stamp }, seed).planSentAt, stamp)
    assert.equal(planningFromUnknown({ planSentAt: 'whenever' }, seed).planSentAt, '')
    assert.equal(planningFromUnknown({}, seed).planSentAt, '')
  })

  it('reopens a date-finalized plan from the Desk so a couple save lands, and finalize takes the override back', async () => {
    const today = torontoToday()
    const booking = await createBooking(inputFor(shift(today, 4)))
    // Booked ten days ago, before the window (see the save-refusal
    // test above): this plan is the calendar's, not the essentials
    // exemption's.
    await query('UPDATE bookings SET booked_on = $1 WHERE id = $2', [
      shift(today, -10),
      booking.id,
    ])
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    // Every Desk reading agrees with the portal's: finalized by date,
    // with no flag ever set.
    assert.equal(page.planning.planLocked, false)
    const desk = await couplePortalForDesk(booking.slug)
    assert.equal(desk?.locked, true)
    const { portals } = await listCouplePortals()
    assert.equal(
      portals.find((portal) => portal.slug === booking.slug)?.locked,
      true,
    )
    const progress = await listPlanProgress()
    assert.equal(
      progress.find((row) => row.slug === booking.slug)?.locked,
      true,
    )
    await assert.rejects(
      () =>
        saveCouplePlanning(booking.slug, {
          ...page.planning,
          mustPlay: 'Nope',
        }),
      /locked/,
    )
    // Reopen from the Desk: the flag stays unset; the override does it.
    const reopened = await savePortalDeskFields(booking.slug, {
      unlock: false,
      reopen: true,
    })
    assert.equal(reopened.planReopened, true)
    assert.equal(reopened.planLocked, false)
    const saved = await saveCouplePlanning(booking.slug, {
      ...page.planning,
      mustPlay: 'Yes',
    })
    assert.equal(saved.mustPlay, 'Yes')
    const after = await couplePortalForDesk(booking.slug)
    assert.equal(after?.locked, false)
    // Finalize now takes the override back, and the plan locks again.
    const finalized = await savePortalDeskFields(booking.slug, {
      unlock: false,
      finalize: true,
    })
    assert.equal(finalized.planLocked, true)
    assert.equal(finalized.planReopened, false)
    await assert.rejects(
      () =>
        saveCouplePlanning(booking.slug, {
          ...finalized,
          mustPlay: 'Nope',
        }),
      /locked/,
    )
  })

  it('finalizes a plan early from the Desk', async () => {
    const today = torontoToday()
    const booking = await createBooking(inputFor(shift(today, 30)))
    const finalized = await savePortalDeskFields(booking.slug, {
      unlock: false,
      finalize: true,
    })
    assert.equal(finalized.planLocked, true)
    assert.equal(finalized.planReopened, false)
    const { portals } = await listCouplePortals()
    assert.equal(
      portals.find((portal) => portal.slug === booking.slug)?.locked,
      true,
    )
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    await assert.rejects(
      () =>
        saveCouplePlanning(booking.slug, {
          ...page.planning,
          mustPlay: 'Nope',
        }),
      /locked/,
    )
  })
})
