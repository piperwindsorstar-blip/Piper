import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  blankPlanning,
  parsePlanning,
  planningFromUnknown,
} from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import { playlistPresetsFor } from './playlists.ts'
import { extrasProgress, overallProgress, sectionProgress } from './progress.ts'
import {
  CEREMONY_HIDDEN_QUESTIONS,
  QUESTIONS,
  sectionQuestions,
} from './questions.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Ava and Noah',
  email: 'ava@example.com',
  phone: '555-0100',
  weddingDate: '2028-06-10',
  venueName: 'The Hall',
}

/**
 * The full Details + Music classification for a ceremony-only couple.
 * Every question is in exactly one list; a question added later fails
 * here until someone decides which side of the Aisle it belongs on.
 */
const CEREMONY_KEPT_QUESTIONS = [
  // Details: the basics, venue and ceremony, party, setup, catch-all.
  'weddingDate',
  'coupleNames',
  'lastName',
  'email',
  'phone',
  'guestCount',
  // The couple's own gift registry link: not a reception question, so
  // a ceremony couple keeps it (Dec 16, 2026).
  'registryUrl',
  'venueName',
  'ceremonyAddress',
  'hasPlanner',
  'plannerEmail',
  'bridesmaids',
  'groomsmen',
  'mc',
  'boothSpace',
  'outside',
  'requests',
  // Music: the vibe, the all-day lists, the one Playlists question
  // (kept for The Aisle — its Pre-ceremony and Ceremony presets are
  // ceremony music), the anniversary keepsake.
  'genres',
  'mustPlay',
  'doNotPlay',
  'playlists',
  'anniversaryPlaylist',
]

describe('ceremony-only Details and Music filtering', () => {
  it('classifies every Details and Music question exactly once', () => {
    const ids = QUESTIONS.filter(
      (question) =>
        question.section === 'details' || question.section === 'music',
    ).map((question) => question.id)
    assert.ok(ids.length > 0)
    for (const id of ids) {
      const hidden = CEREMONY_HIDDEN_QUESTIONS.has(id)
      const kept = CEREMONY_KEPT_QUESTIONS.includes(id)
      assert.ok(
        hidden !== kept,
        `${id} must be classified exactly once (hidden or kept)`,
      )
    }
    assert.deepEqual([...CEREMONY_HIDDEN_QUESTIONS].sort(), [
      'dedications',
      'guestRequests',
      'receptionAddress',
      'receptionSame',
      'uplightColours',
    ])
  })

  it('a ceremony couple is never built the hidden questions', () => {
    const plan = blankPlanning(SEED)
    for (const section of ['details', 'music'] as const) {
      const shown = sectionQuestions(plan, section, {}, true).map((q) => q.id)
      for (const id of CEREMONY_HIDDEN_QUESTIONS) {
        assert.ok(!shown.includes(id), `${id} should be hidden`)
      }
      const unfiltered = sectionQuestions(plan, section).map((q) => q.id)
      assert.ok(unfiltered.length > shown.length)
    }
    const details = sectionQuestions(plan, 'details', {}, true).map((q) => q.id)
    assert.ok(details.includes('ceremonyAddress'))
    assert.ok(details.includes('mc'))
    const music = sectionQuestions(plan, 'music', {}, true).map((q) => q.id)
    assert.ok(music.includes('mustPlay'))
    assert.ok(music.includes('doNotPlay'))
  })

  it('progress counts only what a ceremony couple is shown', () => {
    const plan = blankPlanning(SEED)
    // Answer exactly the counted questions the filter hides, plus the
    // two optional extras it hides.
    plan.receptionChoice = 'Different place'
    plan.receptionSame = false
    plan.guestRequests = 'Play what fits'
    plan.dedications = 'For Grandma'
    plan.uplightColours = 'Pink'
    const full = overallProgress(plan)
    const ceremony = overallProgress(plan, {}, true)
    // Overall, the filtered total also drops the non-ceremony timeline
    // moments; within Details + Music the filter removes three counted
    // questions (receptionSame, the still-blank receptionAddress it
    // reveals, and guestRequests) — two of which were answered.
    const timelineDelta =
      sectionProgress(plan, 'timeline').total -
      sectionProgress(plan, 'timeline', {}, true).total
    assert.equal(full.total - ceremony.total, timelineDelta + 3)
    assert.equal(full.answered - ceremony.answered, 2)
    const extrasFull = extrasProgress(plan)
    const extrasCeremony = extrasProgress(plan, undefined, {}, true)
    assert.equal(extrasFull.total - extrasCeremony.total, 2)
    assert.equal(
      sectionProgress(plan, 'details').total -
        sectionProgress(plan, 'details', {}, true).total,
      2,
    )
    assert.equal(
      sectionProgress(plan, 'music').total -
        sectionProgress(plan, 'music', {}, true).total,
      1,
    )
  })

  it("the Playlists question's preset rows are per package", () => {
    // One question, two preset sets (Martin's ruling, Dec 15, 2026):
    // The Aisle sees Pre-ceremony + Ceremony + Special; a full day
    // sees Pre-ceremony, Cocktail, Dinner and Dance, and no Ceremony
    // row. The question itself stays classified kept for The Aisle
    // (it is in CEREMONY_KEPT_QUESTIONS above) — only its rows vary.
    assert.deepEqual(
      playlistPresetsFor(true).map(({ label }) => label),
      ['Pre-ceremony', 'Ceremony'],
    )
    assert.deepEqual(
      playlistPresetsFor(false).map(({ label }) => label),
      ['Pre-ceremony', 'Cocktail', 'Dinner', 'Dance'],
    )
  })

  it('filtering is view-level: hidden answers survive a round trip untouched', () => {
    const plan = blankPlanning(SEED)
    plan.receptionChoice = 'Different place'
    plan.receptionAddress = '44 Barn Road'
    plan.guestRequests = 'No requests'
    plan.dedications = 'For Grandma'
    plan.uplightColours = 'Pink'
    const stored = JSON.stringify(plan)
    // Building the filtered views must not mutate the plan.
    sectionQuestions(plan, 'details', {}, true)
    sectionQuestions(plan, 'music', {}, true)
    overallProgress(plan, {}, true)
    assert.equal(JSON.stringify(plan), stored)
    const parsed = parsePlanning(stored, SEED).planning
    assert.equal(parsed.guestRequests, 'No requests')
    // receptionAddress is an inquiry field: parsePlanning re-derives
    // it from the booking seed by design, so its round trip is checked
    // through planningFromUnknown, which reads the stored value.
    const again = planningFromUnknown(JSON.parse(stored), SEED)
    assert.equal(again.receptionAddress, '44 Barn Road')
    assert.equal(again.dedications, 'For Grandma')
    assert.equal(again.uplightColours, 'Pink')
  })
})
