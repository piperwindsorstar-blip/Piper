import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { longDate } from '../../lib/crm/dates.ts'
import { handshakeStateOf } from '../../lib/crm/planning.ts'
import {
  handshakeFacts,
  planUpdatedLabel,
} from '../../lib/portal/home-phase.ts'
import { HandshakeCard, RsvpStatusLine } from './handshake-card.tsx'
import { PortalColumns, sayHelloHref } from './portal-chrome.tsx'
import { usePortal } from './portal-state.tsx'

/**
 * The wedding-week home. Inside seven days the planning machinery
 * steps aside: no percentages, no to-do lists, no deadlines for the
 * couple, nothing about money — just the day itself, when it was
 * last updated, and how to reach Martin. The plan, the tutorial and
 * every other section stay one tap away in the menu; this view
 * replaces the home's lead and removes nothing.
 *
 * The handshake, if the couple never confirmed, stays available
 * behind one plain link — "Take a last look at your day" — with no
 * nag styling and nothing counting down to it.
 */
export function WeddingWeekHome() {
  const { page, planning } = usePortal()
  const state = handshakeStateOf(planning, {
    eventDate: page.eventDate,
    venueName: page.venueName,
  })
  return (
    <PortalColumns
      railTitle="Your day"
      railSubtitle={longDate(page.eventDate)}
      rail={<WeddingRail />}
    >
      <WeddingWeekLead />
      <RsvpStatusLine />
      {state.kind === 'open' || state.kind === 'stale' ? (
        <LastLook />
      ) : state.kind === 'flagged' ? (
        <p className="text-sm text-[var(--text-muted)]">
          You&rsquo;ve told Martin something&rsquo;s changed — he&rsquo;ll take
          it from there.
        </p>
      ) : null}
    </PortalColumns>
  )
}

function WeddingRail() {
  const { page, planning } = usePortal()
  return (
    <div className="grid gap-4">
      <div>
        <h2 className="mb-1.5 text-xs font-bold tracking-[0.08em] uppercase">
          Your DJ
        </h2>
        <p className="text-sm font-semibold">
          {planning.djName.trim() || 'Martin Piper · DJ Piper P'}
        </p>
        {page.packageName ? (
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            {page.packageName}
          </p>
        ) : null}
      </div>
      <div>
        <h2 className="mb-1.5 text-xs font-bold tracking-[0.08em] uppercase">
          Say hello
        </h2>
        <a
          className="inline-flex min-h-11 items-center rounded-[14px] bg-[var(--pink)] px-4 text-sm font-bold text-[#0d0d0d]"
          href={sayHelloHref()}
        >
          Message Martin
        </a>
      </div>
    </div>
  )
}

function WeddingWeekLead() {
  const { page, planning, ceremonyOnly, locked } = usePortal()
  const state = handshakeStateOf(planning, {
    eventDate: page.eventDate,
    venueName: page.venueName,
  })
  const facts = handshakeFacts(planning, page.eventDate, page.venueName)
  const updated = planUpdatedLabel(planning)
  return (
    <section aria-label="Your wedding day">
      <p className="mb-2 text-xs font-bold tracking-[0.14em] text-[var(--pink)] uppercase">
        {facts.dateLabel}
        {page.venueName ? ` · ${page.venueName}` : ''}
      </p>
      <h1 className="portal-display text-4xl leading-[1.02] font-normal min-[1024px]:text-[44px]">
        {state.kind === 'confirmed' ? "You're set." : "Here's your day."}
      </h1>
      <dl className="mt-5 grid gap-3 text-base min-[1024px]:text-lg">
        <DayFact
          label="Ceremony"
          value={joinTimePlace(facts.ceremonyTime, facts.ceremonyPlace)}
        />
        {ceremonyOnly ? null : (
          <DayFact
            label="Reception"
            value={joinTimePlace(facts.receptionTime, facts.receptionPlace)}
          />
        )}
        {ceremonyOnly || !facts.firstDance ? null : (
          <DayFact label="First dance" value={facts.firstDance} />
        )}
      </dl>
      <p className="mt-5 text-base min-[1024px]:text-lg">
        Martin arrives early to set up and sound check.
      </p>
      {updated ? (
        <p className="mt-2 text-sm text-[var(--text-muted)]">{updated}</p>
      ) : null}
      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-base">
        <a href={sayHelloHref()} className="inline-flex min-h-11 items-center underline">
          Say hello
        </a>
        <Link
          to="/portal/plan"
          className="inline-flex min-h-11 items-center underline"
        >
          See our plan
        </Link>
        <Link
          to="/portal/tutorial"
          className="inline-flex min-h-11 items-center underline"
        >
          Watch the tutorial
        </Link>
      </div>
      {locked ? (
        <div className="mt-6">
          <p className="text-base">
            Your plan is finalized. If something should change, ask here
            — no need to text.
          </p>
          <Link
            to="/portal/review"
            hash="change-request"
            className="mt-3 inline-flex min-h-[54px] items-center justify-center rounded-[18px] bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d]"
          >
            Request a change
          </Link>
        </div>
      ) : null}
    </section>
  )
}

function LastLook() {
  const [open, setOpen] = useState(false)
  if (open) return <HandshakeCard />
  return (
    <p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center text-base underline"
      >
        Take a last look at your day
      </button>
    </p>
  )
}

function DayFact({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div className="flex flex-wrap gap-x-3">
      <dt className="w-24 shrink-0 font-bold">{label}</dt>
      <dd className="min-w-0">{value}</dd>
    </div>
  )
}

function joinTimePlace(time: string, place: string): string {
  if (time && place) return `${time} · ${place}`
  return time || place
}
