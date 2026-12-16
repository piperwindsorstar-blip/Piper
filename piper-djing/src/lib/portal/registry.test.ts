import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning, parsePlanning } from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import { countedQuestions } from './progress.ts'
import {
  CEREMONY_HIDDEN_QUESTIONS,
  allQuestions,
  isOptional,
  textValue,
} from './questions.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Vows and Tester',
  email: 'vows@example.com',
  phone: '',
  weddingDate: '2027-06-19',
  venueName: 'Test Venue',
}

describe('gift registry question', () => {
  it('is asked once, as a URL, in Event details', () => {
    const plan = blankPlanning(SEED)
    const matches = allQuestions(plan).filter(
      (question) => question.id === 'registryUrl',
    )
    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.type, 'url')
    assert.equal(matches[0]?.section, 'details')
  })

  it('never counts toward progress — a couple without a registry is done', () => {
    const question = allQuestions(blankPlanning(SEED)).find(
      (entry) => entry.id === 'registryUrl',
    )
    assert.ok(question)
    assert.equal(isOptional(question), true)
    assert.ok(
      !countedQuestions(blankPlanning(SEED)).some(
        (entry) => entry.id === 'registryUrl',
      ),
    )
  })

  it('stays visible for The Aisle — it is the couple’s own link', () => {
    assert.equal(CEREMONY_HIDDEN_QUESTIONS.has('registryUrl'), false)
    const plan = blankPlanning(SEED)
    assert.ok(
      allQuestions(plan, {}, true).some(
        (question) => question.id === 'registryUrl',
      ),
    )
  })

  it('reads back through textValue — the control’s only window on the plan', () => {
    // textValue is a hand-kept switch over question ids; a missing
    // case reads '' forever and the couple's typing silently reverts.
    const plan = blankPlanning(SEED)
    assert.equal(textValue(plan, 'registryUrl'), '')
    plan.registryUrl = 'https://www.zola.com/registry/vowsandtester'
    assert.equal(
      textValue(plan, 'registryUrl'),
      'https://www.zola.com/registry/vowsandtester',
    )
  })

  it('round-trips through the stored plan', () => {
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
})
