import type { Planning } from '../crm/planning.ts'
import { overviewStats, shortMonthDay } from '../rsvp/model.ts'
import type { RsvpWedding } from '../rsvp/model.ts'
import { daysToWedding } from './progress.ts'

/**
 * The portal home screen's phases. The home leads with different
 * things as the wedding approaches — the planning overview while
 * there is time, the final handshake inside the last two weeks,
 * the wedding-week essentials inside the last seven days — and
 * anything new REPLACES the lead for its phase instead of stacking
 * on top of it. Pure: a function of the two dates alone, with every
 * boundary counted in whole days (the caller passes Toronto's
 * today, the same clock the rest of the portal runs on).
 *
 * - more than 14 days out: 'planning' — today's overview, unchanged
 * - 14 down to 8 days out: 'final-weeks' — the handshake leads
 * - 7 days out through the day itself: 'wedding-week'
 * - the day after onward: 'after' — today's overview, unchanged
 *
 * An unreadable date reads as 'planning': the unmodified home is
 * always the safe answer.
 */
export type PortalPhase = 'planning' | 'final-weeks' | 'wedding-week' | 'after'

export function portalPhase(today: string, eventDate: string): PortalPhase {
  const days = daysToWedding(today, eventDate)
  if (days === null) return 'planning'
  if (days < 0) return 'after'
  if (days <= 7) return 'wedding-week'
  if (days <= 14) return 'final-weeks'
  return 'planning'
}

/**
 * The handshake card's facts live with the planning record (see
 * handshakeFacts in crm/planning.ts), beside the merge that
 * lapses a confirmation when one of them changes; re-exported
 * here for the card and the wedding-week home.
 */
export { handshakeFacts } from '../crm/planning.ts'
export type { HandshakeFacts } from '../crm/planning.ts'

/**
 * A stored instant as a Toronto calendar date: "3 December 2026".
 * The handshake family's one date style — the long form the
 * card's own date fact uses (longDate in crm/dates.ts, en-GB
 * day-first) — so the confirmation and freshness lines on the
 * card, and Martin's lines in the Desk, read the same way the
 * day itself is named. Display only: no comparison ever reads
 * this string (the snapshot facts carry their own derivation
 * in crm/planning.ts).
 */
export function stampDateLabel(iso: string): string {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return ''
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Toronto',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(time))
}

/**
 * "Last updated 2 December 2026" for the handshake card — the plan's
 * real last content change. The store stamps planUpdatedAt on
 * every content-changing save; plans saved before the stamp
 * existed fall back to the newest answer timestamp the couple left
 * (answerMeta), and a plan with neither shows no line at all
 * rather than a guessed date.
 */
export function planUpdatedLabel(planning: Planning): string {
  let stamp = planning.planUpdatedAt
  if (!stamp) {
    for (const entry of Object.values(planning.answerMeta)) {
      if (entry.at > stamp) stamp = entry.at
    }
  }
  const label = stampDateLabel(stamp)
  return label ? `Last updated ${label}` : ''
}

export type PortalRsvpLine = {
  /** The RSVP wedding's slug; the line links to their RSVP Manage. */
  slug: string
  state: 'open' | 'passed' | 'locked'
  repliedParties: number
  totalParties: number
  attendingGuests: number
  /** The reply deadline as the couple reads it: "June 12". */
  deadlineLabel: string
  text: string
}

/**
 * The one-line RSVP status for the portal home, shaped from the
 * RSVP record's own counts — parties are parties (replies come in
 * per party) and the final count is guests (the attending
 * headcount), each labelled as what it is:
 *
 * - before the deadline: "RSVP: X of Y parties replied · replies due [date]"
 * - deadline passed, count not yet locked: the same parties line,
 *   ending "deadline [date] passed — late replies still come in"
 *   (replies are never refused for being late, so the line never
 *   says they close)
 * - count locked by the couple: "Final count: N guests"
 *
 * A wedding with no parties yet gets no line at all — there is
 * nothing to report, and an empty line would read as a gap.
 */
export function rsvpLineFor(
  wedding: RsvpWedding,
  today: string,
): PortalRsvpLine | null {
  const stats = overviewStats(wedding, Date.now())
  if (stats.parties === 0) return null
  const repliedParties = stats.parties - stats.waitingParties
  const deadlineLabel = shortMonthDay(wedding.deadline)
  const base = {
    slug: wedding.slug,
    repliedParties,
    totalParties: stats.parties,
    attendingGuests: stats.attending,
    deadlineLabel,
  }
  if (wedding.countsLockedAt !== '') {
    return {
      ...base,
      state: 'locked',
      text: `Final count: ${stats.attending} ${stats.attending === 1 ? 'guest' : 'guests'}`,
    }
  }
  const parties = `${repliedParties} of ${stats.parties} ${stats.parties === 1 ? 'party' : 'parties'} replied`
  if (today > wedding.deadline && /^\d{4}-\d{2}-\d{2}$/.test(wedding.deadline)) {
    return {
      ...base,
      state: 'passed',
      text: `RSVP: ${parties} · deadline ${deadlineLabel} passed — late replies still come in`,
    }
  }
  return {
    ...base,
    state: 'open',
    text: deadlineLabel
      ? `RSVP: ${parties} · replies due ${deadlineLabel}`
      : `RSVP: ${parties}`,
  }
}
