import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  dietaryTally,
  handoffBadges,
  homeSteps,
  manageHomePhase,
  partyHasDietary,
  partyHasNotes,
  seatingSummary,
  songHandoffLine,
  unseatedPartyIds,
} from './home.ts'
import { blankWedding, overviewStats, songKey } from './model.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import { emptySeating } from './seating.ts'
import type { SeatingPlan } from './seating.ts'

/** A wedding around fixed dates: deadline Jun 10, wedding Jun 19, 2027. */
function wedding(patch: Partial<RsvpWedding> = {}): RsvpWedding {
  const base = blankWedding({
    slug: 'home-test',
    partnerOne: 'Alex',
    partnerTwo: 'Jordan',
    email: 'alex@example.com',
    eventDate: '2027-06-19',
    venue: 'The Barn',
    priceCents: 0,
    priceKind: 'standalone',
    inviteCode: 'HOME1',
  })
  base.deadline = '2027-06-10'
  base.catererDeadline = '2027-06-12'
  return { ...base, ...patch }
}

let guestSeq = 0
function guest(patch: Partial<RsvpGuest> = {}): RsvpGuest {
  guestSeq += 1
  return {
    id: `g${guestSeq}`,
    firstName: 'Guest',
    lastName: `${guestSeq}`,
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
  return {
    id: `p-${guests.map((item) => item.id).join('-')}`,
    name: 'Party',
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: 'tok',
    lastRepliedAt: '',
    lateReplyAt: '',
    replyRevision: 0,
    draftReply: null,
    phoneReply: false,
    isTest: false,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    plusOneAllowed: false,
    eventIds: ['ceremony'],
    guests,
    ...patch,
  }
}

/** A party whose guests all answered the ceremony event one way. */
function repliedParty(
  statuses: ('attending' | 'declined')[],
  patch: Partial<RsvpParty> = {},
): RsvpParty {
  const guests = statuses.map((status) =>
    guest({ replies: { ceremony: status } }),
  )
  return party(guests, { lastRepliedAt: '2027-05-01T00:00:00Z', ...patch })
}

function statsOf(w: RsvpWedding) {
  return overviewStats(w, Date.parse('2027-05-20T00:00:00Z'))
}

describe('manage home phases', () => {
  it('no guests yet is the setup phase, however close the wedding is', () => {
    const w = wedding()
    assert.equal(manageHomePhase(w, statsOf(w), '2027-05-20'), 'setup')
    assert.equal(manageHomePhase(w, statsOf(w), '2027-06-15'), 'setup')
  })

  it('collecting while the deadline is ahead', () => {
    const w = wedding({ parties: [repliedParty(['attending'])] })
    assert.equal(manageHomePhase(w, statsOf(w), '2027-05-20'), 'collecting')
    // The deadline day itself still collects.
    assert.equal(manageHomePhase(w, statsOf(w), '2027-06-10'), 'collecting')
  })

  it('after-deadline once the deadline passes, more than a week out', () => {
    const w = wedding({ parties: [repliedParty(['attending'])] })
    assert.equal(manageHomePhase(w, statsOf(w), '2027-06-11'), 'after-deadline')
  })

  it('final week from 7 days out through the day itself', () => {
    const w = wedding({ parties: [repliedParty(['attending'])] })
    assert.equal(manageHomePhase(w, statsOf(w), '2027-06-12'), 'final-week')
    assert.equal(manageHomePhase(w, statsOf(w), '2027-06-19'), 'final-week')
    // 8 days out is still after-deadline, not final week.
    assert.equal(manageHomePhase(w, statsOf(w), '2027-06-11'), 'after-deadline')
  })

  it('after once the wedding day is behind us', () => {
    const w = wedding({ parties: [repliedParty(['attending'])] })
    assert.equal(manageHomePhase(w, statsOf(w), '2027-06-20'), 'after')
  })
})

describe('seating summary', () => {
  it('counts only attending guests who hold a seat', () => {
    const coming = repliedParty(['attending', 'attending'])
    const declined = repliedParty(['declined'])
    const waiting = party([guest(), guest()])
    const w = wedding({ parties: [coming, declined, waiting] })
    const plan: SeatingPlan = emptySeating()
    plan.tables = [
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
    ]
    // Seat both attending guests, the declined guest (seat kept after a
    // decline — must NOT count), and one waiting guest (never counts).
    const [a1, a2] = coming.guests
    plan.seats = {
      [a1!.id]: { tableId: 't1', seat: 0 },
      [a2!.id]: { tableId: 't1', seat: 1 },
      [declined.guests[0]!.id]: { tableId: 't1', seat: 2 },
      [waiting.guests[0]!.id]: { tableId: 't1', seat: 3 },
    }
    assert.deepEqual(seatingSummary(w, plan), { tables: 1, seated: 2 })
  })

  it('no plan yet reads as zeroes', () => {
    const w = wedding({ parties: [repliedParty(['attending'])] })
    assert.deepEqual(seatingSummary(w, null), { tables: 0, seated: 0 })
  })
})

describe('dietary tally', () => {
  it('counts pills for attending guests only, split by kind', () => {
    const coming = repliedParty(['attending', 'attending'])
    coming.guests[0]!.dietary = ['Nut allergy']
    coming.guests[1]!.dietary = ['Nut allergy', 'Gluten-free']
    const declined = repliedParty(['declined'])
    declined.guests[0]!.dietary = ['Nut allergy']
    const w = wedding({ parties: [coming, declined] })
    assert.deepEqual(dietaryTally(w), {
      preferences: [{ label: 'Gluten-free', count: 1 }],
      allergies: [{ label: 'Nut allergy', count: 2 }],
    })
  })

  it('counts allergy text as an allergy, and a stop-word note nowhere', () => {
    const coming = repliedParty(['attending', 'attending', 'attending'])
    coming.guests[0]!.dietaryNote = 'no shellfish'
    coming.guests[1]!.dietaryNote = 'no shellfish'
    coming.guests[2]!.dietaryNote = 'none'
    const w = wedding({ parties: [coming] })
    assert.deepEqual(dietaryTally(w), {
      preferences: [],
      allergies: [{ label: 'no shellfish', count: 2 }],
    })
  })
})

describe('home step lines', () => {
  it('setup phase leads with Your page and empty lines', () => {
    const w = wedding()
    const { lead, steps } = homeSteps(w, statsOf(w), { tables: 0, seated: 0 }, '2027-05-20')
    assert.equal(lead, 'your-page')
    assert.equal(steps[1]!.status, 'Add your parties to get started')
    assert.equal(steps[3]!.status, 'Starts once replies come in')
  })

  it('collecting leads with Replies and real counts', () => {
    const coming = repliedParty(['attending', 'attending', 'declined'])
    const waiting = party([guest(), guest()])
    const w = wedding({ parties: [coming, waiting] })
    const { lead, steps } = homeSteps(w, statsOf(w), { tables: 0, seated: 0 }, '2027-05-20')
    assert.equal(lead, 'replies')
    assert.equal(steps[1]!.status, '5 added · in 2 parties')
    assert.equal(steps[2]!.status, "2 coming · 1 can't · 2 waiting")
    assert.equal(steps[2]!.sub, '3 of 5 guests have replied')
    assert.equal(steps[4]!.status, 'Caterer sheet is ready — as a draft for now')
  })

  it('after the deadline, Seating leads; all seated finishes the lines', () => {
    const coming = repliedParty(['attending', 'attending'])
    const w = wedding({ parties: [coming] })
    const partial = homeSteps(w, statsOf(w), { tables: 1, seated: 1 }, '2027-06-11')
    assert.equal(partial.lead, 'seating')
    assert.equal(partial.steps[3]!.status, '1 of 2 coming guests seated')
    const full = homeSteps(w, statsOf(w), { tables: 1, seated: 2 }, '2027-06-11')
    assert.equal(full.steps[3]!.status, 'Everyone coming has a seat')
    assert.equal(full.steps[4]!.status, 'Caterer sheet is final')
    assert.equal(full.steps[4]!.done, true)
  })
})

describe('handoff badges', () => {
  it('draft while anyone coming is unseated; the caption counts them', () => {
    const coming = repliedParty(['attending', 'attending', 'attending'])
    const w = wedding({ parties: [coming] })
    const badges = handoffBadges(w, statsOf(w), { tables: 1, seated: 1 }, '2027-06-15')
    assert.equal(badges.caterer.label, 'DRAFT — 2 NOT SEATED YET')
    assert.equal(badges.escort.label, 'DRAFT — 2 NOT SEATED YET')
    assert.equal(badges.caption, 'Draft — 2 coming guests still need a seat')
  })

  it('final once everyone coming is seated; waiting guests are named as not included', () => {
    const coming = repliedParty(['attending', 'attending'])
    const waiting = party([guest()])
    const w = wedding({ parties: [coming, waiting] })
    const badges = handoffBadges(w, statsOf(w), { tables: 1, seated: 2 }, '2027-06-15')
    assert.equal(badges.caterer.label, 'FINAL')
    assert.equal(badges.songs.label, 'READY')
    assert.equal(badges.caption, 'Final for 2 coming · 1 not included')
  })

  it('the song list turns FINAL when the couple locked the count', () => {
    const coming = repliedParty(['attending'])
    const waiting = party([guest()])
    const w = wedding({
      parties: [coming, waiting],
      countsLockedAt: '2027-06-11T00:00:00Z',
    })
    const badges = handoffBadges(w, statsOf(w), { tables: 1, seated: 1 }, '2027-06-15')
    assert.equal(badges.songs.label, 'FINAL')
    assert.equal(badges.caption, 'Final for 1 coming · 1 not included')
  })
})

describe('song hand-off line', () => {
  function songParty(titles: string[]): RsvpParty {
    const guests = titles.map((title) =>
      guest({
        replies: { ceremony: 'attending' },
        songTitle: title,
        songArtist: 'The Band',
      }),
    )
    return party(guests, { lastRepliedAt: '2027-05-01T00:00:00Z' })
  }

  it('no requests yet says so', () => {
    const w = wedding({ parties: [repliedParty(['attending'])] })
    assert.equal(
      songHandoffLine(w),
      'No guest requests yet — they land here as replies come in.',
    )
  })

  it('unmarked requests point at the marking screen', () => {
    const w = wedding({ parties: [songParty(['One', 'Two'])] })
    assert.equal(
      songHandoffLine(w),
      '2 guest requests — mark the must-plays and no-plays on Song requests',
    )
  })

  it('both mark kinds read as the mockup line', () => {
    const w = wedding({ parties: [songParty(['One', 'Two'])] })
    w.songStatus = {
      [songKey('One', 'The Band')]: 'must',
      [songKey('Two', 'The Band')]: 'no',
    }
    assert.equal(
      songHandoffLine(w),
      '2 guest requests, with must-play and no-play marks',
    )
  })

  it('a single mark kind is counted on its own', () => {
    const w = wedding({ parties: [songParty(['One', 'Two', 'Three'])] })
    w.songStatus = { [songKey('Two', 'The Band')]: 'must' }
    assert.equal(songHandoffLine(w), '3 guest requests, with 1 marked must-play')
  })
})

describe('guests screen answer filters', () => {
  it('dietary matches a pill or a free-text note on any guest in the party', () => {
    const pill = repliedParty(['attending'])
    pill.guests[0]!.dietary = ['Nut allergy']
    assert.equal(partyHasDietary(pill), true)
    const noteOnly = repliedParty(['attending'])
    noteOnly.guests[0]!.dietaryNote = 'No cilantro, please'
    assert.equal(partyHasDietary(noteOnly), true)
    const plain = repliedParty(['attending'])
    plain.guests[0]!.meal = 'Prime rib'
    assert.equal(partyHasDietary(plain), false)
    const waiting = party([guest({ dietary: ['Vegan'] })])
    assert.equal(partyHasDietary(waiting), true)
  })

  it('notes matches the seating note, getting home, or a dietary note — not meals or songs', () => {
    const seating = repliedParty(['attending'], {
      seatingNote: 'Near the dance floor, please',
    })
    assert.equal(partyHasNotes(seating), true)
    const home = repliedParty(['attending'], { gettingHome: 'Shuttle' })
    assert.equal(partyHasNotes(home), true)
    const dietaryNote = repliedParty(['attending'])
    dietaryNote.guests[0]!.dietaryNote = 'Allergic to peanuts'
    assert.equal(partyHasNotes(dietaryNote), true)
    const answersOnly = repliedParty(['attending'])
    answersOnly.guests[0]!.meal = 'Wild salmon'
    answersOnly.guests[0]!.songTitle = 'Dancing Queen'
    answersOnly.guests[0]!.songArtist = 'ABBA'
    answersOnly.guests[0]!.dietary = ['Nut allergy']
    assert.equal(partyHasNotes(answersOnly), false)
    assert.equal(partyHasNotes(repliedParty(['attending'])), false)
  })

  it('unseated matches a party with a coming guest holding no seat, and only that party', () => {
    const seated = repliedParty(['attending', 'attending'])
    const partial = repliedParty(['attending', 'attending'])
    const untouched = repliedParty(['attending'])
    const declined = repliedParty(['declined'])
    const waiting = party([guest(), guest()])
    const w = wedding({
      parties: [seated, partial, untouched, declined, waiting],
    })
    const plan: SeatingPlan = emptySeating()
    plan.seats = {
      [seated.guests[0]!.id]: { tableId: 't1', seat: 0 },
      [seated.guests[1]!.id]: { tableId: 't1', seat: 1 },
      [partial.guests[0]!.id]: { tableId: 't1', seat: 2 },
      // A seat kept after a decline, and one for a guest still waiting,
      // never put their parties on the chip.
      [declined.guests[0]!.id]: { tableId: 't1', seat: 3 },
    }
    assert.deepEqual(unseatedPartyIds(w, plan), [partial.id, untouched.id])
  })

  it('unseated with no plan yet matches every party with a coming guest', () => {
    const coming = repliedParty(['attending'])
    const declined = repliedParty(['declined'])
    const waiting = party([guest()])
    const w = wedding({ parties: [coming, declined, waiting] })
    assert.deepEqual(unseatedPartyIds(w, null), [coming.id])
    assert.deepEqual(unseatedPartyIds(w, emptySeating()), [coming.id])
  })
})
