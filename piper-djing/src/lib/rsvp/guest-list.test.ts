import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import {
  GUEST_LIST_MAX,
  cleanMealList,
  confirmGuestList,
  partyLabel,
  setMealOptions,
  splitGuestPaste,
  splitPartyPaste,
  splitPartyPasteDetailed,
  tidyGuestNames,
  toBotGuests,
} from './guest-list.ts'
import { mealOptions, overviewStats } from './model.ts'

describe('guest list paste', () => {
  it('splits lines and commas and drops blanks and duplicates', () => {
    assert.deepEqual(splitGuestPaste('Ann\nBen\nAnn\n\n  Cara  '), [
      'Ann',
      'Ben',
      'Cara',
    ])
    assert.deepEqual(splitGuestPaste('Ann, Ben, Ann'), ['Ann', 'Ben'])
    assert.deepEqual(splitGuestPaste('Ann,\r\nBen,  '), ['Ann', 'Ben'])
    assert.deepEqual(splitGuestPaste('  , \n '), [])
    assert.deepEqual(splitGuestPaste('José García\nJose Garcia'), [
      'José García',
    ])
  })

  it('keeps a saved row whole, including a comma', () => {
    assert.deepEqual(tidyGuestNames([' Smith, John ', 'Smith John', '']), [
      'Smith, John',
    ])
  })

  it('keeps each party link and lets a guest stand alone', () => {
    let n = 0
    const fresh = () => {
      n += 1
      return `id-${n}`
    }
    const wedding = sampleWedding()
    const saved = confirmGuestList(
      wedding,
      [
        {
          id: 'liz',
          name: 'Elizabeth Miller',
          partyId: 'miller',
          plusOneAllowed: true,
          isChild: false,
        },
        {
          id: 'david',
          name: 'David Miller',
          partyId: 'miller',
          plusOneAllowed: false,
          isChild: false,
        },
        {
          id: 'nora',
          name: 'Nora Miller',
          partyId: 'solo-nora',
          plusOneAllowed: false,
          isChild: false,
        },
      ],
      ['Prime rib', 'Wild salmon'],
      fresh,
    )
    if (!saved.ok) throw new Error('save failed')
    const miller = saved.wedding.parties.find((party) => party.id === 'miller')
    const nora = saved.wedding.parties.find((party) =>
      party.guests.some((guest) => guest.id === 'nora'),
    )
    assert.ok(miller)
    assert.equal(miller.token, 'miller')
    assert.equal(
      miller.guests.some((guest) => guest.id === 'jordan'),
      true,
    )
    assert.ok(nora)
    assert.notEqual(nora.id, 'miller')
    assert.equal(nora.guests.length, 1)
    assert.equal(
      partyLabel(['Elizabeth Miller', 'David Miller']),
      'Elizabeth Miller & David Miller',
    )
    const stats = overviewStats(
      saved.wedding,
      Date.parse('2026-10-11T22:02:00.000Z'),
    )
    assert.equal(stats.attending, 3)
    const jordan = toBotGuests(saved.wedding).find(
      (guest) => guest.id === 'jordan',
    )
    if (!jordan) throw new Error('missing plus-one')
    assert.equal(jordan.plusOneOf, 'liz')
    assert.equal(jordan.isPlusOne, true)
    assert.equal(jordan.partyId, 'miller')
  })
})

describe('meal boxes', () => {
  it('keeps commas inside a meal and trims spaces', () => {
    const result = cleanMealList([
      '  Prime rib ',
      'Chicken, lemon herb',
      '',
      '   ',
      'Vegetarian   risotto',
    ])
    assert.deepEqual(result, {
      ok: true,
      meals: ['Prime rib', 'Chicken, lemon herb', 'Vegetarian risotto'],
    })
  })

  it('refuses the same meal twice', () => {
    const result = cleanMealList(['Wild salmon', 'wild  SALMON'])
    assert.equal(result.ok, false)
    assert.match(result.ok ? '' : result.error, /listed twice/)
  })

  it('saves to the dinner question guests choose from', () => {
    const wedding = sampleWedding()
    const cleaned = cleanMealList(['Prime rib', 'Chicken, lemon herb'])
    assert.ok(cleaned.ok)
    if (cleaned.ok) setMealOptions(wedding, cleaned.meals)
    assert.deepEqual(mealOptions(wedding), ['Prime rib', 'Chicken, lemon herb'])
  })

  it('leaves meals alone when the guest list is saved without them', () => {
    const wedding = sampleWedding()
    const before = mealOptions(wedding)
    const saved = confirmGuestList(
      wedding,
      [
        {
          id: '',
          name: 'New Person',
          partyId: 'solo-1',
          plusOneAllowed: false,
          isChild: false,
        },
      ],
      null,
      () => 'fresh',
    )
    assert.ok(saved.ok)
    if (saved.ok) assert.deepEqual(mealOptions(saved.wedding), before)
  })
})

describe('party paste', () => {
  it('makes one party per line, with commas between people who share it', () => {
    assert.deepEqual(
      splitPartyPaste(
        'Liz Miller, David Miller, Nora Miller\n\nChidi Okafor,  Ada Okafor\r\nWilliam Thompson',
      ),
      [
        ['Liz Miller', 'David Miller', 'Nora Miller'],
        ['Chidi Okafor', 'Ada Okafor'],
        ['William Thompson'],
      ],
    )
  })

  it('keeps a name once within its own line and drops empty lines', () => {
    assert.deepEqual(splitPartyPaste('Ann Lee, ann  lee,, \n , \nBo Ng'), [
      ['Ann Lee'],
      ['Bo Ng'],
    ])
  })
})

describe('merged editor fields', () => {
  it('saves alt names, party email and invited-to events with the list', () => {
    let n = 0
    const fresh = () => {
      n += 1
      return `id-${n}`
    }
    const wedding = sampleWedding()
    const rows = [
      {
        id: 'liz',
        name: 'Elizabeth Miller',
        partyId: 'miller',
        plusOneAllowed: true,
        isChild: false,
        altNames: ['Liz', 'Beth'],
      },
      {
        id: 'david',
        name: 'David Miller',
        partyId: 'miller',
        plusOneAllowed: false,
        isChild: false,
      },
    ]
    const saved = confirmGuestList(wedding, rows, null, fresh, {
      miller: { email: 'liz@example.com', eventIds: ['ceremony'] },
    })
    if (!saved.ok) throw new Error('save failed')
    const miller = saved.wedding.parties.find((party) => party.id === 'miller')
    assert.ok(miller)
    assert.equal(miller.email, 'liz@example.com')
    assert.deepEqual(miller.eventIds, ['ceremony'])
    const liz = miller.guests.find((guest) => guest.id === 'liz')
    assert.deepEqual(liz?.altNames, ['Liz', 'Beth'])

    // A later list save that does not mention them leaves them alone.
    const again = confirmGuestList(
      saved.wedding,
      rows.map(({ altNames: _drop, ...row }) => row),
      null,
      fresh,
    )
    if (!again.ok) throw new Error('second save failed')
    const kept = again.wedding.parties.find((party) => party.id === 'miller')
    assert.equal(kept?.email, 'liz@example.com')
    assert.deepEqual(kept?.eventIds, ['ceremony'])
    assert.deepEqual(
      kept?.guests.find((guest) => guest.id === 'liz')?.altNames,
      ['Liz', 'Beth'],
    )
  })
})

describe('guest list size limit (Dec 17, 2026)', () => {
  it('a paste under the limit reports no truncation', () => {
    const result = splitPartyPasteDetailed('Ann A\nBen B, Cara B')
    assert.equal(result.truncated, false)
    assert.equal(result.parties.length, 2)
  })

  it('a paste past the limit keeps the first 500 parties and says so', () => {
    const raw = Array.from(
      { length: GUEST_LIST_MAX + 25 },
      (_, index) => `Guest ${index + 1}`,
    ).join('\n')
    const result = splitPartyPasteDetailed(raw)
    assert.equal(result.parties.length, GUEST_LIST_MAX)
    assert.equal(result.truncated, true)
    // The plain wrapper still returns just the parties.
    assert.equal(splitPartyPaste(raw).length, GUEST_LIST_MAX)
  })

  it('a paste of exactly the limit is not truncation', () => {
    const raw = Array.from(
      { length: GUEST_LIST_MAX },
      (_, index) => `Guest ${index + 1}`,
    ).join('\n')
    const result = splitPartyPasteDetailed(raw)
    assert.equal(result.parties.length, GUEST_LIST_MAX)
    assert.equal(result.truncated, false)
  })

  it('a save at the limit goes through; one guest over refuses, loudly', () => {
    let n = 0
    const fresh = () => {
      n += 1
      return `id-${n}`
    }
    const rows = Array.from({ length: GUEST_LIST_MAX }, (_, index) => ({
      id: '',
      name: `Guest ${index + 1}`,
      partyId: `party-${index + 1}`,
      plusOneAllowed: false,
      isChild: false,
    }))
    const saved = confirmGuestList(sampleWedding(), rows, null, fresh)
    assert.equal(saved.ok, true)
    const over = confirmGuestList(
      sampleWedding(),
      [
        ...rows,
        {
          id: '',
          name: 'One Too Many',
          partyId: 'party-over',
          plusOneAllowed: false,
          isChild: false,
        },
      ],
      null,
      fresh,
    )
    assert.equal(over.ok, false)
    if (!over.ok) {
      // The wording tells the truth about the TOTAL (Martin's ruling,
      // Dec 17, 2026): the list itself holds 500, so there is no
      // "paste the rest" promise a later save would refuse.
      assert.equal(
        over.error,
        "That's more than 500 guests, the most the guest list holds. Take some names off and save again.",
      )
    }
  })

  it('the editor stops hand adds at the total, with the wording showing', () => {
    const source = readFileSync(
      new URL('../../components/rsvp/guest-paste.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(source.includes('GUEST_LIST_MAX'))
    assert.ok(source.includes('function listFull()'))
    assert.ok(
      source.includes(
        "names, the most the guest list holds. Take one off to add another.",
      ),
    )
    assert.ok(
      source.includes(
        "names, the most the guest list holds. The rest weren't added.",
      ),
    )
    assert.ok(!source.includes('paste the rest'))
    assert.ok(!source.includes('holds at once'))
  })
})
