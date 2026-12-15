import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { withAnchors } from '../crm/planning.ts'
import type { TimelineRow } from '../crm/planning.ts'
import { momentLines } from './sheet-lines.ts'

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
