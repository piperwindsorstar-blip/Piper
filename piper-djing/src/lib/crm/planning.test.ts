import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createBooking,
  coupleBySlug,
  lockCouplePlan,
  saveCouplePlanning,
  savePortalDeskFields,
  updateBooking,
} from './store.server.ts'
import {
  TIMELINE,
  blankPlanning,
  djArrivalTime,
  isPlanLocked,
  isPlanLockedAt,
  mergeCoupleSave,
  planFinishBy,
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

  it('refuses couple saves once the finish-by date arrives, and allows them again when the wedding moves later', async () => {
    const today = torontoToday()
    const input = inputFor(shift(today, 4))
    const booking = await createBooking(input)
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
