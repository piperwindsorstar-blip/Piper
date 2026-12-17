import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catererSheet } from './caterer.ts'
import { sampleWedding } from './demo.ts'
import { catererCsv, overviewStats } from './model.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import { emptySeating } from './seating.ts'

function guest(partial: Partial<RsvpGuest> & { id: string }): RsvpGuest {
  return {
    firstName: partial.id,
    lastName: 'Guest',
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
    ...partial,
  }
}

function party(partial: Partial<RsvpParty> & { id: string }): RsvpParty {
  return {
    name: partial.id,
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: `tok-${partial.id}`,
    lastRepliedAt: '2026-12-17T22:41:00.000Z',
    phoneReply: false,
    isTest: false,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    lateReplyAt: '',
    replyRevision: 1,
    draftReply: null,
    plusOneAllowed: false,
    eventIds: ['ceremony'],
    guests: [],
    ...partial,
  }
}

function weddingWith(parties: RsvpParty[], options?: string[]): RsvpWedding {
  const base = sampleWedding()
  return {
    ...base,
    parties,
    questions: options
      ? base.questions.map((question) =>
          question.type === 'choice' ? { ...question, options } : question,
        )
      : base.questions,
  }
}

describe("M4 — one kids' count on the caterer sheet", () => {
  const wedding = weddingWith(
    [
      party({
        id: 'mixed',
        name: 'Mixed party',
        guests: [
          guest({ id: 'beefy', firstName: 'Bea', meal: 'Beef' }),
          guest({ id: 'kidpicker', firstName: 'Kip', meal: 'Kids' }),
          guest({ id: 'child1', firstName: 'Cam', isChild: true }),
          guest({
            id: 'child2',
            firstName: 'Dot',
            isChild: true,
            meal: 'Kids',
          }),
          guest({
            id: 'away',
            firstName: 'Ash',
            isChild: true,
            replies: { ceremony: 'declined' },
          }),
          guest({ id: 'undecided', firstName: 'Uma' }),
        ],
      }),
    ],
    ['Beef', 'Chicken', 'Vegetarian', 'Kids'],
  )

  it('merges children and "Kids" pickers into a single kids line that adds up', () => {
    const sheet = catererSheet(wedding, emptySeating())
    assert.equal(sheet.attending, 5)
    assert.equal(
      sheet.meals.reduce((sum, meal) => sum + meal.total, 0),
      sheet.attending,
      'every attending guest is counted in exactly one meal row',
    )
    assert.equal(
      sheet.meals.reduce((sum, meal) => sum + meal.adults, 0),
      sheet.adults,
      'the adults column still adds up',
    )
    assert.equal(
      sheet.meals.reduce((sum, meal) => sum + meal.kids, 0),
      sheet.kids,
      'the kids column still adds up',
    )
    const kidsRows = sheet.meals.filter(
      (meal) => meal.meal === "Kids' meal" || meal.meal === 'Kids',
    )
    assert.equal(kidsRows.length, 1, 'exactly one kids line on the sheet')
    assert.deepEqual(kidsRows[0], {
      code: 'K',
      meal: "Kids' meal",
      adults: 1,
      kids: 2,
      total: 3,
    })
    const beef = sheet.meals.find((meal) => meal.meal === 'Beef')
    assert.deepEqual(beef, {
      code: 'A',
      meal: 'Beef',
      adults: 1,
      kids: 0,
      total: 1,
    })
    const notChosen = sheet.meals.find((meal) => meal.meal === 'Not chosen yet')
    assert.equal(notChosen?.total, 1, 'the not-chosen row is untouched')
  })

  it('marks the Kids picker and the children with the same K code and plate name', () => {
    const sheet = catererSheet(wedding, emptySeating())
    const everyone = [
      ...sheet.tables.flatMap((group) => group.guests),
      ...sheet.unseated,
    ]
    const byId = new Map(everyone.map((person) => [person.id, person]))
    assert.equal(byId.get('kidpicker')?.code, 'K')
    assert.equal(byId.get('kidpicker')?.meal, "Kids' meal")
    assert.equal(byId.get('child1')?.code, 'K')
    assert.equal(byId.get('child2')?.code, 'K')
    assert.equal(byId.get('beefy')?.code, 'A')
    assert.equal(byId.get('undecided')?.code, '–')
  })

  it('makes the caterer CSV tally with the sheet', () => {
    const sheet = catererSheet(wedding, emptySeating())
    const csv = catererCsv(wedding)
    const mealCells = csv
      .split('\r\n')
      .slice(1)
      .filter(Boolean)
      .map((row) => row.split(',')[3])
    const kidsCount = mealCells.filter((meal) => meal === "Kids' meal").length
    const kidsRow = sheet.meals.find((meal) => meal.code === 'K')
    assert.equal(kidsCount, kidsRow?.total)
    assert.ok(!mealCells.includes('Kids'), 'no bare "Kids" category in the CSV')
    assert.equal(mealCells.filter((meal) => meal === 'Beef').length, 1)
  })
})

describe('M3 — Replies shows plus-ones, allergies, and the full reply', () => {
  const wedding = weddingWith([
    party({
      id: 'price',
      name: 'Jordan Price',
      note: "Can't wait to celebrate!",
      seatingNote: 'Near the door, please',
      gettingHome: 'Taxi or rideshare',
      guests: [
        guest({
          id: 'jordan',
          firstName: 'Jordan',
          lastName: 'Price',
          meal: 'Chicken',
          dietary: ['Nut allergy'],
          dietaryNote: 'shellfish',
          plusOneAllowed: true,
        }),
        guest({
          id: 'plusone',
          firstName: 'Test',
          lastName: 'Plusone',
          isPlusOne: true,
          plusOneOf: 'jordan',
          meal: 'Beef',
          songTitle: 'Draft Probe',
          songArtist: 'Artist',
        }),
      ],
    }),
  ])
  const stats = overviewStats(wedding, Date.parse('2026-12-17T23:00:00.000Z'))
  const latest = stats.latest[0]

  it('names everyone in the party on the row, plus-one marked', () => {
    assert.ok(latest)
    assert.deepEqual(
      latest.people.map((person) => [person.name, person.plusOne]),
      [
        ['Jordan Price', false],
        ['Test Plusone', true],
      ],
    )
  })

  it('carries the allergies on the row', () => {
    assert.ok(latest)
    assert.equal(latest.allergies.length, 1)
    assert.match(latest.allergies[0] ?? '', /Jordan Price/)
    assert.match(latest.allergies[0] ?? '', /shellfish/)
  })

  it('expands to the full reply detail', () => {
    assert.ok(latest)
    const detail = latest.detail
    assert.match(detail.repliedAt, /Dec 17/)
    assert.match(detail.repliedAt, /5:41/)
    const lead = detail.people.find((person) => person.name === 'Jordan Price')
    assert.equal(lead?.status, 'Attending')
    assert.equal(lead?.meal, 'Chicken')
    assert.match(lead?.allergy ?? '', /shellfish/)
    const plus = detail.people.find((person) => person.name === 'Test Plusone')
    assert.equal(plus?.plusOne, true)
    assert.equal(plus?.status, 'Attending')
    assert.equal(plus?.meal, 'Beef')
    assert.deepEqual(detail.songs, [
      { label: 'Draft Probe – Artist', by: 'Test Plusone' },
    ])
    assert.equal(detail.note, "Can't wait to celebrate!")
    assert.equal(detail.seatingNote, 'Near the door, please')
    assert.equal(detail.gettingHome, 'Taxi or rideshare')
  })
})
