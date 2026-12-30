import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning } from '../crm/planning.ts'
import { masterDrafts, masterFromDrafts, parseMaster } from './master.ts'
import { overallProgress } from './progress.ts'
import {
  ESSENTIAL_QUESTION_IDS,
  isEssentialQuestion,
  sectionQuestions,
} from './questions.ts'

const seed = {
  coupleNames: '',
  email: '',
  phone: '',
  weddingDate: '',
  venueName: '',
}

describe('essentials plan question set', () => {
  it('names only questions that exist, in their own sections', () => {
    const planning = blankPlanning(seed)
    for (const section of ['details', 'music'] as const) {
      const ids = sectionQuestions(planning, section, {}).map((q) => q.id)
      for (const id of ESSENTIAL_QUESTION_IDS[section] ?? []) {
        assert.ok(ids.includes(id), `${section} has no question ${id}`)
        assert.equal(isEssentialQuestion(section, id), true)
      }
    }
    // The ruling's set, no more: entrances and the first dance live
    // in the Timeline, which the essentials plan shows in full.
    assert.deepEqual(ESSENTIAL_QUESTION_IDS.music, ['mustPlay', 'doNotPlay'])
    assert.equal(ESSENTIAL_QUESTION_IDS.timeline, null)
    assert.equal(isEssentialQuestion('details', 'guestCount'), false)
    assert.equal(isEssentialQuestion('music', 'genres'), false)
  })
})

describe('portal master wording', () => {
  it('stores only the wording that differs from the code', () => {
    const drafts = masterDrafts({})
    const lastName = drafts.find((draft) => draft.id === 'lastName')
    assert.ok(lastName)
    const changed = masterFromDrafts(
      drafts.map((draft) =>
        draft.id === 'lastName'
          ? { ...draft, label: 'Which last name should I announce?' }
          : draft,
      ),
    )
    assert.deepEqual(changed.lastName, {
      label: 'Which last name should I announce?',
    })
    assert.equal(changed.phone, undefined)
    const again = masterFromDrafts(
      masterDrafts(changed).map((draft) =>
        draft.id === 'lastName'
          ? { ...draft, label: draft.defaults.label }
          : draft,
      ),
    )
    assert.equal(again.lastName, undefined)
  })

  it('hides a question on every plan and keeps a couple rename', () => {
    const master = parseMaster({
      guestCount: { hidden: true, label: 'Headcount' },
      'timeline-8': { label: 'Your song' },
    })
    const planning = blankPlanning(seed)
    const firstDanceAt = planning.timeline.findIndex(
      (row) => row.presetKey === 'first-dance',
    )
    planning.timeline[firstDanceAt] = {
      ...planning.timeline[firstDanceAt],
      label: 'Our dance',
    }
    const questions = sectionQuestions(planning, 'timeline', master)
    const firstDance = questions.find(
      (question) => question.id === 'moment-first-dance',
    )
    assert.ok(Object.hasOwn(master, 'moment-first-dance'))
    assert.equal(master['moment-first-dance'].label, 'Your song')
    assert.ok(firstDance)
    assert.equal(firstDance.rail, 'Our dance')
    assert.equal(firstDance.label, 'Our dance')
    const progress = overallProgress(planning, master)
    const plain = overallProgress(planning)
    assert.equal(progress.total, plain.total - 1)
    const details = sectionQuestions(planning, 'details', master)
    const guestCount = details.find((question) => question.id === 'guestCount')
    assert.ok(guestCount)
    assert.equal(guestCount.hiddenByMaster, true)
    assert.equal(guestCount.label, 'Headcount')
  })
})
