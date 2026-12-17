import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankWedding } from './model.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import {
  declinedGuests,
  emptySeating,
  parseSeating,
  seatParty,
  seatableGuests,
  seatingProgress,
  tableView,
  unseatedParties,
  validateSeating,
} from './seating.ts'
import type { SeatingPlan } from './seating.ts'

/**
 * Stage 4's table-first derivations: the one progress number, the
 * open table's two separate tally lines (meals; allergies & needs —
 * never merged), and the parties still waiting for a seat. Only
 * guests who are coming are ever seatable or counted.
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
    // A party counts as waiting until it has replied at least once.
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

function fixture(): RsvpWedding {
  const wedding = blankWedding({
    slug: 'table-first',
    partnerOne: 'Alex',
    partnerTwo: 'Jordan',
    email: 'couple@example.com',
    eventDate: '2027-09-04',
    venue: 'The Hall',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'TABLE1',
  })
  wedding.parties = [
    party('p-hend', 'The Hendersons', [
      guest('h1', 'Henry Henderson', {
        meal: 'Prime rib',
        dietary: ['Nut allergy'],
      }),
      guest('h2', 'Hazel Henderson', { meal: 'Wild salmon' }),
      guest('h3', 'Henry Henderson Jr', {
        isChild: true,
        dietary: ['Gluten-free'],
        dietaryNote: 'No bread at all',
      }),
    ]),
    party('p-kow', 'The Kowalczyk party', [
      guest('k1', 'Karl Kowalczyk'),
      guest('k2', 'Kasia Kowalczyk', {
        meal: 'Vegetarian risotto',
        dietary: ['Nut allergy', 'Vegan'],
      }),
    ]),
    party('p-chen', 'The Chen party', [
      guest('c1', 'Chao Chen', { meal: 'Prime rib' }),
      guest('c2', 'Mei Chen', { replies: { ceremony: 'pending' } }),
    ]),
    party('p-mix', 'The Mix party', [
      guest('m1', 'Mia Mix'),
      guest('m2', 'Max Mix', {
        replies: { ceremony: 'declined' },
        meal: 'Prime rib',
        dietary: ['Dairy'],
      }),
    ]),
    party('p-dec', 'The Declined party', [
      guest('d1', 'Dee Declined', { replies: { ceremony: 'declined' } }),
      guest('d2', 'Dan Declined', { replies: { ceremony: 'declined' } }),
    ]),
  ]
  return wedding
}

function planWith(): SeatingPlan {
  const base = emptySeating()
  return {
    ...base,
    tables: [
      {
        id: 't1',
        name: '1',
        shape: 'round',
        seats: 10,
        x: 100,
        y: 100,
        w: 72,
        h: 72,
        rotation: 0,
      },
      {
        id: 't2',
        name: '2',
        shape: 'round',
        seats: 8,
        x: 300,
        y: 100,
        w: 72,
        h: 72,
        rotation: 0,
      },
    ],
    seats: {
      h1: { tableId: 't1', seat: 0 },
      h2: { tableId: 't1', seat: 1 },
      h3: { tableId: 't1', seat: 2 },
      k1: { tableId: 't1', seat: 3 },
      // Declined after being seated: still on the table, flagged.
      m2: { tableId: 't1', seat: 4 },
    },
  }
}

/** The chart's guest list, the way getRsvpSeating builds it. */
function chartGuests(wedding: RsvpWedding, plan: SeatingPlan) {
  return [
    ...seatableGuests(wedding),
    ...declinedGuests(wedding).filter((entry) => plan.seats[entry.id]),
  ]
}

describe('the progress number', () => {
  it('counts only guests who are coming', () => {
    const wedding = fixture()
    const plan = planWith()
    const progress = seatingProgress(chartGuests(wedding, plan), plan)
    // Coming: h1 h2 h3 k1 k2 c1 m1 = 7. The waiting c2, the declined
    // d1 d2, and the declined-after-seating m2 never enter it.
    assert.equal(progress.coming, 7)
    assert.equal(progress.seated, 4)
    assert.equal(progress.needSeat, 3)
  })

  it('moves when a party is seated whole', () => {
    const wedding = fixture()
    let plan = planWith()
    const seated = seatParty(plan, ['k2'], 't2')
    assert.ok(seated.ok)
    if (seated.ok) plan = seated.plan
    const progress = seatingProgress(chartGuests(wedding, plan), plan)
    assert.equal(progress.seated, 5)
    assert.equal(progress.needSeat, 2)
  })
})

describe('the open table', () => {
  it('lists everyone on it in seat order, the declined flagged', () => {
    const wedding = fixture()
    const plan = planWith()
    const view = tableView(chartGuests(wedding, plan), plan, 't1')
    assert.ok(view)
    assert.deepEqual(
      view.guests.map((entry) => entry.guest.id),
      ['h1', 'h2', 'h3', 'k1', 'm2'],
    )
    assert.equal(view.guests.at(-1)?.guest.declined, true)
    assert.equal(view.free, 5)
  })

  it('tallies meals once per coming guest, with the fallbacks named', () => {
    const wedding = fixture()
    const plan = planWith()
    const view = tableView(chartGuests(wedding, plan), plan, 't1')
    assert.ok(view)
    // h1 Prime rib · h2 Wild salmon · h3 a child with no choice →
    // Kids' meal · k1 an adult with no choice → No meal yet. The
    // declined m2's Prime rib is NOT counted: nobody plates for him.
    assert.deepEqual(view.meals, [
      { label: "Kids' meal", count: 1 },
      { label: 'No meal yet', count: 1 },
      { label: 'Prime rib', count: 1 },
      { label: 'Wild salmon', count: 1 },
    ])
    const total = view.meals.reduce((sum, tally) => sum + tally.count, 0)
    assert.equal(total, 4, 'the meals line adds up to the coming guests seated')
  })

  it('keeps allergies on their own line, never merged into the meals', () => {
    const wedding = fixture()
    const plan = planWith()
    const view = tableView(chartGuests(wedding, plan), plan, 't1')
    assert.ok(view)
    // h1 Nut allergy · h3 Gluten-free with the note "No bread at
    // all". Since the two-field split (Pass F, Dec 17, 2026) the
    // allergy-named pill is an allergy, not a preference, and the
    // free-text note is the allergy field — so the needs line
    // tallies preferences only, and both h1 and h3 count on the
    // allergy line. The declined m2's Dairy pill is not counted
    // either way, and no meal label ever appears here.
    assert.deepEqual(view.needs, [{ label: 'Gluten-free', count: 1 }])
    assert.equal(view.allergies, 2)
    assert.ok(
      view.meals.every((tally) => tally.label !== 'Nut allergy'),
      'an allergy is never a meal count',
    )
  })

  it('an empty table reads as all free with empty tallies', () => {
    const wedding = fixture()
    const plan = planWith()
    const view = tableView(chartGuests(wedding, plan), plan, 't2')
    assert.ok(view)
    assert.equal(view.guests.length, 0)
    assert.equal(view.free, 8)
    assert.deepEqual(view.meals, [])
    assert.deepEqual(view.needs, [])
  })

  it('a table that does not exist reads as nothing', () => {
    const wedding = fixture()
    const plan = planWith()
    assert.equal(tableView(chartGuests(wedding, plan), plan, 'nope'), null)
  })
})

describe('the parties still needing a seat', () => {
  it('lists only unseated coming guests, grouped by party, in party order', () => {
    const wedding = fixture()
    const plan = planWith()
    const parties = unseatedParties(chartGuests(wedding, plan), plan)
    assert.deepEqual(
      parties.map((entry) => entry.partyId),
      ['p-kow', 'p-chen', 'p-mix'],
    )
    // Kowalczyk: k1 is seated, so only k2 waits. Chen: c1 waits, the
    // still-to-reply c2 is never listed. Mix: m1 waits; m2 declined.
    assert.deepEqual(
      parties.map((entry) => entry.guests.map((entry2) => entry2.id)),
      [['k2'], ['c1'], ['m1']],
    )
    // The fully seated Hendersons and the fully declined party are absent.
    assert.ok(!parties.some((entry) => entry.partyId === 'p-hend'))
    assert.ok(!parties.some((entry) => entry.partyId === 'p-dec'))
  })
})

describe('the guard fields ride the plan', () => {
  it('a stored plan round-trips its version and save id', () => {
    const plan = { ...planWith(), version: 7, lastSaveId: 'save-abc' }
    const parsed = parseSeating(JSON.parse(JSON.stringify(plan)))
    assert.equal(parsed.version, 7)
    assert.equal(parsed.lastSaveId, 'save-abc')
  })

  it('a legacy plan with no counter reads as version 0', () => {
    const legacy = JSON.parse(JSON.stringify(planWith())) as Record<
      string,
      unknown
    >
    delete legacy.version
    delete legacy.lastSaveId
    const parsed = parseSeating(legacy)
    assert.equal(parsed.version, 0)
    assert.equal(parsed.lastSaveId, '')
  })

  it('validation carries the counter through untouched', () => {
    const wedding = fixture()
    const plan = { ...planWith(), version: 3, lastSaveId: 'save-xyz' }
    const checked = validateSeating(plan, wedding)
    assert.ok(checked.ok)
    if (checked.ok) {
      assert.equal(checked.plan.version, 3)
      assert.equal(checked.plan.lastSaveId, 'save-xyz')
    }
  })
})
