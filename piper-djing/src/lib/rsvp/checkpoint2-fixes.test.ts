import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catererSheet } from './caterer.ts'
import { sampleWedding } from './demo.ts'
import { cleanPillList, setDietaryOptions } from './guest-list.ts'
import { dietaryTally } from './home.ts'
import {
  DEFAULT_DIETARY_PILLS,
  allergyParts,
  applyCoupleReply,
  applyHousehold,
  blankWedding,
  catererCsv,
  countingDietaryNote,
  defaultPillKind,
  dietaryNoteCounts,
  dietaryOptionsByKind,
  isAllergyPill,
  parseWedding,
  pillKind,
  preferencePills,
} from './model.ts'
import type { HouseholdPatch, RsvpWedding } from './model.ts'
import {
  emptySeating,
  seatParty,
  seatableGuests,
  tableView,
} from './seating.ts'
import type { SeatingPlan } from './seating.ts'

/**
 * Checkpoint-2 fixes (Dec 17, 2026) — Claude's three items on
 * batch 2, plus the stop-word confirmation:
 *
 * Fix 1: a dietary pill's kind (preference vs allergy) is a property
 * of the couple's pill configuration, never a test of the pill's
 * name. The name test filed "Celiac" — medically serious, no
 * "allerg" in it — as a mere preference.
 *
 * Fix 2: the Manage home tally counts the two fields separately,
 * allergy text included; the old single "Allergies & needs" tally
 * counted pills only, preferences and allergies together, and never
 * counted a note-only allergy at all.
 *
 * Fix 3: the guest form's stale-revision conflict fires only when a
 * reply is actually on file. A couple hand-marking a party and then
 * clearing it back to waiting moves the revision without leaving a
 * reply; the guest was told "a reply is already in" when there was
 * none.
 */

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

/** The wedding's pills question with a configured set, kinds included. */
function withPills(
  wedding: RsvpWedding,
  options: string[],
  kinds: Record<string, 'preference' | 'allergy'>,
): RsvpWedding {
  const next = structuredClone(wedding)
  const question = next.questions.find((item) => item.type === 'pills')
  assert.ok(question)
  question.options = options
  question.optionKinds = kinds
  return next
}

describe('fix 1: pill kinds, not pill names', () => {
  it('ships a fully classified default vocabulary', () => {
    assert.deepEqual(DEFAULT_DIETARY_PILLS, [
      { label: 'Gluten-free', kind: 'preference' },
      { label: 'Vegetarian', kind: 'preference' },
      { label: 'Nut allergy', kind: 'allergy' },
      { label: 'Dairy-free', kind: 'preference' },
    ])
    const fresh = blankWedding({
      slug: 'kinds',
      partnerOne: 'Alex',
      partnerTwo: 'Jordan',
      email: 'alex@example.com',
      eventDate: '2027-06-19',
      venue: 'The Barn',
      priceCents: 0,
      priceKind: 'standalone',
      inviteCode: 'KIND1',
    })
    assert.deepEqual(dietaryOptionsByKind(fresh), {
      preferences: ['Gluten-free', 'Vegetarian', 'Dairy-free'],
      allergies: ['Nut allergy'],
    })
  })

  it('a configured kind wins over the pill’s name, in both directions', () => {
    const wedding = withPills(
      sampleWedding(),
      ['Gluten-free', 'Vegetarian', 'Nut allergy', 'Dairy-free', 'Celiac'],
      {
        'Gluten-free': 'allergy',
        Vegetarian: 'preference',
        'Nut allergy': 'allergy',
        'Dairy-free': 'preference',
        Celiac: 'allergy',
      },
    )
    // "Celiac" has no "allerg" in it; "Gluten-free" is configured
    // serious here. The name test would file both as preferences.
    assert.equal(isAllergyPill('Celiac'), false)
    assert.equal(pillKind(wedding, 'Celiac'), 'allergy')
    assert.equal(pillKind(wedding, 'Gluten-free'), 'allergy')
    assert.equal(pillKind(wedding, 'Vegetarian'), 'preference')
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Celiac', 'Gluten-free', 'Vegetarian']
    assert.deepEqual(preferencePills(jordan, wedding), ['Vegetarian'])
    assert.deepEqual(allergyParts(jordan, wedding), [
      'Celiac',
      'Gluten-free',
    ])
  })

  it('a stored configuration with kinds survives a parse round-trip', () => {
    const wedding = withPills(sampleWedding(), ['Celiac', 'Keto'], {
      Celiac: 'allergy',
      Keto: 'preference',
    })
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(wedding)) as unknown,
      wedding.slug,
    )
    assert.ok(parsed)
    if (!parsed) return
    assert.equal(pillKind(parsed, 'Celiac'), 'allergy')
    assert.equal(pillKind(parsed, 'Keto'), 'preference')
  })

  it('the migration for kind-less records reproduces the old rendering exactly', () => {
    const raw = JSON.parse(
      JSON.stringify(sampleWedding()),
    ) as Record<string, unknown>
    const questions = raw.questions as Record<string, unknown>[]
    const pills = questions.find((item) => item.type === 'pills')
    assert.ok(pills)
    // A stored set as a couple might have had it — serious pills
    // whose names carry no "allerg" included. No kinds stored.
    pills.options = [
      'Gluten-free',
      'Vegetarian',
      'Nut allergy',
      'Dairy-free',
      'Celiac',
      'Shellfish',
      'Peanut allergy',
      'Keto',
    ]
    delete pills.optionKinds
    const parsed = parseWedding(raw, 'sarah-and-michael')
    assert.ok(parsed)
    if (!parsed) return
    const question = parsed.questions.find((item) => item.type === 'pills')
    assert.ok(question?.optionKinds)
    // Every option gained a kind, and the classification is exactly
    // what those records rendered with before kinds existed — the
    // classified defaults plus the allergy-name rule. Nothing
    // renders weaker (or stronger) after the migration.
    for (const option of question.options) {
      assert.equal(
        question.optionKinds?.[option],
        defaultPillKind(option),
        option,
      )
      assert.equal(
        pillKind(parsed, option),
        isAllergyPill(option) ? 'allergy' : 'preference',
        option,
      )
    }
  })

  it('an answer naming a pill no longer in the set falls back to the default mapping', () => {
    const wedding = sampleWedding()
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Peanut allergy', 'Keto']
    assert.deepEqual(allergyParts(jordan, wedding), ['Peanut allergy'])
    assert.deepEqual(preferencePills(jordan, wedding), ['Keto'])
  })

  it('the dietary editor writes kinds the surfaces then obey', () => {
    const wedding = sampleWedding()
    setDietaryOptions(
      wedding,
      ['Gluten-free', 'Vegetarian', 'Dairy-free'],
      ['Nut allergy', 'Celiac'],
    )
    assert.deepEqual(dietaryOptionsByKind(wedding), {
      preferences: ['Gluten-free', 'Vegetarian', 'Dairy-free'],
      allergies: ['Nut allergy', 'Celiac'],
    })
    // And the written set parses back with its kinds intact.
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(wedding)) as unknown,
      wedding.slug,
    )
    assert.ok(parsed)
    if (!parsed) return
    assert.equal(pillKind(parsed, 'Celiac'), 'allergy')

    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Vegetarian', 'Celiac']
    const csv = catererCsv(wedding)
    assert.ok(
      csv.includes(
        'Jordan Lee,The Miller Family,Ceremony & reception,Vegetarian risotto,Vegetarian,Celiac,,',
      ),
      csv,
    )
    const sheet = catererSheet(wedding, emptySeating())
    const row = sheet.dietary.find((guest) => guest.id === 'jordan')
    assert.equal(row?.allergy, 'Celiac')
    assert.equal(row?.dietary, 'Vegetarian')
    assert.equal(sheet.dietary[0]?.id, 'jordan', 'allergy guests list first')
  })

  it('a Celiac guest is counted as an allergy at the table', () => {
    const wedding = sampleWedding()
    setDietaryOptions(
      wedding,
      ['Gluten-free', 'Vegetarian', 'Dairy-free'],
      ['Nut allergy', 'Celiac'],
    )
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Vegetarian', 'Celiac']
    let plan: SeatingPlan = {
      ...emptySeating(),
      tables: [
        {
          id: 't1',
          name: '1',
          shape: 'round',
          seats: 8,
          x: 200,
          y: 200,
          w: 60,
          h: 60,
          rotation: 0,
        },
      ],
    }
    const seatable = seatableGuests(wedding)
    const change = seatParty(
      plan,
      seatable.map((guest) => guest.id),
      't1',
    )
    assert.ok(change.ok)
    if (change.ok) plan = change.plan
    const view = tableView(seatable, plan, 't1')
    assert.ok(view)
    assert.equal(view.allergies, 1)
    assert.ok(
      view.needs.some((tally) => tally.label === 'Vegetarian'),
      'the preference pill tallies as a need',
    )
    assert.ok(
      !view.needs.some((tally) => tally.label === 'Celiac'),
      'the allergy pill is not tallied as a preference',
    )
    const seated = seatable.find((guest) => guest.id === 'jordan')
    assert.deepEqual(seated?.dietaryAllergyPills, ['Celiac'])
    assert.deepEqual(seated?.dietaryPrefs, ['Vegetarian'])
  })

  it('the pill list cleaner and the both-lists rule', () => {
    assert.deepEqual(cleanPillList([' Celiac ', '', 'Keto']), {
      ok: true,
      pills: ['Celiac', 'Keto'],
    })
    const dupe = cleanPillList(['Keto', 'keto'])
    assert.equal(dupe.ok, false)
    // A label listed in both lists ends up an allergy only.
    const wedding = sampleWedding()
    setDietaryOptions(wedding, ['Keto', 'Celiac'], ['Celiac'])
    assert.equal(pillKind(wedding, 'Celiac'), 'allergy')
    assert.deepEqual(dietaryOptionsByKind(wedding).preferences, ['Keto'])
  })
})

describe('fix 2: the home tally follows the split', () => {
  it('counts a configured-kind allergy under Allergies, not preferences', () => {
    const wedding = sampleWedding()
    setDietaryOptions(wedding, ['Vegetarian'], ['Celiac'])
    const jordan = guestOf(wedding, 'jordan')
    jordan.dietary = ['Celiac']
    const tally = dietaryTally(wedding)
    assert.deepEqual(tally.allergies, [{ label: 'Celiac', count: 1 }])
    assert.ok(
      !tally.preferences.some((item) => item.label === 'Celiac'),
    )
  })
})

describe('fix 3: the conflict fires only when a reply is on file', () => {
  const NOW = '2026-10-11T23:00:00.000Z'
  const LATER = '2026-10-12T09:00:00.000Z'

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
      plusOnes: [],
      ...overrides,
    }
  }

  function mark(
    wedding: RsvpWedding,
    reply: 'attending' | 'pending',
    now: string,
  ) {
    return applyCoupleReply(
      wedding,
      'thompson',
      [
        {
          id: 'william',
          replies: { ceremony: reply },
          meal: reply === 'attending' ? 'Prime rib' : '',
          dietary: [],
          dietaryNote: '',
        },
      ],
      now,
    )
  }

  it('a stale send after a mark-and-clear lands normally', () => {
    const wedding = sampleWedding()
    // The guest opened the form while the party was waiting.
    assert.equal(partyOf(wedding, 'thompson').replyRevision, 0)
    // The couple marks a reply by hand: revision 1, reply on file.
    const marked = mark(wedding, 'attending', NOW)
    assert.ok(marked.ok)
    if (!marked.ok) return
    assert.equal(partyOf(marked.wedding, 'thompson').replyRevision, 1)
    assert.notEqual(partyOf(marked.wedding, 'thompson').lastRepliedAt, '')
    // The couple clears the party back to waiting: the revision
    // stays at 1, but nothing is on file any more.
    const cleared = mark(marked.wedding, 'pending', LATER)
    assert.ok(cleared.ok)
    if (!cleared.ok) return
    const clearedParty = partyOf(cleared.wedding, 'thompson')
    assert.equal(clearedParty.replyRevision, 1)
    assert.equal(clearedParty.lastRepliedAt, '')
    // The guest's send names revision 0 — stale, but there is no
    // reply to protect, so it lands as the fresh reply it is.
    const sent = applyHousehold(
      cleared.wedding,
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(sent.ok)
    if (!sent.ok) return
    assert.notEqual(sent.party.lastRepliedAt, '')
    assert.equal(sent.party.replyRevision, 2)
  })

  it('a stale send against a reply on file still conflicts', () => {
    const wedding = sampleWedding()
    const marked = mark(wedding, 'attending', NOW)
    assert.ok(marked.ok)
    if (!marked.ok) return
    const sent = applyHousehold(
      marked.wedding,
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.equal(sent.ok, false)
    if (sent.ok || !('conflict' in sent)) assert.fail('expected a conflict')
    assert.equal(sent.conflict, true)
    // The reply on file is untouched.
    assert.equal(sent.party.lastRepliedAt, NOW)
  })
})

describe('stop-word hygiene: case, spacing, punctuation', () => {
  it('the exact forms Claude named never count', () => {
    for (const note of ['None.', ' NONE ', 'n/a.']) {
      assert.equal(dietaryNoteCounts(note), false, JSON.stringify(note))
      assert.equal(countingDietaryNote(note), '', JSON.stringify(note))
    }
  })
})
