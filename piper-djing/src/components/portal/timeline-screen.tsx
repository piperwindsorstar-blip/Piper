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
import {
  CUSTOM_MOMENT_MAX,
  DAY_CHAPTERS,
  dayChapters,
  entryHasSong,
  isCeremonyPackage,
  momentChipTime,
  momentFilled,
  momentKind,
  timeChipLabel,
} from '../../lib/crm/planning.ts'
import type { DayChapter, TimelineRow } from '../../lib/crm/planning.ts'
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

type Item = { row: TimelineRow; index: number; question: Question }

type Entry =
  | { kind: 'moment'; item: Item }
  | { kind: 'anchor'; row: TimelineRow; index: number }

/**
 * The timeline as one day, top to bottom: the whole day on a single
 * line, grouped into the chapters couples think in (Ceremony, Cocktail
 * hour, Reception, Dancing — display only, the stored parts of the day
 * do not change). A moment's chapter comes from what the moment is, not
 * where it sits in the stored order: speeches stored after the bouquet
 * toss still show under Reception. Every moment sits on the line
 * with its time in one aligned chip column; tapping a card opens its
 * editor inside the card. Order changes by drag handle or the Move
 * buttons, moments the couple is not having fold away with an undo,
 * and their own moments add at the end of the day.
 */
export function TimelineScreen() {
  const { page, planning, locked } = usePortal()
  const master = page.master
  // The Aisle: the day line is the ceremony and nothing after it. The
  // rest of the plan stays stored untouched — only the view filters.
  const ceremonyOnly = isCeremonyPackage(page.packageId)
  const q = useRouterState({
    select: (state) => {
      const search = state.location.search as { q?: string }
      return typeof search.q === 'string' ? search.q : ''
    },
  })
  const questions = useMemo(
    () => timelineQuestions(planning, master, ceremonyOnly),
    [planning, master, ceremonyOnly],
  )
  const items = useMemo<Item[]>(
    () =>
      planning.timeline.flatMap((row, index) => {
        const question = questions.find((item) => item.timelineIndex === index)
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
  }, [openId])

  const shown = items.filter((item) => !item.row.hidden)
  const setCount = shown.filter((item) => momentFilled(item.row)).length
  const total = shown.length
  const percent = total ? Math.round((setCount / total) * 100) : 0

  // Chapters by kind over the visible day (anchors included), and the
  // stored-section blocks the drag-and-drop still works within. Inside
  // a block, entries group under their chapter in day order — the
  // Reception block holds both the Reception chapter (entrances, first
  // dance, speeches, parent dances) and the Dancing chapter, and kind
  // decides which, never the stored slot.
  const blocks = useMemo(() => {
    const visibleRows = planning.timeline.filter((row) => !row.hidden)
    const chapters = dayChapters(visibleRows)
    const chapterOf = new Map<string, DayChapter>()
    visibleRows.forEach((row, index) => {
      chapterOf.set(row.id, chapters[index] ?? 'Ceremony')
    })
    const itemById = new Map(items.map((item) => [item.row.id, item]))
    const order: string[] = []
    for (const row of planning.timeline) {
      if (!order.includes(row.section)) order.push(row.section)
    }
    return order.map((section) => {
      const entries: Entry[] = []
      const hiddenAnchors: Array<{ row: TimelineRow; index: number }> = []
      planning.timeline.forEach((row, index) => {
        if (row.section !== section) return
        if (momentKind(row.presetKey) === 'anchor') {
          // A hidden anchor folds away like any other moment the
          // couple is not having — it never renders on the day line.
          if (row.hidden) hiddenAnchors.push({ row, index })
          else entries.push({ kind: 'anchor', row, index })
        } else {
          const item = itemById.get(row.id)
          if (item && !item.row.hidden) entries.push({ kind: 'moment', item })
        }
      })
      const chapterOfEntry = (entry: Entry): DayChapter =>
        chapterOf.get(
          entry.kind === 'anchor' ? entry.row.id : entry.item.row.id,
        ) ?? 'Ceremony'
      const groups = DAY_CHAPTERS.filter(
        (chapter) => !ceremonyOnly || chapter === 'Ceremony',
      ).map((chapter) => ({
        chapter,
        entries: entries.filter((entry) => chapterOfEntry(entry) === chapter),
      })).filter((group) => group.entries.length > 0)
      return {
        section,
        groups,
        // Both anchors live outside the Ceremony chapter, so a
        // ceremony-only day line never folds them away on screen.
        hiddenAnchors: ceremonyOnly ? [] : hiddenAnchors,
        items: items.filter((item) => item.row.section === section),
      }
    }).filter(
      (block) =>
        block.groups.length > 0 ||
        block.hiddenAnchors.length > 0 ||
        block.items.some((item) => item.row.hidden),
    )
  }, [items, planning.timeline, ceremonyOnly])

  return (
    // No rail on this page: the day line already is the whole list, and
    // the old section-grouped question rail beside it read as a second,
    // legacy timeline (Ceremony / Cocktail time / Reception). One
    // timeline on the page. The rail component itself stays — the
    // Details and Music screens still use it.
    <PortalColumns
      railTitle="Timeline"
      railSubtitle={answeredLabel(planning, master, 'timeline', ceremonyOnly)}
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
        One screen, top to bottom — that&rsquo;s your whole day. Fill in the
        times you know and skip what you don&rsquo;t. It saves as you go: tap a
        moment to open it, drag the handle — or use Move up and Move down — to
        change the order.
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
      <div className="mt-2">
        {blocks.map((block) => (
          <MomentGroup
            key={block.section}
            section={block.section}
            items={block.items}
            groups={block.groups}
            hiddenAnchors={block.hiddenAnchors}
            openId={openId}
            setOpenId={setOpenId}
          />
        ))}
        <DayAdd items={items} />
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

function ChapterHeader({ chapter }: { chapter: DayChapter }) {
  return (
    // The heading itself stays exposed: it is the only place the
    // chapter (Dancing included) is named, for screen readers and
    // snapshots alike. Only the layout spacers are decorative.
    <div className="flex items-baseline gap-[10px]">
      <div className="w-[62px] shrink-0" aria-hidden="true" />
      <div className="w-[14px] shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 items-baseline gap-2 pt-5 pb-1">
        <h2 className="shrink-0 text-[12px] font-bold tracking-[0.16em] whitespace-nowrap text-[var(--gold)] uppercase">
          {chapter}
        </h2>
      </div>
    </div>
  )
}

type ChapterGroupData = {
  chapter: DayChapter
  entries: Entry[]
}

function MomentGroup({
  section,
  items,
  groups,
  hiddenAnchors,
  openId,
  setOpenId,
}: {
  section: string
  items: Item[]
  groups: ChapterGroupData[]
  hiddenAnchors: Array<{ row: TimelineRow; index: number }>
  openId: string | null
  setOpenId: (id: string | null) => void
}) {
  const { editTimeline, locked } = usePortal()
  const hidden = items.filter((item) => item.row.hidden)

  return (
    // No region label: a stored-section block is not a chapter (the
    // Reception block holds the Dancing chapter too), so naming it
    // as a landmark would misdescribe its contents. The chapter
    // headings inside carry the structure couples actually see.
    <section className="relative">
      {/* The day line itself: one thread down the whole part of the day. */}
      <div
        className="absolute top-0 bottom-0 left-[78px] w-[2px] bg-[var(--line)]"
        aria-hidden="true"
      />
      {groups.map((group) => (
        <ChapterGroup
          key={group.chapter}
          section={section}
          group={group}
          openId={openId}
          setOpenId={setOpenId}
        />
      ))}
      {hidden.map((item) => {
        const name = item.row.label.trim() || item.row.activity
        return (
          <div key={item.row.id} className="relative mt-2 flex gap-[10px]">
            <div className="w-[62px] shrink-0" />
            <div className="relative w-[14px] shrink-0">
              <span
                className="absolute top-[22px] left-[1px] h-3 w-3 rounded-full border-2 border-[var(--border-strong)] bg-[var(--bg)]"
                aria-hidden="true"
              />
            </div>
            <div className="flex min-h-[56px] min-w-0 flex-1 items-center justify-between gap-3 rounded-[18px] border-[1.5px] border-[var(--border)] px-4 opacity-70">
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
          </div>
        )
      })}
      {hiddenAnchors.map(({ row, index }) => (
        <div key={row.id} className="relative mt-2 flex gap-[10px]">
          <div className="w-[62px] shrink-0" />
          <div className="relative w-[14px] shrink-0">
            <span
              className="absolute top-[22px] left-[1px] h-3 w-3 rounded-full border-2 border-[var(--border-strong)] bg-[var(--bg)]"
              aria-hidden="true"
            />
          </div>
          <div className="flex min-h-[56px] min-w-0 flex-1 items-center justify-between gap-3 rounded-[18px] border-[1.5px] border-[var(--border)] px-4 opacity-70">
            <p className="min-w-0 truncate text-base text-[var(--text-muted)]">
              {row.activity}
              <span className="text-sm"> · Not part of our day</span>
            </p>
            <button
              type="button"
              className="min-h-11 shrink-0 text-sm font-bold text-[var(--pink-soft)] underline"
              disabled={locked}
              onClick={() => editTimeline(index, { hidden: false })}
            >
              Undo
            </button>
          </div>
        </div>
      ))}
    </section>
  )
}

/**
 * One chapter of the day inside its stored-section block: its header,
 * then its moments in stored order. Drag and Move work inside the
 * chapter — reordering changes the stored order, and the chapter a
 * preset belongs to never changes with it, because kind decides that.
 */
function ChapterGroup({
  section,
  group,
  openId,
  setOpenId,
}: {
  section: string
  group: ChapterGroupData
  openId: string | null
  setOpenId: (id: string | null) => void
}) {
  const { reorderTimeline } = usePortal()
  const sensors = useListSensors()
  const shown = group.entries.flatMap((entry) =>
    entry.kind === 'moment' ? [entry.item] : [],
  )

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
    <div className="relative">
      <ChapterHeader chapter={group.chapter} />
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <SortableContext
          items={shown.map((item) => item.row.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="relative grid grid-cols-[minmax(0,1fr)] gap-2">
            {group.entries.map((entry) => {
              if (entry.kind === 'anchor') {
                return (
                  <AnchorRow
                    key={entry.row.id}
                    row={entry.row}
                    index={entry.index}
                  />
                )
              }
              const item = entry.item
              const index = shown.findIndex(
                (candidate) => candidate.row.id === item.row.id,
              )
              return (
                <MomentCard
                  key={item.row.id}
                  item={item}
                  open={openId === item.question.id}
                  onToggle={() =>
                    setOpenId(
                      openId === item.question.id ? null : item.question.id,
                    )
                  }
                  first={index === 0}
                  last={index === shown.length - 1}
                  onMove={move}
                />
              )
            })}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  )
}

/**
 * The one add button for the whole day, at the end of the line. It asks
 * where the new moment goes — "After: [a moment]" — instead of dropping
 * it at the end and leaving a phone-length drag. The bouquet toss is
 * the default: it is where couples' own moments have always landed.
 */
const START_OF_DAY = '__start__'

function DayAdd({ items }: { items: Item[] }) {
  const { planning, addMomentAfter, addMomentFirst, locked } = usePortal()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [afterId, setAfterId] = useState('')
  const customs = planning.timeline.filter((row) => row.presetKey === '').length
  if (locked) return null
  if (customs >= CUSTOM_MOMENT_MAX)
    return (
      <div className="relative mt-2 flex gap-[10px]">
        <div className="w-[62px] shrink-0" />
        <div className="w-[14px] shrink-0" />
        <p
          className="min-w-0 flex-1 pt-3 text-sm text-[var(--text-muted)]"
          role="status"
        >
          {`That's ${CUSTOM_MOMENT_MAX} moments of your own — that's the most the day holds. Take one off to add another.`}
        </p>
      </div>
    )
  const options = items.filter((item) => !item.row.hidden)
  const fallback =
    options.find((item) => item.row.presetKey === 'bouquet') ??
    options[options.length - 1]
  const chosen =
    afterId === START_OF_DAY
      ? START_OF_DAY
      : options.some((item) => item.row.id === afterId)
        ? afterId
        : (fallback?.row.id ?? '')
  return (
    <div className="relative mt-2 flex gap-[10px]">
      <div className="w-[62px] shrink-0" />
      <div className="relative w-[14px] shrink-0">
        <span
          className="absolute top-[15px] left-[1px] h-3 w-3 rounded-full border-2 border-[var(--border-strong)] bg-[var(--bg)]"
          aria-hidden="true"
        />
      </div>
      <div className="min-w-0 flex-1">
        {adding ? (
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (!name.trim() || !chosen) return
              if (chosen === START_OF_DAY) addMomentFirst(name)
              else addMomentAfter(chosen, name)
              setName('')
              setAdding(false)
            }}
          >
            <label className="block">
              <span className="sr-only">Moment name</span>
              <input
                className="portal-input"
                value={name}
                placeholder="Unity candle, shoe game, anniversary dance..."
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <span className="shrink-0 text-[var(--text-muted)]">After:</span>
              <select
                className="portal-input min-w-0 flex-1"
                value={chosen}
                onChange={(event) => setAfterId(event.target.value)}
              >
                <option value={START_OF_DAY}>Start of the day</option>
                {options.map((item) => (
                  <option key={item.row.id} value={item.row.id}>
                    {item.row.label.trim() || item.row.activity}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                className="min-h-11 rounded-full bg-[var(--pink)] px-5 text-sm font-bold text-[#0d0d0d]"
                disabled={name.trim() === ''}
              >
                Add this moment
              </button>
              <button
                type="button"
                className="min-h-11 text-sm text-[var(--text-muted)] underline"
                onClick={() => setAdding(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="min-h-11 text-left text-sm text-[var(--text-muted)]"
            onClick={() => setAdding(true)}
          >
            + Add your own moment
          </button>
        )}
      </div>
    </div>
  )
}

function TimeChip({ row }: { row: TimelineRow }) {
  const raw = row.time.trim()
  const tidy = timeChipLabel(raw)
  if (!raw) {
    return (
      <div
        className="w-[62px] shrink-0 pt-[13px] text-right text-[13px] text-[var(--text-faint)]"
        aria-hidden="true"
      >
        {momentChipTime(row)}
      </div>
    )
  }
  return (
    <div
      className={`w-[62px] shrink-0 pt-[13px] text-right text-[13px] font-bold break-words ${
        tidy ? 'text-[var(--pink-soft)]' : 'text-[var(--text-muted)]'
      }`}
      title={tidy && tidy !== raw ? raw : undefined}
    >
      {momentChipTime(row)}
    </div>
  )
}

const ANCHOR_HINTS: Record<string, string> = {
  'photos-anchor': 'while your guests are at cocktail hour',
  'dinner-anchor': 'the music while you eat',
}

/**
 * A time marker, not a moment: one faint dashed line on the day line.
 * No card, no editor, nothing to fill in but the time — and it never
 * counts toward the couple's progress.
 */
function AnchorRow({ row, index }: { row: TimelineRow; index: number }) {
  const { editTimeline, locked } = usePortal()
  const raw = row.time.trim()
  const tidy = timeChipLabel(raw)
  return (
    <div className="flex items-stretch gap-[10px]">
      <div
        className={`w-[62px] shrink-0 pt-[13px] text-right text-[13px] font-bold break-words ${
          raw
            ? tidy
              ? 'text-[var(--gold)]'
              : 'text-[var(--text-muted)]'
            : 'text-[var(--text-faint)]'
        }`}
        // A set anchor time is real content, like a moment's — the
        // moment TimeChip leaves its filled state exposed, and this
        // chip hid it in every state (the Dec 15 aria sweep). Only
        // the empty placeholder is hidden, matching TimeChip.
        aria-hidden={!raw ? true : undefined}
      >
        {momentChipTime(row)}
      </div>
      <div className="relative w-[14px] shrink-0">
        <span
          className="absolute top-[15px] left-[1px] h-3 w-3 rounded-full border-2 border-[var(--gold)] bg-[var(--bg)]"
          aria-hidden="true"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-[var(--border-strong)] px-3 py-2">
        <p className="min-w-[110px] flex-1 truncate text-sm text-[var(--text-muted)]">
          {row.presetKey === 'dinner-anchor' ? (
            // The dinner playlist lives in Music now — the old
            // per-part playlist boxes retired into the one Playlists
            // question — so the marker's name points there. (Its time
            // stays a plain input: the chip on a marker is for typing.)
            <Link
              to="/portal/music"
              search={{ q: 'playlists' }}
              className="font-bold text-[var(--gold)] underline"
            >
              {row.activity}
            </Link>
          ) : (
            <span className="font-bold text-[var(--gold)]">
              {row.activity}
            </span>
          )}
          {` — ${ANCHOR_HINTS[row.presetKey] ?? ''}`}
        </p>
        <label className="shrink-0">
          <span className="sr-only">{`${row.activity} time`}</span>
          <input
            className="w-[92px] rounded-[10px] border border-[var(--border)] bg-transparent px-2 py-1 text-right text-[13px] font-bold text-[var(--gold)] placeholder:font-normal placeholder:text-[var(--text-faint)]"
            value={row.time}
            placeholder="add a time"
            disabled={locked}
            onChange={(event) =>
              editTimeline(index, { time: event.target.value })
            }
          />
        </label>
        <button
          type="button"
          className="ml-auto shrink-0 text-xs text-[var(--text-faint)] underline"
          disabled={locked}
          onClick={() => editTimeline(index, { hidden: true })}
        >
          Not part of our day
        </button>
      </div>
    </div>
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
  const [renaming, setRenaming] = useState(false)
  const custom = row.presetKey === ''
  const name = row.label.trim() || row.activity
  const filled = momentFilled(row)
  const kind = momentKind(row.presetKey)
  // Guest arrival is answered by its time (the chip carries it); the
  // sub-line is where its optional songs show, as a count. Cocktail
  // hour keeps its notes signal first, with the same count behind it.
  const timedSongs =
    kind === 'time' || kind === 'time-notes'
      ? (entryHasSong(row) ? 1 : 0) +
        row.entries.filter(entryHasSong).length
      : 0
  const songCount =
    timedSongs === 1 ? '1 song' : timedSongs > 1 ? `${timedSongs} songs` : ''
  const sub =
    kind === 'time'
      ? songCount
      : kind === 'time-notes'
        ? row.notes.trim()
          ? 'Notes set'
          : songCount || 'Add a note'
        : momentSummary(row)
  const line = open ? djLine(planning, question) : ''
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'relative z-10' : undefined}
      data-moment-q={question.id}
    >
      <div className="flex items-stretch gap-[10px]">
        <TimeChip row={row} />
        <div className="relative w-[14px] shrink-0">
          <span
            className={`absolute top-[15px] left-[1px] h-3 w-3 rounded-full ${
              filled
                ? 'bg-[var(--pink)]'
                : 'border-2 border-[var(--border-strong)] bg-[var(--bg)]'
            }`}
            aria-hidden="true"
          />
        </div>
        <div
          className={`min-w-0 flex-1 rounded-[18px] border-[1.5px] px-3 py-2 ${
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
              onClick={() => {
                // The title itself is the rename: tapping it on an open
                // card swaps in the name box, so renaming never needs a
                // full-width field of its own. The chevron closes.
                if (open && !custom) setRenaming(true)
                else onToggle()
              }}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-bold">
                  {name}
                </span>
                {sub ? (
                  <span className="mt-0.5 block truncate text-sm text-[var(--text-muted)]">
                    {sub}
                  </span>
                ) : null}
              </span>
            </button>
            <button
              type="button"
              className="mt-1 shrink-0 text-sm text-[var(--text-muted)]"
              aria-label={open ? `Close ${name}` : `Open ${name}`}
              aria-expanded={open}
              onClick={onToggle}
            >
              {open ? '▾' : '▸'}
            </button>
          </div>
          {open ? (
            <div className="px-2 pt-2 pb-3">
              {custom || renaming ? (
                <label className="block">
                  <span className="sr-only">Moment name</span>
                  <input
                    className="portal-input"
                    value={row.label}
                    placeholder={row.activity}
                    disabled={locked}
                    aria-label="Moment name"
                    autoFocus={renaming}
                    onChange={(event) =>
                      editTimeline(item.index, {
                        label: event.target.value,
                      })
                    }
                    onBlur={() => setRenaming(false)}
                  />
                </label>
              ) : null}
              <label className="mt-3 block">
                <span className="sr-only">Time</span>
                <input
                  className="portal-input"
                  value={row.time}
                  placeholder="Add a time"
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
                {!custom ? (
                  <button
                    type="button"
                    className="min-h-11 text-sm text-[var(--text-muted)] underline"
                    disabled={locked}
                    onClick={() => setRenaming(true)}
                  >
                    Rename
                  </button>
                ) : null}
                {custom ? (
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
