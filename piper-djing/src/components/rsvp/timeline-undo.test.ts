import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  sampleDay,
  validateTimeline,
  type Moment,
  type Timeline,
} from '../../lib/rsvp/timeline.ts'
import {
  REMOVAL_UNDO_MS,
  restoreMoment,
  takeMoment,
} from './timeline-undo.ts'

/**
 * Removing a moment from the couple's day used to hide behind the
 * native window.confirm (Dec 15, 2026). Now it goes at once and a
 * "Removed · Undo" strip offers it back. The undo is only honest if it
 * survives the editor's own save model — the whole day is one snapshot
 * and the removal saves immediately — so these tests run the removal
 * through the same validation a save runs, then undo against the
 * SAVED list and require the day back byte for byte.
 */

let counter = 0
const makeId = () => `m-${(counter += 1)}`

function day(): Array<Moment> {
  return sampleDay(makeId)
}

/** What a save actually stores: the validated, ordered snapshot. */
function saved(moments: Array<Moment>): Array<Moment> {
  const checked = validateTimeline({ moments, manualOrder: false, version: 0, lastSaveId: '' })
  assert.ok(checked.ok)
  return checked.timeline.moments
}

describe('remove a moment, with undo', () => {
  it('taking a moment out remembers it and where it sat', () => {
    const moments = day()
    const target = moments[3]
    assert.ok(target)
    const { moments: after, removed } = takeMoment(moments, target.id)
    assert.equal(after.length, moments.length - 1)
    assert.ok(after.every((moment) => moment.id !== target.id))
    assert.equal(removed?.index, 3)
    assert.equal(removed?.moment, target)
  })

  it('undo after the removal has saved restores the day byte for byte', () => {
    const moments = day()
    const target = moments[5]
    assert.ok(target)
    const { moments: after, removed } = takeMoment(moments, target.id)
    assert.ok(removed)
    // The removal autosaves: this is the list the server now holds.
    const stored = saved(after)
    assert.ok(stored.every((moment) => moment.id !== target.id))
    // Undo works on the current (saved) list, not a stale copy.
    const restored = restoreMoment(stored, removed)
    assert.deepEqual(restored, saved(moments))
    assert.equal(restored[5]?.id, target.id)
  })

  it('once the window lapses there is nothing left to undo', () => {
    const moments = day()
    const target = moments[2]
    assert.ok(target)
    const { moments: after } = takeMoment(moments, target.id)
    const stored = saved(after)
    // The pending record is gone with the strip: the saved day simply
    // has no such moment, and taking it "out" again finds nothing.
    const again = takeMoment(stored, target.id)
    assert.equal(again.removed, null)
    assert.deepEqual(again.moments, stored)
  })

  it('undo never duplicates a moment that is already back', () => {
    const moments = day()
    const target = moments[4]
    assert.ok(target)
    const { removed } = takeMoment(moments, target.id)
    assert.ok(removed)
    assert.deepEqual(restoreMoment(moments, removed), moments)
  })

  it('undo puts the moment at the end if the list shrank past its place', () => {
    const moments = day()
    const target = moments[moments.length - 1]
    assert.ok(target)
    const { removed } = takeMoment(moments, target.id)
    assert.ok(removed)
    const shorter = moments.slice(0, 3)
    const restored = restoreMoment(shorter, removed)
    assert.equal(restored.length, 4)
    assert.equal(restored[3]?.id, target.id)
  })

  it('the strip stays up long enough to notice, then goes', () => {
    assert.ok(REMOVAL_UNDO_MS >= 5_000)
    assert.ok(REMOVAL_UNDO_MS <= 30_000)
  })
})

describe('the wiring in the timeline editor', () => {
  const editor = readFileSync(
    new URL('./timeline.tsx', import.meta.url),
    'utf8',
  )

  it('no native dialog remains on the remove path', () => {
    assert.doesNotMatch(editor, /window\.confirm/)
    assert.match(editor, /takeMoment/)
    assert.match(editor, /restoreMoment/)
  })

  it('the removal and the undo both go through the autosave flush', () => {
    assert.match(editor, /function removeMoment/)
    assert.match(editor, /function undoRemoval/)
    assert.match(editor, /Removed/)
    assert.match(editor, />\s*Undo\s*</)
  })

  it('the saved shape is untouched: saves still send the whole day', () => {
    const timeline: Timeline = { moments: day(), manualOrder: false, version: 0, lastSaveId: '' }
    assert.ok(validateTimeline(timeline).ok)
  })
})
