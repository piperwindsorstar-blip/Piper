/**
 * The guest form's send-time refusals, and when each one stops
 * applying. A refusal appears when a send is pressed with something
 * missing; it used to stay on screen until the next send press, even
 * after the guest had fixed the very thing it named. The form now
 * re-checks a shown refusal against the current answers whenever
 * they change and clears it the moment its condition no longer
 * holds. Send-time validation itself is unchanged — this only
 * decides when a shown refusal has gone stale.
 */

export type RefusalGuest = {
  replies: Record<string, string>
  meal: string
  isChild: boolean
}

export type RefusalPlusOne = {
  bringing: boolean
  /** The host is coming and may bring this plus-one. */
  active: boolean
  name: string
  meal: string
}

export type RefusalForm = {
  /** Every event the party answers. */
  eventIds: string[]
  /** The events that ask for a meal choice. */
  mealEventIds: string[]
  /** Whether the couple offers any meals at all. */
  hasMeals: boolean
  guests: RefusalGuest[]
  plusOnes: RefusalPlusOne[]
}

/**
 * True while the refusal `message` still describes the form as it
 * stands. False once the guest has fixed what it named. A message
 * that is not one of the field refusals (a closed RSVP, a link that
 * does not match) always "stands" — those clear only on the next
 * send, as before.
 */
export function refusalStands(message: string, form: RefusalForm): boolean {
  if (message === "Enter the plus-one's name.") {
    return form.plusOnes.some(
      (plus) => plus.bringing && plus.active && !plus.name.trim(),
    )
  }
  if (message.startsWith('Choose a meal for ')) {
    // The meal refusals — the form's own plus-one check, the server's
    // plus-one sync and the server's named-guest refusal all word it
    // the same way since the G9 alignment (Batch D, Dec 17, 2026):
    // one "Meal" on every surface. The refusal stands while either
    // the plus-one it names or a named guest it names still owes a
    // meal.
    return (
      form.plusOnes.some(
        (plus) =>
          plus.bringing &&
          plus.active &&
          plus.name.trim() !== '' &&
          form.hasMeals &&
          !plus.meal,
      ) ||
      form.guests.some(
        (guest) =>
          !guest.isChild &&
          form.hasMeals &&
          form.mealEventIds.some((id) => guest.replies[id] === 'attending') &&
          !guest.meal,
      )
    )
  }
  if (message.startsWith('Let us know if ')) {
    return form.guests.some((guest) =>
      form.eventIds.every(
        (id) =>
          guest.replies[id] !== 'attending' && guest.replies[id] !== 'declined',
      ),
    )
  }
  return true
}
