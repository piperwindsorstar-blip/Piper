import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  blankPlanning,
  dayChapters,
  isCeremonyPackage,
  parsePlanning,
  planningFromUnknown,
} from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import { createBooking, coupleBySlug, saveCouplePlanning } from '../crm/store.server.ts'
import { overallProgress, sectionProgress } from './progress.ts'
import { timelineQuestions } from './questions.ts'
import { sheetChapters } from './sheet-lines.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Ava and Noah',
  email: 'ava@example.com',
  phone: '555-0100',
  weddingDate: '2028-06-10',
  venueName: 'The Hall',
}

function filledPlan() {
  const plan = blankPlanning(SEED)
  for (const row of plan.timeline) {
    if (row.presetKey === 'guest-arrival') row.time = '3:30 pm'
    if (row.presetKey === 'bride-processional') row.song = 'Canon in D'
    if (row.presetKey === 'first-dance') row.song = 'At Last'
    if (row.presetKey === 'cocktail-hour') row.song = 'Jazz set'
  }
  return plan
}

describe('ceremony-only (The Aisle) view filtering', () => {
  it('keys off packageId only, never the display name', () => {
    assert.equal(isCeremonyPackage('ceremony'), true)
    assert.equal(isCeremonyPackage('full'), false)
    assert.equal(isCeremonyPackage('The Aisle'), false)
    assert.equal(isCeremonyPackage(''), false)
    assert.equal(isCeremonyPackage(null), false)
    assert.equal(isCeremonyPackage(undefined), false)
  })

  it('timeline questions for a ceremony couple are the Ceremony chapter only', () => {
    const plan = filledPlan()
    const all = timelineQuestions(plan)
    const ceremony = timelineQuestions(plan, {}, true)
    assert.ok(all.length > ceremony.length)
    assert.equal(ceremony.length, 5)
    const chapters = dayChapters(plan.timeline)
    for (const question of ceremony) {
      assert.equal(chapters[question.timelineIndex ?? -1], 'Ceremony')
    }
    // Neither anchor ever becomes a question, filtered or not.
    for (const question of all) {
      const row = plan.timeline[question.timelineIndex ?? -1]
      assert.notEqual(row?.presetKey, 'photos-anchor')
      assert.notEqual(row?.presetKey, 'dinner-anchor')
    }
  })

  it('a custom moment in the ceremony chapter still shows; one later in the day does not', () => {
    const plan = filledPlan()
    const ceremonyCustom = {
      ...plan.timeline[0]!,
      id: 'custom-ceremony',
      presetKey: '',
      activity: 'Unity candle',
      song: 'Ave Maria',
    }
    const lateCustom = {
      ...plan.timeline[0]!,
      id: 'custom-late',
      presetKey: '',
      activity: 'Shoe game',
      song: '',
    }
    // Unity candle right after guest arrival (Ceremony chapter); shoe
    // game at the very end of the stored order (Dancing chapter).
    plan.timeline = [
      plan.timeline[0]!,
      ceremonyCustom,
      ...plan.timeline.slice(1),
      lateCustom,
    ]
    const ceremony = timelineQuestions(plan, {}, true)
    const ids = ceremony.map((question) => question.id)
    assert.ok(ids.includes('moment-custom-ceremony'))
    assert.ok(!ids.includes('moment-custom-late'))
  })

  it('progress counts only what a ceremony couple is shown', () => {
    const plan = filledPlan()
    const timeline = sectionProgress(plan, 'timeline', {}, true)
    // Five ceremony moments; guest arrival (time) and the processional
    // (song) are set, the other three are not.
    assert.equal(timeline.total, 5)
    assert.equal(timeline.answered, 2)
    const unfiltered = sectionProgress(plan, 'timeline')
    assert.ok(unfiltered.total > timeline.total)
    // The reception answers still on the plan do not leak into the
    // ceremony couple's overall percentage either: the overall total
    // drops by exactly what each section's filtering removes (the
    // timeline chapters, plus the reception questions in Details and
    // Music).
    const overall = overallProgress(plan, {}, true)
    const sectionDelta = (section: 'details' | 'music' | 'timeline') =>
      sectionProgress(plan, section).total -
      sectionProgress(plan, section, {}, true).total
    assert.equal(
      overall.total,
      overallProgress(plan).total -
        (sectionDelta('details') +
          sectionDelta('music') +
          sectionDelta('timeline')),
    )
  })

  it('the run-of-show sheet shows the Ceremony chapter only', () => {
    const plan = filledPlan()
    const groups = sheetChapters(plan.timeline, true)
    assert.deepEqual(
      groups.map((group) => group.chapter),
      ['Ceremony'],
    )
    const full = sheetChapters(plan.timeline)
    assert.ok(full.length > 1)
  })

  it('filtering is view-level: stored answers outside the ceremony survive a round trip', () => {
    const plan = filledPlan()
    const stored = JSON.stringify(plan)
    const parsed = parsePlanning(stored, SEED).planning
    const firstDance = parsed.timeline.find(
      (row) => row.presetKey === 'first-dance',
    )
    assert.equal(firstDance?.song, 'At Last')
    const again = planningFromUnknown(JSON.parse(stored), SEED)
    assert.equal(
      again.timeline.find((row) => row.presetKey === 'cocktail-hour')?.song,
      'Jazz set',
    )
    // And the full stored timeline still holds every seeded row.
    assert.equal(parsed.timeline.length, plan.timeline.length)
  })
})

const liveBook = Boolean(process.env.DATABASE_URL)

describe('ceremony booking through the store', { skip: liveBook }, () => {
  it('coupleBySlug carries packageId, and a saved non-ceremony answer stays stored', async () => {
    const booking = await createBooking({
      partnerOne: 'Ava',
      partnerTwo: 'Noah',
      email: 'ava@example.com',
      phone: '555-0100',
      eventDate: '2028-06-10',
      stagDate: null,
      packageId: 'ceremony',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: 'The Hall',
      venueStreet: '12 Chapel Lane',
      venueTwoName: '',
      venueTwoStreet: '',
      sample: true,
      notes: '',
    })
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    assert.equal(page.packageId, 'ceremony')
    // Plan creation still seeds the whole day into the (virtual) plan —
    // filtering is a view concern, so an upgrade restores everything.
    assert.equal(page.planning.timeline.length, filledPlan().timeline.length)

    const withReception = {
      ...page.planning,
      timeline: page.planning.timeline.map((row) =>
        row.presetKey === 'first-dance' ? { ...row, song: 'At Last' } : row,
      ),
    }
    await saveCouplePlanning(booking.slug, withReception)
    const reloaded = await coupleBySlug(booking.slug)
    assert.ok(reloaded)
    assert.equal(
      reloaded.planning.timeline.find((row) => row.presetKey === 'first-dance')
        ?.song,
      'At Last',
    )
    // The ceremony couple's own progress view counts ceremony only.
    const progress = sectionProgress(reloaded.planning, 'timeline', {}, true)
    assert.equal(progress.total, 5)
  })
})
