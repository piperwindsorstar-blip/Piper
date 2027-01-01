import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catererSheet } from './caterer.ts'
import { setDietaryOptions } from './guest-list.ts'
import { dietaryTally } from './home.ts'
import { blankWedding, emptyGuest } from './model.ts'
import type { RsvpParty, RsvpWedding } from './model.ts'
import { emptySeating } from './seating.ts'

/**
 * Fix batch 3 (Dec 17, 2026) — the dietary seams from Claude's final
 * verification check:
 *  (i) a free-text note is the reply form's Allergies field text, so
 *      a note saying only "vegetarian" counts on the Allergies line
 *      — that is the two-field model working as ruled (the note is
 *      never re-classified by its words; the checkpoint-2 rule that a
 *      NAME is never the classifier cuts both ways), while the exact
 *      stop-words ("none", "n/a", …) never count;
 *  (ii) pill kinds are read from the couple's CURRENT configuration
 *      at read time, so removing a pill or changing its kind after
 *      replies are in re-reads every tally and the caterer sheet
 *      consistently — nothing is reclassified in storage.
 */

function weddingWithReply(): RsvpWedding {
  const wedding = blankWedding({
    slug: 'fix-batch-3',
    partnerOne: 'Alex Morgan',
    partnerTwo: 'Jordan Lee',
    email: 'alex@example.com',
    eventDate: '2027-06-19',
    venue: 'The Barn',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'FIXB3',
  })
  wedding.paid = true
  setDietaryOptions(wedding, ['Vegetarian', 'Gluten-free'], ['Nut allergy'])
  const guest = emptyGuest('g1', 'Jamie', 'Reyes', false)
  guest.replies = { [wedding.events[0].id]: 'attending' }
  guest.dietary = ['Vegetarian']
  guest.dietaryNote = 'vegetarian'
  const party: RsvpParty = {
    id: 'p1',
    name: 'Jamie Reyes',
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: 'tok1',
    eventIds: [wedding.events[0].id],
    guests: [guest],
    lastRepliedAt: '2027-05-01T00:00:00Z',
    isTest: false,
  } as RsvpParty
  wedding.parties = [party]
  return wedding
}

describe('fix batch 3: dietary seams', () => {
  it("(i) a note saying only 'vegetarian' counts as allergy text — it is the Allergies field's text", () => {
    const wedding = weddingWithReply()
    const tally = dietaryTally(wedding)
    assert.deepEqual(tally.preferences, [{ label: 'Vegetarian', count: 1 }])
    assert.deepEqual(tally.allergies, [{ label: 'vegetarian', count: 1 }])
    // The caterer sheet carries the same split: pill under dietary,
    // note under allergy.
    const sheet = catererSheet(wedding, emptySeating())
    const row = sheet.dietary.find((item) => item.id === 'g1')
    assert.ok(row)
    assert.equal(row.dietary, 'Vegetarian')
    assert.equal(row.allergy, 'vegetarian')
  })

  it("(i) a stop-word note ('None.') never counts on either line", () => {
    const wedding = weddingWithReply()
    wedding.parties[0].guests[0].dietaryNote = 'None.'
    const tally = dietaryTally(wedding)
    assert.deepEqual(tally.allergies, [])
    const sheet = catererSheet(wedding, emptySeating())
    const row = sheet.dietary.find((item) => item.id === 'g1')
    assert.ok(row)
    assert.equal(row.allergy, '')
  })

  it('(ii) changing a pill kind after the reply re-reads tally and sheet together', () => {
    const wedding = weddingWithReply()
    // The couple moves Vegetarian from preferences to allergies.
    setDietaryOptions(wedding, ['Gluten-free'], ['Nut allergy', 'Vegetarian'])
    const tally = dietaryTally(wedding)
    assert.deepEqual(tally.preferences, [])
    assert.deepEqual(
      tally.allergies.map((item) => item.label).sort(),
      ['Vegetarian', 'vegetarian'],
    )
    const sheet = catererSheet(wedding, emptySeating())
    const row = sheet.dietary.find((item) => item.id === 'g1')
    assert.ok(row)
    assert.equal(row.dietary, '')
    assert.match(row.allergy, /Vegetarian/)
  })

  it('(ii) removing a pill entirely keeps the answer, classified by the name fallback', () => {
    const wedding = weddingWithReply()
    setDietaryOptions(wedding, ['Gluten-free'], ['Nut allergy'])
    const tally = dietaryTally(wedding)
    // 'Vegetarian' is no longer configured; the stored answer still
    // renders, under preferences — its name carries no "allerg".
    assert.deepEqual(tally.preferences, [{ label: 'Vegetarian', count: 1 }])
  })
})
