import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { blankPlanning } from '../crm/planning.ts'
import type { Planning } from '../crm/planning.ts'
import { longDate } from '../crm/dates.ts'
import {
  blankWedding,
  bookingMatchesForWedding,
  weddingForBooking,
} from '../rsvp/model.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from '../rsvp/model.ts'
import {
  handshakeFacts,
  planUpdatedLabel,
  portalPhase,
  rsvpLineFor,
  stampDateLabel,
} from './home-phase.ts'
import { overallProgress } from './progress.ts'

const seed = {
  coupleNames: 'Sam & Jo',
  email: '',
  phone: '',
  weddingDate: '2027-06-19',
  venueName: 'The Barn',
}

const EVENT_DATE = '2027-06-19'

describe('portal phase boundaries (Toronto days to the wedding)', () => {
  it('keeps the planning home beyond fourteen days', () => {
    assert.equal(portalPhase('2027-06-03', EVENT_DATE), 'planning')
    assert.equal(portalPhase('2027-06-04', EVENT_DATE), 'planning') // 15 days
  })
  it('leads with the handshake from fourteen down to eight days', () => {
    assert.equal(portalPhase('2027-06-05', EVENT_DATE), 'final-weeks') // 14
    assert.equal(portalPhase('2027-06-11', EVENT_DATE), 'final-weeks') // 8
  })
  it('leads with the wedding week from seven days through the day', () => {
    assert.equal(portalPhase('2027-06-12', EVENT_DATE), 'wedding-week') // 7
    assert.equal(portalPhase('2027-06-18', EVENT_DATE), 'wedding-week') // 1
    assert.equal(portalPhase('2027-06-19', EVENT_DATE), 'wedding-week') // 0
  })
  it('is after from the next day, and planning on an unreadable date', () => {
    assert.equal(portalPhase('2027-06-20', EVENT_DATE), 'after')
    assert.equal(portalPhase('2027-06-05', ''), 'planning')
    assert.equal(portalPhase('2027-06-05', 'soon'), 'planning')
  })
})

describe('handshake facts from the stored plan', () => {
  function planned(): Planning {
    const planning = blankPlanning(seed)
    planning.ceremonyAddress = 'St. Mary Church'
    planning.receptionSame = false
    planning.receptionAddress = 'The Barn Hall'
    for (const row of planning.timeline) {
      if (row.presetKey === 'bride-processional') row.time = '4:00 PM'
      if (row.presetKey === 'guest-arrival') row.time = '3:30 PM'
      if (row.presetKey === 'entrance-couple') row.time = '6:30 PM'
      if (row.presetKey === 'first-dance') {
        row.song = 'At Last'
        row.artist = 'Etta James'
      }
    }
    return planning
  }

  it('reads date, times, places and the first dance as stored', () => {
    const facts = handshakeFacts(planned(), EVENT_DATE, 'Fallback Venue')
    assert.equal(facts.dateLabel, '19 June 2027')
    assert.equal(facts.ceremonyTime, '4:00 pm') // the processional leads
    assert.equal(facts.ceremonyPlace, 'St. Mary Church')
    assert.equal(facts.receptionTime, '6:30 pm') // the couple's entrance
    assert.equal(facts.receptionPlace, 'The Barn Hall')
    assert.equal(facts.firstDance, 'At Last — Etta James')
  })

  it('falls back to the venue, the same-place rule and chapter order', () => {
    const planning = blankPlanning(seed)
    planning.receptionSame = true
    for (const row of planning.timeline) {
      if (row.presetKey === 'guest-arrival') row.time = '3:30 PM'
      if (row.presetKey === 'dinner-anchor') row.time = '7:00 PM'
    }
    const facts = handshakeFacts(planning, EVENT_DATE, '')
    assert.equal(facts.ceremonyTime, '3:30 pm')
    assert.equal(facts.ceremonyPlace, 'The Barn')
    assert.equal(facts.receptionPlace, 'The Barn')
    assert.equal(facts.receptionTime, '7:00 pm')
    assert.equal(facts.firstDance, '')
  })

  it('never takes a time from a hidden moment', () => {
    const planning = blankPlanning(seed)
    for (const row of planning.timeline) {
      if (row.presetKey === 'bride-processional') {
        row.time = '4:00 PM'
        row.hidden = true
      }
      if (row.presetKey === 'guest-arrival') row.time = '3:30 PM'
    }
    assert.equal(
      handshakeFacts(planning, EVENT_DATE, '').ceremonyTime,
      '3:30 pm',
    )
  })
})

describe('the plan freshness line', () => {
  it('is empty for a plan nobody has saved', () => {
    assert.equal(planUpdatedLabel(blankPlanning(seed)), '')
  })
  it('falls back to the newest answer stamp', () => {
    const planning = blankPlanning(seed)
    planning.answerMeta = {
      email: { by: 'couple', at: '2026-12-01T15:00:00.000Z' },
      phone: { by: 'couple', at: '2026-11-20T15:00:00.000Z' },
    }
    assert.equal(planUpdatedLabel(planning), 'Last updated 1 December 2026')
  })
  it('prefers the store stamp when one exists', () => {
    const planning = blankPlanning(seed)
    planning.planUpdatedAt = '2026-12-10T15:00:00.000Z'
    planning.answerMeta = {
      email: { by: 'couple', at: '2026-12-01T15:00:00.000Z' },
    }
    assert.equal(planUpdatedLabel(planning), 'Last updated 10 December 2026')
    assert.equal(
      stampDateLabel('2026-12-16T15:00:00.000Z'),
      '16 December 2026',
    )
    assert.equal(stampDateLabel('not a date'), '')
  })
  it('pins a late-evening UTC stamp to the Toronto date, not UTC’s', () => {
    // 02:30 UTC on Dec 17 is 9:30 p.m. on Dec 16 in Toronto — a
    // confirm tapped that evening names the 16th, never the 17th.
    assert.equal(
      stampDateLabel('2026-12-17T02:30:00.000Z'),
      '16 December 2026',
    )
    // Just past Toronto midnight the date rolls over.
    assert.equal(
      stampDateLabel('2026-12-17T05:30:00.000Z'),
      '17 December 2026',
    )
    // The shared implementation: a stored day and an instant on
    // that Toronto day name the same date in the same style.
    assert.equal(longDate('2026-12-16'), '16 December 2026')
    assert.equal(
      stampDateLabel('2026-12-16T15:00:00.000Z'),
      longDate('2026-12-16'),
    )
  })
})

function guest(id: string, status: 'attending' | 'declined' | ''): RsvpGuest {
  return {
    id,
    firstName: id,
    lastName: '',
    altNames: [],
    isChild: false,
    isPlusOne: false,
    plusOneAllowed: false,
    plusOneOf: '',
    replies: status ? { ceremony: status } : {},
    meal: '',
    dietary: [],
    dietaryNote: '',
    songTitle: '',
    songArtist: '',
  }
}

function party(
  id: string,
  replied: boolean,
  guests: RsvpGuest[],
): RsvpParty {
  return {
    id,
    name: id,
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: `tok-${id}`,
    lastRepliedAt: replied ? '2027-05-01T12:00:00.000Z' : '',
    phoneReply: false,
    isTest: false,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    lateReplyAt: '',
    replyRevision: 0,
    draftReply: null,
    plusOneAllowed: false,
    eventIds: ['ceremony'],
    guests,
  }
}

function wedding(
  parties: RsvpParty[],
  extra: Partial<RsvpWedding> = {},
): RsvpWedding {
  return {
    ...blankWedding({
      slug: 'sam-and-jo',
      partnerOne: 'Sam',
      partnerTwo: 'Jo',
      email: 'sam@example.com',
      eventDate: EVENT_DATE,
      venue: 'The Barn',
      priceCents: 0,
      priceKind: 'piper',
      inviteCode: 'SAMJO',
    }),
    paid: true,
    deadline: '2027-05-29',
    parties,
    ...extra,
  }
}

describe('the RSVP line', () => {
  const threeParties = () => [
    party('a', true, [guest('a1', 'attending'), guest('a2', 'attending')]),
    party('b', true, [guest('b1', 'attending'), guest('b2', 'declined')]),
    party('c', false, [guest('c1', '')]),
  ]

  it('counts parties before the deadline', () => {
    const line = rsvpLineFor(wedding(threeParties()), '2027-05-20')
    assert.equal(line?.state, 'open')
    assert.equal(
      line?.text,
      'RSVP: 2 of 3 parties replied · replies due May 29',
    )
    assert.equal(line?.slug, 'sam-and-jo')
  })

  it('reads passed between the deadline and the lock', () => {
    const line = rsvpLineFor(wedding(threeParties()), '2027-06-05')
    assert.equal(line?.state, 'passed')
    assert.equal(
      line?.text,
      'RSVP: 2 of 3 parties replied · deadline May 29 passed — late replies still come in',
    )
  })

  it('reads as a guest count once the final count is locked', () => {
    const line = rsvpLineFor(
      wedding(threeParties(), { countsLockedAt: '2027-06-01T12:00:00.000Z' }),
      '2027-06-05',
    )
    assert.equal(line?.state, 'locked')
    assert.equal(line?.text, 'Final count: 3 guests')
  })

  it('is absent for a wedding with no parties yet', () => {
    assert.equal(rsvpLineFor(wedding([]), '2027-05-20'), null)
  })
})

describe('finding a booking’s RSVP wedding', () => {
  const booking = {
    partnerOne: 'Sam',
    partnerTwo: 'Jo',
    eventDate: EVENT_DATE,
    sample: false,
  }

  it('matches on date and both names, in either order', () => {
    const found = weddingForBooking(booking, [wedding([])])
    assert.equal(found?.slug, 'sam-and-jo')
    const swapped = weddingForBooking(
      { ...booking, partnerOne: 'Jo', partnerTwo: 'Sam' },
      [wedding([])],
    )
    assert.equal(swapped?.slug, 'sam-and-jo')
  })

  it('does not match another date, a sample wedding, or an unpaid wedding', () => {
    assert.equal(
      weddingForBooking({ ...booking, eventDate: '2027-06-20' }, [wedding([])]),
      null,
    )
    assert.equal(
      weddingForBooking(booking, [wedding([], { paid: false })]),
      null,
    )
    assert.equal(
      weddingForBooking(booking, [wedding([], { sample: true })]),
      null,
    )
  })

  it('a sample booking still matches its real wedding (the Dec 15 fix)', () => {
    // The booking-side sample flag marks Martin's own test bookings;
    // the line is read-only on that booking's own portal, so the flag
    // no longer hides it. The wedding-side gates still apply in full:
    // a sample booking gets nothing from a sample or unpaid wedding.
    const sampleBooking = { ...booking, sample: true }
    assert.equal(weddingForBooking(sampleBooking, [wedding([])])?.slug, 'sam-and-jo')
    assert.equal(
      weddingForBooking(sampleBooking, [wedding([], { sample: true })]),
      null,
    )
    assert.equal(
      weddingForBooking(sampleBooking, [wedding([], { paid: false })]),
      null,
    )
  })

  it('matches the RSVP sites the Desk actually stores for booked couples', () => {
    // Made by hand in the Desk for a couple whose email quotes the
    // standalone price: createRsvpByHand stores paid with no charge,
    // priceKind left 'standalone', priceCents zeroed.
    const byHandComp = wedding([], {
      slug: 'sam-and-jo-by-hand',
      priceKind: 'standalone',
      priceCents: 0,
    })
    assert.equal(weddingForBooking(booking, [byHandComp])?.slug, 'sam-and-jo-by-hand')
    // Made by hand for a Piper couple (their quote is free): priceKind
    // 'piper', paid, no charge — the shape in the Desk export.
    const piperComp = wedding([], { slug: 'sam-and-jo-piper' })
    assert.equal(weddingForBooking(booking, [piperComp])?.slug, 'sam-and-jo-piper')
  })

  it('prefers the booking’s own free RSVP over a standalone one', () => {
    const standalone = wedding([], {
      slug: 'aaa-standalone',
      priceKind: 'standalone',
      priceCents: 7900,
    })
    const own = wedding([], { slug: 'zzz-own' })
    assert.equal(weddingForBooking(booking, [standalone, own])?.slug, 'zzz-own')
  })

  it('prefers the explicit bookingSlug link over the name match', () => {
    // The linked wedding's stored names and date no longer line up
    // with the booking's (a name form changed on one side) — the
    // link still finds it, where the name match alone would miss.
    const linked = wedding([], {
      slug: 'linked-wedding',
      partnerOne: 'Samantha',
      partnerTwo: 'Joseph',
      eventDate: '2027-06-20',
      bookingSlug: 'booking-slug-1',
    })
    const byName = wedding([], { slug: 'sam-and-jo' })
    const withSlug = { ...booking, slug: 'booking-slug-1' }
    assert.equal(
      weddingForBooking(withSlug, [byName, linked])?.slug,
      'linked-wedding',
    )
  })

  it('never follows the link to a sample or unpaid wedding', () => {
    const withSlug = { ...booking, slug: 'booking-slug-1' }
    assert.equal(
      weddingForBooking(withSlug, [
        wedding([], { bookingSlug: 'booking-slug-1', sample: true }),
      ]),
      null,
    )
    assert.equal(
      weddingForBooking(withSlug, [
        wedding([], { bookingSlug: 'booking-slug-1', paid: false }),
      ]),
      null,
    )
  })

  it('falls back to the name match when no wedding carries the link', () => {
    const withSlug = { ...booking, slug: 'booking-slug-1' }
    assert.equal(
      weddingForBooking(withSlug, [wedding([])])?.slug,
      'sam-and-jo',
    )
  })
})

describe('finding a wedding’s booking (the link writers)', () => {
  const weddingsSide = {
    partnerOne: 'Sam',
    partnerTwo: 'Jo',
    eventDate: EVENT_DATE,
  }
  const book = [
    { slug: 'sam-jo', partnerOne: 'Sam', partnerTwo: 'Jo', eventDate: EVENT_DATE },
    { slug: 'other', partnerOne: 'Pat', partnerTwo: 'Kim', eventDate: EVENT_DATE },
  ]

  it('returns the one booking whose names and date line up', () => {
    assert.deepEqual(bookingMatchesForWedding(weddingsSide, book), ['sam-jo'])
    assert.deepEqual(
      bookingMatchesForWedding(
        { ...weddingsSide, partnerOne: 'Jo', partnerTwo: 'Sam' },
        book,
      ),
      ['sam-jo'],
    )
  })

  it('returns every match, so an ambiguous pair is never guessed', () => {
    const doubled = [
      ...book,
      { slug: 'sam-jo-2', partnerOne: 'Sam', partnerTwo: 'Jo', eventDate: EVENT_DATE },
    ]
    assert.deepEqual(bookingMatchesForWedding(weddingsSide, doubled), [
      'sam-jo',
      'sam-jo-2',
    ])
  })

  it('returns nothing for another date or unreadable names', () => {
    assert.deepEqual(
      bookingMatchesForWedding({ ...weddingsSide, eventDate: '2027-06-20' }, book),
      [],
    )
    assert.deepEqual(
      bookingMatchesForWedding({ ...weddingsSide, partnerOne: '' }, book),
      [],
    )
  })
})

describe('the wedding-week view (source pins)', () => {
  const source = readFileSync(
    new URL('../../components/portal/wedding-week.tsx', import.meta.url),
    'utf8',
  )

  it('carries the arrival phrase verbatim, never a clock time', () => {
    assert.ok(
      source.includes('Martin arrives early to set up and sound check'),
    )
  })

  it('shows no progress, finish-by, money or outstanding items', () => {
    assert.ok(!source.includes('overallProgress'))
    assert.ok(!source.includes('% planned'))
    assert.ok(!source.includes('finish by'))
    assert.ok(!source.includes('outstanding'))
    assert.ok(!/\$\d|CA\$/.test(source))
  })
})

describe('no new questions (pin)', () => {
  it('the question set a blank plan is measured against is unchanged', () => {
    const progress = overallProgress(blankPlanning(seed))
    assert.equal(progress.total, 31)
    assert.equal(progress.answered, 0)
  })
})
