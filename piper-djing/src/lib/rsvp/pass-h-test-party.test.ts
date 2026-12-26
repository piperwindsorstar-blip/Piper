import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catererSheet } from './caterer.ts'
import { deadlineSummaryEmail } from './emails.ts'
import { confirmGuestList, rsvpTotals, toBotGuests } from './guest-list.ts'
import type { GuestListRow } from './guest-list.ts'
import { dietaryTally, seatingSummary, unseatedPartyIds } from './home.ts'
import {
  addTestParty,
  applyHousehold,
  blankWedding,
  catererCsv,
  countedParties,
  eventReplyCount,
  guestCsv,
  overviewStats,
  parseWedding,
  partiesChangedSinceExport,
  partiesToRemind,
  partiesWaiting,
  seatingCsv,
  songRows,
  testPartyOf,
} from './model.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import {
  declinedGuests,
  emptySeating,
  escortCardCsv,
  seatableGuests,
  seatingChartCsv,
  unrepliedGuests,
} from './seating.ts'
import type { SeatingPlan } from './seating.ts'

/**
 * Pass H (Dec 17, 2026), claim 11: the couple's throwaway test party.
 * It lives on the record and its link works like any other, but it
 * NEVER counts — every tally, export, seating list and chase list
 * below is pinned to leave it out, and the guest-list save is pinned
 * to carry it through untouched rather than drop or un-flag it.
 */

const NOW = Date.parse('2027-05-20T00:00:00Z')

function wedding(patch: Partial<RsvpWedding> = {}): RsvpWedding {
  const base = blankWedding({
    slug: 'pass-h',
    partnerOne: 'Alex Morgan',
    partnerTwo: 'Jordan Lee',
    email: 'alex@example.com',
    eventDate: '2027-06-19',
    venue: 'The Barn',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'PASSH1',
  })
  base.deadline = '2027-06-10'
  base.paid = true
  return { ...base, ...patch }
}

let seq = 0
function fresh(): string {
  seq += 1
  return `id-${seq}`
}

function guest(patch: Partial<RsvpGuest> = {}): RsvpGuest {
  seq += 1
  return {
    id: `g${seq}`,
    firstName: 'Real',
    lastName: `Guest${seq}`,
    altNames: [],
    isChild: false,
    isPlusOne: false,
    plusOneAllowed: false,
    plusOneOf: '',
    replies: {},
    meal: '',
    dietary: [],
    dietaryNote: '',
    songTitle: '',
    songArtist: '',
    ...patch,
  }
}

function party(
  guests: RsvpGuest[],
  patch: Partial<RsvpParty> = {},
): RsvpParty {
  seq += 1
  return {
    id: `p${seq}`,
    name: 'Real Party',
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: `tok-${seq}`,
    lastRepliedAt: '',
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
    ...patch,
  }
}

/** A wedding with one real replied party plus a replied test party. */
function weddingWithTestReply() {
  const real = party(
    [
      guest({
        firstName: 'Riley',
        lastName: 'Real',
        replies: { ceremony: 'attending' },
        meal: 'Beef',
        songTitle: 'Real Song',
        songArtist: 'Real Artist',
      }),
    ],
    { name: 'The Reals', lastRepliedAt: '2027-05-01T00:00:00Z' },
  )
  const base = wedding({ parties: [real] })
  const added = addTestParty(base, fresh)
  const test = added.party
  test.lastRepliedAt = '2027-05-02T00:00:00Z'
  test.email = 'couple@example.com'
  test.guests[0].replies = { ceremony: 'attending' }
  test.guests[0].meal = 'Beef'
  test.guests[0].songTitle = 'Test Song'
  test.guests[0].songArtist = 'Test Artist'
  test.guests[0].dietaryNote = 'Peanuts'
  return { w: added.wedding, real, test }
}

describe('addTestParty', () => {
  it('adds a flagged party of the couple, invited to every event on', () => {
    const { party: test } = addTestParty(wedding(), fresh)
    assert.equal(test.isTest, true)
    assert.equal(test.name, 'Test party')
    assert.equal(test.email, '')
    assert.deepEqual(
      test.guests.map((item) => item.firstName),
      ['Alex', 'Jordan'],
    )
    assert.deepEqual(test.eventIds, ['ceremony'])
    assert.equal(test.plusOneAllowed, true)
    assert.ok(test.token.length > 0)
  })

  it('adding a second one hands back the party already there', () => {
    const first = addTestParty(wedding(), fresh)
    const second = addTestParty(first.wedding, fresh)
    assert.equal(second.party.id, first.party.id)
    assert.equal(second.wedding.parties.length, 1)
  })

  it('the flag survives a store round trip; older records read as real', () => {
    const { wedding: w } = addTestParty(wedding(), fresh)
    const stored = JSON.parse(JSON.stringify(w)) as Record<string, unknown>
    const back = parseWedding(stored, 'pass-h')
    assert.ok(back)
    assert.equal(testPartyOf(back)?.isTest, true)
    const parties = stored.parties as Record<string, unknown>[]
    delete parties[0].isTest
    const legacy = parseWedding(stored, 'pass-h')
    assert.ok(legacy)
    assert.equal(legacy.parties[0].isTest, false)
  })
})

describe('the test party never counts', () => {
  it('overview stats see only the real party', () => {
    const { w } = weddingWithTestReply()
    const stats = overviewStats(w, NOW)
    assert.equal(stats.parties, 1)
    assert.equal(stats.guests, 1)
    assert.equal(stats.attending, 1)
    assert.equal(stats.waitingParties, 0)
    assert.deepEqual(
      stats.meals.map((meal) => [meal.label, meal.count]),
      [['Beef', 1]],
    )
    assert.deepEqual(
      stats.latest.map((item) => item.name),
      ['The Reals'],
    )
    assert.equal(countedParties(w).length, 1)
  })

  it('an unreplied test party is not waiting, and never reminded', () => {
    const base = wedding()
    const { wedding: w, party: test } = addTestParty(base, fresh)
    test.email = 'couple@example.com'
    const stats = overviewStats(w, NOW)
    assert.equal(stats.guests, 0)
    assert.equal(stats.waitingParties, 0)
    // Inside the auto-remind window (deadline Jun 10, today Jun 5):
    // even with an email on file, the test party is not a target.
    assert.deepEqual(partiesToRemind(w, '2027-06-05'), [])
    assert.deepEqual(partiesWaiting(w), [])
  })

  it('song requests from a test reply stay out of the song list', () => {
    const { w } = weddingWithTestReply()
    assert.deepEqual(
      songRows(w).map((row) => row.title),
      ['Real Song'],
    )
  })

  it('the CSVs carry no test guest', () => {
    const { w } = weddingWithTestReply()
    for (const csv of [catererCsv(w), guestCsv(w), seatingCsv(w)]) {
      assert.match(csv, /Riley/)
      assert.doesNotMatch(csv, /Alex|Test Song/)
    }
  })

  it('a test reply after an export is not a change since the export', () => {
    const { w } = weddingWithTestReply()
    w.lastCatererExportAt = '2027-05-01T12:00:00Z'
    assert.equal(partiesChangedSinceExport(w), 0)
  })

  it('event reply counts skip the test party', () => {
    const { w } = weddingWithTestReply()
    assert.equal(eventReplyCount(w.parties, 'ceremony'), 1)
  })

  it('the caterer sheet and its totals leave the test guest out', () => {
    const { w } = weddingWithTestReply()
    const sheet = catererSheet(w, emptySeating())
    assert.equal(sheet.attending, 1)
    assert.deepEqual(
      sheet.unseated.map((item) => item.name),
      ['Riley Real'],
    )
    const totals = rsvpTotals(w, NOW)
    assert.equal(totals.yes, 1)
    assert.equal(totals.noReply, 0)
  })

  it('the seating lists never offer a test guest a seat', () => {
    const { w, test } = weddingWithTestReply()
    assert.deepEqual(
      seatableGuests(w).map((item) => item.name),
      ['Riley Real'],
    )
    assert.deepEqual(declinedGuests(w), [])
    // Attending with no seat, the test party is still not "unseated" —
    // the only unseated party is the real one.
    assert.deepEqual(unseatedPartyIds(w, null), [w.parties[0].id])
    test.lastRepliedAt = ''
    test.guests[0].replies = {}
    assert.deepEqual(unrepliedGuests(w), [])
  })

  it('a seat somehow held by a test guest does not count as seated', () => {
    const { w, test } = weddingWithTestReply()
    const plan: SeatingPlan = {
      ...emptySeating(),
      tables: [
        {
          id: 't1',
          name: '1',
          shape: 'round',
          seats: 8,
          x: 0,
          y: 0,
          w: 60,
          h: 60,
          rotation: 0,
        },
      ],
      seats: { [test.guests[0].id]: { tableId: 't1', seat: 0 } },
    }
    assert.deepEqual(seatingSummary(w, plan), { tables: 1, seated: 0 })
    assert.doesNotMatch(seatingChartCsv(plan, w), /Alex/)
    assert.doesNotMatch(escortCardCsv(plan, w), /Alex/)
  })

  it('the home dietary tally skips the test party', () => {
    const { w } = weddingWithTestReply()
    const tally = dietaryTally(w)
    assert.deepEqual(tally.allergies, [])
    assert.deepEqual(tally.preferences, [])
  })

  it('the Desk reads leave the test party out', () => {
    const { w } = weddingWithTestReply()
    assert.deepEqual(
      toBotGuests(w).map((item) => item.name),
      ['Riley Real'],
    )
  })

  it('the deadline summary email never mentions the test party', () => {
    const { w, test } = weddingWithTestReply()
    test.lastRepliedAt = ''
    test.guests[0].replies = {}
    const email = deadlineSummaryEmail(
      w,
      overviewStats(w, NOW),
      catererCsv(w),
    )
    const text = JSON.stringify(email)
    assert.doesNotMatch(text, /Test party|Peanuts/)
  })
})

describe('the guest flow still works for the test party', () => {
  it('a reply sent through its link saves like any other', () => {
    const base = wedding()
    const { wedding: w, party: test } = addTestParty(base, fresh)
    const sent = applyHousehold(w, test.token, {
      email: '',
      note: '',
      final: true,
      today: '2027-05-20',
      now: '2027-05-20T12:00:00.000Z',
      guests: test.guests.map((item) => ({
        id: item.id,
        replies: { ceremony: 'attending' as const },
        meal: 'Prime rib',
        dietary: [],
        dietaryNote: '',
        song: 'Our Song – Some Artist',
        plusOneName: '',
      })),
      removePlusOneIds: [],
      addPlusOne: null,
    })
    if (!sent.ok) throw new Error(sent.error)
    assert.equal(sent.party.isTest, true)
    assert.ok(sent.party.lastRepliedAt)
    // …and the saved reply still counts nowhere.
    const stats = overviewStats(sent.wedding, NOW)
    assert.equal(stats.guests, 0)
    assert.equal(stats.attending, 0)
  })
})

describe('the guest-list save and the test party', () => {
  it('a list save that never mentions it carries it through, flagged', () => {
    const { w, test } = weddingWithTestReply()
    const rows: GuestListRow[] = [
      {
        id: w.parties[0].guests[0].id,
        name: 'Riley Real',
        partyId: w.parties[0].id,
        plusOneAllowed: false,
        isChild: false,
      },
    ]
    const saved = confirmGuestList(w, rows, null, fresh)
    if (!saved.ok) throw new Error(saved.error)
    const kept = testPartyOf(saved.wedding)
    assert.equal(kept?.id, test.id)
    assert.equal(kept?.isTest, true)
    assert.equal(saved.wedding.parties.length, 2)
  })
})
