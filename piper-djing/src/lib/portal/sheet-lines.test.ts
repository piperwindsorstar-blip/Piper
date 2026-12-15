import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { withAnchors } from '../crm/planning.ts'
import type { TimelineRow } from '../crm/planning.ts'
import { momentLines, sheetChapters } from './sheet-lines.ts'

function row(partial: Partial<TimelineRow>): TimelineRow {
  return {
    id: 'row-1',
    presetKey: '',
    time: '',
    section: '',
    activity: '',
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
    ...partial,
  }
}

describe('plan sheet song lines for anchor moments', () => {
  it('gives the Photos anchor no song line, not "DJ\'s choice"', () => {
    const lines = momentLines(
      row({ presetKey: 'photos-anchor', activity: 'Photos', time: '5:00 pm' }),
    )
    assert.deepEqual(lines, [])
  })

  it('gives the dinner-playlist anchor no song line, not "DJ\'s choice"', () => {
    const lines = momentLines(
      row({
        presetKey: 'dinner-anchor',
        activity: 'Dinner playlist',
        time: '6:30 pm',
      }),
    )
    assert.deepEqual(lines, [])
  })

  it('gives the anchors withAnchors adds to a plan no song line', () => {
    const anchors = withAnchors([]).filter(
      (item) =>
        item.presetKey === 'photos-anchor' ||
        item.presetKey === 'dinner-anchor',
    )
    assert.equal(anchors.length, 2)
    for (const anchor of anchors) {
      assert.deepEqual(momentLines(anchor), [])
    }
  })

  it('still reads "DJ\'s choice" for a song moment with nothing picked', () => {
    const lines = momentLines(row({ presetKey: 'first-dance' }))
    assert.deepEqual(lines, [
      { text: "DJ's choice", choice: true, href: undefined },
    ])
  })

  it('still reads the picked song for a song moment', () => {
    const lines = momentLines(
      row({ presetKey: 'first-dance', song: 'At Last', artist: 'Etta James' }),
    )
    assert.deepEqual(lines, [
      { text: 'At Last — Etta James', choice: false, href: undefined },
    ])
  })
})

describe('plan sheet run of show chapters', () => {
  it('groups by the portal chapters, in day order', () => {
    const groups = sheetChapters([
      row({ id: 'a', presetKey: 'guest-arrival', section: 'Ceremony' }),
      row({ id: 'b', presetKey: 'cocktail-hour', section: 'Cocktail time' }),
      row({ id: 'c', presetKey: 'first-dance', section: 'Reception' }),
      row({ id: 'd', presetKey: 'bouquet', section: 'Reception' }),
    ])
    assert.deepEqual(
      groups.map((group) => group.chapter),
      ['Ceremony', 'Cocktail hour', 'Reception', 'Dancing'],
    )
    assert.deepEqual(
      groups.map((group) => group.rows.map((item) => item.id)),
      [['a'], ['b'], ['c'], ['d']],
    )
  })

  it('puts speeches stored after the dancing under Reception, like the portal', () => {
    const groups = sheetChapters([
      row({ id: 'a', presetKey: 'first-dance', section: 'Reception' }),
      row({ id: 'b', presetKey: 'bouquet', section: 'Reception' }),
      row({ id: 'c', presetKey: 'open-dance', section: 'Reception' }),
      row({ id: 'd', presetKey: 'last-dance', section: 'Reception' }),
      row({ id: 'e', presetKey: 'speeches', section: 'Reception' }),
    ])
    const reception = groups.find((group) => group.chapter === 'Reception')
    const dancing = groups.find((group) => group.chapter === 'Dancing')
    assert.deepEqual(
      reception?.rows.map((item) => item.id),
      ['a', 'e'],
    )
    assert.deepEqual(
      dancing?.rows.map((item) => item.id),
      ['b', 'c', 'd'],
    )
  })

  it('leaves hidden moments off the sheet chapters', () => {
    const groups = sheetChapters([
      row({ id: 'a', presetKey: 'speeches', section: 'Reception' }),
      row({
        id: 'b',
        presetKey: 'bouquet',
        section: 'Reception',
        hidden: true,
      }),
    ])
    assert.deepEqual(
      groups.map((group) => group.chapter),
      ['Reception'],
    )
    assert.deepEqual(
      groups[0]?.rows.map((item) => item.id),
      ['a'],
    )
  })
})
