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
 *
 * Every save also carries a save id, minted per save and kept across
 * that save's retry. If a save lands but its response never reaches
 * the couple (the venue Wi-Fi drops at the wrong second), the retry
 * arrives naming a stale version — but the stored plan's last-applied
 * save id is the retry's own, so the server adopts the retry instead
 * of refusing it, and this saver sends anything newer against the
 * adopted version. A different session's save id can never match, so
 * a genuine conflict still refuses.
 *
 * Failure classes are kept apart, because they must not be retried
 * alike: a conflict and an expired sign-in stop the saver outright; a
 * lock refusal is never resent for the same edits; only a plain
 * failure earns the one retry. When even the retry fails, the edits
 * stay pending — onStuck says so — and the next request (the next
 * edit, the browser coming back online, the tab regaining focus)
 * tries again with a fresh retry of its own.
 */

export type PlanSaveResult<TPlan> =
  | { ok: true; planning: TPlan; adopted?: boolean }
  | {
      ok: false
      error: string
      conflict?: boolean
      locked?: boolean
      auth?: boolean
    }

export type PlanAutosaver<TPlan> = {
  /** Ask for the latest edits to be saved; safe to call any time. */
  request: () => void
  /**
   * The server handed us a plan outside autosave (the plan locked):
   * adopt its version and treat it as already saved.
   */
  noteExternal: (planning: TPlan) => void
}

/** A save id that cannot collide with another tab's or session's. */
function mintSaveId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `save-${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`
  }
  return `save-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 12)}`
}

export function createPlanAutosaver<
  TPlan extends { planVersion: number; lastSaveId: string },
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
  onError: (
    error: string,
    failure: { locked: boolean; auth?: boolean },
  ) => void
  /**
   * The saver gave up for now with edits still unsaved — the retry
   * failed too, or a failure class that is never retried stopped it.
   * The edits are not lost; they stay pending for the next request.
   */
  onStuck?: (error: string) => void
  /** Pause before the one retry; injectable for tests. */
  wait?: (ms: number) => Promise<void>
  /** Save id minter; injectable for tests. */
  newSaveId?: () => string
}): PlanAutosaver<TPlan> {
  const wait =
    opts.wait ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const newSaveId = opts.newSaveId ?? mintSaveId
  let baseVersion = opts.initial.planVersion
  let lastSaved: TPlan = opts.initial
  let inFlight = false
  let stopped = false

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
    let adoptions = 0
    // The id of the save currently being landed or retried. A landed
    // (or adopted) save retires its id: the next snapshot mints a
    // fresh one, so an id names exactly one save, never a session.
    let saveId = ''
    try {
      for (;;) {
        if (stopped || !opts.canSave()) return
        const source = opts.latest()
        if (source === lastSaved) return
        opts.onSaving()
        if (!saveId) saveId = newSaveId()
        const result = await attempt({
          ...source,
          planVersion: baseVersion,
          lastSaveId: saveId,
        })
        // The plan locked while this was in flight; the locked copy on
        // screen is the server's own and nothing here may overwrite it.
        if (!opts.canSave()) return
        if (result.ok && result.adopted) {
          // This save had already landed once; its response was the
          // only thing lost. Adopt the stored version and send
          // anything newer against it, under a fresh save id.
          baseVersion = result.planning.planVersion
          lastSaved = result.planning
          retried = false
          saveId = ''
          adoptions += 1
          if (adoptions > 3) {
            // Adoption should settle in one round; a server that keeps
            // adopting without ever landing the follow-up is a loop,
            // not a save. Stop and say the edits are unsaved.
            opts.onError('Could not save.', { locked: false })
            opts.onStuck?.('Could not save.')
            return
          }
          continue
        }
        if (result.ok) {
          baseVersion = result.planning.planVersion
          lastSaved = source
          retried = false
          saveId = ''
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
          stopped = true
          opts.onConflict(result.error)
          return
        }
        if (result.auth) {
          // The sign-in is gone; saving cannot succeed until the
          // couple opens their link again, so retrying only storms.
          // The edits stay pending and the state says they are unsaved.
          stopped = true
          opts.onError(result.error, { locked: false, auth: true })
          opts.onStuck?.(result.error)
          return
        }
        if (result.locked || /locked/i.test(result.error)) {
          // A lock refusal is final for this snapshot — it will never
          // save — and is never retried as if it were a plain failure.
          // A newer edit may still try (and hear the same), but a stray
          // timer must not resend this one.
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
        // The retry failed too. The edits stay pending — not saved,
        // and not dropped: the next request tries again.
        opts.onError(result.error, { locked: false })
        opts.onStuck?.(result.error)
        return
      }
    } finally {
      inFlight = false
    }
  }

  return {
    request: () => {
      if (inFlight || stopped) return
      void run()
    },
    noteExternal: (planning) => {
      baseVersion = planning.planVersion
      lastSaved = planning
      // Adopting the server's copy is the reload a conflict asks for.
      stopped = false
    },
  }
}
