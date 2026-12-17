import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  CUSTOM_MOMENT_MAX,
  ENTRY_MAX,
  PAIR_MAX,
  SONG_LIST_MAX,
  SPECIAL_PLAYLISTS_MAX,
  addCustomEntry,
  addCustomMoment,
  blankPlanning,
  pairCount,
  planningFromUnknown,
  setPairCount,
} from './planning.ts'
import type { MomentEntry, SongItem } from './planning.ts'

const seed = {
  coupleNames: 'Cap Tester and Partner',
  email: 'caps@example.com',
  phone: '555',
  weddingDate: '19 June 2028',
  venueName: "River's Edge",
}

function songs(count: number): SongItem[] {
  return Array.from({ length: count }, (_, index) => ({
    song: `Song ${index + 1}`,
    artist: `Artist ${index + 1}`,
    link: '',
  }))
}

function entries(count: number): MomentEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `custom-${index + 1}`,
    name: '',
    time: '',
    song: `Song ${index + 1}`,
    artist: '',
    link: '',
  }))
}

describe('the raised plan caps (Martin, Dec 17, 2026)', () => {
  it('pins the new numbers', () => {
    assert.equal(SONG_LIST_MAX, 200)
    assert.equal(ENTRY_MAX, 100)
    assert.equal(PAIR_MAX, 24)
    assert.equal(CUSTOM_MOMENT_MAX, 24)
    assert.equal(SPECIAL_PLAYLISTS_MAX, 10_000)
  })

  it('a 41st and a 200th must-play survive a save round-trip, in order', () => {
    const parsed = planningFromUnknown(
      { mustPlayItems: songs(200), doNotPlayItems: songs(45) },
      seed,
    )
    assert.equal(parsed.mustPlayItems.length, 200)
    assert.equal(parsed.mustPlayItems[40]?.song, 'Song 41')
    assert.equal(parsed.mustPlayItems[199]?.song, 'Song 200')
    assert.equal(parsed.doNotPlayItems.length, 45)
    assert.equal(parsed.doNotPlayItems[40]?.song, 'Song 41')
  })

  it('the parse layer still slices defensively at the named cap', () => {
    const parsed = planningFromUnknown(
      { mustPlayItems: songs(201) },
      seed,
    )
    assert.equal(parsed.mustPlayItems.length, SONG_LIST_MAX)
  })

  it('entries 25 and 100 on one moment survive a round-trip', () => {
    const parsed = planningFromUnknown(
      {
        timeline: [
          { presetKey: 'open-dance', entries: entries(100) },
          { presetKey: 'speeches', entries: entries(30) },
        ],
      },
      seed,
    )
    const dance = parsed.timeline.find(
      (row) => row.presetKey === 'open-dance',
    )
    assert.equal(dance?.entries.length, 100)
    assert.equal(dance?.entries[24]?.song, 'Song 25')
    assert.equal(dance?.entries[99]?.song, 'Song 100')
    const speeches = parsed.timeline.find(
      (row) => row.presetKey === 'speeches',
    )
    assert.equal(speeches?.entries.length, 30)
  })

  it('the parse layer slices a moment at the named entry cap', () => {
    const parsed = planningFromUnknown(
      { timeline: [{ presetKey: 'open-dance', entries: entries(101) }] },
      seed,
    )
    const dance = parsed.timeline.find(
      (row) => row.presetKey === 'open-dance',
    )
    assert.equal(dance?.entries.length, ENTRY_MAX)
  })

  it('addCustomEntry adds up to the cap and then refuses, unchanged', () => {
    const almost = entries(ENTRY_MAX - 1)
    const filled = addCustomEntry(almost)
    assert.equal(filled.length, ENTRY_MAX)
    const refused = addCustomEntry(filled)
    assert.equal(refused, filled)
    assert.equal(refused.length, ENTRY_MAX)
  })

  it('entrance pairs run past the old 12, up to the named cap', () => {
    const grown = setPairCount([], 13)
    assert.equal(pairCount(grown), 13)
    const clamped = setPairCount([], 40)
    assert.equal(pairCount(clamped), PAIR_MAX)
  })

  it('custom moments run past the old 12, up to the named cap', () => {
    let timeline = blankPlanning(seed).timeline
    for (let n = 1; n <= CUSTOM_MOMENT_MAX; n += 1) {
      timeline = addCustomMoment(timeline, 'Reception', `Own moment ${n}`)
    }
    const customs = timeline.filter((row) => row.presetKey === '')
    assert.equal(customs.length, CUSTOM_MOMENT_MAX)
    const refused = addCustomMoment(timeline, 'Reception', 'One too many')
    assert.equal(refused, timeline)
  })

  it('a stored plan keeps 24 custom moments and slices a 25th on read', () => {
    const rows = Array.from({ length: 25 }, (_, index) => ({
      presetKey: '',
      activity: `Own moment ${index + 1}`,
      label: `Own moment ${index + 1}`,
    }))
    const parsed = planningFromUnknown({ timeline: rows }, seed)
    const customs = parsed.timeline.filter((row) => row.presetKey === '')
    assert.equal(customs.length, CUSTOM_MOMENT_MAX)
  })

  it('special playlists keep 5,000 characters whole and clip at the named cap', () => {
    const fiveThousand = 'x'.repeat(5_000)
    const parsed = planningFromUnknown(
      { specialPlaylists: fiveThousand },
      seed,
    )
    assert.equal(parsed.specialPlaylists, fiveThousand)
    const over = planningFromUnknown(
      { specialPlaylists: 'y'.repeat(SPECIAL_PLAYLISTS_MAX + 500) },
      seed,
    )
    assert.equal(over.specialPlaylists.length, SPECIAL_PLAYLISTS_MAX)
  })
})

describe('the editors enforce the same caps, loudly', () => {
  const read = (path: string) =>
    readFileSync(new URL(path, import.meta.url), 'utf8')
  const controls = read('../../components/portal/question-controls.tsx')
  const moments = read('../../components/portal/moment-editors.tsx')
  const ordered = read('../../components/portal/ordered-moments.tsx')
  const dayline = read('../../components/portal/timeline-screen.tsx')
  const playlists = read('../../components/portal/playlist-rows-editor.tsx')

  it('the song lists stop at SONG_LIST_MAX with the reason showing', () => {
    assert.ok(controls.includes('SONG_LIST_MAX'))
    assert.ok(controls.includes('items.length >= SONG_LIST_MAX'))
    assert.ok(controls.includes('songs, the most this list holds'))
    assert.ok(controls.includes('disabled={disabled || full}'))
  })

  it('the moment editors stop at ENTRY_MAX, pairs at PAIR_MAX', () => {
    assert.ok(moments.includes('entries.length >= ENTRY_MAX'))
    assert.ok(moments.includes('songs, the most one moment holds'))
    assert.ok(moments.includes('max={PAIR_MAX}'))
    assert.ok(moments.includes('pairs, the most the entrance holds'))
  })

  it('every add-a-moment surface stops at CUSTOM_MOMENT_MAX with wording', () => {
    for (const source of [moments, ordered, dayline]) {
      assert.ok(source.includes('CUSTOM_MOMENT_MAX'))
      assert.ok(source.includes('moments of your own, the most the day holds'))
    }
  })

  it('no at-cap message says "that\'s" twice (fix batch 3 wording)', () => {
    for (const source of [controls, moments, ordered, dayline, playlists]) {
      assert.ok(!source.includes("that's the most"))
    }
    assert.ok(
      playlists.includes('Your special playlists are full, the most this list'),
    )
  })

  it('the Playlists editor refuses growth past SPECIAL_PLAYLISTS_MAX', () => {
    assert.ok(playlists.includes('SPECIAL_PLAYLISTS_MAX'))
    assert.ok(playlists.includes('nextLength > SPECIAL_PLAYLISTS_MAX'))
    assert.ok(playlists.includes('Your special playlists are full'))
  })
})
