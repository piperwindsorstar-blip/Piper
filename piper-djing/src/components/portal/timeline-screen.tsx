import { DndContext, closestCenter } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { momentFilled, momentKind } from '../../lib/crm/planning.ts'
import type { TimelineRow } from '../../lib/crm/planning.ts'
import {
  answeredLabel,
  djLine,
  momentSummary,
} from '../../lib/portal/progress.ts'
import { timelineQuestions } from '../../lib/portal/questions.ts'
import type { Question } from '../../lib/portal/questions.ts'
import { DjBubble } from './dj-bubble.tsx'
import { MomentEditor } from './moment-editors.tsx'
import { useListSensors } from './ordered-moments.tsx'
import { MobileQuestionBar, PortalColumns } from './portal-chrome.tsx'
import { usePortal } from './portal-state.tsx'
import { QuestionRail } from './rail.tsx'

type Item = { row: TimelineRow; index: number; question: Question }

/**
 * The timeline as a builder, not a questionnaire: the whole day on one
 * screen, grouped by part of the day. Each moment is a card showing its
 * time, what is set, and whether it is done; tapping opens the same
 * editor the old one-question flow used, right inside the card. Order
 * changes by drag handle or the Move buttons, moments the couple is not
 * having fold away with an undo, and their own moments add at the end
 * of a group — the same operations the rail offered, on the cards
 * themselves.
 */
export function TimelineScreen() {
  const { page, planning, locked } = usePortal()
  const master = page.master
  const q = useRouterState({
    select: (state) => {
      const search = state.location.search as { q?: string }
      return typeof search.q === 'string' ? search.q : ''
    },
  })
  const questions = useMemo(
    () => timelineQuestions(planning, master),
    [planning, master],
  )
  const items = useMemo<Item[]>(
    () =>
      planning.timeline.flatMap((row, index) => {
        const question = questions.find(
          (item) => item.timelineIndex === index,
        )
        return question ? [{ row, index, question }] : []
      }),
    [planning.timeline, questions],
  )
  const [openId, setOpenId] = useState<string | null>(null)

  // A link carrying ?q= (the checklist, the rail, the review) opens that
  // moment's card.
  useEffect(() => {
    if (!q) return
    if (items.some((item) => item.question.id === q)) setOpenId(q)
  }, [q, items])

  useEffect(() => {
    if (!openId) return
    const el = document.querySelector(`[data-moment-q="${openId}"]`)
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [openId ])

  const shown = items.filter((item) => !item.row.hidden)
  const setCount = shown.filter((item) => momentFilled(item.row)).length
  const total = shown.length
  const percent = total ? Math.round((setCount / total) * 100) : 0

  const groups = useMemo(() => {
    const order: string[] = []
    for (const item of items) {
      if (!order.includes(item.row.section)) order.push(item.row.section)
    }
    return order.map((section) => ({
      section,
      items: items.filter((item) => item.row.section === section),
    }))
  }, [items])

  return (
    <PortalColumns
      railTitle="Timeline"
      railSubtitle={answeredLabel(planning, master, 'timeline')}
      rail={<QuestionRail section="timeline" currentId={openId ?? ''} />}
    >
      <MobileQuestionBar
        section="Timeline"
        subsection=""
        count={`${setCount} of ${total} moments set`}
        current="timeline"
      />
      <p className="hidden text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase min-[1024px]:block">
        Timeline
      </p>
      <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-[64px]">
        Your day, in order.
      </h1>
      <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
        Tap a moment to open it. Drag the handle — or use Move up and Move
        down — to change the order. Not having one? Open it and choose “Not
        part of our day”.
      </p>
      <div className="mt-6 flex items-center gap-4">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--line)]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={setCount}
          aria-label="Moments set"
        >
          <div
            className="h-full bg-[var(--pink)] transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="shrink-0 text-sm text-[var(--text-muted)]">
          {`${setCount} of ${total} moments set`}
        </p>
      </div>
      {locked ? (
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          This plan is locked. You can read it, and you can ask for a change
          from the review.
        </p>
      ) : null}
      <div className="mt-4">
        {groups.map((group) => (
          <MomentGroup
            key={group.section}
            section={group.section}
            items={group.items}
            openId={openId}
            setOpenId={setOpenId}
          />
        ))}
      </div>
      <div className="mt-10 flex flex-col gap-3 min-[1024px]:flex-row min-[1024px]:items-center">
        <Link
          to="/portal/review"
          className="inline-flex min-h-[54px] w-full items-center justify-center rounded-[18px] bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d] min-[1024px]:min-h-[60px] min-[1024px]:w-auto"
        >
          Review &amp; send
        </Link>
        <Link
          to="/portal"
          className="inline-flex min-h-11 items-center justify-center text-sm underline min-[1024px]:ml-2"
        >
          Back to your plan
        </Link>
      </div>
    </PortalColumns>
  )
}

function MomentGroup({
  section,
  items,
  openId,
  setOpenId,
}: {
  section: string
  items: Item[]
  openId: string | null
  setOpenId: (id: string | null) => void
}) {
  const { planning, reorderTimeline, addMoment, editTimeline, locked } =
    usePortal()
  const sensors = useListSensors()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const shown = items.filter((item) => !item.row.hidden)
  const hidden = items.filter((item) => item.row.hidden)
  const customs = planning.timeline.filter(
    (row) => row.presetKey === '',
  ).length

  function onDragEnd(event: DragEndEvent) {
    const overId = event.over ? String(event.over.id) : ''
    const activeId = String(event.active.id)
    if (!overId || activeId === overId) return
    reorderTimeline(section, activeId, overId)
  }

  function move(id: string, direction: -1 | 1) {
    const ids = shown.map((item) => item.row.id)
    const index = ids.indexOf(id)
    const target = ids[index + direction]
    if (!target) return
    reorderTimeline(section, id, target)
  }

  return (
    <section aria-label={section}>
      <h2 className="mt-8 text-[12px] font-bold tracking-[0.18em] text-[var(--pink)] uppercase">
        {section}
      </h2>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <SortableContext
          items={shown.map((item) => item.row.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="grid gap-2">
            {shown.map((item, index) => (
              <MomentCard
                key={item.row.id}
                item={item}
                open={openId === item.question.id}
                onToggle={() =>
                  setOpenId(openId === item.question.id ? null : item.question.id)
                }
                first={index === 0}
                last={index === shown.length - 1}
                onMove={move}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {hidden.map((item) => {
        const name = item.row.label.trim() || item.row.activity
        return (
          <div
            key={item.row.id}
            className="mt-2 flex min-h-[56px] items-center justify-between gap-3 rounded-[18px] border-[1.5px] border-[var(--border)] px-4 opacity-70"
          >
            <p className="min-w-0 truncate text-base text-[var(--text-muted)]">
              {name}
              <span className="text-sm"> · Not part of our day</span>
            </p>
            <button
              type="button"
              className="min-h-11 shrink-0 text-sm font-bold text-[var(--pink-soft)] underline"
              disabled={locked}
              onClick={() => editTimeline(item.index, { hidden: false })}
            >
              Undo
            </button>
          </div>
        )
      })}
      {!locked && customs < 12 ? (
        adding ? (
          <form
            className="mt-3 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (!name.trim()) return
              addMoment(section, name)
              setName('')
              setAdding(false)
            }}
          >
            <label className="block">
              <span className="sr-only">Moment name</span>
              <input
                className="portal-input"
                value={name}
                placeholder="Unity candle"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="min-h-11 text-left text-sm font-bold text-[var(--pink-soft)]"
              disabled={name.trim() === ''}
            >
              Add this moment
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="mt-2 min-h-11 text-left text-sm text-[var(--text-muted)]"
            onClick={() => setAdding(true)}
          >
            + Add your own moment
          </button>
        )
      ) : null}
    </section>
  )
}

function MomentCard({
  item,
  open,
  onToggle,
  first,
  last,
  onMove,
}: {
  item: Item
  open: boolean
  onToggle: () => void
  first: boolean
  last: boolean
  onMove: (id: string, direction: -1 | 1) => void
}) {
  const { planning, locked, editTimeline, removeMoment } = usePortal()
  const { row, question } = item
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id, disabled: locked })
  const name = row.label.trim() || row.activity
  const filled = momentFilled(row)
  const kind = momentKind(row.presetKey)
  const time = row.time.trim()
  const sub =
    kind === 'time'
      ? ''
      : kind === 'time-notes'
        ? row.notes.trim()
          ? 'Notes set'
          : 'Add a note'
        : momentSummary(row)
  const line = open ? djLine(planning, question) : ''
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'relative z-10' : undefined}
      data-moment-q={question.id}
    >
      <div
        className={`rounded-[18px] border-[1.5px] px-3 py-2 ${
          open
            ? 'border-[var(--pink)] bg-[var(--pink-tint)]'
            : 'border-[var(--border)] bg-[var(--surface)]'
        }`}
      >
        <div className="flex items-start gap-2">
          <button
            type="button"
            className="mt-1 grid h-10 w-8 shrink-0 touch-none place-items-center text-[var(--text-faint)]"
            aria-label={`Drag ${name}`}
            disabled={locked}
            {...attributes}
            {...listeners}
          >
            <GripIcon />
          </button>
          <button
            type="button"
            className="flex min-w-0 flex-1 items-start gap-3 py-1 text-left"
            aria-expanded={open}
            onClick={onToggle}
          >
            <span
              className={`mt-2 h-3 w-3 shrink-0 rounded-full ${
                filled
                  ? 'bg-[var(--pink)]'
                  : 'border border-[var(--border-strong)]'
              }`}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-bold">
                {time ? (
                  <span className="text-[var(--pink-soft)]">{`[${time}] `}</span>
                ) : null}
                {name}
              </span>
              {sub ? (
                <span className="mt-0.5 block truncate text-sm text-[var(--text-muted)]">
                  {sub}
                </span>
              ) : null}
            </span>
            <span
              className="mt-1 shrink-0 text-sm text-[var(--text-muted)]"
              aria-hidden="true"
            >
              {open ? '▾' : '▸'}
            </span>
          </button>
        </div>
        {open ? (
          <div className="px-2 pt-2 pb-3">
            <label className="block">
              <span className="sr-only">Moment name</span>
              <input
                className="portal-input"
                value={row.label}
                placeholder={row.activity}
                disabled={locked}
                aria-label="Moment name"
                onChange={(event) =>
                  editTimeline(item.index, { label: event.target.value })
                }
              />
            </label>
            <label className="mt-3 block">
              <span className="sr-only">Time</span>
              <input
                className="portal-input"
                value={row.time}
                placeholder="Time: 6:10 pm"
                disabled={locked}
                aria-label="Time"
                onChange={(event) =>
                  editTimeline(item.index, { time: event.target.value })
                }
              />
            </label>
            <div className="mt-3">
              <MomentEditor question={question} disabled={locked} bare />
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-[var(--border)] pt-2">
              <button
                type="button"
                className="min-h-11 text-sm text-[var(--text-muted)] underline disabled:opacity-40"
                disabled={locked || first}
                onClick={() => onMove(row.id, -1)}
              >
                Move up
              </button>
              <button
                type="button"
                className="min-h-11 text-sm text-[var(--text-muted)] underline disabled:opacity-40"
                disabled={locked || last}
                onClick={() => onMove(row.id, 1)}
              >
                Move down
              </button>
              {row.presetKey === '' ? (
                <button
                  type="button"
                  className="min-h-11 text-sm text-[var(--text-muted)] underline"
                  disabled={locked}
                  onClick={() => removeMoment(row.id)}
                >
                  Delete this moment
                </button>
              ) : (
                <button
                  type="button"
                  className="min-h-11 text-sm text-[var(--text-muted)] underline"
                  disabled={locked}
                  onClick={() => editTimeline(item.index, { hidden: true })}
                >
                  Not part of our day
                </button>
              )}
            </div>
            {line ? <DjBubble text={line} /> : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function GripIcon() {
  return (
    <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true">
      {[3, 9, 15].map((y) => (
        <g key={y}>
          <circle cx="4" cy={y} r="1.4" fill="currentColor" />
          <circle cx="10" cy={y} r="1.4" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}
