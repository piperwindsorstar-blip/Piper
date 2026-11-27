import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ArrowRight, Check, Lock, Mail, Plus, Wallet } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Bar, CoupleName, deskCard, deskGhost, deskH2, deskKicker } from '../../components/desk-ui.tsx'
import { externalCouple, externalVenues } from '../../lib/crm/external-dates.ts'
import { cad } from '../../lib/crm/money.ts'
import { todayInToronto } from '../../lib/crm/date-request.ts'
import { moneySummary } from '../../lib/crm/money-summary.ts'
import { joinNames, attention, comingUp, daysUntil, onTheBook } from '../../lib/desk-console.ts'
import type { Attention, WeddingChecklist } from '../../lib/desk-console.ts'
import type { getDesk } from '../../lib/crm/desk.functions.ts'
import { deskHead } from '../../lib/desk-head.ts'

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

      <ComingUp
        rows={comingUp(
          desk.bookings.map((booking) => ({
            ...booking,
            venueStreet: booking.venueStreet,
            travelKm: booking.travel.km,
          })),
          plans,
          today,
        )}
        extras={desk.externalDates
          .filter((row) => !row.released && row.eventDate >= today && row.eventDate <= addDays(today, 30))
          .map((row) => ({
            id: row.id,
            date: row.eventDate,
            couple: (externalCouple(row) || row.company).replace(' and ', ' & '),
            venue: row.venueName || (externalVenues(row)[0] ?? '').split(',')[0] || '',
            company: row.company,
          }))}
        today={today}
      />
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
  today,
}: {
  rows: WeddingChecklist[]
  extras: ComingExtra[]
  today: string
}) {
  const items: { date: string; key: string; row?: WeddingChecklist; extra?: ComingExtra }[] = [
    ...rows.map((row) => ({ date: row.eventDate, key: `c-${row.id}`, row })),
    ...extras.map((extra) => ({ date: extra.date, key: `x-${extra.id}`, extra })),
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
