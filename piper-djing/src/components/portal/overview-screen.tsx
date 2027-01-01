import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { longDate } from '../../lib/crm/dates.ts'
import { djArrivalTime, planFinishBy } from '../../lib/crm/planning.ts'
import {
  answeredLabel,
  daysToWedding,
  essentialProgress,
  firstUnanswered,
  overallProgress,
  questionAnswered,
  sectionProgress,
  sectionStarted,
} from '../../lib/portal/progress.ts'
import {
  SECTION_LABEL,
  SECTION_ORDER,
  isEssentialQuestion,
  isVisible,
  itemAt,
  sectionPath,
  sectionQuestions,
} from '../../lib/portal/questions.ts'
import type { SectionId } from '../../lib/portal/questions.ts'
import { DjBubble } from './dj-bubble.tsx'
import { HandshakeCard, RsvpStatusLine } from './handshake-card.tsx'
import { portalPhase } from '../../lib/portal/home-phase.ts'
import { WeddingWeekHome } from './wedding-week.tsx'
import {
  MobileQuestionBar,
  PortalColumns,
  sayHelloHref,
  useCloseSheet,
} from './portal-chrome.tsx'
import { usePortal } from './portal-state.tsx'
import { pairNames } from '../../lib/crm/names.ts'

export function OverviewScreen() {
  const { page, planning, locked, ceremonyOnly, essentials } = usePortal()
  // The home changes with the phase of the wedding: inside seven
  // days the wedding-week view takes the whole home; inside
  // fourteen the handshake leads and this overview stays below it.
  // Anything new replaces the lead for its phase — nothing stacks.
  const phase = portalPhase(page.today, page.eventDate)
  if (phase === 'wedding-week') return <WeddingWeekHome />
  const progress = essentials
    ? essentialProgress(planning, page.master, ceremonyOnly)
    : overallProgress(planning, page.master, ceremonyOnly)
  const next = firstUnanswered(planning, page.master, { ceremonyOnly })
  const finish = planFinishBy(page.eventDate)
  const days = daysToWedding(page.today, page.eventDate) ?? 0
  const venue = planning.venueName.trim() || page.venueName.trim()
  const note = locked
    ? 'Your plan is finalized. You can still read every answer, and you can ask me to change it.'
    : essentials
      ? "You booked close to the day, so let's keep this short — just the essentials: the key names, your must-plays and do-not-plays, and your timeline. Fill in what you can and send it over."
      : next
        ? `Hey, it's Martin. Next up is ${next.rail} in ${SECTION_LABEL[next.section]}.`
        : "You're caught up. Send the plan when it feels right."
  return (
    <PortalColumns
      railTitle="Your plan"
      railSubtitle={answeredLabel(planning, page.master, undefined, ceremonyOnly)}
      rail={<PlanRail current={next?.section ?? null} />}
    >
      <MobileQuestionBar
        section="Overview"
        subsection=""
        count={`${progress.percent}% planned`}
        current="overview"
      />
      {phase === 'final-weeks' ? (
        <>
          <HandshakeCard />
          <RsvpStatusLine />
        </>
      ) : null}
      <p className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
        {venue
          ? `${longDate(page.eventDate) ?? ''} · ${venue}`
          : (longDate(page.eventDate) ?? '')}
      </p>
      <h1 className="portal-display mt-3 text-[32px] leading-[1.02] break-words min-[1024px]:text-[64px]">{`Hi ${pairNames(page.partnerOne, page.partnerTwo, '&')}. Let's plan your night.`}</h1>
      <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
        One question at a time. Answer what you know, skip what you don't, and
        come back whenever.
      </p>
      <div className="mt-6 grid grid-cols-3 gap-2 min-[1024px]:mt-8 min-[1024px]:gap-3">
        {days < 0 ? (
          <Stat
            value={String(-days)}
            label={days === -1 ? 'day ago' : 'days ago'}
          />
        ) : days === 0 ? (
          <Stat value="Today" label="is the day" />
        ) : (
          <Stat
            value={String(days)}
            label={days === 1 ? 'day to go' : 'days to go'}
          />
        )}
        <Stat value={`${progress.percent}%`} label="planned" pink />
        <Stat
          value={finish ? shortDate(finish) : '—'}
          label={'finish by'}
          title={finish ? longDate(finish) : undefined}
        />
      </div>
      {!locked && !planning.email.trim() ? <EmailAsk /> : null}
      {essentials ? <EssentialsSteps /> : <PlanSteps />}
      <div className="mt-6 flex flex-wrap gap-6">
        <Link
          to="/portal/plan"
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          See our plan
        </Link>
        <Link
          to="/portal/tutorial"
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          Watch the tutorial
        </Link>
        <a
          href={sayHelloHref()}
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          Say hello
        </a>
      </div>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Questions go straight to the DJ who&rsquo;s running your wedding —
        not a help desk.
      </p>
      <DjBubble text={note} reserve />
      {locked ? (
        <Link
          to="/portal/review"
          hash="change-request"
          className="mt-6 inline-flex min-h-[54px] w-full items-center justify-center rounded-[18px] bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d] min-[1024px]:w-auto"
        >
          Request a change
        </Link>
      ) : null}
    </PortalColumns>
  )
}

/** Asked once, up front, when there is no email to reach the couple at. */
function EmailAsk() {
  const { editText } = usePortal()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  return (
    <form
      className="mt-6 grid gap-3 rounded-[18px] border-[1.5px] border-[var(--pink)] bg-[var(--pink-tint)] p-4 min-[1024px]:mt-8 min-[1024px]:p-5"
      onSubmit={(event) => {
        event.preventDefault()
        const email = value.trim()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setError('Check the email address.')
          return
        }
        setError('')
        editText('email', email)
      }}
    >
      <label className="grid gap-2">
        <span className="text-base font-bold">What email should I use?</span>
        <span className="text-sm text-[var(--text-muted)]">
          For your invoice, receipts and a heads-up before your plan is due.
        </span>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="min-h-12 w-full min-w-0 rounded-[14px] border border-[var(--border-strong)] bg-[var(--field)] px-4 text-base text-white"
          placeholder="you@example.com"
        />
      </label>
      {error ? (
        <p className="text-sm text-[var(--pink)]" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        className="inline-flex min-h-12 w-full items-center justify-center rounded-[14px] bg-white px-5 text-base font-bold text-[#0d0d0d] min-[1024px]:w-fit"
      >
        Save email
      </button>
    </form>
  )
}

function Stat({
  value,
  label,
  pink = false,
  title,
}: {
  value: string
  label: string
  pink?: boolean
  title?: string
}) {
  return (
    <div
      className="min-w-0 rounded-[14px] bg-[var(--field)] px-3 py-3 min-[1024px]:rounded-[18px] min-[1024px]:px-4 min-[1024px]:py-5"
      title={title}
    >
      <p
        className={`portal-display truncate text-[22px] min-[1024px]:text-3xl ${pink ? 'text-[var(--pink)]' : 'text-white'}`}
      >
        {value}
      </p>
      <p className="mt-0.5 text-xs text-[var(--text-muted)] min-[1024px]:mt-1 min-[1024px]:text-sm">
        {label}
      </p>
    </div>
  )
}

/** "Sep 12" for the small finish-by tile; the full date sits in its title. */
function shortDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

const STEP_TITLE: Record<SectionId, string> = {
  details: 'Your details',
  music: 'Your music',
  timeline: 'Your timeline',
}

/**
 * The essentials plan's steps (booked inside the final five days):
 * the key names, the must-plays and do-not-plays, and the timeline.
 * Review & send is always open — with the wedding this close, a
 * partial essentials plan sent beats a complete one that isn't.
 */
function EssentialsSteps() {
  const { page, planning, ceremonyOnly } = usePortal()
  const master = page.master
  const counted = (section: 'details' | 'music') => {
    const questions = sectionQuestions(
      planning,
      section,
      master,
      ceremonyOnly,
    ).filter(
      (question) =>
        isVisible(planning, question) &&
        isEssentialQuestion(section, question.id),
    )
    return {
      answered: questions.filter((question) =>
        questionAnswered(planning, question, ceremonyOnly),
      ).length,
      total: questions.length,
      first: questions.find(
        (question) => !questionAnswered(planning, question, ceremonyOnly),
      ),
    }
  }
  const cards = [
    {
      title: 'The key names',
      body: 'The names to say out loud on the night.',
      section: 'details' as const,
      count: counted('details'),
    },
    {
      title: 'Must-plays & do-not-plays',
      body: 'The songs that have to play, and the ones that must not.',
      section: 'music' as const,
      count: counted('music'),
    },
  ]
  return (
    <section
      className="mt-8 min-[1024px]:mt-10"
      aria-label="Your essentials plan"
    >
      <h2 className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
        Just the essentials
      </h2>
      <div className="mt-4 grid gap-3">
        {cards.map((card) => {
          const done = card.count.total > 0 && card.count.answered === card.count.total
          return (
            <div
              key={card.section}
              className="rounded-[18px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] p-4 min-[1024px]:p-5"
            >
              <p className="text-lg font-bold">{card.title}</p>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                {card.body}
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {card.count.total === 0
                  ? 'Nothing to answer here'
                  : done
                    ? 'All answered'
                    : `${card.count.answered} of ${card.count.total} answered`}
              </p>
              <Link
                to={sectionPath(card.section)}
                search={card.count.first ? { q: card.count.first.id } : {}}
                className="mt-3 inline-flex min-h-12 items-center justify-center rounded-[14px] bg-[var(--pink)] px-5 text-base font-bold text-[#0d0d0d]"
              >
                {done ? 'Review' : card.count.answered > 0 ? 'Continue' : 'Start'}
              </Link>
            </div>
          )
        })}
        <div className="rounded-[18px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] p-4 min-[1024px]:p-5">
          <p className="text-lg font-bold">Your timeline</p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Entrances, first dance and the rough order of the night — times
            can be approximate.
          </p>
          <Link
            to="/portal/timeline"
            className="mt-3 inline-flex min-h-12 items-center justify-center rounded-[14px] bg-[var(--pink)] px-5 text-base font-bold text-[#0d0d0d]"
          >
            Open the timeline
          </Link>
        </div>
        <div className="rounded-[18px] border-[1.5px] border-[var(--pink)] bg-[var(--pink-tint)] p-4 min-[1024px]:p-5">
          <p className="text-lg font-bold">Review &amp; send</p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Send what you have — something beats nothing, and you can ask
            Martin to change anything after.
          </p>
          <Link
            to="/portal/review"
            className="mt-3 inline-flex min-h-12 items-center justify-center rounded-[14px] bg-[var(--pink)] px-5 text-base font-bold text-[#0d0d0d]"
          >
            Review &amp; send
          </Link>
        </div>
      </div>
    </section>
  )
}

/**
 * The whole plan as a three-step checklist, with Review & send as the
 * final step. The first unfinished step is lit up with the way in; the
 * Review card reads as locked until every step is done. Couples can
 * still open Review early from its small link — sending early stays
 * their call, the card just stops advertising it.
 */
function PlanSteps() {
  const { page, planning, locked, ceremonyOnly } = usePortal()
  const master = page.master
  const steps = SECTION_ORDER.map((section) => {
    const progress = sectionProgress(planning, section, master, ceremonyOnly)
    const questions = sectionQuestions(planning, section, master, ceremonyOnly)
    const open = questions.filter(
      (question) =>
        isVisible(planning, question) &&
        !questionAnswered(planning, question, ceremonyOnly),
    )
    const firstOpen = itemAt(open, 0)
    const target =
      firstOpen ?? questions.find((question) => isVisible(planning, question))
    const done = progress.total > 0 && progress.answered === progress.total
    const started = sectionStarted(planning, section, master, ceremonyOnly)
    return { section, progress, firstOpen, target, done, started }
  })
  const complete = (step: (typeof steps)[number]) =>
    step.done || step.progress.total === 0
  // Light up the step that holds the plan's actual next question, so the
  // checklist agrees with the Continue flow and Martin's note above.
  const next = firstUnanswered(planning, master, { ceremonyOnly })
  const currentSection =
    next?.section ?? steps.find((step) => !complete(step))?.section ?? null
  const allDone = steps.every(complete)
  return (
    <section
      className="mt-8 min-[1024px]:mt-10"
      aria-label="Your plan in three steps"
    >
      <h2 className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
        Your plan in three steps
      </h2>
      <div className="mt-4 grid gap-3">
        {steps.map((step, index) => {
          const current = step.section === currentSection
          const summary =
            step.progress.total === 0
              ? 'Nothing to answer here'
              : step.done
                ? 'All answered'
                : !step.started
                  ? 'Not started'
                  : `${step.progress.answered} of ${step.progress.total} essentials${
                      current && step.firstOpen
                        ? ` · up next: ${step.firstOpen.rail}`
                        : ''
                    }`
          return (
            <div
              key={step.section}
              className={`rounded-[18px] border-[1.5px] p-4 min-[1024px]:p-5 ${
                current
                  ? 'border-[var(--pink)] bg-[var(--pink-tint)]'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    step.done || current
                      ? 'bg-[var(--pink)] text-[#0d0d0d]'
                      : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                  }`}
                  aria-hidden="true"
                >
                  {step.done ? '✓' : index + 1}
                </span>
                <p className="text-lg font-bold">{STEP_TITLE[step.section]}</p>
              </div>
              <p className="mt-2 ml-11 text-sm text-[var(--text-muted)]">
                {summary}
              </p>
              {step.target && !complete(step) ? (
                <Link
                  to={sectionPath(step.section)}
                  search={{ q: step.target.id }}
                  className={`ml-11 mt-3 inline-flex min-h-12 items-center justify-center rounded-[14px] px-5 text-base font-bold ${
                    current
                      ? 'bg-[var(--pink)] text-[#0d0d0d]'
                      : 'border-[1.5px] border-[var(--border-strong)] text-white'
                  }`}
                >
                  {locked
                    ? 'View'
                    : !step.started
                      ? 'Start'
                      : 'Continue'}
                </Link>
              ) : step.target ? (
                <Link
                  to={sectionPath(step.section)}
                  search={{ q: step.target.id }}
                  className="ml-11 inline-flex min-h-11 items-center text-sm underline"
                >
                  {locked ? 'View' : 'Review'}
                </Link>
              ) : null}
            </div>
          )
        })}
        <div
          className={`rounded-[18px] border-[1.5px] p-4 min-[1024px]:p-5 ${
            allDone && !locked
              ? 'border-[var(--pink)] bg-[var(--pink-tint)]'
              : 'border-[var(--border)] bg-[var(--surface)]'
          } ${!allDone && !locked ? 'opacity-70' : ''}`}
        >
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                allDone
                  ? 'bg-[var(--pink)] text-[#0d0d0d]'
                  : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
              }`}
              aria-hidden="true"
            >
              ✓
            </span>
            <p className="text-lg font-bold">Review &amp; send</p>
          </div>
          <p className="mt-2 ml-11 text-sm text-[var(--text-muted)]">
            {locked
              ? 'Plan finalized — ask Martin if something should change.'
              : allDone
                ? 'Ready — check it over and send it to Martin.'
                : 'Unlocks when steps 1–3 are done.'}
          </p>
          {locked ? null : allDone ? (
            <Link
              to="/portal/review"
              className="ml-11 mt-3 inline-flex min-h-12 items-center justify-center rounded-[14px] bg-[var(--pink)] px-5 text-base font-bold text-[#0d0d0d]"
            >
              Review &amp; send
            </Link>
          ) : (
            <Link
              to="/portal/review"
              className="ml-11 inline-flex min-h-11 items-center text-sm underline"
            >
              Review what you have so far
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}

function PlanRail({
  current,
  compact = false,
}: {
  current: SectionId | null
  compact?: boolean
}) {
  const { page, planning, ceremonyOnly } = usePortal()
  const master = page.master
  const close = useCloseSheet()
  const sections = compact ? compactSections(current) : SECTION_ORDER
  return (
    <div className="grid gap-5">
      <ol className="grid gap-1">
        {sections.map((section) => {
          const progress = sectionProgress(planning, section, master, ceremonyOnly)
          const open = sectionQuestions(planning, section, master, ceremonyOnly).filter(
            (question) =>
              isVisible(planning, question) &&
              !questionAnswered(planning, question, ceremonyOnly),
          )
          const firstOpen = itemAt(open, 0)
          const target =
            firstOpen ??
            sectionQuestions(planning, section, master, ceremonyOnly).find((question) =>
              isVisible(planning, question),
            )
          const active = section === current
          const done =
            progress.total > 0 && progress.answered === progress.total
          const started = sectionStarted(
            planning,
            section,
            master,
            ceremonyOnly,
          )
          const summary =
            !started
              ? 'Not started'
              : done
                ? `Done · ${progress.answered} of ${progress.total}`
                : `${progress.answered} of ${progress.total}${firstOpen ? ` · up next: ${firstOpen.rail}` : ''}`
          if (!target) return null
          return (
            <li key={section}>
              <Link
                to={sectionPath(section)}
                search={{ q: target.id }}
                aria-current={active ? 'step' : undefined}
                onClick={() => close()}
                className={`flex gap-3 rounded-[18px] px-3 py-2 ${
                  active
                    ? 'border-[1.5px] border-[var(--pink)] bg-[var(--pink-tint)]'
                    : 'border-[1.5px] border-transparent'
                }`}
              >
                <span
                  className={`mt-1 h-3 w-3 shrink-0 rounded-full ${
                    done
                      ? 'bg-[var(--pink)]'
                      : 'border border-[var(--border-strong)]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  <span className="block text-sm">
                    {SECTION_LABEL[section]}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-[var(--text-muted)]">
                    {summary}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
      {compact ? null : (
        <section>
          <h3 className="text-[11px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
            Your DJ
          </h3>
          <div className="mt-3 grid gap-3 text-sm">
            <p>
              <span className="block font-bold">
                {planning.djName.trim() || 'Martin Piper · DJ Piper P'}
              </span>
              <span className="text-[var(--text-muted)]">
                {`Arrives ${djArrivalTime(planning) || '3 hours before the ceremony'}`}
              </span>
            </p>
            <p>
              <span className="block font-bold">Package</span>
              <span className="text-[var(--text-muted)]">
                {page.packageName}
              </span>
            </p>
            {page.invoiceSlug ? (
              <Link
                to="/p/$slug"
                params={{ slug: page.invoiceSlug }}
                className="inline-flex min-h-11 items-center underline"
              >
                Invoice
              </Link>
            ) : null}
          </div>
        </section>
      )}
    </div>
  )
}

function compactSections(current: SectionId | null): SectionId[] {
  const index = current ? SECTION_ORDER.indexOf(current) : 0
  const start = Math.max(0, index - 1)
  return SECTION_ORDER.slice(start, start + 3)
}
