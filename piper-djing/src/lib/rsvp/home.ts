import {
  countsAreFinal,
  daysUntil,
  guestOutcome,
} from './model.ts'
import type { OverviewStats, RsvpWedding } from './model.ts'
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
  for (const party of wedding.parties) {
    for (const guest of party.guests) {
      if (plan.seats[guest.id] && guestOutcome(guest, party) === 'attending') {
        seated += 1
      }
    }
  }
  return { tables: plan.tables.length, seated }
}

/**
 * Attending guests' dietary answers, counted pill by pill — the
 * "Allergies & needs" line under the meal totals. Only guests who are
 * coming count: the caterer never plates for anyone else.
 */
export function dietaryTally(
  wedding: RsvpWedding,
): { label: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const party of wedding.parties) {
    for (const guest of party.guests) {
      if (guestOutcome(guest, party) !== 'attending') continue
      for (const pill of guest.dietary) {
        const label = pill.trim()
        if (!label) continue
        counts.set(label, (counts.get(label) ?? 0) + 1)
      }
    }
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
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
