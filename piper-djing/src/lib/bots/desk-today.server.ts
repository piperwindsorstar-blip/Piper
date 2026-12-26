import { externalCouple, externalVenues } from '../crm/external-dates.ts'
import { todayInToronto } from '../crm/date-request.ts'
import { moneySummary } from '../crm/money-summary.ts'
import {
  listBookings,
  listExternalDates,
  listLeads,
  listPayments,
  listPlanProgress,
} from '../crm/store.server.ts'
import { readFinancials } from '../fin/fin.server.ts'
import { mondayOf, shiftHours, weeklyHours } from '../fin/fin.ts'
import { gigDaySnapshot, readHubFeed } from '../hub-feed.server.ts'
import {
  attention,
  comingUp,
  daysUntil,
  feedOnlyGigs,
  joinNames,
  onTheBook,
} from '../desk-console.ts'

function addDays(iso: string, days: number): string {
  const day = new Date(`${iso}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/**
 * Everything the Desk home page (/desk) shows, read-only, for the bot API's
 * `resource=today`. Built from the same functions the page uses, so a reader
 * bot (such as Piper HQ) sees exactly what Piper sees on the Desk.
 */
export async function deskToday() {
  const today = todayInToronto()
  const [bookings, payments, leads, externalDates] = await Promise.all([
    listBookings(),
    listPayments(),
    listLeads(),
    listExternalDates(),
  ])
  const plans = await listPlanProgress().catch(() => [])

  const fin = await readFinancials().catch(() => null)
  const week = fin
    ? weeklyHours(fin.shifts).find((row) => row.monday === mondayOf(today))
    : undefined
  const pynxWeek = {
    total: week?.total ?? 0,
    gigs: week?.gigs ?? 0,
    today: fin
      ? fin.shifts
          .filter((shift) => shift.date === today && shift.kind === 'hourly')
          .map((shift) => ({ start: shift.start, end: shift.end, hours: shiftHours(shift) }))
      : [],
  }
  const gigFeed = await readHubFeed('gigday').catch(() => null)
  const gigDay = gigFeed ? gigDaySnapshot(gigFeed.value) : null

  const needsYou = attention(bookings, leads, today, plans)
  const money = moneySummary(bookings, payments)

  const nextBooking = onTheBook(bookings)
    .filter((booking) => booking.eventDate >= today)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    .map((row) => bookings.find((booking) => booking.id === row.id))
    .find(Boolean)
  const plan = nextBooking ? plans.find((row) => row.bookingId === nextBooking.id) : undefined
  const next = nextBooking
    ? {
        id: nextBooking.id,
        names: joinNames(nextBooking.partnerOne, nextBooking.partnerTwo),
        nonWedding: nextBooking.nonWedding,
        eventDate: nextBooking.eventDate,
        days: daysUntil(today, nextBooking.eventDate),
        venueName: nextBooking.venueName,
        packageName: nextBooking.packageName,
        status: nextBooking.status,
        totalCents: nextBooking.invoice?.totalCents ?? nextBooking.totalCents,
        receivedCents: Math.max(0, nextBooking.invoice?.receivedCents ?? 0),
        balanceCents: nextBooking.invoice?.balanceCents ?? 0,
        travelKm: nextBooking.travel?.km ?? null,
        travelFeeCents: nextBooking.travel?.feeCents ?? null,
        plan: plan
          ? { percent: plan.percent, answered: plan.answered, total: plan.total }
          : null,
      }
    : null

  const checklist = comingUp(
    bookings.map((booking) => ({
      ...booking,
      venueStreet: booking.venueStreet,
      travelKm: booking.travel.km,
    })),
    plans,
    today,
  )
  const extras = externalDates
    .filter((row) => !row.released && row.eventDate >= today && row.eventDate <= addDays(today, 30))
    .map((row) => ({
      id: row.id,
      date: row.eventDate,
      couple: (externalCouple(row) || row.company).replace(' and ', ' & '),
      venue: row.venueName || (externalVenues(row)[0] ?? '').split(',')[0] || '',
      company: row.company,
    }))
  const feed = feedOnlyGigs(
    (gigDay?.gigs ?? [])
      .filter((gig) => gig.date >= today && gig.date <= addDays(today, 30))
      .map((gig) => ({ date: gig.date, title: gig.title, venue: gig.venue, lane: gig.lane })),
    [
      ...checklist.map((row) => ({ date: row.eventDate, name: row.couple, venue: '' })),
      ...extras.map((extra) => ({ date: extra.date, name: extra.couple, venue: extra.venue })),
    ],
  )

  const nextGig =
    (gigDay?.gigs ?? [])
      .filter((row) => row.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null

  return {
    today,
    needsYou,
    money: { totals: money.totals, whoOwes: money.whoOwes },
    next,
    comingUp: { checklist, extras, feed },
    pynxWeek,
    nextGig,
  }
}
