import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { adultMealOptions, catererMealLabel } from './model.ts'

/**
 * Martin's ruling (Dec 17, 2026, after Batch B): "Kids" comes off the
 * adults' meal choices entirely — the kids' meal is for children only.
 * A child still gets it automatically; an adult picker (a named
 * guest's, or a plus-one's) never offers it. Stored answers are not
 * rewritten: an adult who already picked it keeps the pick, and the
 * caterer surfaces still count it once under the one kids' name
 * (Batch B's pins cover the sheet and the CSV).
 */
describe("adults' meal choices — the kids' meal is not offered", () => {
  it('takes the kids option off, under every spelling, and keeps the rest in order', () => {
    assert.deepEqual(
      adultMealOptions(['Beef', 'Kids', 'Chicken', 'Vegetarian']),
      ['Beef', 'Chicken', 'Vegetarian'],
    )
    assert.deepEqual(adultMealOptions(['Kids meal', 'Beef']), ['Beef'])
    assert.deepEqual(adultMealOptions(["Kids' meal", 'Beef']), ['Beef'])
    assert.deepEqual(adultMealOptions(['Kids’ meal', 'Beef']), ['Beef'])
    assert.deepEqual(adultMealOptions([' kids ', 'Beef']), ['Beef'])
    assert.deepEqual(adultMealOptions(['KIDS', 'Beef']), ['Beef'])
  })

  it('leaves a list with no kids option exactly as it was', () => {
    assert.deepEqual(adultMealOptions(['Beef', 'Chicken']), ['Beef', 'Chicken'])
    assert.deepEqual(adultMealOptions([]), [])
  })

  it('a kids-only list leaves an adult no choices at all', () => {
    assert.deepEqual(adultMealOptions(['Kids']), [])
  })

  it("a stored adult pick of the kids' meal still reads as the kids' meal for the caterer", () => {
    assert.equal(
      catererMealLabel({ meal: 'Kids', isChild: false }),
      "Kids' meal",
    )
    assert.equal(
      catererMealLabel({ meal: '', isChild: true }),
      "Kids' meal",
    )
    assert.equal(
      catererMealLabel({ meal: 'Beef', isChild: false }),
      'Beef',
    )
  })

  it("the couple's Mark reply editor goes through the same filter", () => {
    // Martin's follow-up ruling (Dec 17, 2026): the kids' meal is for
    // children only, EVERYWHERE — the couple marking a reply by hand
    // gets the same choices a guest gets, never the kids' meal for an
    // adult.
    const source = readFileSync(
      new URL('../../components/rsvp/guest-paste.tsx', import.meta.url),
      'utf8',
    )
    const markReply = source.slice(source.indexOf('function MarkReply'))
    // The Mark reply meal picker filters the kids' meal out…
    assert.match(markReply, /adultMealOptions\(meals\)\.map/)
    // …and no unfiltered meal picker remains in the editor file.
    assert.doesNotMatch(source, /\{meals\.map\(/)
    // The picker only ever renders for a non-child in this editor —
    // the child flag is how a row is told apart, and a child gets the
    // kids' meal automatically (pinned above), so the filter can
    // never take a child's meal away.
    assert.match(markReply, /!guest\.isChild/)
  })

  it('both adult pickers in the household form go through the filter', () => {
    const source = readFileSync(
      new URL('../../components/rsvp/household.tsx', import.meta.url),
      'utf8',
    )
    // The named guest's picker…
    assert.match(source, /adultMealOptions\(data\.meals\)\.map/)
    // …and the plus-one's picker, inside PlusOneFields itself.
    const plusOneFields = source.slice(source.indexOf('function PlusOneFields'))
    assert.match(plusOneFields, /adultMealOptions\(meals\)\.map/)
    // The plus-one section still receives the couple's full list — only
    // the rendered choices are filtered, so its gates are unchanged…
    assert.match(source, /meals=\{data\.meals\}/)
    // …and a child's section still shows no picker at all.
    assert.match(source, /mealEvent && !guest\.isChild/)
  })
})
