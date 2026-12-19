import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MOMENTS, momentFilled, planningFromUnknown } from './planning.ts'
import type { Planning, TimelineRow } from './planning.ts'
import { overallProgress } from '../portal/progress.ts'
import { timelineQuestions } from '../portal/questions.ts'
import { coupleBySlug, createBooking, saveCouplePlanning } from './store.server.ts'

const seed = {
  coupleNames: 'Roxana and Ibu',
  email: 'roxana@example.com',
  phone: '555',
  weddingDate: '29 October 2026',
  venueName: "River's Edge",
}

/** The timeline screen's own count, computed exactly as the screen does. */
function screenCount(planning: Planning): { set: number; total: number } {
  const questions = timelineQuestions(planning)
  const items = planning.timeline.flatMap((row, index) => {
    const question = questions.find((item) => item.timelineIndex === index)
    return question ? [{ row, index }] : []
  })
  const shown = items.filter((item) => !item.row.hidden)
  return {
    set: shown.filter((item) => momentFilled(item.row)).length,
    total: shown.length,
  }
}

function numbers(planning: Planning): { set: number; total: number; percent: number } {
  return { ...screenCount(planning), percent: overallProgress(planning).percent }
}

/** The client's in-place patch (editTimeline) — a pure flag flip. */
function patch(planning: Planning, key: string, hidden: boolean): Planning {
  return {
    ...planning,
    timeline: planning.timeline.map((row) =>
      row.presetKey === key ? { ...row, hidden } : row,
    ),
  }
}

/** One server save echo: what the client sends comes back normalized. */
function saveEcho(planning: Planning): Planning {
  return planningFromUnknown(
    JSON.parse(JSON.stringify(planning)) as unknown,
    seed,
  )
}

const row = (over: Partial<TimelineRow>): TimelineRow => ({
  presetKey: '',
  id: '',
  section: 'Reception',
  activity: '',
  time: '',
  song: '',
  artist: '',
  notes: '',
  link: '',
  hidden: false,
  label: '',
  people: '',
  entries: [],
  mode: '',
  direct: false,
  ...over,
})
const preset = (key: string, over: Partial<TimelineRow> = {}): TimelineRow => {
  const moment = MOMENTS.find((item) => item.key === key)
  assert.ok(moment)
  return row({
    presetKey: key,
    id: key,
    section: moment.section,
    activity: moment.activity,
    ...over,
  })
}
const entry = (name: string, song = '') => ({
  id: `e-${name || song}`,
  name,
  time: '',
  song,
  artist: song ? 'A' : '',
  link: '',
})

/** A full, mostly-filled day in the current stored shape. */
function modernPlan(): TimelineRow[] {
  return [
    preset('guest-arrival', { time: '4:00 pm' }),
    preset('bridal-party', { time: '4:30 pm', entries: [entry('Party', 'Song A')] }),
    preset('bride-processional', { song: 'Canon', artist: 'Pachelbel' }),
    preset('registry'),
    preset('recessional', { time: '5:00 pm', song: 'Rec', artist: 'R' }),
    preset('cocktail-hour', { time: '5:00 pm' }),
    preset('entrance-party', { time: '6:30 pm', mode: 'pairs', entries: [entry('Alex and Sam', 'Uptown')] }),
    preset('entrance-couple', { time: '6:30 pm', song: 'Marry You', artist: 'Bruno' }),
    preset('first-dance', { time: '6:40 pm', song: 'First', artist: 'F' }),
    row({ id: 'custom-sofreh', activity: 'Sofreh Aghd', label: 'Sofreh Aghd', time: '6:45 pm', song: 'Sofreh Song', artist: 'S' }),
    preset('speeches', { entries: [entry('Priya'), entry('Dan'), entry('Ana')] }),
    preset('mother-son', { time: '7:25 pm', song: 'MS', artist: 'M' }),
    preset('father-daughter', { time: '7:26 pm', song: 'FD', artist: 'F' }),
    row({ id: 'custom-knife', activity: 'Persian knife dance', label: 'Persian knife dance', time: '7:30 pm', song: 'Knife', artist: 'K' }),
    row({ id: 'custom-cake', activity: 'Cake cutting ceremony', label: 'Cake cutting ceremony', song: 'Sugar', artist: 'Maroon 5' }),
    preset('open-dance', { time: '8:15 pm', song: 'Open', artist: 'O' }),
    preset('bouquet'),
    preset('last-dance', { time: '1:00 am', song: 'Last', artist: 'L' }),
  ]
}

/** The same day as an older portal stored it: activities only. */
function legacyPlan(): TimelineRow[] {
  const legacy = (section: string, activity: string, over: Partial<TimelineRow> = {}) =>
    row({ section, activity, ...over })
  return [
    legacy('Ceremony', 'Guest arrival', { time: '4:00 pm' }),
    legacy('Ceremony', 'Bridal party processional', { time: '4:30 pm', entries: [entry('Party', 'Song A')] }),
    legacy('Ceremony', "Bride's processional", { song: 'Canon', artist: 'Pachelbel' }),
    legacy('Ceremony', 'Recessional', { time: '5:00 pm', song: 'Rec', artist: 'R' }),
    legacy('Cocktail time', 'Cocktail hour', { time: '5:00 pm' }),
    legacy('Reception', 'Grand entrance — the couple', { time: '6:30 pm', song: 'Marry You', artist: 'Bruno' }),
    legacy('Reception', 'First dance', { time: '6:40 pm', song: 'First', artist: 'F' }),
    legacy('Reception', 'Speeches', { entries: [entry('Priya'), entry('Dan')] }),
    legacy('Reception', 'Cake cutting', { song: 'Sugar', artist: 'Maroon 5' }),
    legacy('Reception', 'Last dance', { time: '1:00 am', song: 'Last', artist: 'L' }),
  ]
}

/** A plan still carrying a filled retired 'cake' row in its raw form. */
function retiredRowPlan(): TimelineRow[] {
  return [
    ...modernPlan(),
    row({
      presetKey: 'cake',
      id: 'cake',
      activity: 'Cake cutting',
      song: 'Sugar',
      artist: 'Maroon 5',
      label: 'Cake cutting ceremony',
    }),
  ]
}

const fixtures: Array<[string, () => TimelineRow[]]> = [
  ['modern plan', modernPlan],
  ['legacy-format plan', legacyPlan],
  ['plan with a filled retired cake row', retiredRowPlan],
]

describe('anchor hide → Undo round-trip', () => {
  for (const [name, fixture] of fixtures) {
    for (const anchorKey of ['photos-anchor', 'dinner-anchor']) {
      it(`${name}: ${anchorKey} hide → save → Undo → save → reload changes no number`, () => {
        const loaded = planningFromUnknown({ timeline: fixture() }, seed)
        const before = numbers(loaded)
        const anchorBefore = loaded.timeline.find(
          (item) => item.presetKey === anchorKey,
        )
        assert.ok(anchorBefore, 'the anchor is on the loaded day line')

        // Hide it, and the save echo comes back: the rule is that an
        // anchor never counts toward the moments-set count or the
        // percentage — hidden or not — so neither number may move,
        // even while it is hidden.
        const hiddenEcho = saveEcho(patch(loaded, anchorKey, true))
        assert.deepEqual(numbers(hiddenEcho), before)
        const anchorHidden = hiddenEcho.timeline.find(
          (item) => item.presetKey === anchorKey,
        )
        assert.equal(anchorHidden?.hidden, true)
        assert.equal(anchorHidden?.time, anchorBefore.time)

        // Undo, save echo again, and a fresh load: a perfect
        // round-trip — same numbers, and the anchor row itself is the
        // same row (id, kind, time, flag) it was before the hide.
        const undoneEcho = saveEcho(patch(hiddenEcho, anchorKey, false))
        assert.deepEqual(numbers(undoneEcho), before)
        const reloaded = saveEcho(undoneEcho)
        assert.deepEqual(numbers(reloaded), before)
        const anchorAfter = reloaded.timeline.find(
          (item) => item.presetKey === anchorKey,
        )
        assert.deepEqual(anchorAfter, anchorBefore)
      })
    }
  }
})

describe('duplicate entry ids never un-fill a moment', () => {
  it('a speaker typed second under a colliding id survives the read', () => {
    const loaded = planningFromUnknown(
      {
        timeline: [
          preset('speeches', {
            entries: [
              { id: 'custom-1', name: '', time: '', song: '', artist: '', link: '' },
              { id: 'custom-1', name: 'Priya', time: '', song: '', artist: '', link: '' },
            ],
          }),
        ],
      },
      seed,
    )
    const speeches = loaded.timeline.find((item) => item.presetKey === 'speeches')
    assert.ok(speeches)
    assert.equal(momentFilled(speeches), true)
    assert.equal(
      speeches.entries.some((item) => item.name === 'Priya'),
      true,
    )
    // And it stays filled across a further save cycle.
    const again = saveEcho(loaded)
    const speechesAgain = again.timeline.find(
      (item) => item.presetKey === 'speeches',
    )
    assert.ok(speechesAgain)
    assert.equal(momentFilled(speechesAgain), true)
  })

  it('a song on a later duplicate entry fills the kept entry’s blanks', () => {
    const loaded = planningFromUnknown(
      {
        timeline: [
          preset('bridal-party', {
            entries: [
              { id: 'custom-1', name: 'Wedding party', time: '', song: '', artist: '', link: '' },
              { id: 'custom-1', name: '', time: '', song: 'Song A', artist: 'A', link: '' },
            ],
          }),
        ],
      },
      seed,
    )
    const party = loaded.timeline.find((item) => item.presetKey === 'bridal-party')
    assert.ok(party)
    assert.equal(party.entries.length, 1)
    assert.equal(party.entries[0]?.name, 'Wedding party')
    assert.equal(party.entries[0]?.song, 'Song A')
    assert.equal(momentFilled(party), true)
  })
})

const liveBook = Boolean(process.env.DATABASE_URL)

describe('anchor round-trip through the real save path', { skip: liveBook }, () => {
  it('hide → save → Undo → save → reload keeps the count and the row', async () => {
    const booking = await createBooking({
      partnerOne: 'Roxana',
      partnerTwo: 'Ibu',
      email: 'roxana-roundtrip@example.com',
      phone: '555-0100',
      eventDate: '2028-10-29',
      stagDate: null,
      packageId: 'reception',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: "River's Edge",
      venueStreet: '',
      venueTwoName: '',
      venueTwoStreet: '',
      sample: true,
      notes: '',
    })
    const page = await coupleBySlug(booking.slug)
    assert.ok(page)
    // Give the fresh plan a filled day, saved through the real path.
    const filled = await saveCouplePlanning(booking.slug, {
      ...page.planning,
      timeline: modernPlan(),
    })
    const before = numbers(filled)
    const anchorBefore = filled.timeline.find(
      (item) => item.presetKey === 'photos-anchor',
    )
    assert.ok(anchorBefore)

    const hiddenSaved = await saveCouplePlanning(
      booking.slug,
      patch(filled, 'photos-anchor', true),
    )
    assert.deepEqual(numbers(hiddenSaved), before)

    const undoneSaved = await saveCouplePlanning(
      booking.slug,
      patch(hiddenSaved, 'photos-anchor', false),
    )
    assert.deepEqual(numbers(undoneSaved), before)

    const reloaded = await coupleBySlug(booking.slug)
    assert.ok(reloaded)
    assert.deepEqual(numbers(reloaded.planning), before)
    assert.deepEqual(
      reloaded.planning.timeline.find((item) => item.presetKey === 'photos-anchor'),
      anchorBefore,
    )
  })
})
