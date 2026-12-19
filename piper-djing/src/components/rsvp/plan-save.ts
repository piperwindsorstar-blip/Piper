import { useCallback, useRef, useSyncExternalStore } from 'react'

/**
 * The couple-side half of the seating and timeline overwrite guard —
 * wedding-save.ts's discipline, kept per record: the seating chart,
 * the day's timeline, and the floor-plan picture each carry their own
 * version, their own save line, and their own conflict state, because
 * a save of one says nothing about the others.
 *
 * The server checks every couple save against the version it was
 * edited from. This module is where each record's version lives in
 * the browser: seeded from the screen's load, adopted from every
 * landed save's reply, and stamped onto the next save along with a
 * fresh save id (so a save whose response was lost can be adopted by
 * the server on its retry instead of refused).
 *
 * Saves of one record are SERIALIZED — never two in flight from this
 * tab — because two overlapping saves would otherwise carry the same
 * base version and the second would read as a conflict with itself.
 * A genuine conflict (another phone or tab saved first) stops that
 * record's line: later saves are refused on the spot until the page
 * reloads at the newer version, which is what the banner asks for.
 */

export type PlanKind = 'seating' | 'timeline' | 'seating-image'

export const PLAN_CONFLICT_MESSAGE =
  'This RSVP was just changed on another phone or tab.'

type SaveOutcome = {
  ok: boolean
  version?: number
  conflict?: boolean
  error?: string
}

type Line = {
  confirmedVersion: number
  conflicted: boolean
  chain: Promise<unknown>
  listeners: Set<() => void>
}

const lines = new Map<PlanKind, Line>()

function line(kind: PlanKind): Line {
  const existing = lines.get(kind)
  if (existing) return existing
  const fresh: Line = {
    confirmedVersion: -1,
    conflicted: false,
    chain: Promise.resolve(),
    listeners: new Set(),
  }
  lines.set(kind, fresh)
  return fresh
}

function emit(state: Line) {
  for (const listener of state.listeners) listener()
}

/** The screen's load (and every refresh of it) names the current version. */
export function seedPlanVersion(kind: PlanKind, version: number) {
  const state = line(kind)
  if (version > state.confirmedVersion) {
    state.confirmedVersion = version
    // A refresh that brings a newer version is the reload a conflict
    // asked for: the line may run again.
    if (state.conflicted) {
      state.conflicted = false
      emit(state)
    }
  }
}

function markConflicted(state: Line) {
  if (!state.conflicted) {
    state.conflicted = true
    emit(state)
  }
}

export function planSaveConflicted(kind: PlanKind): boolean {
  return line(kind).conflicted
}

export function subscribePlanConflict(
  kind: PlanKind,
  listener: () => void,
): () => void {
  const state = line(kind)
  state.listeners.add(listener)
  return () => {
    state.listeners.delete(listener)
  }
}

/** True while a save of this record from another phone or tab has stopped this page. */
export function usePlanConflict(kind: PlanKind): boolean {
  return useSyncExternalStore(
    (listener) => subscribePlanConflict(kind, listener),
    () => planSaveConflicted(kind),
    () => planSaveConflicted(kind),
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
 * Runs one couple save of a plan record in line, stamped with the
 * version it was edited from and a fresh save id. The result is the
 * server's own: a landed save's new version is adopted here, a
 * conflict stops the line, and a plain failure changes nothing.
 */
export function guardedPlanSave<T extends SaveOutcome>(
  kind: PlanKind,
  call: (baseVersion: number | undefined, saveId: string) => Promise<T>,
): Promise<T> {
  const state = line(kind)
  const run = state.chain.then(async (): Promise<T> => {
    if (state.conflicted) {
      return {
        ok: false,
        conflict: true,
        error: PLAN_CONFLICT_MESSAGE,
      } as T
    }
    const result = await call(
      state.confirmedVersion >= 0 ? state.confirmedVersion : undefined,
      mintSaveId(),
    )
    if (result.ok && typeof result.version === 'number') {
      state.confirmedVersion = result.version
    }
    if (!result.ok && result.conflict) markConflicted(state)
    return result
  })
  state.chain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

/**
 * Wraps a TanStack server function as a guarded couple save of a plan
 * record: call the returned function with the payload alone — the
 * guard fields ride along on every call.
 */
export function usePlanSave<TData, TResult extends SaveOutcome>(
  kind: PlanKind,
  serverFn: (input: { data: TData & GuardFields }) => Promise<TResult>,
) {
  const ref = useRef(serverFn)
  ref.current = serverFn
  return useCallback(
    (data: TData) =>
      guardedPlanSave(kind, (baseVersion, saveId) =>
        ref.current({ data: { ...data, baseVersion, saveId } }),
      ),
    [kind],
  )
}

type GuardFields = { baseVersion?: number; saveId?: string }
