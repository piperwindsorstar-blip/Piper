import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DAY_CHAPTERS,
  blankPlanning,
  dayChapters,
  momentChipTime,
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
    planning.timeline.map((row, index) => [
      row.presetKey || row.id,
      chapters[index] ?? '',
    ]),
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
  it('groups a blank plan into the four chapters, in day order', () => {
    const chapters = chaptersOf(blankPlanning(seed))
    assert.equal(chapters.get('guest-arrival'), 'Ceremony')
    assert.equal(chapters.get('recessional'), 'Ceremony')
    assert.equal(chapters.get('photos-anchor'), 'Cocktail hour')
    assert.equal(chapters.get('cocktail-hour'), 'Cocktail hour')
    // The whole reception — entrances, first dance, parent dances and
    // speeches — happens while dinner is on.
    assert.equal(chapters.get('entrance-party'), 'Reception')
    assert.equal(chapters.get('entrance-couple'), 'Reception')
    assert.equal(chapters.get('first-dance'), 'Reception')
    assert.equal(chapters.get('dinner-anchor'), 'Reception')
    assert.equal(chapters.get('speeches'), 'Reception')
    assert.equal(chapters.get('mother-son'), 'Reception')
    assert.equal(chapters.get('father-daughter'), 'Reception')
    // Dancing is only what comes after dinner.
    assert.equal(chapters.get('bouquet'), 'Dancing')
    assert.equal(chapters.get('open-dance'), 'Dancing')
    assert.equal(chapters.get('last-dance'), 'Dancing')
  })

  it('speeches stored after the dancing moments still display under Reception', () => {
    const base = blankPlanning(seed)
    const speeches = base.timeline.find(
      (row) => row.presetKey === 'speeches',
    ) as TimelineRow
    const rest = base.timeline.filter((row) => row.presetKey !== 'speeches')
    // Stored dead last, after the last dance — the stored order is the
    // couple's business, but the chapter comes from the kind.
    const timeline = [...rest, speeches]
    const chapters = chaptersOf({ ...base, timeline })
    assert.equal(chapters.get('speeches'), 'Reception')
    assert.equal(chapters.get('last-dance'), 'Dancing')
    // Grouped for display, the chapters still come out in day order.
    const grouped = DAY_CHAPTERS.filter((chapter) =>
      dayChapters(timeline).includes(chapter),
    )
    assert.deepEqual(grouped, [
      'Ceremony',
      'Cocktail hour',
      'Reception',
      'Dancing',
    ])
  })

  it('a preset dragged out of its part of the day keeps its chapter', () => {
    const base = blankPlanning(seed)
    const bouquet = base.timeline.find(
      (row) => row.presetKey === 'bouquet',
    ) as TimelineRow
    const rest = base.timeline.filter((row) => row.presetKey !== 'bouquet')
    const at = rest.findIndex((row) => row.presetKey === 'registry')
    const timeline = [...rest.slice(0, at), bouquet, ...rest.slice(at)]
    // Bouquet sits among the ceremony rows in storage now — it still
    // displays under Dancing, because the kind decides, not the slot.
    assert.equal(dayChapters(timeline)[at], 'Dancing')
  })

  it('the "straight into our first dance" flag no longer moves the first dance', () => {
    const base = blankPlanning(seed)
    for (const direct of [true, false]) {
      const planning: Planning = {
        ...base,
        timeline: base.timeline.map((row) =>
          row.presetKey === 'entrance-couple'
            ? { ...row, song: 'Marry You', artist: 'Bruno Mars', direct }
            : row,
        ),
      }
      const chapters = chaptersOf(planning)
      assert.equal(chapters.get('entrance-couple'), 'Reception')
      assert.equal(chapters.get('first-dance'), 'Reception')
      // The flag itself is untouched — only its chapter side effect went.
      const entrance = planning.timeline.find(
        (row) => row.presetKey === 'entrance-couple',
      )
      assert.equal(entrance?.direct, direct)
    }
  })

  it("a couple's own moment joins the chapter of the moment above it", () => {
    const base = blankPlanning(seed)
    const custom: TimelineRow = {
      ...(base.timeline[0] as TimelineRow),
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
    // And one added after the bouquet toss lands in Dancing.
    const afterBouquet = base.timeline.findIndex(
      (row) => row.presetKey === 'bouquet',
    )
    const timeline2 = [
      ...base.timeline.slice(0, afterBouquet + 1),
      { ...custom, id: 'custom-2' },
      ...base.timeline.slice(afterBouquet + 1),
    ]
    assert.equal(dayChapters(timeline2)[afterBouquet + 1], 'Dancing')
  })
})

describe('moment chip time', () => {
  it("shows the processional's own time in its chip, exactly as the editor holds it", () => {
    const base = blankPlanning(seed)
    const row = base.timeline.find(
      (item) => item.presetKey === 'bride-processional',
    ) as TimelineRow
    // The shape from the live finding: the editor holds 6:10 pm.
    assert.equal(momentChipTime({ ...row, time: '6:10 pm' }), '6:10 pm')
    assert.equal(momentChipTime({ ...row, time: '' }), 'add time')
    // A bare time is never tidied into a guess — it shows as typed.
    assert.equal(momentChipTime({ ...row, time: '6:10' }), '6:10')
    assert.equal(
      momentChipTime({ ...row, time: 'after the photos' }),
      'after the photos',
    )
  })
})
