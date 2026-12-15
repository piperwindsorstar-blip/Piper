/**
 * Serialized autosave for the couple plan.
 *
 * The plan carries a version counter the server checks on every save:
 * a snapshot must name the version it was edited from, and a landed
 * save bumps it. Debounced whole-snapshot saves break that the moment
 * two saves overlap — type a song title, the save starts, type the
 * artist, and the second snapshot still names the old version, so the
 * server refuses it as if another phone had changed the plan and the
 * artist never lands.
 *
 * This saver never has two saves in flight. It remembers the latest
 * version the server confirmed, stamps that onto every snapshot it
 * sends, and when a save lands while newer edits are waiting it sends
 * those edits straight away against the new version. A refusal is
 * therefore a genuine conflict — the plan really did change somewhere
 * else — and it stops the saver until the page reloads, exactly as
 * before. A plain failure retries once after a pause, sending the
 * newest edits rather than the stale snapshot that failed.
 */

export type PlanSaveResult<TPlan> =
  | { ok: true; planning: TPlan }
  | { ok: false; error: string; conflict?: boolean }

export type PlanAutosaver<TPlan> = {
  /** Ask for the latest edits to be saved; safe to call any time. */
  request: () => void
  /**
   * The server handed us a plan outside autosave (the plan locked):
   * adopt its version and treat it as already saved.
   */
  noteExternal: (planning: TPlan) => void
}

export function createPlanAutosaver<
  TPlan extends { planVersion: number },
>(opts: {
  /** The plan as loaded; its version is the first save's base. */
  initial: TPlan
  save: (planning: TPlan) => Promise<PlanSaveResult<TPlan>>
  /** The newest local edits, whatever they are right now. */
  latest: () => TPlan
  /** False once the plan is locked: no save may start or land. */
  canSave: () => boolean
  onSaving: () => void
  /** A save landed and nothing newer is waiting: adopt the server copy. */
  onSaved: (planning: TPlan) => void
  /** The plan changed somewhere else; autosave has stopped. */
  onConflict: (error: string) => void
  onError: (error: string, failure: { locked: boolean }) => void
  /** Pause before the one retry; injectable for tests. */
  wait?: (ms: number) => Promise<void>
}): PlanAutosaver<TPlan> {
  const wait =
    opts.wait ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  let baseVersion = opts.initial.planVersion
  let lastSaved: TPlan = opts.initial
  let inFlight = false
  let conflicted = false

  async function attempt(snapshot: TPlan): Promise<PlanSaveResult<TPlan>> {
    try {
      return await opts.save(snapshot)
    } catch (error) {
      // A thrown save (the network dropped) is a failed save, not a
      // stuck one — it takes the same retry path as a refused one.
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Could not save.',
      }
    }
  }

  async function run(): Promise<void> {
    inFlight = true
    let retried = false
    try {
      for (;;) {
        if (conflicted || !opts.canSave()) return
        const source = opts.latest()
        if (source === lastSaved) return
        opts.onSaving()
        const result = await attempt({ ...source, planVersion: baseVersion })
        // The plan locked while this was in flight; the locked copy on
        // screen is the server's own and nothing here may overwrite it.
        if (!opts.canSave()) return
        if (result.ok) {
          baseVersion = result.planning.planVersion
          lastSaved = source
          retried = false
          if (opts.latest() === source) {
            lastSaved = result.planning
            opts.onSaved(result.planning)
            return
          }
          // Newer edits landed while saving: send them now, against
          // the version this save just confirmed.
          continue
        }
        if (result.conflict) {
          conflicted = true
          opts.onConflict(result.error)
          return
        }
        if (/locked/i.test(result.error)) {
          // This snapshot will never save; a newer edit may still try
          // (and hear the same), but a stray timer must not resend it.
          lastSaved = source
          opts.onError(result.error, { locked: true })
          return
        }
        if (!retried) {
          retried = true
          // Only surface the failure if it is still the newest work;
          // with newer edits waiting, the retry carries them and a
          // success clears the slate without a flicker of error.
          if (opts.latest() === source) {
            opts.onError(result.error, { locked: false })
          }
          await wait(2000)
          continue
        }
        if (opts.latest() !== source) {
          // The retry failed but the couple kept typing: their newest
          // edits get a fresh attempt (and its own retry), as a fresh
          // debounced save would have given them.
          retried = false
          continue
        }
        opts.onError(result.error, { locked: false })
        return
      }
    } finally {
      inFlight = false
    }
  }

  return {
    request: () => {
      if (inFlight || conflicted) return
      void run()
    },
    noteExternal: (planning) => {
      baseVersion = planning.planVersion
      lastSaved = planning
      // Adopting the server's copy is the reload a conflict asks for.
      conflicted = false
    },
  }
}
