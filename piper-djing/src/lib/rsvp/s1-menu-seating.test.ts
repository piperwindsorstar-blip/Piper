import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { blankWedding } from './model.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import {
  MAX_SEATS,
  emptySeating,
  guestsAt,
  newTable,
  resizeTable,
  seatParty,
  seatableGuests,
  seatingProgress,
  unseatedParties,
} from './seating.ts'
import type { SeatingPlan } from './seating.ts'

/**
 * S1 (Dec 17, 2026): the won't-fit exits on the tap/menu path.
 *
 * The tables view answered a too-small pick inline — "Make Table N
 * hold M" (resizeTable) and "Seat some of them now" (seatParty on a
 * prefix of the party). The room view's "Seat whole party…" menu —
 * the path phones mostly use — instead listed the table as a
 * disabled option and dead-ended the couple. The menu now opens the
 * same exits for the picked table. These tests pin the exits'
 * behaviour on the exact lib calls the menu panel makes, and pin the
 * component wiring by source so the menu can't silently regress to
 * disabled options again. (The rendered walk is verified live.)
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
    slug: 's1-menu',
    partnerOne: 'Alex',
    partnerTwo: 'Jordan',
    email: 'couple@example.com',
    eventDate: '2027-09-04',
    venue: 'The Hall',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'S1MENU',
  })
  wedding.parties = parties
  return wedding
}

/** An empty plan with tables of the given sizes, ids t1, t2, … */
function planWithTables(...sizes: number[]): SeatingPlan {
  let plan = emptySeating()
  const tables = sizes.map((seats, index) => {
    const table = newTable(plan, `t${index + 1}`)
    table.name = `${index + 1}`
    return { ...table, seats }
  })
  plan = { ...plan, tables }
  return plan
}

function fourGuests(): RsvpGuest[] {
  return [
    guest('g1', 'Ana Four'),
    guest('g2', 'Ben Four'),
    guest('g3', 'Cat Four'),
    guest('g4', 'Dan Four'),
  ]
}

describe('the menu pick of a too-small table', () => {
  it('when another table has room, the whole party seats there instead', () => {
    const wedding = weddingWith([party('p-four', 'The Four party', fourGuests())])
    const guests = seatableGuests(wedding)
    let plan = planWithTables(2, 8)
    // The pick: Table 1 (2 seats) for a party of 4 — won't fit.
    assert.ok(guestsAt(plan, 't1').length === 0)
    assert.ok(2 - guestsAt(plan, 't1').length < 4)
    // Table 2 has room, and the whole party seats there whole.
    const added = seatParty(
      plan,
      guests.map((item) => item.id),
      't2',
    )
    assert.equal(added.ok, true)
    if (added.ok) plan = added.plan
    assert.deepEqual(seatingProgress(guests, plan), {
      coming: 4,
      seated: 4,
      needSeat: 0,
    })
  })

  it('make-room grows the picked table to hold the party, then it seats whole', () => {
    const wedding = weddingWith([party('p-four', 'The Four party', fourGuests())])
    const guests = seatableGuests(wedding)
    let plan = planWithTables(2, 3)
    // No other table can hold 4; the panel's target is seats held + party.
    const needed = guestsAt(plan, 't1').length + 4
    assert.equal(needed, 4)
    assert.ok(needed <= MAX_SEATS)
    const grown = resizeTable(plan, 't1', needed)
    assert.equal(grown.ok, true)
    if (grown.ok) plan = grown.plan
    assert.equal(plan.tables[0].seats, 4)
    const added = seatParty(
      plan,
      guests.map((item) => item.id),
      't1',
    )
    assert.equal(added.ok, true)
    if (added.ok) plan = added.plan
    assert.deepEqual(seatingProgress(guests, plan), {
      coming: 4,
      seated: 4,
      needSeat: 0,
    })
  })

  it('seat-some seats a prefix in party order and leaves the rest waiting', () => {
    const wedding = weddingWith([party('p-four', 'The Four party', fourGuests())])
    const guests = seatableGuests(wedding)
    let plan = planWithTables(2, 3)
    const free = 2 - guestsAt(plan, 't1').length
    // Exactly the call the menu panel makes: the first `free` guests.
    const some = seatParty(
      plan,
      guests.slice(0, free).map((item) => item.id),
      't1',
    )
    assert.equal(some.ok, true)
    if (some.ok) plan = some.plan
    assert.deepEqual(guestsAt(plan, 't1'), ['g1', 'g2'])
    assert.deepEqual(seatingProgress(guests, plan), {
      coming: 4,
      seated: 2,
      needSeat: 2,
    })
    const waiting = unseatedParties(guests, plan)
    assert.equal(waiting.length, 1)
    assert.deepEqual(
      waiting[0].guests.map((item) => item.id),
      ['g3', 'g4'],
    )
  })

  it('past the seat cap there is no grow exit: the resize clamps and the whole party is refused', () => {
    const big = Array.from({ length: MAX_SEATS + 1 }, (_, i) =>
      guest(`big${i + 1}`, `Big Member${i + 1}`),
    )
    const wedding = weddingWith([party('p-big', 'The Big party', big)])
    const guests = seatableGuests(wedding)
    let plan = planWithTables(2)
    const needed = guestsAt(plan, 't1').length + guests.length
    assert.ok(needed > MAX_SEATS)
    const grown = resizeTable(plan, 't1', needed)
    assert.equal(grown.ok, true)
    if (grown.ok) plan = grown.plan
    assert.equal(plan.tables[0].seats, MAX_SEATS)
    const refused = seatParty(
      plan,
      guests.map((item) => item.id),
      't1',
    )
    assert.equal(refused.ok, false)
  })
})

describe('the seating component wires the menu to the exits', () => {
  const source = readFileSync(
    new URL('../../components/rsvp/seating.tsx', import.meta.url),
    'utf8',
  )

  it('no longer disables the too-small tables in the menu', () => {
    assert.ok(!source.includes('disabled={!room}'))
  })

  it('a too-small pick opens the prompt instead of seating or refusing', () => {
    assert.ok(source.includes('setFitPrompt({ partyId: party.id, tableId })'))
  })

  it('both exits render on the menu path with the tables-view wording', () => {
    // Once for the tables view's open table, once for the menu panel.
    assert.ok(source.split('Seat some of them now').length - 1 >= 2)
    assert.ok(source.split('hold ${needed}').length - 1 >= 2)
    assert.ok(source.split("Won't fit here — only").length - 1 >= 2)
  })

  it('seat-some on the menu path takes the party-order prefix', () => {
    assert.ok(source.includes('.slice(0, free)'))
  })
})
