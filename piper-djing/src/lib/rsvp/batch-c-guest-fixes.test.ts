import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { catererSheet } from './caterer.ts'
import { sampleWedding } from './demo.ts'
import { confirmationEmail, replyNoticeEmail } from './emails.ts'
import { dietaryTally } from './home.ts'
import {
  applyHousehold,
  catererCsv,
  overviewStats,
  parseWedding,
} from './model.ts'
import type { HouseholdPatch, RsvpParty, RsvpWedding } from './model.ts'
import { emptySeating } from './seating.ts'

/**
 * Batch C (Dec 17, 2026), Martin's rulings from the Claude live test:
 *
 * G10 — a plus-one gets the dietary-preference field too, matching a
 * named guest; preference and allergy stay separate fields. The
 * plus-one's answers ride the same guest record and the same
 * `dietary` list every other guest uses, so every surface that
 * reads a guest's dietary preference — the Manage tallies, the
 * caterer sheet and CSV, the confirmation email, the Replies
 * detail — includes plus-ones exactly as named guests.
 *
 * G12 — the guest's confirmation email repeats their song request
 * back to them, per person, in the text and the HTML alike.
 */

const NOW = '2026-10-11T23:00:00.000Z'
const STATS_AT = Date.parse(NOW)

function thompson(wedding: RsvpWedding): RsvpParty {
  const party = wedding.parties.find((item) => item.id === 'thompson')
  assert.ok(party)
  return party
}

function patch(overrides: Partial<HouseholdPatch> = {}): HouseholdPatch {
  return {
    email: 'william@example.com',
    note: '',
    seatingNote: '',
    gettingHome: '',
    final: true,
    today: '2026-10-11',
    now: NOW,
    guests: [
      {
        id: 'william',
        replies: { ceremony: 'attending' },
        meal: 'Prime rib',
        dietary: [],
        dietaryNote: '',
        song: '',
        plusOneName: '',
      },
    ],
    removePlusOneIds: [],
    addPlusOne: null,
    plusOnes: [
      {
        id: 'alex',
        hostId: 'william',
        name: 'Alex Kim',
        meal: 'Wild salmon',
        dietary: ['Gluten-free'],
        dietaryNote: '',
      },
    ],
    ...overrides,
  }
}

describe('G10 — a plus-one’s dietary preference is a guest’s like any other', () => {
  it('lands on the plus-one’s record, filtered to the couple’s pills', () => {
    const result = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({
        plusOnes: [
          {
            id: 'alex',
            hostId: 'william',
            name: 'Alex Kim',
            meal: 'Wild salmon',
            // One offered pill and one the couple never offered.
            dietary: ['Gluten-free', 'Keto'],
            dietaryNote: '',
          },
        ],
      }),
    )
    assert.ok(result.ok)
    const plus = thompson(result.wedding).guests.find(
      (guest) => guest.id === 'alex',
    )
    assert.ok(plus)
    assert.equal(plus.isPlusOne, true)
    assert.deepEqual(plus.dietary, ['Gluten-free'])
  })

  it('an older client that sends no dietary keeps none', () => {
    const result = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({
        plusOnes: [
          {
            id: 'alex',
            hostId: 'william',
            name: 'Alex Kim',
            meal: 'Wild salmon',
            dietaryNote: 'Peanuts',
          },
        ],
      }),
    )
    assert.ok(result.ok)
    const plus = thompson(result.wedding).guests.find(
      (guest) => guest.id === 'alex',
    )
    assert.ok(plus)
    assert.deepEqual(plus.dietary, [])
    assert.equal(plus.dietaryNote, 'Peanuts')
  })

  it('shows on the caterer sheet, the CSV, the tallies and the Replies detail', () => {
    const result = applyHousehold(sampleWedding(), 'thompson', patch())
    assert.ok(result.ok)
    const wedding = result.wedding

    const sheet = catererSheet(wedding, emptySeating())
    const onSheet = sheet.dietary.find((guest) => guest.name === 'Alex Kim')
    assert.ok(onSheet)
    assert.equal(onSheet.dietary, 'Gluten-free')
    assert.equal(onSheet.allergy, '')

    const csv = catererCsv(wedding)
    const row = csv.split('\n').find((line) => line.includes('Alex Kim'))
    assert.ok(row)
    assert.match(row, /Gluten-free/)

    const tally = dietaryTally(wedding)
    // Elizabeth Miller already carries Gluten-free in the fixture;
    // the plus-one's pill counts alongside hers, like any guest's.
    assert.deepEqual(
      tally.preferences.find((item) => item.label === 'Gluten-free'),
      { label: 'Gluten-free', count: 2 },
    )

    const latest = overviewStats(wedding, STATS_AT).latest.find(
      (item) => item.partyId === 'thompson',
    )
    assert.ok(latest)
    const person = latest.detail.people.find((item) => item.name === 'Alex Kim')
    assert.ok(person)
    assert.equal(person.plusOne, true)
    assert.equal(person.dietary, 'Gluten-free')
  })

  it('survives the draft round trip, store parse included', () => {
    const drafted = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ draft: true, final: false }),
    )
    assert.ok(drafted.ok)
    assert.deepEqual(thompson(drafted.wedding).draftReply?.plusOnes, [
      {
        id: 'alex',
        hostId: 'william',
        name: 'Alex Kim',
        meal: 'Wild salmon',
        dietary: ['Gluten-free'],
        dietaryNote: '',
      },
    ])
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(drafted.wedding)),
      drafted.wedding.slug,
    )
    assert.ok(parsed)
    assert.deepEqual(thompson(parsed).draftReply?.plusOnes[0]?.dietary, [
      'Gluten-free',
    ])
  })

  it('the form state carries it: initialPlus, the patch and the pills', () => {
    const source = readFileSync(
      new URL('../../components/rsvp/household.tsx', import.meta.url),
      'utf8',
    )
    // An existing plus-one's saved answers pre-fill the draft…
    assert.match(source, /dietary: \[\.\.\.existing\.dietary\]/)
    // …a saved draft's plus-one answers do too…
    assert.match(source, /dietary: \[\.\.\.\(extra\.dietary \?\? \[\]\)\]/)
    // …the form sends them with the plus-one…
    assert.match(source, /dietary: draftPlus\.dietary/)
    // …and the plus-one section renders the preference pills.
    const plusOneFields = source.slice(source.indexOf('function PlusOneFields'))
    assert.match(plusOneFields, /Dietary preference/)
    assert.match(plusOneFields, /draft\.dietary\.includes\(diet\)/)
  })
})

describe('G12 — the confirmation email repeats the song request back', () => {
  const url = 'https://piperpweddingdj.services/rsvp/sarah-and-michael/p/token'

  it('names each attending guest’s song, in the text and the HTML', () => {
    const wedding = sampleWedding()
    const party = wedding.parties[0]
    assert.ok(party)
    const email = confirmationEmail(wedding, party, url)
    assert.match(
      email.text,
      /Elizabeth Miller — Attending · Wild salmon · Gluten-free · Song: September – Earth, Wind & Fire/,
    )
    // The plus-one's song is read back too, under his own name.
    assert.match(email.text, /Jordan Lee — .*Song: Dancing Queen – ABBA/)
    // In the card the song is a labelled row in the guest's panel:
    // the Song label, then the song itself as the row's value.
    assert.match(email.html, />Song</)
    assert.match(email.html, />September – Earth, Wind &amp; Fire</)
    assert.match(email.html, />Dancing Queen – ABBA</)
  })

  it('a declined guest’s song is not read back', () => {
    const wedding = sampleWedding()
    const party = wedding.parties[0]
    assert.ok(party)
    const david = party.guests.find((guest) => guest.id === 'david')
    assert.ok(david)
    // David is not coming at all, but a song sits on his record.
    david.replies = { ceremony: 'declined', brunch: 'declined' }
    david.songTitle = 'My Way'
    david.songArtist = 'Frank Sinatra'
    const email = confirmationEmail(wedding, party, url)
    assert.doesNotMatch(email.text, /My Way/)
    assert.doesNotMatch(email.html, /My Way/)
  })

  it('the couple’s reply notice keeps its old lines — no song added there', () => {
    const wedding = sampleWedding()
    const party = wedding.parties[0]
    assert.ok(party)
    const email = replyNoticeEmail(
      wedding,
      party,
      overviewStats(wedding, STATS_AT),
      url,
    )
    assert.doesNotMatch(email.text, /Song:/)
    assert.doesNotMatch(email.html, />Song</)
  })
})
