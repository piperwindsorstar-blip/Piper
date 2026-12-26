import { longDate } from './crm/dates.ts'

/** Fields the mixer reads. Pricing stays in the existing quote function. */
export type ConsoleBooking = {
  /** A non-wedding event: one client, no wedding wording. */
  nonWedding?: boolean
  id: number
  partnerOne: string
  partnerTwo: string
  eventDate: string
  sample: boolean
  status: string
  totalCents: number
  holdLastDay: string | null
  /** The couple's email. Left out, the no-email check skips the booking. */
  email?: string
  packageName?: string
  invoice: {
    status: string
    receivedCents: number
    balanceCents: number
    depositCents?: number
  } | null
}

export type ConsoleLead = {
  id: number
  partnerOne: string
  partnerTwo: string
  email: string
  eventDate: string | null
  packageName?: string
  /** Answered inquiries stop counting as waiting. */
  responded?: boolean
}

export type ConsoleReview = { show: boolean }

export type Led = 'green' | 'amber' | 'pink' | 'off'

export type Meter = { fill: number; led: Led; badge: number }

export type Attention = {
  id: string
  title: string
  detail: string
  to: '/desk/bookings' | '/desk/leads' | '/desk/money'
  /** Opens that couple's page on Bookings, or their payment on Money. */
  couple?: number
  /** Opens that inquiry on Leads. */
  lead?: number
  /** The button label beside the item. */
  action: string
  kind: 'invoice' | 'deposit' | 'lead' | 'balance' | 'plan' | 'email'
}

/** How far a couple is with their plan, from the portal. */
export type ConsolePlan = {
  bookingId: number
  percent: number
  answered: number
  total: number
  /** When the DJ arrives, from the plan. Left out, the check is skipped. */
  arrivalTime?: string
  /** The plan is locked (sent in, or past its finish date). */
  locked?: boolean
}

/** Weddings this close get the Coming up checklist. */
export const CHECKLIST_DAYS = 30

export type CheckItem = { id: string; label: string; done: boolean }

export type WeddingChecklist = {
  id: number
  couple: string
  eventDate: string
  days: number
  items: CheckItem[]
  open: number
}

/**
 * What is still missing for each wedding in the next 30 days: the plan, a way
 * to reach the couple, the money, when Piper arrives and where he is going.
 */
export function comingUp(
  bookings: (ConsoleBooking & { venueStreet?: string; travelKm?: number | null })[],
  plans: ConsolePlan[],
  today: string,
): WeddingChecklist[] {
  return bookings
    .filter(
      (booking) =>
        !booking.sample &&
        booking.status === 'booked' &&
        booking.eventDate >= today &&
        daysUntil(today, booking.eventDate) <= CHECKLIST_DAYS,
    )
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    .map((booking) => {
      const plan = plans.find((row) => row.bookingId === booking.id)
      const balance = booking.invoice?.balanceCents ?? booking.totalCents
      const items: CheckItem[] = []
      if (plan) {
        items.push({
          id: 'plan',
          label: plan.percent >= 100 ? 'Plan finished' : `Plan ${plan.percent}% done`,
          done: plan.percent >= 100,
        })
      }
      if (booking.email !== undefined) {
        items.push({ id: 'email', label: booking.email.trim() ? 'Email on file' : 'No email on file', done: Boolean(booking.email.trim()) })
      }
      items.push({
        id: 'paid',
        label: balance > 0 ? `${dollarText(balance)} still owing` : 'Paid in full',
        done: balance <= 0,
      })
      if (plan && plan.arrivalTime !== undefined) {
        const arrival = plan.arrivalTime.trim()
        items.push({ id: 'arrival', label: arrival ? `Arriving ${arrival}` : 'No ceremony time yet', done: Boolean(arrival) })
      }
      if (booking.venueStreet !== undefined) {
        const street = booking.venueStreet.trim()
        items.push({
          id: 'venue',
          label: !street
            ? 'No venue address'
            : booking.travelKm == null
              ? 'Distance not worked out'
              : `Venue ${booking.travelKm.toFixed(1)} km away`,
          done: Boolean(street) && booking.travelKm != null,
        })
      }
      return {
        id: booking.id,
        couple: joinNames(booking.partnerOne, booking.partnerTwo),
        eventDate: booking.eventDate,
        days: daysUntil(today, booking.eventDate),
        items,
        open: items.filter((item) => !item.done).length,
      }
    })
}

/** One gig mirrored from the Gig Day hub feed: a summary, never a booking. */
export type FeedGig = { date: string; title: string; venue: string; lane: string }

/** Words that appear in almost every gig listing; they prove nothing. */
const GIG_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'wedding',
  'event',
  'events',
  'party',
  'gala',
  'social',
  'christmas',
  'xmas',
  'holiday',
  'reception',
  'dance',
])

function gigText(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function gigWords(text: string): Set<string> {
  return new Set(
    gigText(text)
      .split(' ')
      .filter((word) => word.length >= 4 && !GIG_STOP_WORDS.has(word)),
  )
}

/**
 * Whether two listings are the same gig: the names match outright, the
 * venues match outright, or the names share distinctive words — a couple
 * listed in either order, or an event the feed carries under a longer
 * title than the Desk's. Callers compare listings on the same date only.
 */
export function sameGig(
  a: { name: string; venue: string },
  b: { name: string; venue: string },
): boolean {
  const aName = gigText(a.name)
  const bName = gigText(b.name)
  if (aName && bName && (aName === bName || aName.includes(bName) || bName.includes(aName)))
    return true
  const aVenue = gigText(a.venue)
  const bVenue = gigText(b.venue)
  if (aVenue && bVenue && (aVenue === bVenue || aVenue.includes(bVenue) || bVenue.includes(aVenue)))
    return true
  const bWords = gigWords(b.name)
  const shared = [...gigWords(a.name)].filter((word) => bWords.has(word))
  return shared.length >= 2 || shared.some((word) => word.length >= 6)
}

/**
 * The feed gigs the Desk does not already list. A feed gig drops out when
 * a Desk listing on the same date is clearly the same gig, and the feed
 * is deduped against itself the same way, so every gig shows once.
 */
export function feedOnlyGigs(
  feed: FeedGig[],
  listed: { date: string; name: string; venue: string }[],
): FeedGig[] {
  const seen = [...listed]
  const kept: FeedGig[] = []
  for (const gig of feed) {
    const self = { date: gig.date, name: gig.title, venue: gig.venue }
    if (seen.some((row) => row.date === gig.date && sameGig(row, self))) continue
    kept.push(gig)
    seen.push(self)
  }
  return kept
}

/** A balance this close to the wedding goes on Needs you. */
export const BALANCE_DUE_DAYS = 30
/** A plan under PLAN_BEHIND_PERCENT this close to the wedding goes on Needs you. */
export const PLAN_DUE_DAYS = 45
export const PLAN_BEHIND_PERCENT = 50

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function daysUntil(today: string, day: string): number {
  const start = Date.parse(`${today}T12:00:00Z`)
  const end = Date.parse(`${day}T12:00:00Z`)
  return Math.round((end - start) / 86_400_000)
}

export function onTheBook(bookings: ConsoleBooking[]): ConsoleBooking[] {
  return bookings.filter(
    (booking) =>
      !booking.sample &&
      (booking.status === 'hold' || booking.status === 'booked'),
  )
}

function counted(bookings: ConsoleBooking[]): ConsoleBooking[] {
  return bookings.filter(
    (booking) =>
      !booking.sample &&
      booking.status !== 'cancelled' &&
      booking.status !== 'released',
  )
}

export function meterSegments(fill: number): boolean[] {
  const lit = Math.round(Math.min(1, Math.max(0, fill)) * 8)
  return Array.from({ length: 8 }, (_, index) => index < lit)
}

export function channelMeter(
  channel: string,
  input: {
    bookings: ConsoleBooking[]
    leads: ConsoleLead[]
    questions: number
    media: number
    reviews: ConsoleReview[]
    bots: number
    totalCents: number
  },
  today: string,
): Meter {
  const none = { fill: 0, led: 'green' as const, badge: 0 }
  if (channel === 'Overview') {
    return {
      fill: onTheBook(input.bookings).length / 8,
      led: 'green',
      badge: 0,
    }
  }
  if (channel === 'Leads') {
    const waiting = input.leads.filter((lead) => !lead.responded).length
    return {
      fill: waiting / 5,
      led: waiting > 0 ? 'pink' : 'green',
      badge: waiting,
    }
  }
  if (channel === 'Bookings') {
    const active = input.bookings.filter(
      (booking) => !booking.sample && booking.status !== 'cancelled',
    )
    const soon = input.bookings.some(
      (booking) =>
        !booking.sample &&
        booking.status === 'hold' &&
        booking.holdLastDay != null &&
        daysUntil(today, booking.holdLastDay) <= 14,
    )
    return { fill: active.length / 8, led: soon ? 'amber' : 'green', badge: 0 }
  }
  if (channel === 'Invoices') {
    const live = input.bookings.filter(
      (booking) => booking.invoice && booking.invoice.status !== 'void',
    )
    const sent = live.filter((booking) => booking.invoice?.status === 'sent')
    const drafts = input.bookings.filter(
      (booking) => !booking.sample && booking.invoice?.status === 'draft',
    )
    return {
      fill: live.length === 0 ? 0 : sent.length / live.length,
      led: drafts.length > 0 ? 'amber' : 'green',
      badge: drafts.length,
    }
  }
  if (channel === 'Payments') {
    const rows = counted(input.bookings)
    const received = rows.reduce(
      (sum, booking) => sum + (booking.invoice?.receivedCents ?? 0),
      0,
    )
    const owing = rows.some(
      (booking) => (booking.invoice?.balanceCents ?? booking.totalCents) > 0,
    )
    return {
      fill: input.totalCents > 0 ? received / input.totalCents : 0,
      led: owing ? 'amber' : 'green',
      badge: 0,
    }
  }
  if (channel === 'Questions') return { ...none, fill: input.questions / 8 }
  if (channel === 'Reviews') {
    const shown = input.reviews.filter((review) => review.show).length
    const hidden = input.reviews.filter((review) => !review.show).length
    return {
      fill: shown / 5,
      led: hidden > 0 ? 'amber' : 'green',
      badge: hidden,
    }
  }
  if (channel === 'Media')
    return { fill: input.media / 5, led: 'green', badge: 0 }
  if (channel === 'Bots')
    return { fill: input.bots / 6, led: 'green', badge: 0 }
  if (channel === 'Packages' || channel === 'Terms' || channel === 'Settings') {
    return { fill: 1, led: 'green', badge: 0 }
  }
  return none
}

/** "Sam & Jordan", or just "Dana Quinn" for a one-contact event. */
export function joinNames(one: string, two: string, between = '&'): string {
  return [one, two].map((name) => (name ?? '').trim()).filter(Boolean).join(` ${between} `)
}

export function attention(
  bookings: ConsoleBooking[],
  leads: ConsoleLead[],
  today: string,
  plans: ConsolePlan[] = [],
): Attention[] {
  const items: Attention[] = []
  const names = (booking: ConsoleBooking) => joinNames(booking.partnerOne, booking.partnerTwo, 'and')
  // What wedding an alert is about: "Sat, June 13, 2027 · Full wedding day".
  const about = (date: string | null | undefined, packageName?: string) =>
    [date ? longDate(date) : 'No date yet', packageName?.trim()].filter(Boolean).join(' · ')
  const upcoming = onTheBook(bookings)
    .filter((booking) => booking.eventDate >= today)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
  for (const booking of bookings) {
    if (
      booking.sample ||
      booking.status !== 'open' ||
      booking.invoice?.status !== 'draft'
    ) {
      continue
    }
    items.push({
      id: `draft-${booking.id}`,
      title: `Send the ${dollarText(booking.totalCents)} invoice to ${names(booking)}`,
      detail: `${about(booking.eventDate, booking.packageName)}. The date stays open until the invoice is sent.`,
      to: '/desk/bookings',
      couple: booking.id,
      action: 'Open booking',
      kind: 'invoice',
    })
  }
  for (const booking of bookings) {
    if (booking.sample || booking.status !== 'hold' || !booking.holdLastDay)
      continue
    // A booking that asks for no deposit has no deposit due.
    if (booking.invoice?.depositCents === 0) continue
    const left = daysUntil(today, booking.holdLastDay)
    const deposit = Math.max(
      0,
      (booking.invoice?.depositCents ?? 0) - (booking.invoice?.receivedCents ?? 0),
    )
    items.push({
      id: `hold-${booking.id}`,
      title: deposit > 0
        ? `${names(booking)}: ${dollarText(deposit)} deposit due by ${longDate(booking.holdLastDay)}`
        : `${names(booking)}: deposit due by ${longDate(booking.holdLastDay)}`,
      detail: `${about(booking.eventDate, booking.packageName)}. ${left === 0 ? 'The hold ends today.' : left === 1 ? 'The hold ends tomorrow.' : `${left} days left on the hold.`}`,
      to: '/desk/money',
      couple: booking.id,
      action: 'Record deposit',
      kind: 'deposit',
    })
  }
  for (const lead of leads) {
    if (lead.responded) continue
    items.push({
      id: `lead-${lead.id}`,
      title: `Answer ${[lead.partnerOne, lead.partnerTwo].map((name) => name.trim()).filter(Boolean).join(' and ')}`,
      detail: `Asking about ${about(lead.eventDate, lead.packageName)} · ${lead.email}`,
      to: '/desk/leads',
      lead: lead.id,
      action: 'Open inquiry',
      kind: 'lead',
    })
  }
  for (const booking of upcoming) {
    const days = daysUntil(today, booking.eventDate)
    const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
    const plan = plans.find((row) => row.bookingId === booking.id)
    if (plan && plan.total > 0 && days <= PLAN_DUE_DAYS && plan.percent < PLAN_BEHIND_PERCENT) {
      items.push({
        id: `plan-${booking.id}`,
        title: `${names(booking)} have planned ${plan.percent}%`,
        detail: `${plan.answered} of ${plan.total} answers in, and the wedding is ${when} (${longDate(booking.eventDate)}).`,
        to: '/desk/bookings',
        couple: booking.id,
        action: 'Open their plan',
        kind: 'plan',
      })
    }
    const balance = booking.invoice?.balanceCents ?? 0
    if (booking.status === 'booked' && balance > 0 && days <= BALANCE_DUE_DAYS) {
      items.push({
        id: `balance-${booking.id}`,
        title: `${names(booking)} ${booking.partnerTwo?.trim() ? 'still owe' : 'still owes'} ${dollarText(balance)}`,
        detail: `Balance due before their ${booking.nonWedding ? 'event' : 'wedding'} on ${longDate(booking.eventDate)}, ${when}.`,
        to: '/desk/money',
        couple: booking.id,
        action: 'Record payment',
        kind: 'balance',
      })
    }
  }
  const noEmail = onTheBook(bookings)
    .filter((booking) => booking.email !== undefined && booking.email.trim() === '')
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
  for (const booking of noEmail) {
    items.push({
      id: `no-email-${booking.id}`,
      title: `${names(booking)} have no email address`,
      detail: `${about(booking.eventDate, booking.packageName)}. Invoices and portal links can only be emailed once you add one.`,
      to: '/desk/bookings',
      couple: booking.id,
      action: 'Add their email',
      kind: 'email',
    })
  }
  return items
}

function dollarText(cents: number): string {
  const whole = cents % 100 === 0
  return `$${(cents / 100).toLocaleString('en-CA', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function upcomingMonths(today: string) {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  return Array.from({ length: 24 }, (_, index) => {
    const cursor = month - 1 + index
    const y = year + Math.floor(cursor / 12)
    const m = ((cursor % 12) + 12) % 12
    return {
      key: `${y}-${String(m + 1).padStart(2, '0')}`,
      name: MONTHS[m] ?? '',
      short: (MONTHS[m] ?? '').slice(0, 3),
      year: y,
    }
  })
}

export function monthActivity(
  key: string,
  bookings: ConsoleBooking[],
  leads: ConsoleLead[],
  external: { eventDate: string; released: boolean }[] = [],
) {
  const onDate = (date: string | null | undefined) =>
    Boolean(date && date.startsWith(key))
  return {
    booked:
      bookings.filter(
        (booking) =>
          !booking.sample &&
          booking.status === 'booked' &&
          onDate(booking.eventDate),
      ).length +
      external.filter((row) => !row.released && onDate(row.eventDate)).length,
    held: bookings.filter(
      (booking) =>
        !booking.sample &&
        booking.status === 'hold' &&
        onDate(booking.eventDate),
    ).length,
    lead: leads.filter((lead) => onDate(lead.eventDate)).length,
  }
}

export function bookChartLabel(
  bookings: ConsoleBooking[],
  leads: ConsoleLead[],
  external: { released: boolean }[] = [],
): string {
  const real = bookings.filter((booking) => !booking.sample)
  const booked =
    real.filter((booking) => booking.status === 'booked').length +
    external.filter((row) => !row.released).length
  const held = real.filter((booking) => booking.status === 'hold').length
  return `Weddings per month for the next 24 months. ${booked} booked, ${held} held, ${leads.length} leads. Test samples are excluded.`
}
