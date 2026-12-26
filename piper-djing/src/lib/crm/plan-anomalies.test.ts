import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning, planAnomalies } from './planning.ts'
import type { Planning, PlanningSeed } from './planning.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Drift and Test',
  email: 'drift@example.com',
  phone: '555-0100',
  weddingDate: '2028-06-10',
  venueName: 'The Hall',
}

function stored(plan: Planning): string {
  return JSON.stringify(plan)
}

function withFirstDance(plan: Planning, song: string): Planning {
  return {
    ...plan,
    timeline: plan.timeline.map((row) =>
      row.presetKey === 'first-dance' ? { ...row, song, artist: 'Someone' } : row,
    ),
  }
}

describe('plan filled-count drift tripwire', () => {
  it('a clean plan reports nothing', () => {
    const plan = withFirstDance(blankPlanning(SEED), 'At Last')
    assert.deepEqual(planAnomalies(stored(plan), SEED), [])
    assert.deepEqual(planAnomalies('', SEED), [])
    assert.deepEqual(planAnomalies('not json', SEED), [])
    assert.deepEqual(planAnomalies(null, SEED), [])
  })

  it('a duplicated moment row, filled on both copies, flags exactly one drift', () => {
    const plan = withFirstDance(blankPlanning(SEED), 'At Last')
    const raw = JSON.parse(stored(plan)) as {
      timeline: Record<string, unknown>[]
    }
    const firstDance = raw.timeline.find(
      (row) => row.presetKey === 'first-dance',
    )
    assert.ok(firstDance)
    // A second copy of the same moment, also filled: the reader keeps
    // one, so the stored plan holds one more filled moment than the
    // normalized plan — the silent-loss shape the tripwire exists for.
    raw.timeline.push({ ...firstDance, song: 'Second Copy Song' })
    const anomalies = planAnomalies(JSON.stringify(raw), SEED)
    assert.equal(anomalies.length, 1)
    assert.equal(anomalies[0]?.kind, 'filled-count-drift')
    assert.equal(
      (anomalies[0]?.storedFilled ?? 0) - (anomalies[0]?.normalizedFilled ?? 0),
      1,
    )
  })

  it('the Roxana shape no longer drifts: a filled entry shadowed by a blank twin survives the read', () => {
    const plan = blankPlanning(SEED)
    const raw = JSON.parse(stored(plan)) as {
      timeline: Record<string, unknown>[]
    }
    const entrance = raw.timeline.find(
      (row) => row.presetKey === 'entrance-party',
    )
    assert.ok(entrance)
    // Two entries under one id: a blank twin first, the filled entry
    // second — the shape that un-filled a moment on save before the
    // readEntries merge. The merge now keeps the song, so stored and
    // normalized counts agree and nothing is flagged.
    entrance.entries = [
      { id: 'whole', name: 'Wedding party', time: '', song: '', artist: '', link: '' },
      {
        id: 'whole',
        name: 'Wedding party',
        time: '',
        song: 'The Nights',
        artist: 'Avicii',
        link: '',
      },
    ]
    assert.deepEqual(planAnomalies(JSON.stringify(raw), SEED), [])
  })

  it('a hidden filled moment counts on neither side', () => {
    const plan = withFirstDance(blankPlanning(SEED), 'At Last')
    const hidden: Planning = {
      ...plan,
      timeline: plan.timeline.map((row) =>
        row.presetKey === 'first-dance' ? { ...row, hidden: true } : row,
      ),
    }
    assert.deepEqual(planAnomalies(stored(hidden), SEED), [])
  })
})
