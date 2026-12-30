import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  answeredLabel,
  djLine,
  isTransferred,
  questionAnswered,
  railSummary,
  sectionProgress,
} from '../../lib/portal/progress.ts'
import {
  SECTION_LABEL,
  isEssentialQuestion,
  isVisible,
  sectionQuestions,
  textValue,
} from '../../lib/portal/questions.ts'
import type { Question } from '../../lib/portal/questions.ts'
import type { Planning } from '../../lib/crm/planning.ts'
import { longDate } from '../../lib/crm/dates.ts'
import { PUBLIC_EMAIL } from '../../lib/crm/defaults.ts'
import { pairNames } from '../../lib/crm/names.ts'
import { DjBubble } from './dj-bubble.tsx'
import { MobileQuestionBar, PortalColumns } from './portal-chrome.tsx'
import { usePortal } from './portal-state.tsx'
import { QuestionControl } from './question-controls.tsx'
import { QuestionRail } from './rail.tsx'

const HEADINGS: Record<'details' | 'music', string> = {
  details: 'Your details, all together.',
  music: 'Your music, all together.',
}

/**
 * Details and Music as one scrolling screen of question cards — the same
 * shape as the timeline builder. Tap a card and its editor opens in place;
 * no more marching through one question per screen.
 */
export function QuestionsScreen({ section }: { section: 'details' | 'music' }) {
  const { page, planning, locked, ceremonyOnly, essentials } = usePortal()
  const master = page.master
  const navigate = useNavigate()
  const q = useRouterState({
    select: (state) => {
      const search = state.location.search as { q?: string }
      return typeof search.q === 'string' ? search.q : ''
    },
  })
  const questions = sectionQuestions(planning, section, master, ceremonyOnly)
    .filter(
      (question) => isVisible(planning, question, { uplights: page.uplights }),
    )
    .filter(
      (question) => !essentials || isEssentialQuestion(section, question.id),
    )
  // Answers that came over from the inquiry get confirmed in a strip at
  // the top of Details, not asked again as cards. One that came over
  // empty is still a real question and stays in the list.
  const transferred =
    section === 'details'
      ? questions.filter((question) => isTransferred(planning, question))
      : []
  const cardQuestions = questions.filter(
    (question) => !transferred.includes(question),
  )
  const fullProgress = sectionProgress(planning, section, master, ceremonyOnly)
  // In essentials mode the counts cover only the questions on screen.
  const progress = essentials
    ? {
        id: section,
        answered: questions.filter((question) =>
          questionAnswered(planning, question, ceremonyOnly),
        ).length,
        total: questions.length,
      }
    : fullProgress
  const firstUnanswered = cardQuestions.find(
    (question) => !questionAnswered(planning, question, ceremonyOnly),
  )?.id
  // undefined = untouched (fall back to the first unanswered question),
  // '' = the couple closed every card themselves.
  const [chosen, setChosen] = useState<string | undefined>(undefined)
  const expanded = chosen ?? firstUnanswered ?? null
  const cardRefs = useRef<Record<string, HTMLElement | null>>({})
  const [stripEditing, setStripEditing] = useState(false)
  const stripRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!q) return
    if (transferred.some((question) => question.id === q)) {
      setStripEditing(true)
      stripRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      return
    }
    if (cardQuestions.some((question) => question.id === q)) setChosen(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  useEffect(() => {
    if (!chosen) return
    const node = cardRefs.current[chosen]
    if (node) node.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [chosen])

  const groups: string[] = []
  for (const question of cardQuestions) {
    if (!groups.includes(question.group)) groups.push(question.group)
  }

  return (
    <PortalColumns
      railTitle={SECTION_LABEL[section]}
      railSubtitle={answeredLabel(planning, master, section, ceremonyOnly)}
      rail={
        <QuestionRail
          section={section}
          currentId={expanded ?? (stripEditing ? q : '')}
        />
      }
    >
      <MobileQuestionBar
        section={SECTION_LABEL[section]}
        subsection=""
        count={`${progress.answered} of ${progress.total} essentials`}
        current={section}
      />
      <p className="hidden text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase min-[1024px]:block">
        {SECTION_LABEL[section]}
      </p>
      <h1 className="portal-display mt-3 text-[32px] leading-[1.05] min-[1024px]:text-[52px]">
        {HEADINGS[section]}
      </h1>
      <p className="mt-3 max-w-[560px] text-[var(--text-muted)]">
        Everything is on this one screen. Tap a question to open it, answer what
        you can, and leave the rest for later — it all saves as you go. The
        essentials count toward your plan; the rest are nice to have.
      </p>
      {locked ? (
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          This plan is finalized. You can read it, and you can ask for a
          change from the review.
        </p>
      ) : null}
      <div
        className="mt-5 h-2 overflow-hidden rounded-full bg-[var(--border)]"
        role="progressbar"
        aria-valuenow={progress.answered}
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-label={`${progress.answered} of ${progress.total} answered`}
      >
        <div
          className="h-full rounded-full bg-[var(--pink)] transition-[width] duration-500"
          style={{
            width: `${progress.total === 0 ? 0 : Math.round((progress.answered / progress.total) * 100)}%`,
          }}
        />
      </div>

      {transferred.length > 0 ? (
        <section
          ref={stripRef}
          className="mt-8 scroll-mt-24 rounded-[18px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-4 py-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[12px] font-bold tracking-[0.18em] text-[var(--pink)] uppercase">
              From your inquiry
            </h2>
            {locked ? null : (
              <button
                type="button"
                className="min-h-11 shrink-0 text-sm font-bold text-[var(--pink-soft)]"
                onClick={() => setStripEditing((value) => !value)}
              >
                {stripEditing ? 'Done' : 'Fix something'}
              </button>
            )}
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            You already told us this when you inquired, so it is not in the
            questions below. If anything has changed, fix it here.
          </p>
          {stripEditing ? (
            <div className="mt-4 grid gap-5">
              {transferred.map((question) => (
                <div key={question.id}>
                  <p className="mb-1 text-sm font-bold">{question.label}</p>
                  <QuestionControl question={question} />
                </div>
              ))}
            </div>
          ) : (
            <dl className="mt-3 grid gap-2">
              {transferred.map((question) => (
                <div key={question.id} className="flex gap-3 text-sm">
                  <dt className="w-32 shrink-0 text-[var(--text-muted)]">
                    {question.rail}
                  </dt>
                  <dd className="min-w-0">{stripValue(planning, question)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ) : null}

      {groups.map((group) => (
        <section key={group} className="mt-8">
          <h2 className="text-[12px] font-bold tracking-[0.18em] text-[var(--pink)] uppercase">
            {group}
          </h2>
          <div className="mt-3 grid gap-3">
            {cardQuestions
              .filter((question) => question.group === group)
              .map((question) => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  expanded={expanded === question.id}
                  onToggle={() =>
                    setChosen(expanded === question.id ? '' : question.id)
                  }
                  cardRef={(node) => {
                    cardRefs.current[question.id] = node
                  }}
                />
              ))}
          </div>
        </section>
      ))}

      <div className="mt-10 flex flex-col gap-3 min-[1024px]:flex-row min-[1024px]:items-center">
        <button
          type="button"
          className="inline-flex min-h-[54px] items-center justify-center rounded-[18px] bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d]"
          onClick={() => void navigate({ to: '/portal/review' })}
        >
          Review & send
        </button>
        <button
          type="button"
          className="min-h-11 text-sm text-white underline"
          onClick={() => void navigate({ to: '/portal' })}
        >
          Back to your plan
        </button>
      </div>
    </PortalColumns>
  )
}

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

/** How a transferred answer reads in the "From your inquiry" strip. */
function stripValue(planning: Planning, question: Question): string {
  const value = textValue(planning, question.id).trim()
  if (question.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return `${MONTHS[(month ?? 1) - 1]} ${day}, ${year}`
  }
  return value
}

function QuestionCard({
  question,
  expanded,
  onToggle,
  cardRef,
}: {
  question: Question
  expanded: boolean
  onToggle: () => void
  cardRef: (node: HTMLElement | null) => void
}) {
  const { page, planning, locked, ceremonyOnly } = usePortal()
  const filled = questionAnswered(planning, question, ceremonyOnly)
  const summary = railSummary(planning, question, ceremonyOnly)
  const line = djLine(planning, question)
  const answeredBy = planning.answerMeta[question.id]?.by ?? ''
  const stuckSubject = `Portal question — ${question.label} (${pairNames(page.partnerOne, page.partnerTwo)}, ${longDate(page.eventDate) ?? page.eventDate})`
  const stuckHref = `mailto:${PUBLIC_EMAIL}?subject=${encodeURIComponent(stuckSubject)}&body=${encodeURIComponent("Hi Martin — I'm stuck on this one: ")}`
  return (
    <article
      ref={cardRef}
      className={`scroll-mt-24 rounded-[18px] border-[1.5px] bg-[var(--surface)] ${
        expanded ? 'border-[var(--pink)]' : 'border-[var(--border)]'
      }`}
    >
      <button
        type="button"
        className="flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span
          className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${
            filled ? 'bg-[var(--pink)]' : 'border border-[var(--border-strong)]'
          }`}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{question.label}</span>
          {!expanded ? (
            <span className="mt-0.5 block truncate text-sm text-[var(--text-muted)]">
              {filled
                ? `${summary || 'Answered'}${answeredBy ? ` — ${answeredBy}` : ''}`
                : 'Not answered yet — tap to open'}
            </span>
          ) : null}
        </span>
        <span
          className="mt-0.5 shrink-0 text-[var(--text-muted)]"
          aria-hidden="true"
        >
          {expanded ? '▾' : '▸'}
        </span>
      </button>
      {expanded ? (
        <div className="px-4 pb-4">
          {question.helper ? (
            <p className="mb-3 text-sm text-[var(--text-muted)]">
              {question.helper}
            </p>
          ) : null}
          <QuestionControl question={question} />
          {line ? (
            <DjBubble
              text={line}
              reserve={Boolean(
                question.djNote ||
                question.djReplies ||
                question.id === 'genres',
              )}
            />
          ) : null}
          {locked ? null : (
            <p className="mt-3 text-[13px] text-[var(--text-muted)]">
              Saved as you go — tap the question again to close it.{' '}
              <a className="underline" href={stuckHref}>
                Stuck? Ask Martin
              </a>
            </p>
          )}
        </div>
      ) : null}
    </article>
  )
}
