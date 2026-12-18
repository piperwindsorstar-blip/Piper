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
