import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  addCustomEntry,
  freshCustomId,
  momentFilled,
  planningFromUnknown,
} from './planning.ts'
import type { MomentEntry, Planning } from './planning.ts'

const seed = {
  coupleNames: 'Entry Tester and Partner',
  email: 'entries@example.com',
  phone: '555',
  weddingDate: '19 June 2028',
  venueName: "River's Edge",
}

function speechesWith(entries: Record<string, unknown>[]): Planning {
  return planningFromUnknown(
    { timeline: [{ presetKey: 'speeches', entries }] },
    seed,
  )
}

function speechesOf(planning: Planning) {
  const row = planning.timeline.find((item) => item.presetKey === 'speeches')
  assert.ok(row)
  return row
}

const blank = { time: '', song: '', artist: '', link: '' }

describe('entry id generation', () => {
  it('mints ids that cannot collide in a burst', () => {
    const ids = new Set<string>()
    for (let n = 0; n < 2000; n += 1) ids.add(freshCustomId())
    assert.equal(ids.size, 2000)
    for (const id of ids) assert.match(id, /^custom-[\w-]{1,33}$/)
  })

  it('addCustomEntry never repeats an id within one moment', () => {
    let entries: MomentEntry[] = []
    for (let n = 0; n < 20; n += 1) entries = addCustomEntry(entries, `S${n}`)
    assert.equal(entries.length, 20)
    assert.equal(new Set(entries.map((entry) => entry.id)).size, 20)
  })
})

describe('duplicate entry ids on read', () => {
  it('collapses an exact echo of the same entry to one', () => {
    const entry = { id: 'custom-1', name: 'Priya', ...blank, song: 'Song' }
    const loaded = speechesWith([entry, { ...entry }])
    const speeches = speechesOf(loaded)
    assert.equal(speeches.entries.length, 1)
    assert.equal(speeches.entries[0]?.name, 'Priya')
    assert.equal(speeches.entries[0]?.song, 'Song')
  })

  it('keeps two distinct speakers who share an id, re-id-ing the later one', () => {
    const loaded = speechesWith([
      { id: 'custom-1', name: 'Priya', ...blank },
      { id: 'custom-1', name: 'Marcus', ...blank },
    ])
    const speeches = speechesOf(loaded)
    assert.equal(speeches.entries.length, 2)
    assert.deepEqual(
      speeches.entries.map((entry) => entry.name),
      ['Priya', 'Marcus'],
    )
    assert.notEqual(speeches.entries[0]?.id, speeches.entries[1]?.id)
    // The re-id is stable: reading the saved shape again changes nothing.
    const again = planningFromUnknown(
      JSON.parse(JSON.stringify(loaded)) as unknown,
      seed,
    )
    assert.deepEqual(speechesOf(again).entries, speeches.entries)
  })

  it('keeps both when the same name carries two different songs', () => {
    const loaded = speechesWith([
      { id: 'custom-1', name: 'Priya', ...blank, song: 'First Song' },
      { id: 'custom-1', name: 'Priya', ...blank, song: 'Second Song' },
    ])
    const speeches = speechesOf(loaded)
    assert.equal(speeches.entries.length, 2)
    assert.deepEqual(
      speeches.entries.map((entry) => entry.song),
      ['First Song', 'Second Song'],
    )
  })

  it('still merges a blank twin into its filled copy (no conflict)', () => {
    const loaded = speechesWith([
      { id: 'custom-1', name: '', ...blank },
      { id: 'custom-1', name: 'Priya', ...blank },
    ])
    const speeches = speechesOf(loaded)
    assert.equal(speeches.entries.length, 1)
    assert.equal(speeches.entries[0]?.name, 'Priya')
    assert.equal(momentFilled(speeches), true)
  })
})
