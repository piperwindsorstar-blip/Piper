import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  blankPlanning,
  dayChapters,
  timeChipLabel,
} from './planning.ts'
import type { Planning, TimelineRow } from './planning.ts'

const seed = {
  coupleNames: 'Nora and Ellis',
  email: 'nora@example.com',
  phone: '555-0100',
  weddingDate: '18 September 2027',
  venueName: 'Glenhyrst Gardens',
}

function chaptersOf(planning: Planning): Map<string, string> {
  const chapters = dayChapters(planning.timeline)
  return new Map(
    planning.timeline.map((row, index) => [row.presetKey || row.id, chapters[index] ?? '']),
  )
}

describe('time chips', () => {
  it('tidies only the times that settle their own am/pm', () => {
    assert.equal(timeChipLabel('4pm'), '4:00 pm')
    assert.equal(timeChipLabel('4:30 PM'), '4:30 pm')
    assert.equal(timeChipLabel('12:15 a.m.'), '12:15 am')
    assert.equal(timeChipLabel('16:45'), '4:45 pm')
    assert.equal(timeChipLabel('17:00'), '5:00 pm')
    assert.equal(timeChipLabel('00:15'), '12:15 am')
  })

  it('never guesses at a bare time, and never tidies prose', () => {
    // A bare hour could be either half of the day: shown as typed.
    assert.equal(timeChipLabel('4:15'), null)
    assert.equal(timeChipLabel('9:00'), null)
    assert.equal(timeChipLabel('12:00'), null)
    assert.equal(timeChipLabel('7'), null)
    // Not times at all, or not single times: shown as typed.
    assert.equal(timeChipLabel('after speeches'), null)
    assert.equal(timeChipLabel('6:30 PM – 1:00 AM'), null)
    assert.equal(timeChipLabel('TBD'), null)
    assert.equal(timeChipLabel('~8ish'), null)
    assert.equal(timeChipLabel('25:00'), null)
    assert.equal(timeChipLabel(''), null)
  })
})

describe('day chapters', () => {
  it('groups a blank plan into the five chapters, in day order', () => {
    const chapters = chaptersOf(blankPlanning(seed))
    assert.equal(chapters.get('guest-arrival'), 'Ceremony')
    assert.equal(chapters.get('recessional'), 'Ceremony')
    assert.equal(chapters.get('cocktail-hour'), 'Cocktail hour')
    assert.equal(chapters.get('entrance-party'), 'The entrance')
    assert.equal(chapters.get('first-dance'), 'The entrance')
    assert.equal(chapters.get('speeches'), 'Dinner & speeches')
    assert.equal(chapters.get('mother-son'), 'Dancing')
    assert.equal(chapters.get('last-dance'), 'Dancing')
  })

  it('moves the first dance to Dancing when the entrance is picked but not straight-through', () => {
    const base = blankPlanning(seed)
    const planning: Planning = {
      ...base,
      timeline: base.timeline.map((row) =>
        row.presetKey === 'entrance-couple'
          ? { ...row, song: 'Marry You', artist: 'Bruno Mars', direct: false }
          : row,
      ),
    }
    const chapters = chaptersOf(planning)
    assert.equal(chapters.get('entrance-couple'), 'The entrance')
    assert.equal(chapters.get('first-dance'), 'Dancing')
    // The speeches after it keep their own chapter only if it has not
    // been passed; here Dancing came first, so no header ever repeats.
    const sequence = dayChapters(planning.timeline)
    const headers = sequence.filter(
      (chapter, index) => index === 0 || chapter !== sequence[index - 1],
    )
    assert.equal(new Set(headers).size, headers.length)
  })

  it('keeps the first dance in The entrance when straight-through is on', () => {
    const base = blankPlanning(seed)
    const planning: Planning = {
      ...base,
      timeline: base.timeline.map((row) =>
        row.presetKey === 'entrance-couple'
          ? { ...row, song: 'Marry You', direct: true }
          : row,
      ),
    }
    assert.equal(chaptersOf(planning).get('first-dance'), 'The entrance')
  })

  it('a moment dragged back joins the chapter above it — headers never duplicate', () => {
    const base = blankPlanning(seed)
    const bouquet = base.timeline.find((row) => row.presetKey === 'bouquet') as TimelineRow
    const rest = base.timeline.filter((row) => row.presetKey !== 'bouquet')
    const at = rest.findIndex((row) => row.presetKey === 'registry')
    const timeline = [...rest.slice(0, at), bouquet, ...rest.slice(at)]
    const chapters = dayChapters(timeline)
    // Bouquet sits among the ceremony rows now: it reads as Ceremony,
    // and Dancing still gets exactly one header, down at the dancing rows.
    assert.equal(chapters[at], 'Ceremony')
    const headers = chapters.filter(
      (chapter, index) => index === 0 || chapter !== chapters[index - 1],
    )
    assert.deepEqual(headers, [
      'Ceremony',
      'Cocktail hour',
      'The entrance',
      'Dinner & speeches',
      'Dancing',
    ])
  })

  it("a couple's own moment joins the chapter of the moment above it", () => {
    const base = blankPlanning(seed)
    const custom: TimelineRow = {
      ...base.timeline[0] as TimelineRow,
      id: 'custom-1',
      presetKey: '',
      activity: 'Unity candle',
      label: 'Unity candle',
      section: 'Ceremony',
    }
    const at = base.timeline.findIndex((row) => row.presetKey === 'registry')
    const timeline = [
      ...base.timeline.slice(0, at),
      custom,
      ...base.timeline.slice(at),
    ]
    assert.equal(dayChapters(timeline)[at], 'Ceremony')
  })
})
