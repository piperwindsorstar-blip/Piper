import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { refusalStands } from './refusals.ts'
import type { RefusalForm } from './refusals.ts'

/**
 * Batch C (Dec 17, 2026), G11 — a send-time refusal clears once the
 * guest has fixed the problem it named, instead of lingering until
 * the next send press. refusalStands is the form's stale check: it
 * answers whether a shown refusal still describes the answers as
 * they now stand.
 */

function form(overrides: Partial<RefusalForm> = {}): RefusalForm {
  return {
    eventIds: ['ceremony'],
    mealEventIds: ['ceremony'],
    hasMeals: true,
    guests: [
      { replies: { ceremony: 'attending' }, meal: 'Prime rib', isChild: false },
    ],
    plusOnes: [],
    ...overrides,
  }
}

describe('the plus-one name refusal', () => {
  const message = "Enter the plus-one's name."
  it('stands while a brought plus-one has no name', () => {
    assert.equal(
      refusalStands(
        message,
        form({
          plusOnes: [{ bringing: true, active: true, name: ' ', meal: '' }],
        }),
      ),
      true,
    )
  })
  it('clears as soon as a name is typed', () => {
    assert.equal(
      refusalStands(
        message,
        form({
          plusOnes: [
            { bringing: true, active: true, name: 'Alex Kim', meal: '' },
          ],
        }),
      ),
      false,
    )
  })
  it('clears when the guest stops bringing the plus-one', () => {
    assert.equal(
      refusalStands(
        message,
        form({
          plusOnes: [{ bringing: false, active: true, name: '', meal: '' }],
        }),
      ),
      false,
    )
  })
  it('never applied to an inactive plus-one in the first place', () => {
    assert.equal(
      refusalStands(
        message,
        form({
          plusOnes: [{ bringing: true, active: false, name: '', meal: '' }],
        }),
      ),
      false,
    )
  })
})

describe('the meal refusals', () => {
  it('the plus-one meal refusal clears when a meal is chosen', () => {
    const message = 'Choose a meal for Alex.'
    const missing = form({
      plusOnes: [{ bringing: true, active: true, name: 'Alex Kim', meal: '' }],
    })
    assert.equal(refusalStands(message, missing), true)
    const chosen = form({
      plusOnes: [
        { bringing: true, active: true, name: 'Alex Kim', meal: 'Wild salmon' },
      ],
    })
    assert.equal(refusalStands(message, chosen), false)
  })
  it('the named-guest meal refusal clears when a meal is chosen', () => {
    const message = 'Choose a dinner for William.'
    const missing = form({
      guests: [
        { replies: { ceremony: 'attending' }, meal: '', isChild: false },
      ],
    })
    assert.equal(refusalStands(message, missing), true)
    const chosen = form({
      guests: [
        {
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          isChild: false,
        },
      ],
    })
    assert.equal(refusalStands(message, chosen), false)
  })
  it('a child with no meal never keeps the meal refusal standing', () => {
    const message = 'Choose a dinner for Nora.'
    const state = form({
      guests: [{ replies: { ceremony: 'attending' }, meal: '', isChild: true }],
    })
    assert.equal(refusalStands(message, state), false)
  })
})

describe('the unanswered-guest refusal', () => {
  const message = 'Let us know if William can make it.'
  it('stands while a guest has answered nothing', () => {
    const state = form({
      guests: [{ replies: {}, meal: '', isChild: false }],
    })
    assert.equal(refusalStands(message, state), true)
  })
  it('clears when the last unanswered guest replies either way', () => {
    const attending = form({
      guests: [
        { replies: { ceremony: 'attending' }, meal: '', isChild: false },
      ],
    })
    assert.equal(refusalStands(message, attending), false)
    const declined = form({
      guests: [{ replies: { ceremony: 'declined' }, meal: '', isChild: false }],
    })
    assert.equal(refusalStands(message, declined), false)
  })
})

describe('refusals that are not about a field', () => {
  it('always stand — they clear only on the next send, as before', () => {
    assert.equal(refusalStands('That RSVP is not open.', form()), true)
    assert.equal(
      refusalStands('The wedding has happened — replies are closed.', form()),
      true,
    )
    assert.equal(
      refusalStands('That invitation link does not match.', form()),
      true,
    )
  })
})
