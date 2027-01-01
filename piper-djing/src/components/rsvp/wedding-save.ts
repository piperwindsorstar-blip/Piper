import { useCallback, useRef, useSyncExternalStore } from 'react'

/**
 * The couple-side half of the RSVP overwrite guard — the planning
 * portal's plan-autosave discipline, adapted to Manage's many small
 * field saves.
 *
 * The server checks every couple save against the version it was
 * edited from. This module is the one place that version lives in
 * the browser: seeded from the Manage page's load, adopted from
 * every landed save's reply, and stamped onto the next save along
 * with a fresh save id (so a save whose response was lost can be
 * adopted by the server on its retry instead of refused).
 *
 * Saves through here are SERIALIZED — never two in flight from this
 * tab — because two overlapping saves would otherwise carry the same
 * base version and the second would read as a conflict with itself.
 * A genuine conflict (another phone or tab saved first) stops the
 * line: later saves are refused on the spot until the page reloads
 * at the newer version, which is what the banner in the shell asks
 * for. Guest replies never travel this road — the server re-applies
 * those itself.
 */

export const WEDDING_CONFLICT_MESSAGE =
  'This RSVP was just changed on another phone or tab.'

type SaveOutcome = {
  ok: boolean
  version?: number
  conflict?: boolean
  error?: string
}

let confirmedVersion = -1
let conflicted = false
let chain: Promise<unknown> = Promise.resolve()
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

/** The Manage load (and every refresh of it) names the current version. */
export function seedWeddingVersion(version: number) {
  if (version > confirmedVersion) {
    confirmedVersion = version
    // A refresh that brings a newer version is the reload a conflict
    // asked for: the line may run again.
    if (conflicted) {
      conflicted = false
      emit()
    }
  }
}

function markConflicted() {
  if (!conflicted) {
    conflicted = true
    emit()
  }
}

export function weddingSaveConflicted(): boolean {
  return conflicted
}

export function subscribeWeddingConflict(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** True while a save from another phone or tab has stopped this page. */
export function useWeddingConflict(): boolean {
  return useSyncExternalStore(
    subscribeWeddingConflict,
    weddingSaveConflicted,
    weddingSaveConflicted,
  )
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

/**
 * Runs one couple save in line, stamped with the version it was
 * edited from and a fresh save id. The result is the server's own:
 * a landed save's new version is adopted here, a conflict stops the
 * line, and a plain failure changes nothing (the caller's own
 * states say the save did not happen).
 */
export function guardedWeddingSave<T extends SaveOutcome>(
  call: (baseVersion: number | undefined, saveId: string) => Promise<T>,
): Promise<T> {
  const run = chain.then(async (): Promise<T> => {
    if (conflicted) {
      return {
        ok: false,
        conflict: true,
        error: WEDDING_CONFLICT_MESSAGE,
      } as T
    }
    const result = await call(
      confirmedVersion >= 0 ? confirmedVersion : undefined,
      mintSaveId(),
    )
    if (result.ok && typeof result.version === 'number') {
      confirmedVersion = result.version
    }
    if (!result.ok && result.conflict) markConflicted()
    return result
  })
  chain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

/**
 * Wraps a TanStack server function as a guarded couple save: call
 * the returned function with the payload alone — the guard fields
 * ride along on every call.
 */
export function useWeddingSave<TData, TResult extends SaveOutcome>(
  serverFn: (input: { data: TData & GuardFields }) => Promise<TResult>,
) {
  const ref = useRef(serverFn)
  ref.current = serverFn
  return useCallback(
    (data: TData) =>
      guardedWeddingSave((baseVersion, saveId) =>
        ref.current({ data: { ...data, baseVersion, saveId } }),
      ),
    [],
  )
}

type GuardFields = { baseVersion?: number; saveId?: string }
