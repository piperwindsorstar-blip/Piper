import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catererSheet } from './caterer.ts'
import { sampleWedding } from './demo.ts'
import { partyHasDietary, partyHasNotes } from './home.ts'
import {
  allergyParts,
  applyCoupleReply,
  applyHousehold,
  catererCsv,
  countingDietaryNote,
  dietaryLine,
  dietaryNoteCounts,
  guestCsv,
  isAllergyPill,
  parseWedding,
  partiesChangedSinceExport,
  partyChangedSinceExport,
  preferencePills,
  seatingCsv,
  songCsv,
} from './model.ts'
import type { HouseholdPatch, RsvpWedding } from './model.ts'
import {
  emptySeating,
  escortCardCsv,
  seatParty,
  seatableGuests,
  tableView,
} from './seating.ts'
import type { SeatingPlan } from './seating.ts'

/**
 * Pass F (Dec 17, 2026, as re-ruled by Martin the same day): dietary
 * hygiene, and the two-field split. The reply form asks "Dietary
 * preference" (the couple's pills) and "Allergies" (free text) as
 * separate fields, and every allergy is treated as serious — there
 * is no severity flag anywhere.
 *
 * Hygiene: a note that says nothing ("none", "n/a", "no allergies")
 * is not an answer — it flags nothing, tallies nothing, prints
 * nowhere. The match is exact, so "no nuts" still counts.
 *
 * The split is drawn at read time over the stored combined model
 * (pills + one note): an allergy-named pill ("Nut allergy") is an
 * allergy, every other pill is a preference, and the note is the
 * allergy field's text. Nothing stored is rewritten or dropped.
 *
 * The GOLDENS were captured from the code BEFORE this pass, on the
 * demo wedding: the exports that the split does not touch must match
 * them byte for byte, and the caterer CSV must match its golden plus
 * exactly one thing — the new Allergies column (empty throughout the
 * demo wedding, which holds no allergy answers).
 */
const GOLDENS = {
  "catererCsv": "﻿Name,Party,Event,Meal,Dietary,Child,Changed since last export\r\nElizabeth Miller,The Miller Family,Ceremony & reception,Wild salmon,Gluten-free,,\r\nElizabeth Miller,The Miller Family,Sunday brunch,Wild salmon,Gluten-free,,\r\nDavid Miller,The Miller Family,Ceremony & reception,Prime rib,,,\r\nJordan Lee,The Miller Family,Ceremony & reception,Vegetarian risotto,Vegetarian,,\r\nChidi Okafor,\"Okafor, Chidi & Ada\",Ceremony & reception,Prime rib,,,\r\nAda Okafor,\"Okafor, Chidi & Ada\",Ceremony & reception,Wild salmon,,,\r\nRose Harrington,Rose Harrington,Ceremony & reception,Prime rib,,,",
  "guestCsv": "﻿Name,Party,Event,Status,Email,Child\r\nElizabeth Miller,The Miller Family,Ceremony & reception,attending,liz.miller@example.com,\r\nElizabeth Miller,The Miller Family,Sunday brunch,attending,liz.miller@example.com,\r\nDavid Miller,The Miller Family,Ceremony & reception,attending,liz.miller@example.com,\r\nDavid Miller,The Miller Family,Sunday brunch,declined,liz.miller@example.com,\r\nNora Miller,The Miller Family,Ceremony & reception,declined,liz.miller@example.com,yes\r\nNora Miller,The Miller Family,Sunday brunch,pending,liz.miller@example.com,yes\r\nJordan Lee,The Miller Family,Ceremony & reception,attending,liz.miller@example.com,\r\nJordan Lee,The Miller Family,Sunday brunch,pending,liz.miller@example.com,\r\nChidi Okafor,\"Okafor, Chidi & Ada\",Ceremony & reception,attending,ada@example.com,\r\nAda Okafor,\"Okafor, Chidi & Ada\",Ceremony & reception,attending,ada@example.com,\r\nWilliam Thompson,\"Thompson, William\",Ceremony & reception,pending,william@example.com,\r\nRose Harrington,Rose Harrington,Ceremony & reception,attending,,",
  "seatingCsv": "﻿Party,Guest,Child,Event\r\nThe Miller Family,Elizabeth Miller,,Ceremony & reception\r\nThe Miller Family,Elizabeth Miller,,Sunday brunch\r\nThe Miller Family,David Miller,,Ceremony & reception\r\nThe Miller Family,Jordan Lee,,Ceremony & reception\r\n\"Okafor, Chidi & Ada\",Chidi Okafor,,Ceremony & reception\r\n\"Okafor, Chidi & Ada\",Ada Okafor,,Ceremony & reception\r\nRose Harrington,Rose Harrington,,Ceremony & reception",
  "songCsv": "﻿Song,Artist,Requests,Requested by,Status\r\nSeptember,\"Earth, Wind & Fire\",2,\"Elizabeth Miller, Ada Okafor\",must\r\nDancing Queen,ABBA,1,Jordan Lee,must\r\nWagon Wheel,Darius Rucker,1,Rose Harrington,queued",
  "escortCardCsv": "﻿Guest,Party,Table,Seat\r\nAda Okafor,\"Okafor, Chidi & Ada\",Table 1,5\r\nChidi Okafor,\"Okafor, Chidi & Ada\",Table 1,4\r\nDavid Miller,The Miller Family,Table 1,2\r\nElizabeth Miller,The Miller Family,Table 1,1\r\nJordan Lee,The Miller Family,Table 1,3\r\nRose Harrington,Rose Harrington,Table 1,6",
  "catererSheet": {
    "couple": "Sarah & Michael",
    "dateLabel": "Saturday, June 12, 2027",
    "venue": "The Glenhyrst Gardens, Brantford ON",
    "address": "20 Ava Rd, Brantford ON",
    "deadline": "May 8",
    "attending": 6,
    "adults": 6,
    "kids": 0,
    "meals": [
      {
        "code": "A",
        "meal": "Prime rib",
        "adults": 3,
        "kids": 0,
        "total": 3
      },
      {
        "code": "B",
        "meal": "Wild salmon",
        "adults": 2,
        "kids": 0,
        "total": 2
      },
      {
        "code": "C",
        "meal": "Vegetarian risotto",
        "adults": 1,
        "kids": 0,
        "total": 1
      }
    ],
    "dietary": [
      {
        "id": "liz",
        "name": "Elizabeth Miller",
        "party": "The Miller Family",
        "child": false,
        "meal": "Wild salmon",
        "dietary": "Gluten-free",
        "table": "Table 1",
        "seat": 1,
        "code": "B"
      },
      {
        "id": "jordan",
        "name": "Jordan Lee",
        "party": "The Miller Family",
        "child": false,
        "meal": "Vegetarian risotto",
        "dietary": "Vegetarian",
        "table": "Table 1",
        "seat": 3,
        "code": "C"
      }
    ],
    "tables": [
      {
        "table": "Table 1",
        "guests": [
          {
            "id": "liz",
            "name": "Elizabeth Miller",
            "party": "The Miller Family",
            "child": false,
            "meal": "Wild salmon",
            "dietary": "Gluten-free",
            "table": "Table 1",
            "seat": 1,
            "code": "B"
          },
          {
            "id": "david",
            "name": "David Miller",
            "party": "The Miller Family",
            "child": false,
            "meal": "Prime rib",
            "dietary": "",
            "table": "Table 1",
            "seat": 2,
            "code": "A"
          },
          {
            "id": "jordan",
            "name": "Jordan Lee",
            "party": "The Miller Family",
            "child": false,
            "meal": "Vegetarian risotto",
            "dietary": "Vegetarian",
            "table": "Table 1",
            "seat": 3,
            "code": "C"
          },
          {
            "id": "chidi",
            "name": "Chidi Okafor",
            "party": "Okafor, Chidi & Ada",
            "child": false,
            "meal": "Prime rib",
            "dietary": "",
            "table": "Table 1",
            "seat": 4,
            "code": "A"
          },
          {
            "id": "ada",
            "name": "Ada Okafor",
            "party": "Okafor, Chidi & Ada",
            "child": false,
            "meal": "Wild salmon",
            "dietary": "",
            "table": "Table 1",
            "seat": 5,
            "code": "B"
          },
          {
            "id": "grandma",
            "name": "Rose Harrington",
            "party": "Rose Harrington",
            "child": false,
            "meal": "Prime rib",
            "dietary": "",
            "table": "Table 1",
            "seat": 6,
            "code": "A"
          }
        ]
      }
    ],
    "unseated": []
  },
  "catererCsvWithAllergiesColumn": "﻿Name,Party,Event,Meal,Dietary,Allergies,Child,Changed since last export\r\nElizabeth Miller,The Miller Family,Ceremony & reception,Wild salmon,Gluten-free,,,\r\nElizabeth Miller,The Miller Family,Sunday brunch,Wild salmon,Gluten-free,,,\r\nDavid Miller,The Miller Family,Ceremony & reception,Prime rib,,,,\r\nJordan Lee,The Miller Family,Ceremony & reception,Vegetarian risotto,Vegetarian,,,\r\nChidi Okafor,\"Okafor, Chidi & Ada\",Ceremony & reception,Prime rib,,,,\r\nAda Okafor,\"Okafor, Chidi & Ada\",Ceremony & reception,Wild salmon,,,,\r\nRose Harrington,Rose Harrington,Ceremony & reception,Prime rib,,,,"
}

function goldenPlan(wedding: RsvpWedding): SeatingPlan {
  let plan: SeatingPlan = {
    ...emptySeating(),
    tables: [
      { id: 't1', name: '1', shape: 'round', seats: 8, x: 200, y: 200, w: 60, h: 60, rotation: 0 },
      { id: 't2', name: '2', shape: 'round', seats: 8, x: 400, y: 200, w: 60, h: 60, rotation: 0 },
    ],
  }
  const seatable = seatableGuests(wedding)
  for (const party of wedding.parties) {
    const ids = seatable
      .filter((guest) => guest.partyId === party.id)
      .map((guest) => guest.id)
    if (ids.length === 0) continue
    const change = seatParty(plan, ids, 't1')
    assert.ok(change.ok)
    if (change.ok) plan = change.plan
  }
  return plan
}

/** The caterer sheet with the pass's one new field removed, for the golden comparison. */
function sheetWithoutAllergy(sheet: ReturnType<typeof catererSheet>) {
  const strip = <T extends { allergy: string }>(row: T) => {
    const { allergy, ...rest } = row
    void allergy
    return rest
  }
  return {
    ...sheet,
    dietary: sheet.dietary.map(strip),
    tables: sheet.tables.map((group) => ({
      ...group,
      guests: group.guests.map(strip),
    })),
    unseated: sheet.unseated.map(strip),
  }
}

function partyOf(wedding: RsvpWedding, id: string) {
  const party = wedding.parties.find((item) => item.id === id)
  assert.ok(party)
  return party
}

function guestOf(wedding: RsvpWedding, id: string) {
  const guest = wedding.parties
    .flatMap((party) => party.guests)
    .find((item) => item.id === id)
  assert.ok(guest)
  return guest
}

describe('dietary note hygiene', () => {
  it('treats the non-answers as no answer at all', () => {
    const nonAnswers = [
      'none',
      'None',
      'NONE.',
      ' none ',
      'n/a',
      'N/A',
      'na',
      'no',
      'No!',
      'no allergies',
      'No allergies.',
      'no dietary requirements',
      'nil',
      '-',
      '',
      '   ',
    ]
    for (const note of nonAnswers) {
      assert.equal(dietaryNoteCounts(note), false, JSON.stringify(note))
      assert.equal(countingDietaryNote(note), '', JSON.stringify(note))
    }
  })

  it('still counts real answers that merely start like one', () => {
    const answers = [
      'no nuts',
      'no dairy',
      'None of the above, but shellfish',
      'none of the above',
      'nut allergy',
      'no onion or garlic',
    ]
    for (const note of answers) {
      assert.equal(dietaryNoteCounts(note), true, JSON.stringify(note))
      assert.equal(countingDietaryNote(note), note.trim())
    }
  })

  it('a stop-word note does not light the Dietary or Notes chips', () => {
    const wedding = sampleWedding()
    const okafor = partyOf(wedding, 'okafor')
    guestOf(wedding, 'ada').dietaryNote = 'none'
    assert.equal(partyHasDietary(okafor), false)
    assert.equal(partyHasNotes(okafor), false)
    guestOf(wedding, 'ada').dietaryNote = 'no nuts'
    assert.equal(partyHasDietary(okafor), true)
    assert.equal(partyHasNotes(okafor), true)
  })

  it('a stop-word note prints nowhere on the caterer outputs', () => {
    const wedding = sampleWedding()
    // Rose has no pills and no note in the fixture; giving her the
    // note "none" must leave every output exactly as the golden —
    // before this pass her row read "none" in the Dietary column.
    guestOf(wedding, 'grandma').dietaryNote = 'none'
    assert.equal(catererCsv(wedding), GOLDENS.catererCsvWithAllergiesColumn)
    const sheet = catererSheet(wedding, goldenPlan(wedding))
    assert.ok(!sheet.dietary.some((guest) => guest.id === 'grandma'))
    assert.deepEqual(sheetWithoutAllergy(sheet), GOLDENS.catererSheet)
  })
})

describe('exports are byte-identical for weddings the split does not touch', () => {
  it('matches the pre-pass goldens on the demo wedding', () => {
    const wedding = sampleWedding()
    const plan = goldenPlan(wedding)
    // The one intended diff: the caterer CSV gains its Allergies
    // column, empty for every demo guest.
    assert.equal(catererCsv(wedding), GOLDENS.catererCsvWithAllergiesColumn)
    assert.equal(guestCsv(wedding), GOLDENS.guestCsv)
    assert.equal(seatingCsv(wedding), GOLDENS.seatingCsv)
    assert.equal(songCsv(wedding), GOLDENS.songCsv)
    assert.equal(escortCardCsv(plan, wedding), GOLDENS.escortCardCsv)
    const sheet = catererSheet(wedding, plan)
    assert.deepEqual(sheetWithoutAllergy(sheet), GOLDENS.catererSheet)
    for (const row of [
      ...sheet.dietary,
      ...sheet.tables.flatMap((group) => group.guests),
      ...sheet.unseated,
    ]) {
      assert.equal(row.allergy, '')
    }
  })
})

describe('the two-field split', () => {
  it('classifies pills by what they say: allergy-named is an allergy', () => {
    assert.equal(isAllergyPill('Nut allergy'), true)
    assert.equal(isAllergyPill('Peanut Allergy'), true)
    assert.equal(isAllergyPill('Allergies (any)'), true)
    assert.equal(isAllergyPill('Gluten-free'), false)
    assert.equal(isAllergyPill('Vegetarian'), false)
    assert.equal(isAllergyPill('Dairy-free'), false)
  })

  it('splits a stored answer into preferences and allergies, losing nothing', () => {
    const wedding = sampleWedding()
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Vegetarian', 'Nut allergy']
    jordan.dietaryNote = 'no shellfish'
    assert.deepEqual(preferencePills(jordan), ['Vegetarian'])
    assert.deepEqual(allergyParts(jordan), ['Nut allergy', 'no shellfish'])
    // A non-answer in the allergy field adds nothing.
    jordan.dietaryNote = 'none'
    assert.deepEqual(allergyParts(jordan), ['Nut allergy'])
    // One-line surfaces keep the fields distinguishable.
    jordan.dietaryNote = 'no shellfish'
    assert.equal(
      dietaryLine(jordan),
      'Vegetarian; ALLERGIES: Nut allergy; no shellfish',
    )
    const liz = guestOf(wedding, 'liz')
    assert.equal(dietaryLine(liz), 'Gluten-free')
    assert.deepEqual(allergyParts(liz), [])
  })

  it('puts the two fields in their own caterer CSV columns', () => {
    const wedding = sampleWedding()
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Vegetarian', 'Nut allergy']
    jordan.dietaryNote = 'no shellfish'
    const csv = catererCsv(wedding)
    assert.ok(
      csv.includes(
        'Jordan Lee,The Miller Family,Ceremony & reception,Vegetarian risotto,Vegetarian,Nut allergy; no shellfish,,',
      ),
      csv,
    )
    // Liz's preference stays in Dietary, her Allergies cell empty.
    assert.ok(
      csv.includes(
        'Elizabeth Miller,The Miller Family,Ceremony & reception,Wild salmon,Gluten-free,,,',
      ),
    )
  })

  it('lists guests with an allergy first on the caterer sheet, in the allergy field', () => {
    const wedding = sampleWedding()
    // Jordan sits after Liz at the same table; the allergy must
    // still put Jordan at the top of the caterer's dietary list.
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Vegetarian', 'Nut allergy']
    jordan.dietaryNote = 'no shellfish'
    const sheet = catererSheet(wedding, goldenPlan(wedding))
    assert.equal(sheet.dietary[0]?.id, 'jordan')
    assert.equal(sheet.dietary[0]?.allergy, 'Nut allergy; no shellfish')
    assert.equal(sheet.dietary[0]?.dietary, 'Vegetarian')
    assert.equal(sheet.dietary[1]?.id, 'liz')
    assert.equal(sheet.dietary[1]?.allergy, '')
    assert.equal(sheet.dietary[1]?.dietary, 'Gluten-free')
    // Table by table carries the same split.
    const seated = sheet.tables
      .flatMap((group) => group.guests)
      .find((guest) => guest.id === 'jordan')
    assert.equal(seated?.allergy, 'Nut allergy; no shellfish')
    assert.equal(seated?.dietary, 'Vegetarian')
  })

  it('tallies preferences as needs and counts allergies separately at the table', () => {
    const wedding = sampleWedding()
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Vegetarian', 'Nut allergy']
    jordan.dietaryNote = 'no shellfish'
    const plan = goldenPlan(wedding)
    const view = tableView(seatableGuests(wedding), plan, 't1')
    assert.ok(view)
    assert.equal(view.allergies, 1)
    assert.ok(
      view.needs.some((tally) => tally.label === 'Vegetarian'),
      'the preference pill tallies as a need',
    )
    assert.ok(
      !view.needs.some((tally) => tally.label === 'Nut allergy'),
      'the allergy pill is not tallied as a preference',
    )
  })

  it('reads a legacy record through the split with nothing lost', () => {
    const wedding = sampleWedding()
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Vegetarian', 'Nut allergy']
    jordan.dietaryNote = 'none'
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(wedding)) as unknown,
      wedding.slug,
    )
    assert.ok(parsed)
    if (!parsed) return
    const stored = guestOf(parsed, 'jordan')
    // Storage is untouched — the split is read-time only.
    assert.deepEqual(stored.dietary, ['Vegetarian', 'Nut allergy'])
    assert.equal(stored.dietaryNote, 'none')
    assert.deepEqual(preferencePills(stored), ['Vegetarian'])
    assert.deepEqual(allergyParts(stored), ['Nut allergy'])
  })
})

describe('allergy edits after an export', () => {
  it('a guest reply carrying allergy text moves the reply stamp, as always', () => {
    const wedding = sampleWedding()
    const miller = partyOf(wedding, 'miller')
    const patch: HouseholdPatch = {
      email: miller.email,
      note: '',
      final: true,
      today: '2026-10-12',
      now: '2026-10-12T12:00:00.000Z',
      guests: miller.guests.map((guest) => ({
        id: guest.id,
        replies: { ...guest.replies },
        meal: guest.meal,
        dietary: [...guest.dietary],
        dietaryNote:
          guest.id === 'liz' ? 'no nuts, not even oil' : guest.dietaryNote,
        song: '',
        plusOneName: '',
      })),
      removePlusOneIds: [],
      addPlusOne: null,
      plusOnes: [],
    }
    const applied = applyHousehold(wedding, miller.token, patch)
    assert.ok(applied.ok)
    if (!applied.ok) return
    const liz = guestOf(applied.wedding, 'liz')
    assert.deepEqual(allergyParts(liz), ['no nuts, not even oil'])
    assert.equal(applied.party.lastRepliedAt, '2026-10-12T12:00:00.000Z')
  })

  it("the couple's hand-mark allergy edit counts the party as changed since an export", () => {
    const wedding = sampleWedding()
    wedding.lastCatererExportAt = '2027-01-01T00:00:00.000Z'
    const miller = partyOf(wedding, 'miller')
    // The fixture's last reply (Oct 2026) predates the export.
    assert.equal(partyChangedSinceExport(wedding, miller), false)
    assert.equal(partiesChangedSinceExport(wedding), 0)

    const marked = applyCoupleReply(
      wedding,
      'miller',
      miller.guests.map((guest) => ({
        id: guest.id,
        replies: { ...guest.replies },
        meal: guest.meal,
        dietary: [...guest.dietary],
        dietaryNote:
          guest.id === 'liz' ? 'no nuts, not even oil' : guest.dietaryNote,
      })),
      '2027-01-02T00:00:00.000Z',
    )
    assert.ok(marked.ok)
    if (!marked.ok) return
    const after = partyOf(marked.wedding, 'miller')
    assert.deepEqual(allergyParts(guestOf(marked.wedding, 'liz')), [
      'no nuts, not even oil',
    ])
    assert.equal(partyChangedSinceExport(marked.wedding, after), true)
    assert.equal(partiesChangedSinceExport(marked.wedding), 1)
    const csv = catererCsv(marked.wedding)
    assert.ok(csv.includes('no nuts, not even oil'))
    assert.ok(csv.includes('Yes'), 'the CSV flags the party as changed')
  })

  it("a hand-mark that does not send dietary answers leaves them untouched", () => {
    const wedding = sampleWedding()
    const miller = partyOf(wedding, 'miller')
    guestOf(wedding, 'liz').dietaryNote = 'no nuts'
    const marked = applyCoupleReply(
      wedding,
      'miller',
      miller.guests.map((guest) => ({
        id: guest.id,
        replies: { ...guest.replies },
        meal: guest.meal,
      })),
      '2027-01-02T00:00:00.000Z',
    )
    assert.ok(marked.ok)
    if (!marked.ok) return
    const liz = guestOf(marked.wedding, 'liz')
    assert.deepEqual(liz.dietary, ['Gluten-free'])
    assert.equal(liz.dietaryNote, 'no nuts')
  })
})
