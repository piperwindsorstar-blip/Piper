import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ArrowRight, Calendar, Check, LayoutGrid, Lock, Mail, Plus, Wallet } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Bar, CoupleName, deskCard, deskGhost, deskH2, deskKicker } from '../../components/desk-ui.tsx'
import { externalCouple, externalVenues } from '../../lib/crm/external-dates.ts'
import { cad } from '../../lib/crm/money.ts'
import { todayInToronto } from '../../lib/crm/date-request.ts'
import { moneySummary } from '../../lib/crm/money-summary.ts'
import { hoursText } from '../../lib/fin/fin.ts'
import { joinNames, attention, comingUp, daysUntil, feedOnlyGigs, onTheBook } from '../../lib/desk-console.ts'
import type { Attention, FeedGig, WeddingChecklist } from '../../lib/desk-console.ts'
import type { getDesk } from '../../lib/crm/desk.functions.ts'
import { deskHead } from '../../lib/desk-head.ts'
import { MAIN, STUDIO_GROUPS, STUDIO_PATH } from '../../lib/desk-nav.ts'
import type { MainPath } from '../../lib/desk-nav.ts'

export const Route = createFileRoute('/desk/')({
  head: () => deskHead('Today · DJ Piper P'),
  component: OverviewPage,
})

const deskRoute = getRouteApi('/desk')

type DeskData = Awaited<ReturnType<typeof getDesk>>
type Booking = DeskData['bookings'][number]

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(new Date()),
  )
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function dayLine(iso: string): string {
  const day = new Date(`${iso}T12:00:00Z`)
  const weekday = day.toLocaleDateString('en-CA', { weekday: 'long', timeZone: 'UTC' })
  const date = day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
  return `${weekday} · ${date}`
}

function shortDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

function inDays(days: number): string {
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  return `in ${days} days`
}

function dollars(cents: number): string {
  return cad(cents).replace(/\.00$/, '')
}

function addDays(iso: string, days: number): string {
  const day = new Date(`${iso}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

function OverviewPage() {
  const desk = deskRoute.useLoaderData()
  const today = todayInToronto()
  const plans = desk.plans ?? []
  const todo = attention(desk.bookings, desk.leads, today, plans)
  const money = moneySummary(desk.bookings, desk.payments)
  const next = onTheBook(desk.bookings)
    .filter((booking) => booking.eventDate >= today)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    .map((row) => desk.bookings.find((booking) => booking.id === row.id))
    .find(Boolean)
  const days = next ? daysUntil(today, next.eventDate) : 0
  const count = todo.length
  const subline = next
    ? `${next.partnerTwo.trim() ? `${joinNames(next.partnerOne, next.partnerTwo)} ${days === 0 ? 'are getting married today' : `are ${days === 1 ? 'one day' : `${days} days`} out`}` : `${next.partnerOne}'s event is ${days === 0 ? 'today' : `${days === 1 ? 'one day' : `${days} days`} out`}`}.${
        count === 0
          ? ' Nothing needs you right now.'
          : ` ${NUMBER_WORDS[count] ?? count} ${count === 1 ? 'thing needs' : 'things need'} you before then.`
      }`
    : count === 0
      ? 'A quiet day. Nothing needs you right now.'
      : `${NUMBER_WORDS[count] ?? count} ${count === 1 ? 'thing needs' : 'things need'} you.`

  const checklist = comingUp(
    desk.bookings.map((booking) => ({
      ...booking,
      venueStreet: booking.venueStreet,
      travelKm: booking.travel.km,
    })),
    plans,
    today,
  )
  const extras: ComingExtra[] = desk.externalDates
    .filter((row) => !row.released && row.eventDate >= today && row.eventDate <= addDays(today, 30))
    .map((row) => ({
      id: row.id,
      date: row.eventDate,
      couple: (externalCouple(row) || row.company).replace(' and ', ' & '),
      venue: row.venueName || (externalVenues(row)[0] ?? '').split(',')[0] || '',
      company: row.company,
    }))
  // Every gig once: the Gig Day feed carries calendar-only gigs the Desk
  // has no booking for; feedOnlyGigs drops the ones the Desk already lists.
  const feed = feedOnlyGigs(
    (desk.gigDay?.gigs ?? [])
      .filter((gig) => gig.date >= today && gig.date <= addDays(today, 30))
      .map((gig) => ({ date: gig.date, title: gig.title, venue: gig.venue, lane: gig.lane })),
    [
      ...checklist.map((row) => ({ date: row.eventDate, name: row.couple, venue: '' })),
      ...extras.map((extra) => ({ date: extra.date, name: extra.couple, venue: extra.venue })),
    ],
  )

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="grid min-w-0 gap-1.5">
          <p className={deskKicker}>{dayLine(today)}</p>
          <h1 className="font-display text-[40px] leading-[1.02] font-extrabold tracking-[-0.02em] md:text-[52px]">
            {`${greeting() ?? ''}, `}
            <em className="font-serif font-normal tracking-normal text-[#ff007f] italic">Piper.</em>
          </h1>
          <p className="max-w-2xl text-base text-plum-soft md:text-lg">{subline}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/desk/money" className={deskGhost}>
            Record a payment
          </Link>
          <Link
            to="/desk/bookings"
            search={{ add: true }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-pink-deep px-5 text-sm font-semibold !text-white hover:bg-[#a30054]"
          >
            <Plus className="h-4.5 w-4.5" aria-hidden="true" />
            New booking
          </Link>
        </div>
      </header>

      {/* What needs Piper comes first; the next wedding follows. */}
      <NeedsYou items={todo} />
      <MoneyLine summary={money} />

      {next ? <NextWedding booking={next} days={days} plans={plans} /> : <QuietHero />}

      <ComingUp rows={checklist} extras={extras} feed={feed} today={today} />

      <MirrorTiles desk={desk} today={today} next={next} />

      <Branches />
    </div>
  )
}

function NextWedding({
  booking,
  days,
  plans,
}: {
  booking: Booking
  days: number
  plans: { bookingId: number; percent: number; answered: number; total: number }[]
}) {
  const [copied, setCopied] = useState(false)
  const day = new Date(`${booking.eventDate}T12:00:00Z`)
  const dow = day.toLocaleDateString('en-CA', { weekday: 'short', timeZone: 'UTC' }).toUpperCase()
  const month = day.toLocaleDateString('en-CA', { month: 'short', timeZone: 'UTC' }).toUpperCase()
  const total = booking.invoice?.totalCents ?? booking.totalCents
  const paid = Math.max(0, booking.invoice?.receivedCents ?? 0)
  const plan = plans.find((row) => row.bookingId === booking.id)
  const travel = booking.travel
  const travelValue =
    travel.km == null || travel.feeCents == null
      ? travel.source === 'failed'
        ? 'Not found'
        : 'Pending'
      : travel.feeCents === 0
        ? 'Included'
        : dollars(travel.feeCents)
  const travelNote =
    travel.km != null
      ? `${travel.km.toFixed(1)} km${travel.hotel ? ' · hotel' : ''}`
      : travel.error
        ? 'Distance not found yet'
        : 'Not worked out yet'

  return (
    <section
      aria-labelledby="next-up"
      className="grid min-w-0 overflow-hidden rounded-[20px] bg-plum text-[#fff] shadow-[0_18px_40px_-24px_rgba(28,21,51,0.6)] sm:grid-cols-[9.5rem_minmax(0,1fr)]"
    >
      <div className="flex items-center justify-between gap-3 bg-[#ff007f] px-5 py-3 text-plum sm:flex-col sm:justify-center sm:gap-0.5 sm:py-7 sm:text-center">
        <span className="text-[13px] font-bold tracking-[0.16em]">{dow}</span>
        <span className="font-display text-3xl leading-[0.9] font-extrabold tracking-[-0.04em] sm:text-[76px]">
          {day.getUTCDate()}
        </span>
        <span className="text-[13px] font-bold tracking-[0.16em]">
          {`${month ?? ''} ${day.getUTCFullYear() ?? ''}`}
        </span>
      </div>
      <div className="grid min-w-0 gap-5 border-[#4b3f72] p-5 sm:border-l-2 sm:border-dashed sm:p-7">
        <div className="grid gap-1">
          <p className="text-xs font-bold tracking-[0.16em] text-[#ff8cc6] uppercase">{`Next up · ${inDays(days) ?? ''}`}
          </p>
          <h2 id="next-up" className="font-display text-[34px] leading-[1.02] font-extrabold tracking-[-0.02em] md:text-[40px]">
            <CoupleName one={booking.partnerOne} two={booking.partnerTwo} amp="text-[#ff8cc6]" />
          </h2>
          <p className="text-[#d9d0ea]">
            {[booking.venueName, booking.packageName].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Tile label="Paid">
            <span className="font-display text-[22px] leading-none font-extrabold">
              {`${dollars(paid) ?? ''} `}
              <span className="font-sans text-sm font-medium text-[#cfc6e6]">{`of ${dollars(total) ?? ''}`}</span>
            </span>
            <Bar value={total > 0 ? (paid / total) * 100 : 0} label={`${cad(paid)} of ${cad(total)} paid`} color="bg-[#7ee2b0]" track="bg-[#3a2f5c]" height="h-1.5" />
          </Tile>
          <Tile label="Their plan">
            {plan ? (
              <>
                <span className="font-display text-[22px] leading-none font-extrabold">
                  {`${plan.percent ?? ''}% `}
                  <span className="font-sans text-sm font-medium text-[#cfc6e6]">
                    {`${plan.answered ?? ''} of ${plan.total ?? ''}`}
                  </span>
                </span>
                <Bar value={plan.percent} label={`${plan.percent}% planned`} color="bg-[#ff007f]" track="bg-[#3a2f5c]" height="h-1.5" />
              </>
            ) : (
              <span className="text-sm text-[#cfc6e6]">No plan yet</span>
            )}
          </Tile>
          <Tile label="Travel" className="hidden md:grid">
            <span className="font-display text-[22px] leading-none font-extrabold">{travelValue}</span>
            <span className="text-[13px] text-[#cfc6e6]">{travelNote}</span>
          </Tile>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/desk/bookings"
            search={{ couple: booking.id }}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#ff007f] px-5 font-bold text-plum hover:bg-[#ff3d9a]"
          >
            Open their booking
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-lg border border-[#5a4c86] px-4 font-semibold text-[#fff] hover:bg-white/8"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(`${window.location.origin}/c/${booking.slug}`)
                .then(() => {
                  setCopied(true)
                  window.setTimeout(() => setCopied(false), 2000)
                })
            }}
          >
            {copied ? 'Portal link copied' : 'Copy portal link'}
          </button>
        </div>
      </div>
    </section>
  )
}

function Tile({
  label,
  children,
  className = 'grid',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`${className} min-w-0 content-start gap-2 rounded-xl bg-[#261d45] p-3.5`}>
      <span className="text-xs font-bold tracking-[0.12em] text-[#b9aedb] uppercase">{label}</span>
      {children}
    </div>
  )
}

function QuietHero() {
  return (
    <section
      aria-labelledby="quiet-up"
      className="grid content-center gap-3.5 rounded-[20px] bg-plum p-7 text-[#fff] shadow-[0_18px_40px_-24px_rgba(28,21,51,0.6)] sm:p-9"
    >
      <p className="text-xs font-bold tracking-[0.16em] text-[#ff8cc6] uppercase">
        Nothing on the book yet
      </p>
      <h2 id="quiet-up" className="font-display text-4xl leading-[1.05] font-extrabold tracking-[-0.02em]">
        {"Your next wedding shows up "}
        <em className="font-serif font-normal tracking-normal text-[#ff8cc6] italic">right here.</em>
      </h2>
      <p className="max-w-lg text-[#d9d0ea]">
        When a couple books, this card counts down to their day with what they have paid and how
        much of their plan is done.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Link
          to="/desk/bookings"
          search={{ add: true }}
          className="inline-flex min-h-11 items-center rounded-lg bg-[#ff007f] px-5 font-bold text-plum"
        >
          New booking
        </Link>
      </div>
    </section>
  )
}

type ComingExtra = { id: number; date: string; couple: string; venue: string; company: string }

function ComingUp({
  rows,
  extras,
  feed,
  today,
}: {
  rows: WeddingChecklist[]
  extras: ComingExtra[]
  feed: FeedGig[]
  today: string
}) {
  const items: {
    date: string
    key: string
    row?: WeddingChecklist
    extra?: ComingExtra
    feed?: FeedGig
  }[] = [
    ...rows.map((row) => ({ date: row.eventDate, key: `c-${row.id}`, row })),
    ...extras.map((extra) => ({ date: extra.date, key: `x-${extra.id}`, extra })),
    ...feed.map((gig, index) => ({ date: gig.date, key: `f-${index}-${gig.date}`, feed: gig })),
  ].sort((a, b) => a.date.localeCompare(b.date))
  if (items.length === 0) return null
  return (
    <section aria-labelledby="coming-up" className={`${deskCard} grid content-start gap-3.5`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="coming-up" className={deskH2}>
          Coming up
        </h2>
        <span className="text-sm text-plum-muted">Next 30 days · every gig once</span>
      </div>
      <ul className="grid gap-2.5">
        {items.map((item) =>
          item.row ? (
            <li key={item.key} className="grid gap-3 rounded-2xl border border-[#efe9f8] bg-[#faf8fe] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="grid min-w-0">
                  <span className="font-semibold">{item.row.couple}</span>
                  <span className="text-sm text-plum-muted">
                    {`${shortDate(item.row.eventDate) ?? ''} · ${inDays(item.row.days) ?? ''} · `}
                    {item.row.open === 0 ? 'Ready' : `${item.row.open} still to sort`}
                  </span>
                </span>
                <Link
                  to="/desk/bookings"
                  search={{ couple: item.row.id }}
                  className={`${deskGhost} shrink-0 !min-h-11 !px-4`}
                >
                  Open booking
                </Link>
              </div>
              <ul className="flex flex-wrap gap-2" aria-label={`Checklist for ${item.row.couple}`}>
                {item.row.items.map((check) => (
                  <li
                    key={check.id}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
                      check.done ? 'bg-[#e6f6ee] text-[#0b5e41]' : 'bg-[#ffe3f0] text-[#a30054]'
                    }`}
                  >
                    {check.done ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
                    )}
                    <span className="sr-only">{check.done ? 'Done: ' : 'To do: '}</span>
                    {check.label}
                  </li>
                ))}
              </ul>
            </li>
          ) : item.extra ? (
            <li
              key={item.key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#efe9f8] bg-[#faf8fe] p-3.5"
            >
              <span className="grid min-w-0">
                <span className="font-semibold">{item.extra.couple}</span>
                <span className="text-sm text-plum-muted">
                  {`${shortDate(item.extra.date) ?? ''} · ${inDays(daysUntil(today, item.extra.date)) ?? ''}`}
                  {item.extra.venue ? ` · ${item.extra.venue}` : ''}
                </span>
              </span>
              <span className="inline-flex items-center rounded-full bg-[#efe9fb] px-3 py-1 text-sm font-semibold text-[#4b3f72]">
                {`For ${item.extra.company}`}
              </span>
            </li>
          ) : item.feed ? (
            <li
              key={item.key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#efe9f8] bg-[#faf8fe] p-3.5"
            >
              <span className="grid min-w-0">
                <span className="font-semibold">{item.feed.title}</span>
                <span className="text-sm text-plum-muted">
                  {`${shortDate(item.feed.date) ?? ''} · ${inDays(daysUntil(today, item.feed.date)) ?? ''}`}
                  {item.feed.venue ? ` · ${item.feed.venue}` : ''}
                </span>
              </span>
              {item.feed.lane ? (
                <span className="inline-flex items-center rounded-full bg-[#efe9fb] px-3 py-1 text-sm font-semibold text-[#4b3f72]">
                  {`For ${item.feed.lane}`}
                </span>
              ) : null}
            </li>
          ) : null,
        )}
      </ul>
      <Link
        to="/desk/bookings"
        search={{ view: 'calendar' }}
        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-pink-deep hover:underline"
      >
        See the calendar
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  )
}

const KIND_ICON = {
  invoice: Mail,
  deposit: Wallet,
  lead: Mail,
  balance: Wallet,
  plan: Lock,
  email: Mail,
} as const

function NeedsYou({ items }: { items: Attention[] }) {
  return (
    <section aria-labelledby="needs-you" className={`${deskCard} grid content-start gap-3.5`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="needs-you" className={deskH2}>
          Needs you
        </h2>
        <span className="text-sm text-plum-muted">
          {items.length === 0 ? 'Nothing' : `${items.length} ${items.length === 1 ? 'thing' : 'things'}`}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="flex items-center gap-2.5 rounded-2xl bg-[#f1faf5] p-3.5 font-semibold text-[#0b5e41]">
          <Check className="h-5 w-5" aria-hidden="true" />
          All caught up. New inquiries and money due land here first.
        </p>
      ) : (
        <ul className="grid gap-2.5">
          {items.map((item) => {
            const Icon = KIND_ICON[item.kind]
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-[#efe9f8] bg-[#faf8fe] p-3.5"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[#ffe3f0] text-pink-deep">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="grid min-w-0 flex-[1_1_14rem]">
                  <span className="font-semibold">{item.title}</span>
                  <span className="text-sm text-plum-muted">{item.detail}</span>
                </span>
                {item.to === '/desk/bookings' ? (
                  <Link
                    to="/desk/bookings"
                    search={item.couple ? { couple: item.couple } : {}}
                    className={`${deskGhost} shrink-0 !min-h-11 !px-4`}
                  >
                    {item.action}
                  </Link>
                ) : item.to === '/desk/money' ? (
                  <Link
                    to="/desk/money"
                    search={item.couple ? { couple: item.couple } : {}}
                    className={`${deskGhost} shrink-0 !min-h-11 !px-4`}
                  >
                    {item.action}
                  </Link>
                ) : item.lead ? (
                  <Link
                    to="/desk/leads"
                    hash={`lead-${item.lead}`}
                    className={`${deskGhost} shrink-0 !min-h-11 !px-4`}
                  >
                    {item.action}
                  </Link>
                ) : (
                  <Link to={item.to} className={`${deskGhost} shrink-0 !min-h-11 !px-4`}>
                    {item.action}
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function MoneyLine({ summary }: { summary: ReturnType<typeof moneySummary> }) {
  const { totals, whoOwes } = summary
  const due = whoOwes[0]
  return (
    <section
      aria-label="Money"
      className={`${deskCard} flex flex-wrap items-center gap-x-10 gap-y-3 px-5 py-4`}
    >
      <span className="grid">
        <span className="font-display text-2xl leading-none font-extrabold tabular-nums">
          {dollars(totals.stillToCollectCents)}
        </span>
        <span className="text-[13px] text-plum-muted">still to collect</span>
      </span>
      <span className="grid">
        <span className="font-display text-2xl leading-none font-extrabold tabular-nums">
          {dollars(totals.collectedCents)}
        </span>
        <span className="text-[13px] text-plum-muted">
          {`collected of ${dollars(totals.bookedCents)} booked`}
        </span>
      </span>
      {due ? (
        <span className="grid">
          <span className="font-display text-2xl leading-none font-extrabold tabular-nums">
            {dollars(due.leftCents)}
          </span>
          <span className="text-[13px] text-plum-muted">
            {`next balance · ${due.names.replace(' and ', ' & ')} · by ${shortDate(due.eventDate) ?? ''}`}
          </span>
        </span>
      ) : null}
      <Link
        to="/desk/money"
        className="ml-auto inline-flex min-h-11 items-center gap-1.5 font-semibold text-pink-deep hover:underline"
      >
        Money
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  )
}

/** "09:15" → "9:15" for display. */
function clock(time: string): string {
  const [hour, minute] = time.split(':')
  return `${Number(hour ?? 0)}:${minute ?? '00'}`
}

/**
 * The hub's two mirror tiles (Martin, Nov 30, 2026): Pynx hours read
 * straight from Financials, and the next gig mirrored from the Gig Day
 * space through the hub feed. The daily glance, above the Branches.
 */
function MirrorTiles({
  desk,
  today,
  next,
}: {
  desk: DeskData
  today: string
  next: Booking | undefined
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <PynxHoursTile week={desk.pynxWeek} />
      <NextGigTile desk={desk} today={today} next={next} />
    </div>
  )
}

function PynxHoursTile({ week }: { week: DeskData['pynxWeek'] }) {
  return (
    <section
      aria-labelledby="pynx-hours"
      className={`${deskCard} grid content-start gap-2.5`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="pynx-hours" className={deskH2}>
          Pynx hours
        </h2>
        <span className="text-sm text-plum-muted">This week · Mon–Sun</span>
      </div>
      <p className="font-display text-[34px] leading-none font-extrabold tabular-nums">
        {week.total > 0 ? `${hoursText(week.total)} h` : 'No hours yet'}
      </p>
      {week.today.map((shift) => (
        <p
          key={`${shift.start}-${shift.end}`}
          className="text-sm font-semibold text-plum-soft"
        >
          {`Today: ${clock(shift.start)} – ${clock(shift.end)} · ${hoursText(shift.hours)} h`}
        </p>
      ))}
      {week.gigs > 0 ? (
        <p className="text-sm text-plum-muted">
          {`Plus ${week.gigs} Pynx ${week.gigs === 1 ? 'wedding' : 'weddings'} this week — paid per gig, no hours.`}
        </p>
      ) : null}
      {week.total === 0 && week.today.length === 0 && week.gigs === 0 ? (
        <p className="text-sm text-plum-muted">
          Nothing logged yet this week.
        </p>
      ) : null}
      <Link
        to="/desk/financials"
        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-pink-deep hover:underline"
      >
        Financials
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  )
}

function NextGigTile({
  desk,
  today,
  next,
}: {
  desk: DeskData
  today: string
  next: Booking | undefined
}) {
  const gig = (desk.gigDay?.gigs ?? [])
    .filter((row) => row.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  const extra = desk.externalDates
    .filter((row) => !row.released && row.eventDate >= today)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0]

  return (
    <section
      aria-labelledby="next-gig"
      className={`${deskCard} grid content-start gap-2.5`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="next-gig" className={deskH2}>
          {gig && gig.date === today ? "Today's gig" : 'Next gig'}
        </h2>
        <span className="text-sm text-plum-muted">
          {gig ? 'From Gig Day' : 'From the book'}
        </span>
      </div>
      {gig ? (
        <>
          <p className="font-display text-[26px] leading-tight font-extrabold">
            {gig.title}
          </p>
          <p className="text-sm text-plum-soft">
            {[
              gig.date === today
                ? 'Today'
                : `${shortDate(gig.date)} · ${inDays(daysUntil(today, gig.date))}`,
              gig.venue,
              gig.timeLabel,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {gig.lane ? (
            <span className="inline-flex w-fit items-center rounded-full bg-[#efe9fb] px-3 py-1 text-sm font-semibold text-[#4b3f72]">
              {gig.lane === 'Pynx' ? 'For Pynx' : gig.lane}
            </span>
          ) : null}
          {gig.collectLabel ? (
            <p className="rounded-xl bg-[#fff3d6] px-3.5 py-2.5 font-semibold text-[#7c4a03]">
              {gig.collectLabel}
            </p>
          ) : null}
        </>
      ) : next ? (
        <>
          <p className="font-display text-[26px] leading-tight font-extrabold">
            <CoupleName one={next.partnerOne} two={next.partnerTwo} />
          </p>
          <p className="text-sm text-plum-soft">
            {[
              `${shortDate(next.eventDate)} · ${inDays(daysUntil(today, next.eventDate))}`,
              next.venueName,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </>
      ) : extra ? (
        <>
          <p className="font-display text-[26px] leading-tight font-extrabold">
            {(externalCouple(extra) || extra.company).replace(' and ', ' & ')}
          </p>
          <p className="text-sm text-plum-soft">
            {[
              `${shortDate(extra.eventDate)} · ${inDays(daysUntil(today, extra.eventDate))}`,
              extra.venueName,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <span className="inline-flex w-fit items-center rounded-full bg-[#efe9fb] px-3 py-1 text-sm font-semibold text-[#4b3f72]">
            {`For ${extra.company}`}
          </span>
        </>
      ) : (
        <p className="text-sm text-plum-muted">
          Nothing on the calendar right now — the next gig lands here.
        </p>
      )}
    </section>
  )
}

const BRANCH_ICONS = { calendar: Calendar, wallet: Wallet, mail: Mail } as const

const BRANCH_DESCS: Partial<Record<MainPath, string>> = {
  '/desk/bookings': 'Couples, leads and the calendar',
  '/desk/money': 'Who owes, payments in and invoices',
  '/desk/rsvp': 'RSVP sites, guests and seating',
}

/**
 * The hub's branches (Martin, Nov 30, 2026): Today is the one home base,
 * and everything else hangs off it — the daily areas as big cards, then
 * the Studio shelf group by group. All link data comes from desk-nav.ts,
 * the same map the shell and the Studio page read.
 */
function Branches() {
  const areas = MAIN.filter((item) => item.to !== '/desk')
  return (
    <section aria-labelledby="branches" className="grid content-start gap-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="branches" className={deskH2}>
          Branches
        </h2>
        <span className="text-sm text-plum-muted">Everything, one tap away</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {areas.map((item) => {
          const Icon = BRANCH_ICONS[item.icon as keyof typeof BRANCH_ICONS] ?? LayoutGrid
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`${deskCard} grid gap-2.5 transition hover:border-[#ff007f]`}
            >
              <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#ffe3f0] text-pink-deep">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="grid gap-0.5">
                <span className="font-display text-xl leading-tight font-extrabold">{item.name}</span>
                <span className="text-sm text-plum-muted">{BRANCH_DESCS[item.to]}</span>
              </span>
            </Link>
          )
        })}
        <Link
          to={STUDIO_PATH}
          className={`${deskCard} grid gap-2.5 transition hover:border-[#ff007f]`}
        >
          <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#ffe3f0] text-pink-deep">
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="grid gap-0.5">
            <span className="font-display text-xl leading-tight font-extrabold">Studio</span>
            <span className="text-sm text-plum-muted">The set-once shelf — everything else</span>
          </span>
        </Link>
      </div>
      {STUDIO_GROUPS.map((group) => (
        <div key={group.name} className="grid gap-2.5">
          <h3 className="text-xs font-bold tracking-[0.16em] text-plum-muted uppercase">
            {group.name}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`${deskCard} grid gap-1 !p-4 transition hover:border-[#ff007f]`}
              >
                <span className="font-bold">{link.name}</span>
                <span className="text-sm text-plum-muted">{link.desc}</span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
