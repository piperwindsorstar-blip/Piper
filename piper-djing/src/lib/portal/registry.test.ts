import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning, parsePlanning } from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import { QUESTIONS, allQuestions, textValue } from './questions.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Vows and Tester',
  email: 'vows@example.com',
  phone: '',
  weddingDate: '2027-06-19',
  venueName: 'Test Venue',
}

describe('gift registry after the move to RSVP Manage (Dec 16, 2026)', () => {
  it('is no longer a planning portal question, for anyone', () => {
    // Martin's ruling: the registry lives in RSVP Manage, not in the
    // DJ portal's Details. No view of the questions may offer it —
    // full couples and The Aisle alike.
    assert.ok(!QUESTIONS.some((question) => question.id === 'registryUrl'))
    const plan = blankPlanning(SEED)
    assert.ok(
      !allQuestions(plan).some((question) => question.id === 'registryUrl'),
    )
    assert.ok(
      !allQuestions(plan, {}, true).some(
        (question) => question.id === 'registryUrl',
      ),
    )
  })

  it('a stored plan registry link still parses — no data loss', () => {
    // Couples who pasted a link into the portal before the move keep
    // it: the RSVP guest page falls back to this stored value until
    // they set one on their wedding record.
    const plan = blankPlanning(SEED)
    plan.registryUrl = 'https://www.zola.com/registry/vowsandtester'
    const { planning, saved } = parsePlanning(JSON.stringify(plan), SEED)
    assert.equal(saved, true)
    assert.equal(
      planning.registryUrl,
      'https://www.zola.com/registry/vowsandtester',
    )
    // A plan stored before the field existed reads it as blank.
    const legacy = parsePlanning('{"coupleNames":"A and B"}', SEED)
    assert.equal(legacy.planning.registryUrl, '')
  })

  it('textValue still reads the stored value back', () => {
    const plan = blankPlanning(SEED)
    assert.equal(textValue(plan, 'registryUrl'), '')
    plan.registryUrl = 'https://www.zola.com/registry/vowsandtester'
    assert.equal(
      textValue(plan, 'registryUrl'),
      'https://www.zola.com/registry/vowsandtester',
    )
  })
})
