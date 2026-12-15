import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createPlanAutosaver } from './plan-autosave.ts'
import type { PlanSaveResult } from './plan-autosave.ts'

type Plan = { planVersion: number; title: string; artist: string }

/**
 * A fake server with the real overwrite guard: a save must name the
 * stored version, and a landed save bumps it. Saves only land when a
 * test releases them, so edits can be interleaved with a save in
 * flight — the exact shape of the live failure (Dec 15, 2026): first
 * dance title typed, save started, artist typed, and the artist's
 * snapshot still named the old version, so the server refused it as
 * a conflict and the artist never saved.
 */
function harness() {
  let current: Plan = { planVersion: 3, title: '', artist: '' }
  let serverVersion = 3
  let stored: Plan = { ...current }
  let canSave = true
  const calls: Plan[] = []
  const gates: Array<{
    snapshot: Plan
    resolve: (result: PlanSaveResult<Plan>) => void
  }> = []
  const saved: Plan[] = []
  const conflicts: string[] = []
  const errors: Array<{ error: string; locked: boolean }> = []
  const waits: number[] = []
  // Per-call override: return a result to answer at once, or null to
  // hold the save at a gate until the test releases it.
  let answer:
    ((snapshot: Plan, call: number) => PlanSaveResult<Plan> | null) | null =
    null

  const autosaver = createPlanAutosaver<Plan>({
    initial: current,
    latest: () => current,
    canSave: () => canSave,
    save: (snapshot) => {
      calls.push(snapshot)
      const immediate = answer?.(snapshot, calls.length)
      if (immediate) return Promise.resolve(immediate)
      return new Promise((resolve) => gates.push({ snapshot, resolve }))
    },
    onSaving: () => {},
    onSaved: (planning) => {
      saved.push(planning)
      current = planning
    },
    onConflict: (error) => conflicts.push(error),
    onError: (error, failure) => errors.push({ error, locked: failure.locked }),
    wait: async (ms) => {
      waits.push(ms)
    },
  })

  /** Let the save that is in flight reach the fake server. */
  function release() {
    const gate = gates.shift()
    assert.ok(gate, 'a save should be in flight')
    if (gate.snapshot.planVersion !== serverVersion) {
      gate.resolve({
        ok: false,
        conflict: true,
        error: 'This plan changed on another phone.',
      })
      return
    }
    serverVersion += 1
    stored = { ...gate.snapshot, planVersion: serverVersion }
    gate.resolve({ ok: true, planning: stored })
  }

  return {
    autosaver,
    calls,
    saved,
    conflicts,
    errors,
    waits,
    release,
    edit: (patch: Partial<Plan>) => {
      current = { ...current, ...patch }
    },
    current: () => current,
    stored: () => stored,
    setCanSave: (value: boolean) => {
      canSave = value
    },
    bumpServer: () => {
      serverVersion += 1
    },
    answerWith: (
      fn: (snapshot: Plan, call: number) => PlanSaveResult<Plan> | null,
    ) => {
      answer = fn
    },
  }
}

async function tick() {
  await new Promise((resolve) => setImmediate(resolve))
  await new Promise((resolve) => setImmediate(resolve))
}

describe('plan autosave serialization', () => {
  it('saves the artist typed while the title save was in flight', async () => {
    const h = harness()
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    assert.equal(h.calls.length, 1)
    assert.equal(h.calls[0]?.planVersion, 3)

    // The couple types the artist before the title save lands, and the
    // debounce asks again — no second save may start alongside.
    h.edit({ artist: 'Etta James' })
    h.autosaver.request()
    assert.equal(h.calls.length, 1)

    h.release()
    await tick()
    // The waiting edits went straight out, stamped with the version
    // the title save just confirmed — not the stale one they were
    // typed against.
    assert.equal(h.calls.length, 2)
    assert.equal(h.calls[1]?.planVersion, 4)
    assert.equal(h.calls[1]?.title, 'At Last')
    assert.equal(h.calls[1]?.artist, 'Etta James')

    h.release()
    await tick()
    assert.deepEqual(h.conflicts, [])
    assert.equal(h.stored().artist, 'Etta James')
    assert.equal(h.saved.length, 1)
    assert.equal(h.current().planVersion, 5)
  })

  it('still surfaces a genuine conflict and stops saving', async () => {
    const h = harness()
    // Another phone saved first: the stored version moved on.
    h.bumpServer()
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    h.release()
    await tick()
    assert.deepEqual(h.conflicts, ['This plan changed on another phone.'])
    assert.equal(h.saved.length, 0)

    // A conflicted tab never saves again until it reloads.
    h.edit({ artist: 'Etta James' })
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 1)
  })

  it('retries a plain failure once, carrying the newest edits', async () => {
    const h = harness()
    h.answerWith((_snapshot, call) =>
      call === 1 ? { ok: false, error: 'Could not save.' } : null,
    )
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    // The failure is answered at once; the artist is typed during the
    // retry pause, so the retry snapshot must include it.
    h.edit({ artist: 'Etta James' })
    await tick()
    assert.deepEqual(h.waits, [2000])
    assert.equal(h.calls.length, 2)
    assert.equal(h.calls[1]?.artist, 'Etta James')
    assert.equal(h.calls[1]?.planVersion, 3)

    h.release()
    await tick()
    assert.equal(h.stored().artist, 'Etta James')
    assert.equal(h.saved.length, 1)
  })

  it('treats a thrown save as a failure and retries it', async () => {
    const h = harness()
    let thrown = false
    h.answerWith(() => {
      if (!thrown) {
        thrown = true
        throw new Error('network dropped')
      }
      return null
    })
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    await tick()
    assert.deepEqual(h.waits, [2000])
    assert.equal(h.calls.length, 2)
    h.release()
    await tick()
    assert.equal(h.saved.length, 1)
  })

  it('does not retry a locked plan, and never resends the same edits', async () => {
    const h = harness()
    h.answerWith(() => ({ ok: false, error: 'This plan is locked.' }))
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    await tick()
    assert.deepEqual(h.errors, [
      { error: 'This plan is locked.', locked: true },
    ])
    assert.deepEqual(h.waits, [])

    // A stray debounce timer for the same edits stays quiet…
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 1)
    // …but a genuinely new edit still tries, as before.
    h.edit({ artist: 'Etta James' })
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 2)
  })

  it('saves nothing when nothing changed, including after a save lands', async () => {
    const h = harness()
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 0)

    h.edit({ title: 'At Last' })
    h.autosaver.request()
    h.release()
    await tick()
    assert.equal(h.saved.length, 1)

    // The debounce timer that was still pending when the save landed
    // must not send the adopted server copy back as a fresh save.
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 1)
  })

  it('stands down when the plan locks mid-save, and adopts its version', async () => {
    const h = harness()
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    h.edit({ artist: 'Etta James' })
    // Review & send locked the plan while the save was in flight.
    h.setCanSave(false)
    h.autosaver.noteExternal({ planVersion: 9, title: 'At Last', artist: '' })
    h.release()
    await tick()
    // No adoption over the locked copy, no chained save behind it.
    assert.equal(h.saved.length, 0)
    assert.equal(h.calls.length, 1)
    assert.deepEqual(h.conflicts, [])

    // The adopted copy's version is the base for any later save.
    h.setCanSave(true)
    h.edit({ artist: 'Etta James' })
    h.autosaver.request()
    assert.equal(h.calls.length, 2)
    assert.equal(h.calls[1]?.planVersion, 9)
  })
})
