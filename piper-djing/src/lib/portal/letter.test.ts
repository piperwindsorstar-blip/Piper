import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { planLetter } from './letter.ts'

const base = {
  partnerOne: 'Nora',
  partnerTwo: 'Ellis',
  eventDate: '2028-08-12',
  slug: 'abc',
  answered: 12,
  total: 20,
}

describe('the plan letter', () => {
  it('a first send carries the plain subject', () => {
    assert.equal(planLetter(base).subject, 'Plan from Nora and Ellis')
    assert.equal(
      planLetter({ ...base, updated: false }).subject,
      'Plan from Nora and Ellis',
    )
  })

  it('a send after the first is marked as the update it is', () => {
    const letter = planLetter({ ...base, updated: true })
    assert.equal(letter.subject, 'Updated plan from Nora and Ellis')
    // Only the subject changes: the body is the same letter.
    assert.equal(letter.text, planLetter(base).text)
  })
})
