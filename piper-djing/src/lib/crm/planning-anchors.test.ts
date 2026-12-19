import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CUSTOM_MOMENT_MAX,
  MOMENTS,
  addCustomMomentAfter,
  blankPlanning,
  momentFilled,
  momentKind,
  planningFromUnknown,
  timeChipLabel,
} from './planning.ts'
import type { TimelineRow } from './planning.ts'
import { overallProgress, sectionProgress } from '../portal/progress.ts'

const seed = {
  coupleNames: 'Nora and Ellis',
  email: 'nora@example.com',
  phone: '555-0100',
  weddingDate: '18 September 2027',
  venueName: 'Glenhyrst Gardens',
}

/** A stored plan with every field of every kind filled in. */
function richRawTimeline(): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = MOMENTS.map((moment) => ({
    presetKey: moment.key,
    section: moment.section,
    activity: moment.activity,
    time: '6:10 pm',
    song: '',
    artist: '',
    notes: 'a note',
    link: '',
    hidden: false,
    label: '',
    people: 'Sam and Jo',
    entries: [],
    mode: '',
    direct: false,
  }))
  const byKey = (key: string) =>
    rows.find((row) => row.presetKey === key) as Record<string, unknown>
  byKey('bride-processional').song = 'Canon in D'
  byKey('bride-processional').artist = 'Pachelbel'
  byKey('bride-processional').link = 'https://youtu.be/abc'
  byKey('bridal-party').entries = [
    {
      id: 'partner',
      name: 'Partner',
      time: '',
      song: 'Levitating',
      artist: 'Dua Lipa',
      link: '',
    },
    {
      id: 'custom-1',
      name: 'Flower girl',
      time: '',
      song: '',
      artist: '',
      link: 'https://open.spotify.com/track/x',
    },
  ]
  byKey('entrance-party').mode = 'pairs'
  byKey('entrance-party').entries = [
    {
      id: 'pair-1',
      name: 'Alex and Sam',
      time: '',
      song: 'Uptown Funk',
      artist: 'Bruno Mars',
      link: '',
    },
  ]
  byKey('entrance-couple').song = 'Marry You'
  byKey('entrance-couple').direct = true
  byKey('speeches').entries = [
    { id: 'custom-1', name: 'Priya', time: '7:45 pm', song: '', artist: '', link: '' },
    { id: 'custom-2', name: 'Dan', time: '', song: '', artist: '', link: '' },
  ]
  byKey('bouquet').hidden = true
  byKey('recessional').label = 'Our exit'
  rows.push({
    presetKey: '',
    id: 'custom-9',
    section: 'Reception',
    activity: 'Shoe game',
    time: '9:30 pm',
    song: '',
    artist: '',
    notes: '',
    link: '',
    hidden: false,
    label: 'Shoe game',
    people: '',
    entries: [],
    mode: '',
    direct: false,
  })
  return rows
}

describe('photos and dinner anchors', () => {
  it('arrive blank in a new plan, in their places on the day', () => {
    const planning = blankPlanning(seed)
    const keys = planning.timeline.map((row) => row.presetKey)
    assert.equal(keys[keys.indexOf('cocktail-hour') - 1], 'photos-anchor')
    assert.equal(keys[keys.indexOf('speeches') - 1], 'dinner-anchor')
    for (const key of ['photos-anchor', 'dinner-anchor']) {
      const row = planning.timeline.find((item) => item.presetKey === key)
      assert.equal(momentKind(key), 'anchor')
      assert.equal(row?.time, '')
      assert.equal(row ? momentFilled(row) : true, false)
    }
    assert.equal(planning.timeline.length, MOMENTS.length + 2)
  })

  it('keep a saved time across a reload, and stay put', () => {
    const stored = {
      timeline: [
        { presetKey: 'photos-anchor', time: '4:35 pm' },
        { presetKey: 'dinner-anchor', time: '7:00 pm' },
        ...richRawTimeline(),
      ],
    }
    const planning = planningFromUnknown(stored, seed)
    const photos = planning.timeline.find(
      (row) => row.presetKey === 'photos-anchor',
    )
    const dinner = planning.timeline.find(
      (row) => row.presetKey === 'dinner-anchor',
    )
    assert.equal(photos?.time, '4:35 pm')
    assert.equal(dinner?.time, '7:00 pm')
    const keys = planning.timeline.map((row) => row.presetKey)
    assert.equal(keys[keys.indexOf('cocktail-hour') - 1], 'photos-anchor')
    assert.equal(keys[keys.indexOf('speeches') - 1], 'dinner-anchor')
    // And once more through the round trip: still there, still timed.
    const again = planningFromUnknown(
      { timeline: planning.timeline },
      seed,
    )
    assert.equal(
      again.timeline.find((row) => row.presetKey === 'dinner-anchor')?.time,
      '7:00 pm',
    )
  })

  it('retired dinner and cake rows: empty ones drop, filled ones are preserved; the new Dinner marker is not them', () => {
    const planning = planningFromUnknown(
      {
        timeline: [
          { presetKey: 'dinner', activity: 'Dinner music', song: 'Old Song' },
          { presetKey: 'cake', activity: 'Cake cutting', song: 'Sugar' },
          { activity: 'Dinner music', song: 'Older Song' },
          { activity: 'Cake cutting', song: 'Sweeter' },
          { presetKey: 'dinner', activity: 'Dinner music' },
          { presetKey: 'cake', activity: 'Cake cutting' },
        ],
      },
      seed,
    )
    // The retired keys never come back as presets…
    assert.ok(
      !planning.timeline.some(
        (row) => row.presetKey === 'dinner' || row.presetKey === 'cake',
      ),
    )
    // …but what couples typed into them survives as their own moments,
    // so a later save cannot silently erase it.
    const songs = planning.timeline.map((row) => row.song)
    assert.ok(songs.includes('Old Song'))
    assert.ok(songs.includes('Sugar'))
    assert.ok(songs.includes('Older Song'))
    assert.ok(songs.includes('Sweeter'))
    const preserved = planning.timeline.filter(
      (row) => row.presetKey === '' && row.song,
    )
    assert.equal(preserved.length, 4)
    // The empty retired rows dropped: exactly the four filled ones remain.
    assert.equal(
      planning.timeline.filter(
        (row) =>
          row.presetKey === '' &&
          (row.activity === 'Dinner' || row.activity === 'Cake cutting'),
      ).length,
      4,
    )
    assert.ok(
      planning.timeline.some((row) => row.presetKey === 'dinner-anchor'),
    )
  })

  it('a hidden anchor stays hidden across a reload — never resurrected, never doubled', () => {
    const stored = {
      timeline: [
        { presetKey: 'photos-anchor', time: '4:35 pm', hidden: true },
        { presetKey: 'dinner-anchor', time: '7:00 pm', hidden: true },
        ...richRawTimeline(),
      ],
    }
    const planning = planningFromUnknown(stored, seed)
    const photos = planning.timeline.filter(
      (row) => row.presetKey === 'photos-anchor',
    )
    const dinner = planning.timeline.filter(
      (row) => row.presetKey === 'dinner-anchor',
    )
    assert.equal(photos.length, 1)
    assert.equal(dinner.length, 1)
    assert.equal(photos[0]?.hidden, true)
    assert.equal(dinner[0]?.hidden, true)
    // The time they set before hiding it is still theirs.
    assert.equal(photos[0]?.time, '4:35 pm')
    assert.equal(dinner[0]?.time, '7:00 pm')
    // And back through the round trip: still hidden, still one each.
    const again = planningFromUnknown({ timeline: planning.timeline }, seed)
    assert.equal(
      again.timeline.filter((row) => row.presetKey === 'photos-anchor')
        .length,
      1,
    )
    assert.equal(
      again.timeline.find((row) => row.presetKey === 'photos-anchor')
        ?.hidden,
      true,
    )
  })

  it('an anchor unhidden by the couple comes back visible, time kept', () => {
    const stored = {
      timeline: [
        { presetKey: 'photos-anchor', time: '4:35 pm', hidden: true },
        ...richRawTimeline(),
      ],
    }
    const planning = planningFromUnknown(stored, seed)
    const index = planning.timeline.findIndex(
      (row) => row.presetKey === 'photos-anchor',
    )
    const timeline = planning.timeline.slice()
    const row = timeline[index] as TimelineRow
    timeline[index] = { ...row, hidden: false }
    const again = planningFromUnknown({ timeline }, seed)
    const photos = again.timeline.find(
      (item) => item.presetKey === 'photos-anchor',
    )
    assert.equal(photos?.hidden, false)
    assert.equal(photos?.time, '4:35 pm')
  })

  it('never count toward progress', () => {
    const withTimes = planningFromUnknown(
      {
        timeline: [
          ...richRawTimeline(),
          { presetKey: 'photos-anchor', time: '4:35 pm' },
          { presetKey: 'dinner-anchor', time: '7:00 pm' },
        ],
      },
      seed,
    )
    const without = planningFromUnknown(
      { timeline: richRawTimeline() },
      seed,
    )
    assert.deepEqual(overallProgress(withTimes), overallProgress(without))
    assert.deepEqual(
      sectionProgress(withTimes, 'timeline'),
      sectionProgress(without, 'timeline'),
    )
  })
})

describe('load-and-save identity', () => {
  it('a fully filled plan survives a load, a save, and a reload unchanged', () => {
    const first = planningFromUnknown(
      { timeline: richRawTimeline() },
      seed,
    )
    const saved = JSON.parse(JSON.stringify(first.timeline)) as TimelineRow[]
    const second = planningFromUnknown({ timeline: saved }, seed)
    assert.deepEqual(second.timeline, first.timeline)
    // Spot-check the fields the unified editor must keep visible.
    const party = second.timeline.find(
      (row) => row.presetKey === 'bridal-party',
    )
    assert.equal(party?.people, 'Sam and Jo')
    assert.equal(party?.entries.length, 2)
    assert.equal(party?.entries[1]?.link, 'https://open.spotify.com/track/x')
    const entrance = second.timeline.find(
      (row) => row.presetKey === 'entrance-party',
    )
    assert.equal(entrance?.mode, 'pairs')
    assert.equal(entrance?.entries[0]?.song, 'Uptown Funk')
    const couple = second.timeline.find(
      (row) => row.presetKey === 'entrance-couple',
    )
    assert.equal(couple?.direct, true)
    const speeches = second.timeline.find(
      (row) => row.presetKey === 'speeches',
    )
    assert.equal(speeches?.entries[0]?.time, '7:45 pm')
    const bouquet = second.timeline.find((row) => row.presetKey === 'bouquet')
    assert.equal(bouquet?.hidden, true)
    const exit = second.timeline.find((row) => row.presetKey === 'recessional')
    assert.equal(exit?.label, 'Our exit')
  })
})

describe('adding a moment after a picked one', () => {
  it('lands right after the pick, in its part of the day', () => {
    const base = blankPlanning(seed)
    const next = addCustomMomentAfter(base.timeline, 'registry', 'Unity candle')
    const at = next.findIndex((row) => row.presetKey === 'recessional')
    assert.equal(next[at - 1]?.activity, 'Unity candle')
    assert.equal(next[at - 1]?.section, 'Ceremony')
    assert.equal(next.length, base.timeline.length + 1)
  })

  it('refuses a blank name, a missing anchor, and one past the custom cap', () => {
    const base = blankPlanning(seed)
    assert.equal(addCustomMomentAfter(base.timeline, 'registry', '  '), base.timeline)
    assert.equal(addCustomMomentAfter(base.timeline, 'nope', 'X'), base.timeline)
    let timeline = base.timeline
    for (let n = 0; n < CUSTOM_MOMENT_MAX; n += 1) {
      timeline = addCustomMomentAfter(timeline, 'bouquet', `Moment ${n}`)
    }
    assert.equal(
      addCustomMomentAfter(timeline, 'bouquet', 'One too many'),
      timeline,
    )
  })
})

describe('the time strings couples actually type', () => {
  // Collected from the repo's fixtures and tests (planning.test.ts,
  // planning-moments.test.ts, portal fixtures) — every string a couple
  // has on a saved plan in the test data, run through the chip.
  const cases: Array<[string, string | null]> = [
    ['4:00 PM', '4:00 pm'],
    ['4:30 PM', '4:30 pm'],
    ['4:30 pm', '4:30 pm'],
    ['5:00 pm', '5:00 pm'],
    ['6:10 pm', '6:10 pm'],
    ['7:15 pm', '7:15 pm'],
    ['2:00 PM', '2:00 pm'],
    ['11:45 AM', '11:45 am'],
    ['12:00 PM', '12:00 pm'],
    ['1:00 PM', '1:00 pm'],
    ['12:15 a.m.', '12:15 am'],
    ['17:00', '5:00 pm'],
    ['16:45', '4:45 pm'],
    ['18:15', '6:15 pm'],
    ['19:40', '7:40 pm'],
    // Do not parse as a single tidy time — the chip shows them as typed:
    ['4:15', null], // bare: am/pm would be a guess
    ['9:00', null],
    ['12:00', null],
    ['6:30 PM – 1:00 AM', null], // a range, not a time
    ['25:00', null], // not a time
  ]
  it('each one chips the way the report lists', () => {
    for (const [raw, tidy] of cases) {
      assert.equal(timeChipLabel(raw), tidy, `chip for ${JSON.stringify(raw)}`)
    }
  })
})
