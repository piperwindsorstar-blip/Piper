import {
  countedParties,
  countingDietaryNote,
  countsAreFinal,
  daysUntil,
  dietaryNoteCounts,
  guestOutcome,
  pillKind,
  songRows,
} from './model.ts'
import type { OverviewStats, RsvpParty, RsvpWedding } from './model.ts'
import type { SeatingPlan } from './seating.ts'

/**
 * The RSVP Manage home's phases (Dec 16, 2026 reorganization, stage 1).
 * Like the planning portal's home phases, the lead REPLACES itself as
 * the wedding approaches instead of stacking: the step cards lead
 * while there is time, and inside the last week the home is counts,
 * the never-replied list and the downloads only. Pure: a function of
 * the wedding, its reply stats and Toronto's today (passed in), so
 * every boundary is testable.
 *
 * - no guests yet: 'setup' — the steps lead, Your page first
 * - deadline ahead: 'collecting' — Replies leads, with the chase line
 * - deadline passed, more than a week out: 'after-deadline' — Seating leads
 * - 7 days out through the day itself: 'final-week' — counts + downloads
 * - the day after onward: 'after' — counts + downloads, read-only world
 */
export type ManageHomePhase =
  | 'setup'
  | 'collecting'
  | 'after-deadline'
  | 'final-week'
  | 'after'

export function manageHomePhase(
  wedding: Pick<RsvpWedding, 'deadline' | 'eventDate'>,
  stats: Pick<OverviewStats, 'guests'>,
  today: string,
): ManageHomePhase {
  const days = daysUntil(wedding.eventDate, today)
  if (days !== null && days < 0) return 'after'
  if (stats.guests === 0) return 'setup'
  if (days !== null && days <= 7) return 'final-week'
  const untilDeadline = daysUntil(wedding.deadline, today)
  if (untilDeadline !== null && untilDeadline < 0) return 'after-deadline'
  return 'collecting'
}

/** Tables on the chart, and how many attending guests hold a seat. */
export type SeatingSummary = { tables: number; seated: number }

/**
 * The home's read of the seating chart, from the RAW stored plan (no
 * pruning, no writes): a seat counts only while its guest is still
 * attending, so a guest who declined after being seated never inflates
 * the number, and a plan nobody made yet reads as zeroes.
 */
export function seatingSummary(
  wedding: RsvpWedding,
  plan: SeatingPlan | null,
): SeatingSummary {
  if (!plan) return { tables: 0, seated: 0 }
  let seated = 0
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      if (plan.seats[guest.id] && guestOutcome(guest, party) === 'attending') {
        seated += 1
      }
    }
  }
  return { tables: plan.tables.length, seated }
}

/**
 * Attending guests' dietary answers, counted under the same two
 * fields every other surface uses (checkpoint-2 fix, Dec 17, 2026):
 * preference pills under Dietary preferences, and allergies under
 * Allergies — allergy pills by their configured kind, plus each
 * guest's allergy text, since the note is now the main way allergies
 * are entered and the old single tally never counted it at all. A
 * note that says nothing ("none") counts nowhere. Only guests who
 * are coming count: the caterer never plates for anyone else.
 */
export function dietaryTally(wedding: RsvpWedding): {
  preferences: { label: string; count: number }[]
  allergies: { label: string; count: number }[]
} {
  const preferences = new Map<string, number>()
  const allergies = new Map<string, number>()
  const bump = (map: Map<string, number>, label: string) => {
    const name = label.trim()
    if (!name) return
    map.set(name, (map.get(name) ?? 0) + 1)
  }
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      if (guestOutcome(guest, party) !== 'attending') continue
      for (const pill of guest.dietary) {
        bump(
          pillKind(wedding, pill) === 'allergy' ? allergies : preferences,
          pill,
        )
      }
      bump(allergies, countingDietaryNote(guest.dietaryNote))
    }
  }
  const list = (map: Map<string, number>) =>
    [...map.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  return { preferences: list(preferences), allergies: list(allergies) }
}

/**
 * The Guests screen's answer filters (Dec 16, 2026 reorganization,
 * stage 3): new ways to slice answers that already live on the party
 * record — the chips filter, they never read or write anything new.
 */

/** Dietary chip: any guest in the party carries a dietary pill or a dietary note that says something (see dietaryNoteCounts — "none" is not a need). */
export function partyHasDietary(party: RsvpParty): boolean {
  return party.guests.some(
    (guest) => guest.dietary.length > 0 || dietaryNoteCounts(guest.dietaryNote),
  )
}

/**
 * Notes chip: the party left words behind — its seating note, its
 * getting-home answer, or any guest's dietary note. (Song picks and
 * meal choices are answers too, but they are not notes.)
 */
export function partyHasNotes(party: RsvpParty): boolean {
  if (party.seatingNote.trim() !== '' || party.gettingHome.trim() !== '') {
    return true
  }
  return party.guests.some((guest) => dietaryNoteCounts(guest.dietaryNote))
}

/**
 * Unseated chip: parties with at least one attending guest holding no
 * seat, read from the RAW stored plan (the manageView rule — a read
 * never prunes or writes). No plan at all means nobody is seated, so
 * every party with a coming guest matches; a party still waiting or
 * fully declined never does, however many empty chairs it has.
 */
export function unseatedPartyIds(
  wedding: RsvpWedding,
  plan: SeatingPlan | null,
): string[] {
  const ids: string[] = []
  for (const party of countedParties(wedding)) {
    const hasUnseated = party.guests.some(
      (guest) =>
        guestOutcome(guest, party) === 'attending' && !plan?.seats[guest.id],
    )
    if (hasUnseated) ids.push(party.id)
  }
  return ids
}

export type HomeStepId = 'your-page' | 'guests' | 'replies' | 'seating' | 'handoffs'

export type HomeStep = {
  id: HomeStepId
  status: string
  /** A second line (the Replies progress), when the step carries one. */
  sub?: string
  done: boolean
}

export type HomeSteps = { lead: HomeStepId; steps: HomeStep[] }

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

/**
 * The five step cards' status lines, each one derived from the
 * wedding's real counts — never a canned sentence. `lead` is the step
 * the phase puts first ("you're here"): Your page while setting up,
 * Replies while collecting, Seating once the deadline has passed.
 */
export function homeSteps(
  wedding: RsvpWedding,
  stats: OverviewStats,
  seating: SeatingSummary,
  today: string,
): HomeSteps {
  const phase = manageHomePhase(wedding, stats, today)
  const setUp =
    wedding.events.some((event) => event.enabled) && wedding.deadline !== ''
  const allSeated = stats.attending > 0 && seating.seated >= stats.attending
  const steps: HomeStep[] = [
    {
      id: 'your-page',
      status: setUp
        ? 'All set up — page, events, deadline, meals'
        : 'Page, events, deadline, meals — set it once',
      done: setUp,
    },
    {
      id: 'guests',
      status:
        stats.guests === 0
          ? 'Add your parties to get started'
          : `${stats.guests} added · in ${stats.parties} ${plural(stats.parties, 'party', 'parties')}`,
      done: stats.guests > 0,
    },
    {
      id: 'replies',
      status:
        stats.guests === 0
          ? 'Replies land here as they come in'
          : `${stats.attending} coming · ${stats.declined} can't · ${stats.waitingGuests} waiting`,
      sub:
        stats.guests === 0
          ? undefined
          : `${stats.repliedGuests} of ${stats.guests} guests have replied`,
      done: stats.guests > 0 && stats.waitingParties === 0,
    },
    {
      id: 'seating',
      status:
        stats.attending === 0
          ? 'Starts once replies come in'
          : allSeated
            ? 'Everyone coming has a seat'
            : `${seating.seated} of ${stats.attending} coming guests seated`,
      done: allSeated,
    },
    {
      id: 'handoffs',
      status:
        stats.attending === 0
          ? 'Downloads are ready any time'
          : allSeated
            ? 'Caterer sheet is final'
            : 'Caterer sheet is ready — as a draft for now',
      done: allSeated,
    },
  ]
  const lead: HomeStepId =
    phase === 'setup'
      ? 'your-page'
      : phase === 'after-deadline'
        ? 'seating'
        : 'replies'
  return { lead, steps }
}

export type HandoffBadge = { state: 'final' | 'draft' | 'ready'; label: string }

export type HandoffBadges = {
  caterer: HandoffBadge
  escort: HandoffBadge
  songs: HandoffBadge
  caption: string
}

/**
 * The Draft/Final labels on the downloads. The label lives on the
 * screen only — the files themselves are the exports the couple has
 * always downloaded, byte for byte. Seating-dependent files (caterer
 * sheet, escort cards) read Final once every coming guest has a seat;
 * the song list follows the counts (Final when the counts may be
 * called final, Ready otherwise).
 */
export function handoffBadges(
  wedding: RsvpWedding,
  stats: OverviewStats,
  seating: SeatingSummary,
  today: string,
): HandoffBadges {
  const unseated = Math.max(stats.attending - seating.seated, 0)
  const allSeated = stats.attending > 0 && unseated === 0
  const seatBadge: HandoffBadge = allSeated
    ? { state: 'final', label: 'FINAL' }
    : {
        state: 'draft',
        label:
          unseated > 0
            ? `DRAFT — ${unseated} NOT SEATED YET`
            : 'DRAFT',
      }
  const songsFinal = countsAreFinal(wedding, stats, today)
  const caption = allSeated
    ? stats.waitingGuests > 0
      ? `Final for ${stats.attending} coming · ${stats.waitingGuests} not included`
      : `Final for ${stats.attending} coming`
    : unseated > 0
      ? `Draft — ${unseated} coming ${plural(unseated, 'guest', 'guests')} still ${unseated === 1 ? 'needs' : 'need'} a seat`
      : ''
  return {
    caterer: seatBadge,
    escort: seatBadge,
    songs: songsFinal
      ? { state: 'final', label: 'FINAL' }
      : { state: 'ready', label: 'READY' },
    caption,
  }
}

/**
 * The Hand-offs song row's one line (stage 5): the real request
 * counts, from the same aggregation the song CSV exports — unique
 * songs asked for by coming guests, with the couple's must-play and
 * no-play marks counted as they stand. Words stay truthful at zero:
 * no requests yet, or requests nobody has marked.
 */
export function songHandoffLine(wedding: RsvpWedding): string {
  const rows = songRows(wedding)
  if (rows.length === 0) {
    return 'No guest requests yet — they land here as replies come in.'
  }
  const total = `${rows.length} guest ${plural(rows.length, 'request', 'requests')}`
  const must = rows.filter((row) => row.status === 'must').length
  const no = rows.filter((row) => row.status === 'no').length
  if (must > 0 && no > 0) return `${total}, with must-play and no-play marks`
  if (must > 0) return `${total}, with ${must} marked must-play`
  if (no > 0) return `${total}, with ${no} marked no-play`
  return `${total} — mark the must-plays and no-plays on Song requests`
}
