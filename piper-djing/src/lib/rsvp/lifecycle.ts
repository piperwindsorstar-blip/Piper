import { countedParties, isKidsMeal, KIDS_MEAL_LABEL } from './model.ts'
import type { RsvpWedding } from './model.ts'
import { guestOutcome } from './model.ts'

/**
 * The guest-list lifecycle (Martin's rulings, Dec 18–19, 2026; build
 * ruled Dec 30, 2026): a wedding's guest list is deleted 90 days after
 * the wedding — or 90 days after the cancellation for a cancelled
 * booking — keeping only nameless totals. A list with replies or edits
 * in the last 30 days is never auto-deleted; it is flagged instead.
 * The couple gets a reminder at day 80 to download their list and
 * seating chart before the deletion date.
 *
 * This module is the pure half: dates, totals, activity. The server
 * half (deletion.server.ts) reads and writes the stored records.
 */

const DAY = 86_400_000

function utc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)
}

export function addDays(iso: string, days: number): string {
  return new Date(utc(iso) + days * DAY).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY)
}

/** A plain YYYY-MM-DD date, or '' for anything else. */
export function plainDate(value: string | null | undefined): string {
  const text = (value ?? '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : ''
}

/** The day a date-like ISO stamp fell on, or '' when it holds no date. */
export function dateOf(value: string | null | undefined): string {
  return plainDate((value ?? '').slice(0, 10))
}

export const DELETE_AFTER_DAYS = 90
export const REMIND_BEFORE_DAYS = 80
export const ACTIVITY_GUARD_DAYS = 30

/**
 * The date the deletion clock counts from: the linked booking's
 * cancellation date when that booking is cancelled, otherwise the
 * wedding date. '' when there is no usable date — a cancelled booking
 * whose cancellation date was never recorded, or a wedding with no
 * date — and a list with no clock is never deleted.
 */
export function lifecycleBaseDate(
  wedding: Pick<RsvpWedding, 'eventDate'>,
  booking: { status: string; cancelledOn: string | null } | null,
): string {
  if (booking && booking.status === 'cancelled') {
    return plainDate(booking.cancelledOn)
  }
  return plainDate(wedding.eventDate)
}

/** The day the guest list is deleted, or '' when the clock has none. */
export function deletionDate(baseDate: string): string {
  return baseDate ? addDays(baseDate, DELETE_AFTER_DAYS) : ''
}

/** The day the day-80 download reminder goes out, or ''. */
export function reminderDate(baseDate: string): string {
  return baseDate ? addDays(baseDate, REMIND_BEFORE_DAYS) : ''
}

export type GuestListTotals = {
  guests: number
  parties: number
  attending: number
  declined: number
  meals: Record<string, number>
}

/**
 * The nameless totals that survive a deletion, tallied the way the
 * caterer sheet tallies: counted parties only (the couple's test party
 * never counts), attending guests only for meals, the kids' meal under
 * its one name — a child attending with no pick gets it automatically.
 */
export function guestListTotals(
  wedding: Pick<RsvpWedding, 'parties'>,
): GuestListTotals {
  const parties = countedParties(wedding)
  let guests = 0
  let attending = 0
  let declined = 0
  const meals: Record<string, number> = {}
  for (const party of parties) {
    for (const guest of party.guests) {
      guests += 1
      const outcome = guestOutcome(guest, party)
      if (outcome === 'attending') {
        attending += 1
        const picked = guest.meal.trim()
        const meal = isKidsMeal(picked)
          ? KIDS_MEAL_LABEL
          : picked || (guest.isChild ? KIDS_MEAL_LABEL : '')
        if (meal) meals[meal] = (meals[meal] ?? 0) + 1
      } else if (outcome === 'declined') {
        declined += 1
      }
    }
  }
  return { guests, parties: parties.length, attending, declined, meals }
}

/**
 * The last time anything touched this guest list, as a YYYY-MM-DD date:
 * the latest of every party's last reply, the wedding's own send and
 * export stamps, the seating chart's last save, and the last email the
 * system sent for the wedding. '' when nothing ever touched it.
 */
export function lastActivityDate(input: {
  wedding: RsvpWedding
  seatingUpdatedAt: string
  lastEmailAt: string
}): string {
  const { wedding } = input
  let latest = ''
  const consider = (value: string | null | undefined) => {
    const date = dateOf(value)
    if (date && date > latest) latest = date
  }
  for (const party of wedding.parties) consider(party.lastRepliedAt)
  consider(wedding.invitedAllAt)
  consider(wedding.remindedManualAt)
  consider(wedding.lastCatererExportAt)
  consider(wedding.countsLockedAt)
  consider(input.seatingUpdatedAt)
  consider(input.lastEmailAt)
  return latest
}

/** True when the list saw activity inside the guard window. */
export function activityWithinGuard(lastActivity: string, today: string): boolean {
  if (!lastActivity) return false
  const age = daysBetween(lastActivity, today)
  return age >= 0 && age < ACTIVITY_GUARD_DAYS
}

export type LifecycleVerdict =
  | { kind: 'due'; baseDate: string; deleteOn: string }
  | { kind: 'guarded'; baseDate: string; deleteOn: string; lastActivity: string }
  | { kind: 'waiting'; baseDate: string; deleteOn: string }
  | { kind: 'no-clock'; reason: string }
  | { kind: 'already-deleted'; deletedOn: string }
  | { kind: 'not-a-list' }

/**
 * Where one wedding's guest list stands today. Sample weddings and
 * weddings whose list is already deleted are settled elsewhere; a
 * wedding with no parties has nothing to delete.
 */
export function lifecycleVerdict(input: {
  wedding: RsvpWedding
  booking: { status: string; cancelledOn: string | null } | null
  seatingUpdatedAt: string
  lastEmailAt: string
  today: string
}): LifecycleVerdict {
  const { wedding, today } = input
  if (wedding.sample) return { kind: 'not-a-list' }
  if (wedding.guestListDeletedOn) {
    return { kind: 'already-deleted', deletedOn: wedding.guestListDeletedOn }
  }
  if (countedParties(wedding).length === 0) return { kind: 'not-a-list' }
  const baseDate = lifecycleBaseDate(wedding, input.booking)
  if (!baseDate) {
    return {
      kind: 'no-clock',
      reason:
        input.booking && input.booking.status === 'cancelled'
          ? 'The booking is cancelled but no cancellation date is recorded.'
          : 'No wedding date is recorded.',
    }
  }
  const deleteOn = deletionDate(baseDate)
  if (today < deleteOn) return { kind: 'waiting', baseDate, deleteOn }
  const lastActivity = lastActivityDate(input)
  if (activityWithinGuard(lastActivity, today)) {
    return { kind: 'guarded', baseDate, deleteOn, lastActivity }
  }
  return { kind: 'due', baseDate, deleteOn }
}
