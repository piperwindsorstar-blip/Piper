import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import {
  requestPortalChange,
  sendPortalPlan,
} from '../../lib/portal/portal.functions.ts'
import {
  answeredLabel,
  essentialProgress,
  overallProgress,
  questionAnswered,
  sectionProgress,
} from '../../lib/portal/progress.ts'
import {
  SECTION_LABEL,
  SECTION_ORDER,
  isEssentialQuestion,
  isOptional,
  isVisible,
  sectionPath,
  sectionQuestions,
} from '../../lib/portal/questions.ts'
import { longDate } from '../../lib/crm/dates.ts'
import { pairNames } from '../../lib/crm/names.ts'
import { DjBubble } from './dj-bubble.tsx'
import { MobileQuestionBar, PortalColumns } from './portal-chrome.tsx'
import { usePortal } from './portal-state.tsx'

export function ReviewScreen() {
  const { page, planning, locked, adoptPlanning, ceremonyOnly, essentials } =
    usePortal()
  const send = useServerFn(sendPortalPlan)
  const ask = useServerFn(requestPortalChange)
  const progress = essentials
    ? essentialProgress(planning, page.master, ceremonyOnly)
    : overallProgress(planning, page.master, ceremonyOnly)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [asked, setAsked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [justSent, setJustSent] = useState(false)
  // The standing sent state: the server stamped the last delivered
  // send on the plan, so a reload keeps it — and the next send is
  // offered as the update it is.
  const sent = planning.planSentAt !== ''
  const blank = progress.total - progress.answered

  return (
    <PortalColumns
      railTitle="Review"
      railSubtitle={answeredLabel(planning, page.master, undefined, ceremonyOnly)}
      rail={<ReviewRail />}
    >
      <MobileQuestionBar
        section="Review"
        subsection=""
        count={`${progress.percent}% planned`}
        current="review"
      />
      <p className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">{`Review · ${progress.percent ?? ''}% planned`}</p>
      <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-[64px]">
        {essentials
          ? "Send the essentials when you're ready."
          : 'Send the plan when it feels ready.'}
      </h1>
      <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
        Blank answers stay blank. Piper can still read everything you filled in.
      </p>
      <div className="mt-8 grid gap-6">
        {SECTION_ORDER.map((section) => {
          const fullCounts = sectionProgress(planning, section, page.master, ceremonyOnly)
          const blanks = sectionQuestions(
            planning,
            section,
            page.master,
            ceremonyOnly,
          ).filter(
            (question) =>
              isVisible(planning, question) &&
              !questionAnswered(planning, question, ceremonyOnly) &&
              (!essentials || isEssentialQuestion(section, question.id)),
          )
          // In essentials mode the counts cover the essential set only.
          const counts =
            essentials && section !== 'timeline'
              ? (() => {
                  const set = sectionQuestions(
                    planning,
                    section,
                    page.master,
                    ceremonyOnly,
                  ).filter(
                    (question) =>
                      isVisible(planning, question) &&
                      isEssentialQuestion(section, question.id),
                  )
                  return {
                    answered: set.filter((question) =>
                      questionAnswered(planning, question, ceremonyOnly),
                    ).length,
                    total: set.length,
                  }
                })()
              : fullCounts
          const open = blanks.filter((question) => !isOptional(question))
          const extras = blanks.filter(isOptional)
          return (
            <section key={section}>
              <h2 className="text-lg font-bold">
                {SECTION_LABEL[section]}
                <span className="ml-2 text-sm font-normal text-[var(--text-muted)]">
                  {`${counts.answered ?? ''} of ${counts.total ?? ''}`}
                </span>
              </h2>
              {open.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  All answered.
                </p>
              ) : (
                <ul className="mt-2 grid gap-1">
                  {open.map((question) => (
                    <li key={question.id}>
                      <Link
                        to={sectionPath(section)}
                        search={{ q: question.id }}
                        className="inline-flex min-h-11 items-center gap-2 text-[var(--pink-soft)] underline"
                      >
                        {question.rail}
                        {(planning.skipped ?? []).includes(question.id) ? (
                          <span className="text-xs text-[var(--text-muted)] no-underline">
                            skipped
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {extras.length > 0 ? (
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  {'Nice to have, if you like: '}
                  {extras.map((question, index) => (
                    <span key={question.id}>
                      {index > 0 ? ', ' : ''}
                      <Link
                        to={sectionPath(section)}
                        search={{ q: question.id }}
                        className="underline"
                      >
                        {question.rail}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : null}
            </section>
          )
        })}
      </div>
      <Link
        to="/portal/plan"
        className="mt-8 inline-flex min-h-11 items-center text-sm text-[var(--pink-soft)] underline"
      >
        See our plan
      </Link>
      <DjBubble
        text="Blank songs are fine. I'll pick something that fits."
        reserve
      />
      {error ? (
        <p className="mt-4 text-sm text-[var(--pink-soft)]">{error}</p>
      ) : null}
      {(justSent || sent) && !locked ? (
        <p role="status" className="portal-display mt-8 text-2xl">
          Sent. Piper has your plan.
        </p>
      ) : null}
      {locked ? (
        <form
          id="change-request"
          className="mt-8 grid max-w-xl gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setBusy(true)
            setError('')
            void ask({ data: { note } }).then((result) => {
              setBusy(false)
              if (!result.ok) {
                setError(result.error)
                return
              }
              setAsked(true)
            })
          }}
        >
          <p className="text-sm text-[var(--text-muted)]">
            This plan is finalized. Ask Piper if something should change.
          </p>
          <label>
            <span className="sr-only">What should change</span>
            <textarea
              className="portal-input min-h-28 py-4"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What should change?"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[54px] w-full items-center justify-center rounded-[18px] bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d] min-[1024px]:min-h-[60px] min-[1024px]:w-auto"
          >
            Request a change
          </button>
          {asked ? (
            <p className="text-sm text-[var(--text-muted)]">
              Piper has the note.
            </p>
          ) : null}
        </form>
      ) : confirming ? (
        <div
          role="alertdialog"
          aria-labelledby="send-title"
          aria-describedby="send-detail"
          className="mt-8 grid max-w-xl gap-4 rounded-[24px] border-[1.5px] border-[var(--pink)] bg-[var(--pink-tint)] p-5"
        >
          <h2 id="send-title" className="portal-display text-2xl">
            Send it now?
          </h2>
          <div id="send-detail" className="grid gap-2 text-[var(--text-muted)]">
            <p className="font-semibold">
              {`${pairNames(page.partnerOne, page.partnerTwo, '&')} · ${longDate(page.eventDate) ?? ''}`}
            </p>
            {essentials ? (
              <p>
                Sending tells Piper your essentials are ready to build your
                night from. After you send, you can ask Piper for a change
                from this page.
              </p>
            ) : (
              <p>
                Sending tells Piper your plan is ready to build your night from.
                You can keep editing after you send — your plan finalizes 5 days
                before your wedding, and after that you can ask Piper for a
                change from this page.
              </p>
            )}
            {blank > 0 ? (
              <p>
                {blank === 1 ? '1 question is' : `${blank} questions are`} still
                blank. That's fine: blank answers stay blank.
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-3 min-[1024px]:flex-row">
            <button
              type="button"
              disabled={busy}
              className="inline-flex min-h-[54px] w-full items-center justify-center rounded-[18px] bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d] disabled:opacity-60 min-[1024px]:w-auto"
              onClick={() => {
                setBusy(true)
                setError('')
                void send().then((result) => {
                  setBusy(false)
                  if (!result.ok) {
                    setError(result.error)
                    return
                  }
                  setConfirming(false)
                  setJustSent(true)
                  adoptPlanning(result.planning)
                })
              }}
            >
              {busy
                ? 'Sending…'
                : sent
                  ? 'Yes, send the update'
                  : essentials
                    ? 'Yes, send the essentials'
                    : 'Yes, send my plan'}
            </button>
            <button
              type="button"
              disabled={busy}
              className="inline-flex min-h-[54px] items-center justify-center rounded-[18px] border border-[var(--border-strong)] px-6 text-base font-semibold"
              onClick={() => setConfirming(false)}
            >
              Not yet
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="mt-8 inline-flex min-h-[54px] w-full items-center justify-center rounded-[18px] bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d] min-[1024px]:min-h-[60px] min-[1024px]:w-auto"
          onClick={() => setConfirming(true)}
        >
          {sent
            ? 'Send an update to Piper P'
            : essentials
              ? 'Send the essentials to Piper P'
              : 'Send my plan to Piper P'}
        </button>
      )}
    </PortalColumns>
  )
}

function ReviewRail({ compact = false }: { compact?: boolean }) {
  const { page, planning, ceremonyOnly } = usePortal()
  const sections = compact ? SECTION_ORDER.slice(0, 3) : SECTION_ORDER
  return (
    <ol className="grid gap-2">
      {sections.map((section) => {
        const counts = sectionProgress(planning, section, page.master, ceremonyOnly)
        return (
          <li key={section} className="text-sm">
            <span className="block font-bold">{SECTION_LABEL[section]}</span>
            <span className="text-[13px] text-[var(--text-muted)]">
              {`${counts.answered ?? ''} of ${counts.total ?? ''}`}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
