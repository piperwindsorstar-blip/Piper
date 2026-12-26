import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankWedding } from './model.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import {
  MAX_SEATS,
  assignGuest,
  emptySeating,
  escortCardCsv,
  newTable,
  resizeTable,
  seatParty,
  seatableGuests,
  seatingChartCsv,
  seatingProgress,
  tableView,
  unseatedParties,
} from './seating.ts'
import type { SeatingPlan } from './seating.ts'

/**
 * Pass D: the won't-fit exits and the blank plus-one.
 *
 * A party too big for the open table used to be a dead end — the
 * message named neither of the two ways out. The exits ride the
 * existing machinery: "make room" is resizeTable (capped at
 * MAX_SEATS), "seat some" is assignGuest one guest at a time, and the
 * Add that follows is the same seatParty as always. And a plus-one
 * nobody has named yet is a person who needs a chair: seatableGuests
 * seats them as "Guest", the name the caterer sheet already prints.
 */

function guest(
  id: string,
  name: string,
  patch: Partial<RsvpGuest> = {},
): RsvpGuest {
  const [firstName = '', ...rest] = name.split(' ')
  return {
    id,
    firstName,
    lastName: rest.join(' '),
    altNames: [],
    isChild: false,
    isPlusOne: false,
    plusOneAllowed: false,
    plusOneOf: '',
    replies: { ceremony: 'attending' },
    meal: '',
    dietary: [],
    dietaryNote: '',
    songTitle: '',
    songArtist: '',
    ...patch,
  }
}

function party(id: string, name: string, guests: RsvpGuest[]): RsvpParty {
  return {
    id,
    name,
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: `tok-${id}`,
    lastRepliedAt: '2027-08-01T12:00:00.000Z',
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

function weddingWith(parties: RsvpParty[]): RsvpWedding {
  const wedding = blankWedding({
    slug: 'pass-d',
    partnerOne: 'Alex',
    partnerTwo: 'Jordan',
    email: 'couple@example.com',
    eventDate: '2027-09-04',
    venue: 'The Hall',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'PASSD1',
  })
  wedding.parties = parties
  return wedding
}

/** An empty plan with one table of the given size. */
function planWithTable(seats: number): SeatingPlan {
  let plan = emptySeating()
  const table = newTable(plan, 't1')
  table.name = '1'
  plan = { ...plan, tables: [table] }
  if (seats !== table.seats) {
    const resized = resizeTable(plan, 't1', seats)
    assert.equal(resized.ok, true)
    plan = resized.plan
  }
  return plan
}

function morettis(): RsvpGuest[] {
  return Array.from({ length: 12 }, (_, i) =>
    guest(`mo${i + 1}`, `Moretti Member${i + 1}`),
  )
}

describe('the party of 12 at a table of 10', () => {
  it('does not fit whole, so the exits are what get it seated', () => {
    const wedding = weddingWith([party('p-mor', 'The Moretti family', morettis())])
    const plan = planWithTable(10)
    const waiting = unseatedParties(seatableGuests(wedding), plan)
    assert.equal(waiting.length, 1)
    assert.equal(waiting[0].guests.length, 12)
    // 10 free seats, 12 people: the Add-whole-party state is false.
    assert.ok(waiting[0].guests.length > 10)
  })

  it('make room resizes the table, and the Add then seats the whole party', () => {
    const wedding = weddingWith([party('p-mor', 'The Moretti family', morettis())])
    const ids = seatableGuests(wedding).map((item) => item.id)
    let plan = planWithTable(10)
    // The make-room target the screen computes: seats held (0) + party (12).
    const grown = resizeTable(plan, 't1', 12)
    assert.equal(grown.ok, true)
    if (grown.ok) plan = grown.plan
    assert.equal(plan.tables[0].seats, 12)
    const added = seatParty(plan, ids, 't1')
    assert.equal(added.ok, true)
    if (added.ok) plan = added.plan
    const progress = seatingProgress(seatableGuests(wedding), plan)
    assert.deepEqual(progress, { coming: 12, seated: 12, needSeat: 0 })
  })

  it('seat some places a subset one guest at a time; the rest stay waiting', () => {
    const wedding = weddingWith([party('p-mor', 'The Moretti family', morettis())])
    const guests = seatableGuests(wedding)
    let plan = planWithTable(10)
    for (const item of guests.slice(0, 10)) {
      const placed = assignGuest(plan, item.id, 't1')
      assert.equal(placed.ok, true)
      if (placed.ok) plan = placed.plan
    }
    const progress = seatingProgress(guests, plan)
    assert.deepEqual(progress, { coming: 12, seated: 10, needSeat: 2 })
    const waiting = unseatedParties(guests, plan)
    assert.equal(waiting.length, 1)
    assert.deepEqual(
      waiting[0].guests.map((item) => item.id),
      ['mo11', 'mo12'],
    )
  })

  it('respects the seat cap: resizing clamps at MAX_SEATS and a bigger party is refused whole', () => {
    const plan = planWithTable(10)
    const clamped = resizeTable(plan, 't1', MAX_SEATS + 9)
    assert.equal(clamped.ok, true)
    if (clamped.ok) assert.equal(clamped.plan.tables[0].seats, MAX_SEATS)

    const big = weddingWith([
      party(
        'p-big',
        'The Big family',
        Array.from({ length: MAX_SEATS + 1 }, (_, i) =>
          guest(`big${i + 1}`, `Big Member${i + 1}`),
        ),
      ),
    ])
    const ids = seatableGuests(big).map((item) => item.id)
    const refused = seatParty(clamped.ok ? clamped.plan : plan, ids, 't1')
    assert.equal(refused.ok, false)
    if (!refused.ok) assert.match(refused.error, /30-seat limit/)
  })
})

describe('the blank-named plus-one', () => {
  function plusFixture(): RsvpWedding {
    return weddingWith([
      party('p-plus', 'The Plus party', [
        guest('pl1', 'Pat Plus', { meal: 'Prime rib' }),
        guest('pl2', '', {
          isPlusOne: true,
          plusOneOf: 'pl1',
          meal: 'Wild salmon',
        }),
        // A blank row that is not a plus-one is a leftover, not a person.
        guest('pl3', '', {}),
      ]),
    ])
  }

  it('is seatable under the name "Guest"; a blank non-plus-one stays out', () => {
    const guests = seatableGuests(plusFixture())
    assert.deepEqual(
      guests.map((item) => [item.id, item.name]),
      [
        ['pl1', 'Pat Plus'],
        ['pl2', 'Guest'],
      ],
    )
    assert.equal(guests[1].isPlusOne, true)
  })

  it('counts as coming and needing a seat until seated', () => {
    const wedding = plusFixture()
    const guests = seatableGuests(wedding)
    const plan = planWithTable(8)
    assert.deepEqual(seatingProgress(guests, plan), {
      coming: 2,
      seated: 0,
      needSeat: 2,
    })
    const waiting = unseatedParties(guests, plan)
    assert.equal(waiting.length, 1)
    assert.deepEqual(
      waiting[0].guests.map((item) => item.name),
      ['Pat Plus', 'Guest'],
    )
  })

  it('can be seated and shows on the table as "Guest"', () => {
    const wedding = plusFixture()
    const guests = seatableGuests(wedding)
    let plan = planWithTable(8)
    const added = seatParty(
      plan,
      guests.map((item) => item.id),
      't1',
    )
    assert.equal(added.ok, true)
    if (added.ok) plan = added.plan
    const view = tableView(guests, plan, 't1')
    assert.deepEqual(
      view?.guests.map(({ guest: item }) => item.name),
      ['Pat Plus', 'Guest'],
    )
  })

  it('appears as "Guest" on the escort cards and the seating chart', () => {
    const wedding = plusFixture()
    const plan = planWithTable(8)
    const escort = escortCardCsv(plan, wedding)
    assert.match(escort, /^Guest,The Plus party,,$/m)
    const chart = seatingChartCsv(plan, wedding)
    assert.match(chart, /^,,The Plus party,Guest,,Wild salmon,/m)
  })
})
