import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createPlanAutosaver } from './plan-autosave.ts'
import type { PlanSaveResult } from './plan-autosave.ts'

type Plan = {
  planVersion: number
  lastSaveId: string
  title: string
  artist: string
}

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
  let current: Plan = { planVersion: 3, lastSaveId: '', title: '', artist: '' }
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
  const authErrors: string[] = []
  const stuck: string[] = []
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
    onError: (error, failure) => {
      errors.push({ error, locked: failure.locked })
      if (failure.auth) authErrors.push(error)
    },
    onStuck: (error) => stuck.push(error),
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
    authErrors,
    stuck,
    waits,
    release,
    edit: (patch: Partial<Plan>) => {
      current = { ...current, ...patch }
    },
    current: () => current,
    stored: () => stored,
    version: () => serverVersion,
    setCanSave: (value: boolean) => {
      canSave = value
    },
    bumpServer: () => {
      serverVersion += 1
    },
    /** A save reaches the server and lands; only its response is lost. */
    landSilently: (snapshot: Plan) => {
      serverVersion += 1
      stored = { ...snapshot, planVersion: serverVersion }
    },
    /** Another writer lands: the version moves and the save id clears. */
    landOther: (patch: Partial<Plan>) => {
      serverVersion += 1
      stored = { ...stored, ...patch, planVersion: serverVersion, lastSaveId: '' }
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
    h.autosaver.noteExternal({
      planVersion: 9,
      lastSaveId: '',
      title: 'At Last',
      artist: '',
    })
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

describe('plan autosave save ids and adoption', () => {
  /**
   * The server rule the fake answers with, mirroring the store: a
   * version mismatch refuses — unless the stored plan's last-applied
   * save id is the submitted one, in which case that save already
   * landed and the stored plan comes back as an adoption.
   */
  function serverRule(h: ReturnType<typeof harness>) {
    return (snapshot: Plan): PlanSaveResult<Plan> | null => {
      if (snapshot.planVersion === h.version()) return null // gate it
      if (snapshot.lastSaveId && snapshot.lastSaveId === h.stored().lastSaveId) {
        return { ok: true, adopted: true, planning: h.stored() }
      }
      return {
        ok: false,
        conflict: true,
        error: 'This plan changed on another phone.',
      }
    }
  }

  it('a save that landed but whose response was lost is adopted on retry, and queued edits follow', async () => {
    const h = harness()
    const rule = serverRule(h)
    h.answerWith((snapshot, call) => {
      if (call === 1) {
        // The save lands on the server; the response never arrives.
        h.landSilently(snapshot)
        return { ok: false, error: 'network dropped' }
      }
      return rule(snapshot)
    })
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    // The artist is typed during the retry pause: the retry carries it.
    h.edit({ artist: 'Etta James' })
    await tick()
    // Call 2 is the retry: same save id as call 1, still naming v3 —
    // adopted, not refused. Call 3 sends the queued edits against the
    // adopted version under a fresh save id.
    assert.deepEqual(h.conflicts, [])
    assert.equal(h.calls.length, 3)
    assert.equal(h.calls[1]?.lastSaveId, h.calls[0]?.lastSaveId)
    assert.ok(h.calls[0]?.lastSaveId)
    assert.equal(h.calls[1]?.planVersion, 3)
    assert.equal(h.calls[2]?.planVersion, 4)
    assert.notEqual(h.calls[2]?.lastSaveId, h.calls[0]?.lastSaveId)
    assert.equal(h.calls[2]?.artist, 'Etta James')

    h.release()
    await tick()
    assert.equal(h.stored().artist, 'Etta James')
    assert.equal(h.saved.length, 1)
    assert.deepEqual(h.stuck, [])
  })

  it("a different session's stale save still conflicts — its id can never match", async () => {
    const h = harness()
    const rule = serverRule(h)
    h.answerWith((snapshot, call) => {
      if (call === 1) {
        // Our save starts; before it lands, the Desk saves (another
        // writer): the version moves and the stored save id clears.
        h.landOther({ title: 'Desk edit' })
      }
      return rule(snapshot)
    })
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    await tick()
    assert.deepEqual(h.conflicts, ['This plan changed on another phone.'])
    assert.equal(h.saved.length, 0)
  })

  it('each separate save mints its own id; a plain-failure retry keeps its save id', async () => {
    const h = harness()
    h.answerWith((_snapshot, call) =>
      call === 2 ? { ok: false, error: 'Could not save.' } : null,
    )
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    h.release()
    await tick()
    assert.equal(h.saved.length, 1)

    h.edit({ artist: 'Etta James' })
    h.autosaver.request()
    await tick()
    // Call 2 failed plainly; call 3 is its retry — same save id.
    assert.equal(h.calls.length, 3)
    assert.equal(h.calls[2]?.lastSaveId, h.calls[1]?.lastSaveId)
    assert.notEqual(h.calls[1]?.lastSaveId, h.calls[0]?.lastSaveId)
    h.release()
    await tick()
    assert.equal(h.stored().artist, 'Etta James')
  })
})

describe('plan autosave after the retry', () => {
  it('a failed retry leaves the edits pending and stuck — and the next request saves them', async () => {
    const h = harness()
    h.answerWith((_snapshot, call) =>
      call <= 2 ? { ok: false, error: 'Could not save.' } : null,
    )
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    await tick()
    // First attempt and its one retry both failed: no third attempt
    // fires on its own, and the failure is reported as stuck, not
    // silently dropped.
    assert.equal(h.calls.length, 2)
    assert.deepEqual(h.stuck, ['Could not save.'])
    assert.equal(h.saved.length, 0)

    // The next request — an edit, the browser back online, the tab
    // regaining focus all call request() — tries again and lands.
    h.autosaver.request()
    assert.equal(h.calls.length, 3)
    h.release()
    await tick()
    assert.equal(h.stored().title, 'At Last')
    assert.equal(h.saved.length, 1)
  })

  it('never retries an expired sign-in, and stops until the plan is re-adopted', async () => {
    const h = harness()
    h.answerWith(() => ({
      ok: false,
      auth: true,
      error: 'Open the link Piper sent you.',
    }))
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 1)
    assert.deepEqual(h.waits, [])
    assert.deepEqual(h.authErrors, ['Open the link Piper sent you.'])
    assert.deepEqual(h.stuck, ['Open the link Piper sent you.'])

    // Further requests do not storm a dead session…
    h.edit({ artist: 'Etta James' })
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 1)

    // …until the server's copy is adopted again (the reload a fresh
    // sign-in amounts to), which re-arms the saver.
    h.answerWith(() => null)
    h.autosaver.noteExternal(h.stored())
    h.autosaver.request()
    assert.equal(h.calls.length, 2)
    h.release()
    await tick()
    assert.equal(h.saved.length, 1)
  })

  it('a lock refusal flagged by the server is never retried as a plain failure', async () => {
    const h = harness()
    h.answerWith(() => ({
      ok: false,
      locked: true,
      error: 'This plan is locked.',
    }))
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 1)
    assert.deepEqual(h.waits, [])
    assert.deepEqual(h.errors, [{ error: 'This plan is locked.', locked: true }])
    assert.deepEqual(h.stuck, [])
  })

  it('when the lock lifts, an adopted copy re-arms the saver and saving resumes', async () => {
    const h = harness()
    h.answerWith(() => ({
      ok: false,
      locked: true,
      error: 'This plan is locked.',
    }))
    h.edit({ title: 'At Last' })
    h.autosaver.request()
    await tick()
    assert.equal(h.calls.length, 1)

    // The Desk unlocks the plan; the portal adopts the unlocked copy
    // (noteExternal) and the saver can save again.
    h.answerWith(() => null)
    h.autosaver.noteExternal({ ...h.stored(), lastSaveId: '' })
    h.edit({ artist: 'Etta James' })
    h.autosaver.request()
    assert.equal(h.calls.length, 2)
    h.release()
    await tick()
    assert.equal(h.stored().artist, 'Etta James')
    assert.equal(h.saved.length, 1)
  })
})
