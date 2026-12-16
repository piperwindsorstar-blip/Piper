import { longDate } from '../crm/dates.ts'
import { dayChapters, momentChipTime } from '../crm/planning.ts'
import type { Planning, TimelineRow } from '../crm/planning.ts'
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
 * A moment's time as the couple reads it on their plan sheet, or
 * '' when they never set one.
 */
function setTime(row: TimelineRow): string {
  if (!row.time.trim()) return ''
  const label = momentChipTime(row)
  return label === 'add time' ? '' : label
}

export type HandshakeFacts = {
  dateLabel: string
  ceremonyTime: string
  ceremonyPlace: string
  receptionTime: string
  receptionPlace: string
  firstDance: string
}

/**
 * The headline facts the handshake asks the couple to confirm —
 * derived from the plan and booking as stored, nothing newly
 * asked. A fact the couple never filled in reads '' and the card
 * simply leaves that line off; a hidden moment ("Not part of our
 * day") never contributes. Ceremony and reception times come from
 * the day's own moments: the processional first for the ceremony,
 * the couple's entrance first for the reception, then the
 * chapter's earliest set time in the order of the day.
 */
export function handshakeFacts(
  planning: Planning,
  eventDate: string,
  venueName: string,
): HandshakeFacts {
  const venue = planning.venueName.trim() || venueName.trim()
  const ceremonyPlace = planning.ceremonyAddress.trim() || venue
  const receptionPlace = planning.receptionSame
    ? ceremonyPlace
    : planning.receptionAddress.trim() || venue
  const chapters = dayChapters(planning.timeline)
  const visible = planning.timeline
    .map((row, index) => ({ row, chapter: chapters[index] ?? '' }))
    .filter(({ row }) => !row.hidden)
  const chapterTime = (
    chapter: string,
    preferred: string[],
  ): string => {
    const rows = visible.filter((item) => item.chapter === chapter)
    for (const key of preferred) {
      const hit = rows.find((item) => item.row.presetKey === key)
      if (hit) {
        const time = setTime(hit.row)
        if (time) return time
      }
    }
    for (const item of rows) {
      const time = setTime(item.row)
      if (time) return time
    }
    return ''
  }
  const dance = visible.find((item) => item.row.presetKey === 'first-dance')
  let firstDance = ''
  if (dance) {
    const title = dance.row.song.trim()
    const artist = dance.row.artist.trim()
    if (title && artist) firstDance = `${title} — ${artist}`
    else firstDance = title || artist
  }
  return {
    dateLabel: longDate(eventDate),
    ceremonyTime: chapterTime('Ceremony', [
      'bride-processional',
      'guest-arrival',
    ]),
    ceremonyPlace,
    receptionTime: chapterTime('Reception', [
      'entrance-couple',
      'entrance-party',
      'dinner-anchor',
    ]),
    receptionPlace,
    firstDance,
  }
}

/** A stored instant as a Toronto calendar date: "Dec 3, 2026". */
export function stampDateLabel(iso: string): string {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(time))
}

/**
 * "Last updated Dec 2, 2026" for the handshake card — the plan's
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
  state: 'open' | 'closed' | 'locked'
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
 * - before the deadline: "RSVP: X of Y parties replied · replies close [date]"
 * - deadline passed, count not yet locked: the same parties line,
 *   ending "replies closed [date]"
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
      state: 'closed',
      text: `RSVP: ${parties} · replies closed ${deadlineLabel}`,
    }
  }
  return {
    ...base,
    state: 'open',
    text: deadlineLabel
      ? `RSVP: ${parties} · replies close ${deadlineLabel}`
      : `RSVP: ${parties}`,
  }
}
