import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  blankPlanning,
  handshakeStateOf,
  mergeCoupleSave,
  planContentChanged,
  planningFromUnknown,
} from './planning.ts'
import type { Planning } from './planning.ts'

const seed = {
  coupleNames: 'Sam & Jo',
  email: '',
  phone: '',
  weddingDate: '2027-06-19',
  venueName: 'The Barn',
}

const CONFIRMED_AT = '2026-12-10T15:00:00.000Z'

function confirmedPlan(): Planning {
  return { ...blankPlanning(seed), planConfirmedAt: CONFIRMED_AT }
}

describe('handshake fields on the planning record', () => {
  it('start empty on a blank plan and survive a round trip', () => {
    const blank = blankPlanning(seed)
    assert.equal(blank.planConfirmedAt, '')
    assert.equal(blank.planConfirmStale, false)
    assert.equal(blank.planChangeFlaggedAt, '')
    assert.equal(blank.planUpdatedAt, '')
    const parsed = planningFromUnknown(
      JSON.parse(
        JSON.stringify({
          ...confirmedPlan(),
          planUpdatedAt: '2026-12-09T15:00:00.000Z',
        }),
      ),
      seed,
    )
    assert.equal(parsed.planConfirmedAt, CONFIRMED_AT)
    assert.equal(parsed.planUpdatedAt, '2026-12-09T15:00:00.000Z')
  })

  it('drops a stored value that is not a real timestamp', () => {
    const parsed = planningFromUnknown(
      { ...blankPlanning(seed), planConfirmedAt: 'yesterday-ish' },
      seed,
    )
    assert.equal(parsed.planConfirmedAt, '')
  })
})

describe('handshake state precedence', () => {
  it('reads open, confirmed, stale and flagged', () => {
    assert.deepEqual(handshakeStateOf(blankPlanning(seed)), { kind: 'open' })
    assert.deepEqual(handshakeStateOf(confirmedPlan()), {
      kind: 'confirmed',
      at: CONFIRMED_AT,
    })
    assert.deepEqual(
      handshakeStateOf({ ...blankPlanning(seed), planConfirmStale: true }),
      { kind: 'stale' },
    )
    assert.deepEqual(
      handshakeStateOf({
        ...confirmedPlan(),
        planChangeFlaggedAt: '2026-12-11T15:00:00.000Z',
      }),
      { kind: 'flagged', at: '2026-12-11T15:00:00.000Z' },
    )
  })
})

describe('content comparison', () => {
  it('ignores the bookkeeping fields and catches a real change', () => {
    const plan = confirmedPlan()
    assert.equal(
      planContentChanged(plan, {
        ...plan,
        planVersion: 9,
        lastSaveId: 'abc',
        planUpdatedAt: '2026-12-12T15:00:00.000Z',
        planConfirmedAt: '',
      }),
      false,
    )
    assert.equal(
      planContentChanged(plan, { ...plan, ceremonyAddress: 'Elsewhere' }),
      true,
    )
  })
})

describe('a snapshot save against a confirmed plan', () => {
  it('keeps the confirmation when nothing changed', () => {
    const existing = confirmedPlan()
    const merged = mergeCoupleSave(existing, { ...existing })
    assert.equal(merged.planConfirmedAt, CONFIRMED_AT)
    assert.equal(merged.planConfirmStale, false)
  })

  it('lapses the confirmation when an answer changes', () => {
    const existing = confirmedPlan()
    const merged = mergeCoupleSave(existing, {
      ...existing,
      ceremonyAddress: 'A different church',
    })
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('lapses it when a timeline moment moves', () => {
    const existing = confirmedPlan()
    const incoming = {
      ...existing,
      timeline: existing.timeline.map((row) =>
        row.presetKey === 'first-dance'
          ? { ...row, time: '9:00 PM' }
          : row,
      ),
    }
    const merged = mergeCoupleSave(existing, incoming)
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('never lets a snapshot set the handshake fields itself', () => {
    const existing = blankPlanning(seed)
    const merged = mergeCoupleSave(existing, {
      ...existing,
      planConfirmedAt: CONFIRMED_AT,
      planChangeFlaggedAt: CONFIRMED_AT,
      planUpdatedAt: CONFIRMED_AT,
    })
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planChangeFlaggedAt, '')
    assert.equal(merged.planUpdatedAt, '')
  })

  it('keeps a standing flag through a content save', () => {
    const existing = {
      ...blankPlanning(seed),
      planChangeFlaggedAt: '2026-12-11T15:00:00.000Z',
    }
    const merged = mergeCoupleSave(existing, {
      ...existing,
      phone: '519-555-0100',
    })
    assert.equal(merged.planChangeFlaggedAt, '2026-12-11T15:00:00.000Z')
  })
})
