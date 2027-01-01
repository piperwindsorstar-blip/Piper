import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { blankPlanning, parsePlanning } from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import { outsideAisleAnswers } from './sheet-lines.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Ava and Noah',
  email: 'ava@example.com',
  phone: '555-0100',
  weddingDate: '2028-06-10',
  venueName: 'The Hall',
}

function routeSource(relative: string): string {
  return readFileSync(new URL(relative, import.meta.url), 'utf8')
}

describe('Outside The Aisle (Desk reference for ceremony bookings)', () => {
  it('lists what a ceremony couple answered outside the ceremony', () => {
    const plan = blankPlanning(SEED)
    for (const row of plan.timeline) {
      if (row.presetKey === 'bride-processional') row.song = 'Canon in D'
      if (row.presetKey === 'first-dance') {
        row.song = 'At Last'
        row.artist = 'Etta James'
        row.time = '8:00 pm'
      }
      if (row.presetKey === 'cocktail-hour') row.song = 'Jazz set'
      if (row.presetKey === 'speeches') {
        row.entries = [
          { id: 'sp-1', name: 'Sam', song: '', artist: '', link: '', time: '' },
        ]
      }
    }
    const answers = outsideAisleAnswers(plan)
    const labels = answers.map((answer) => answer.label)
    // The ceremony answer never appears; the rest of the day does.
    assert.ok(!labels.some((label) => /processional/i.test(label)))
    const firstDance = answers.find((answer) =>
      /first dance/i.test(answer.label),
    )
    assert.ok(firstDance)
    assert.equal(firstDance.chapter, 'Reception')
    assert.equal(firstDance.time, '8:00 pm')
    assert.deepEqual(firstDance.lines, ['At Last — Etta James'])
    const speeches = answers.find((answer) => /speech/i.test(answer.label))
    assert.ok(speeches)
    assert.deepEqual(speeches.lines, ['Sam'])
  })

  it('is empty when nothing outside the ceremony was ever answered', () => {
    const plan = blankPlanning(SEED)
    for (const row of plan.timeline) {
      if (row.presetKey === 'bride-processional') row.song = 'Canon in D'
      // A time on the Photos anchor is a placeholder, not an answer.
      if (row.presetKey === 'photos-anchor') row.time = '5:00 pm'
    }
    assert.deepEqual(outsideAisleAnswers(plan), [])
    assert.deepEqual(outsideAisleAnswers(blankPlanning(SEED)), [])
  })

  it('still lists a filled moment the couple later hid', () => {
    const plan = blankPlanning(SEED)
    for (const row of plan.timeline) {
      if (row.presetKey === 'last-dance') {
        row.song = 'Closing Time'
        row.hidden = true
      }
    }
    const answers = outsideAisleAnswers(plan)
    assert.equal(answers.length, 1)
    assert.equal(answers[0]?.chapter, 'Dancing')
    assert.deepEqual(answers[0]?.lines, ['Closing Time'])
  })

  it('keeps the artist through the stored-plan read the Desk actually uses', () => {
    // The live finding (Dec 15, 2026): the Desk listed the test
    // booking's first dance as a title alone. The composition was
    // never the gap — the artist edit was the snapshot the Wrinkle 2
    // false conflict refused, so it never reached storage. This pins
    // the whole read path the Desk plan page walks (stored JSON →
    // parsePlanning → outsideAisleAnswers) so a stored artist can
    // never silently drop on the way to this section.
    const plan = blankPlanning(SEED)
    for (const row of plan.timeline) {
      if (row.presetKey === 'first-dance') {
        row.song = 'Test Song'
        row.artist = 'Test Artist'
      }
    }
    const stored = JSON.stringify(plan)
    const { planning } = parsePlanning(stored, SEED)
    const answers = outsideAisleAnswers(planning)
    const firstDance = answers.find((answer) =>
      /first dance/i.test(answer.label),
    )
    assert.ok(firstDance)
    assert.deepEqual(firstDance.lines, ['Test Song — Test Artist'])
  })

  it('shows the artist on entry-based songs too', () => {
    const plan = blankPlanning(SEED)
    for (const row of plan.timeline) {
      if (row.presetKey === 'entrance-party') {
        row.entries = [
          {
            id: 'e-1',
            name: 'Sam',
            song: 'Entrance Song',
            artist: 'Entrance Artist',
            link: '',
            time: '',
          },
        ]
      }
    }
    const answers = outsideAisleAnswers(plan)
    const entrance = answers.find((answer) => /entrance/i.test(answer.label))
    assert.ok(entrance)
    assert.equal(entrance.lines.length, 1)
    assert.ok(entrance.lines[0]?.includes('Entrance Song — Entrance Artist'))
  })

  it('lists the playlist presets The Aisle hides, under their chapters', () => {
    // The Playlists question shows an Aisle couple Pre-ceremony +
    // Ceremony + Special; links they saved in Cocktail, Dinner or
    // Dance (before a downgrade) surface here like any other
    // hidden-but-filled answer, in day order after the moments.
    const plan = blankPlanning(SEED)
    plan.cocktail = 'https://open.spotify.com/playlist/cocktail'
    plan.dinner = 'https://open.spotify.com/playlist/dinner'
    plan.dance = 'https://open.spotify.com/playlist/dance'
    // The shown groups never appear here.
    plan.preCeremony = 'https://open.spotify.com/playlist/before'
    plan.ceremony = 'https://open.spotify.com/playlist/ceremony'
    const answers = outsideAisleAnswers(plan)
    assert.deepEqual(
      answers.map((answer) => [answer.label, answer.chapter, answer.lines]),
      [
        [
          'Cocktail playlist',
          'Cocktail hour',
          ['https://open.spotify.com/playlist/cocktail'],
        ],
        [
          'Dinner playlist',
          'Reception',
          ['https://open.spotify.com/playlist/dinner'],
        ],
        [
          'Dance playlist',
          'Dancing',
          ['https://open.spotify.com/playlist/dance'],
        ],
      ],
    )
  })

  it('a folded legacy line shows in Outside The Aisle as the link it folded to', () => {
    const plan = blankPlanning(SEED)
    plan.playlistLinks = 'Dinner - Spotify.com/1234'
    const answers = outsideAisleAnswers(plan)
    assert.deepEqual(
      answers.map((answer) => [answer.label, answer.lines]),
      [['Dinner playlist', ['Spotify.com/1234']]],
    )
  })

  it('renders only in the Desk plan view — never the couple portal or share link', () => {
    const desk = routeSource('../../routes/desk/portals/$slug/plan.tsx')
    assert.ok(desk.includes('Outside The Aisle'))
    assert.ok(desk.includes('ceremonyOnly ? outsideAisleAnswers'))
    const couple = routeSource('../../routes/portal/plan.tsx')
    const share = routeSource('../../routes/share/$token.tsx')
    for (const source of [couple, share]) {
      assert.ok(!source.includes('Outside The Aisle'))
      assert.ok(!source.includes('outsideAisleAnswers'))
    }
  })
})
