/**
 * Removing a moment from the couple's day, with an undo — the pure list
 * half, so the behaviour is testable without a browser.
 *
 * Claude's shape (Dec 15, 2026): a moment is low stakes, so no
 * confirmation at all — it goes at once and a "Removed · Undo" strip
 * offers it back for a few seconds. The recovery is genuine in this
 * editor's save model: the whole day is one snapshot and every save
 * sends all of it, so putting the same moment object back at its old
 * index and saving again restores exactly what was there — same id,
 * same place, same words — even if the removal itself already saved.
 */

import type { Moment } from '../../lib/rsvp/timeline.ts'

/** How long the Removed · Undo strip stays up after a removal. */
export const REMOVAL_UNDO_MS = 10_000

export type PendingRemoval = {
  moment: Moment
  /** Where the moment sat in the list when it was taken out. */
  index: number
}

/** Takes one moment out, remembering it and where it sat. */
export function takeMoment(
  moments: Array<Moment>,
  id: string,
): { moments: Array<Moment>; removed: PendingRemoval | null } {
  const index = moments.findIndex((moment) => moment.id === id)
  const moment = moments[index]
  if (index < 0 || !moment) return { moments, removed: null }
  return {
    moments: moments.filter((item) => item.id !== id),
    removed: { moment, index },
  }
}

/** Puts a removed moment back at its old place (or the end, if the list shrank past it). */
export function restoreMoment(
  moments: Array<Moment>,
  removed: PendingRemoval,
): Array<Moment> {
  if (moments.some((moment) => moment.id === removed.moment.id)) {
    return moments
  }
  const at = Math.min(removed.index, moments.length)
  return [...moments.slice(0, at), removed.moment, ...moments.slice(at)]
}
