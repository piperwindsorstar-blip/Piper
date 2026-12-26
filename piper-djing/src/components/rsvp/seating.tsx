import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  MAX_ITEMS,
  MAX_SEATS,
  MAX_TABLES,
  ROOM_ITEMS,
  TABLE_SHAPES,
  addTables,
  assignGuest,
  autoArrange,
  crowdingWarning,
  enlargeRoomToFit,
  findFreeSpot,
  fitTableSize,
  formatLength,
  fromInches,
  guestsAt,
  isItemKind,
  isShape,
  newRoomItem,
  newTable,
  normalAngle,
  overlappingTables,
  removeTable,
  resizeRoom,
  resizeTable,
  resizeTableSides,
  seatParty,
  seatingProgress,
  sidesFor,
  tableLabel,
  tableNameProblem,
  tableSize,
  tableView,
  toInches,
  unseat,
  unseatedParties,
} from '../../lib/rsvp/seating.ts'
import type {
  FloorUnit,
  RoomItem,
  SeatTable,
  SeatableGuest,
  SeatingNotice,
  SeatingPlan,
  TableSides,
} from '../../lib/rsvp/seating.ts'
import {
  allergyParts,
  countingDietaryNote,
  preferencePills,
} from '../../lib/rsvp/model.ts'
import {
  dismissSeatingNotices,
  saveRsvpSeating,
  saveSeatingImage,
} from '../../lib/rsvp/rsvp.functions.ts'
import type { getRsvpSeating } from '../../lib/rsvp/rsvp.functions.ts'
import { SaveStatus, useAutosave } from './autosave.tsx'
import { FloorPlan } from './floor-plan.tsx'
import type { Selection } from './floor-plan.tsx'
import {
  PLAN_CONFLICT_MESSAGE,
  guardedPlanSave,
  seedPlanVersion,
  usePlanConflict,
} from './plan-save.ts'
import { SeatingPrintDialog } from './print.tsx'
import { rsvpButtonFit, rsvpGhostFit } from './shell.tsx'

export type SeatingData = NonNullable<
  Awaited<ReturnType<typeof getRsvpSeating>>
>

const smallField =
  'min-h-11 rounded-2xl border border-[var(--border-strong)] bg-[var(--field)] px-3 text-base text-[var(--text)] outline-none'
const iconButton =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] text-lg text-[var(--text-muted)] hover:border-[var(--pink)] hover:text-[var(--text)]'

let idCounter = 0
function newId(): string {
  idCounter += 1
  return `tbl-${Date.now().toString(36)}-${idCounter}`
}

/**
 * The seating guard's banner — the Manage shell's conflict banner in
 * the seating screen's own frame: a save from this page lost the race
 * to another phone or tab, nothing here overwrote anything, and the
 * page reloads at the newest version.
 */
function PlanConflictBanner() {
  const router = useRouter()
  const seatingConflict = usePlanConflict('seating')
  const imageConflict = usePlanConflict('seating-image')
  if (!seatingConflict && !imageConflict) return null
  return (
    <div
      role="alert"
      className="mb-5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4"
    >
      <p className="font-semibold">Changed on another phone or tab</p>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        This RSVP was just changed on another phone or tab, so the change
        you just made was not saved over it. You&apos;re looking at the
        newest version now — check it over, then make your change again.
      </p>
      <button
        type="button"
        className="mt-3 inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]"
        onClick={() => {
          void router.invalidate().then(() => window.location.reload())
        }}
      >
        Reload the newest version
      </button>
    </div>
  )
}

/**
 * A guest's dietary answers as their own marks — never merged into
 * the meal tag. Preferences get the soft mark they have always had;
 * an allergy gets a filled mark that leads with ALLERGY, because
 * every allergy is serious. A note that says nothing ("none") never
 * marks at all.
 */
function AllergyMark({ guest }: { guest: SeatableGuest }) {
  const prefs = (guest.dietaryPrefs ?? preferencePills(guest))
    .map((pill) => pill.trim())
    .filter(Boolean)
  const allergies = guest.dietaryAllergyPills
    ? [
        ...guest.dietaryAllergyPills,
        countingDietaryNote(guest.dietaryNote),
      ].filter(Boolean)
    : allergyParts(guest)
  return (
    <>
      {prefs.length > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-400/15 px-2 py-0.5 text-xs font-semibold text-rose-300 [.light_&]:text-rose-700">
          {`⚠ ${prefs.join(' · ')}`}
        </span>
      ) : null}
      {allergies.length > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white">
          {`⚠ ALLERGY · ${allergies.join(' · ')}`}
        </span>
      ) : null}
    </>
  )
}

export function SeatingChart({ data }: { data: SeatingData }) {
  const save = useServerFn(saveRsvpSeating)
  const dismiss = useServerFn(dismissSeatingNotices)
  const storeImage = useServerFn(saveSeatingImage)
  // The guard's seeds: the versions this page's saves are edited from.
  useEffect(() => {
    seedPlanVersion('seating', data.plan.version)
  }, [data.plan.version])
  useEffect(() => {
    seedPlanVersion('seating-image', data.imageVersion)
  }, [data.imageVersion])
  const [plan, setPlan] = useState<SeatingPlan>(data.plan)
  const [image, setImage] = useState(data.image)
  const [imageNote, setImageNote] = useState('')
  const [notices, setNotices] = useState<SeatingNotice[]>(data.plan.notices)
  const [problem, setProblem] = useState('')
  const [warn, setWarn] = useState('')
  /** One-step undo across the whole editor: the plan before the last change. */
  const undoRef = useRef<SeatingPlan | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [selection, setSelection] = useState<Selection>(null)
  const [selected, setSelected] = useState('')
  const [placing, setPlacing] = useState('')
  const [count, setCount] = useState('6')
  const [printing, setPrinting] = useState(false)
  const [roomOpen, setRoomOpen] = useState(false)
  /** The table-first screen is the front door; the floor plan lives behind Arrange room. */
  const [view, setView] = useState<'tables' | 'room'>('tables')
  const [openTableId, setOpenTableId] = useState('')
  /** The waiting party whose per-guest split list is open, if any. */
  const [splitPartyId, setSplitPartyId] = useState('')
  /**
   * The room view's "Seat whole party…" menu picked a table too small
   * for the party: the won't-fit exits showing for that pick, if any.
   * The tables view answers the same pick inline; the menu used to
   * just disable the table and dead-end the couple (S1, Dec 17, 2026).
   */
  const [fitPrompt, setFitPrompt] = useState<{
    partyId: string
    tableId: string
  } | null>(null)
  const [removeImageArmed, setRemoveImageArmed] = useState(false)
  const [arranged, setArranged] = useState(false)
  const [enlarge, setEnlarge] = useState(0)
  /** Bumped to make the floor plan zoom back to the tables. */
  const [fitKey, setFitKey] = useState(0)
  const planSpot = useRef<HTMLElement | null>(null)
  const planRef = useRef(plan)
  planRef.current = plan

  const guests: SeatableGuest[] = data.guests
  const byId = useMemo(
    () => new Map(guests.map((guest) => [guest.id, guest])),
    [guests],
  )
  const unit = plan.room.unit
  // The table-first derivations, from the same guest list the chart
  // renders — one progress number, one open table, the parties still
  // waiting for a seat.
  const progress = seatingProgress(guests, plan)
  const openTable =
    plan.tables.find((table) => table.id === openTableId) ?? plan.tables[0]
  const openView = openTable ? tableView(guests, plan, openTable.id) : null
  const waitingParties = unseatedParties(guests, plan)

  const autosave = useAutosave<SeatingPlan>(async (draft) => {
    const result = await guardedPlanSave('seating', (baseVersion, saveId) =>
      save({
        data: {
          tables: draft.tables,
          seats: draft.seats,
          room: draft.room,
          items: draft.items,
          baseVersion,
          saveId,
        },
      }),
    )
    if (!result.ok) {
      console.warn('[seating] save refused:', result.error)
      return {
        ok: false,
        error: result.error,
        conflict: 'conflict' in result && result.conflict === true,
      }
    }
    // The server moved guests sitting on a missing or doubled-up chair; show
    // what was saved, unless something newer has changed since.
    if (result.repaired > 0 && planRef.current.seats === draft.seats) {
      const fixed = { ...planRef.current, seats: result.plan.seats }
      planRef.current = fixed
      setPlan(fixed)
    }
    return { ok: true }
  })

  /** Every change goes through here: checked, shown, then saved shortly. */
  function commit(next: SeatingPlan, now = false) {
    if (next !== planRef.current) {
      undoRef.current = planRef.current
      setCanUndo(true)
    }
    planRef.current = next
    setPlan(next)
    setProblem('')
    const names = tableNameProblem(next.tables)
    if (names) {
      autosave.hold(names)
      return
    }
    if (now) autosave.flush(next)
    else autosave.schedule(next)
  }

  /** Takes back the last change, whatever it was, and saves the restore. */
  function undo() {
    const previous = undoRef.current
    if (!previous) return
    undoRef.current = null
    setCanUndo(false)
    setWarn('')
    planRef.current = previous
    setPlan(previous)
    setProblem('')
    autosave.flush(previous)
  }

  function change(
    result:
      | { ok: true; plan: SeatingPlan; warning?: string }
      | { ok: false; error: string },
  ) {
    if (!result.ok) {
      setProblem(result.error)
      return false
    }
    commit(result.plan)
    setWarn(result.warning ?? '')
    return true
  }

  /** One more table, placed on clear floor when there is any — both views share it. */
  function addOneTable() {
    const current = planRef.current
    const clear = findFreeSpot(current, tableSize('round', 8))
    const table = newTable(current, newId())
    commit({ ...current, tables: [...current.tables, table] }, true)
    setSelection({ kind: 'table', id: table.id })
    setOpenTableId(table.id)
    if (!clear) {
      setProblem(
        'There is no clear floor left, so the new table is in the middle. Make the room bigger or use Auto-arrange tables.',
      )
    }
    return table
  }

  // Pointer-based guest dragging (mouse and touch): the name follows the
  // pointer and drops onto a table card or a floor-plan seat.
  const [guestDrag, setGuestDrag] = useState<{
    guestId: string
    name: string
    x: number
    y: number
    tableId: string
    seat?: number
  } | null>(null)
  const guestDragRef = useRef<typeof guestDrag>(null)
  const lastDragEndRef = useRef(0)

  function dropGuest(guestId: string, tableId: string, seat?: number) {
    const occupied =
      seat !== undefined &&
      Object.entries(planRef.current.seats).some(
        ([other, at]) =>
          other !== guestId && at.tableId === tableId && at.seat === seat,
      )
    // Dropped on a taken seat: the first free one at that table.
    seatGuest(guestId, tableId, occupied ? undefined : seat)
  }

  function beginGuestDrag(
    guest: SeatableGuest,
    startX: number,
    startY: number,
  ) {
    let active = false
    const move = (event: PointerEvent) => {
      if (!active) {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) < 8)
          return
        active = true
      }
      const el = document.elementFromPoint(event.clientX, event.clientY)
      const hit = el?.closest?.('[data-hit]') as HTMLElement | SVGElement | null
      const kind = hit?.getAttribute('data-hit')
      const tableId =
        kind === 'seat' || kind === 'table'
          ? (hit?.getAttribute('data-id') ?? '')
          : ''
      const seat =
        kind === 'seat'
          ? Number(hit?.getAttribute('data-seat') ?? '0')
          : undefined
      const next = {
        guestId: guest.id,
        name: guest.name,
        x: event.clientX,
        y: event.clientY,
        tableId,
        seat,
      }
      guestDragRef.current = next
      setGuestDrag(next)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      const drag = guestDragRef.current
      guestDragRef.current = null
      setGuestDrag(null)
      if (active) {
        lastDragEndRef.current = Date.now()
        if (drag && drag.tableId)
          dropGuest(drag.guestId, drag.tableId, drag.seat)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  /** True when a drag just ended, so the row's click handler stands down. */
  function dragClickGuard() {
    return Date.now() - lastDragEndRef.current < 300
  }

  function seatGuest(guestId: string, tableId: string, seat?: number) {
    if (!tableId) {
      commit(unseat(planRef.current, guestId))
      return
    }
    if (change(assignGuest(planRef.current, guestId, tableId, seat))) {
      setPlacing('')
    }
  }

  function patchTable(id: string, patch: Partial<SeatTable>) {
    commit({
      ...planRef.current,
      tables: planRef.current.tables.map((table) =>
        table.id === id ? { ...table, ...patch } : table,
      ),
    })
  }

  function patchItem(id: string, patch: Partial<RoomItem>) {
    commit({
      ...planRef.current,
      items: planRef.current.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    })
  }

  /** The picture's own guarded save — its version is not the chart's. */
  async function saveImage(image: string) {
    return guardedPlanSave('seating-image', (baseVersion, saveId) =>
      storeImage({ data: { image, baseVersion, saveId } }),
    )
  }

  async function uploadImage(file: File) {
    setImageNote('Uploading…')
    try {
      const dataUrl = await shrinkImage(file)
      const result = await saveImage(dataUrl)
      if (!result.ok) {
        setImageNote(
          'conflict' in result && result.conflict
            ? PLAN_CONFLICT_MESSAGE
            : result.error,
        )
        return
      }
      setImage(dataUrl)
      setImageNote('✓ Floor plan added. Trace your tables over it.')
    } catch {
      setImageNote('That picture could not be read. Try a JPG or PNG.')
    }
  }

  const unassigned = guests.filter((guest) => !plan.seats[guest.id])
  const parties = groupByParty(unassigned)
  const selectedGuest = selected ? byId.get(selected) : undefined
  const selectedSpot = selected ? plan.seats[selected] : undefined
  const selectedTable = selectedSpot
    ? plan.tables.find((table) => table.id === selectedSpot.tableId)
    : undefined
  const pickedTable =
    selection?.kind === 'table'
      ? plan.tables.find((table) => table.id === selection.id)
      : undefined
  const pickedItem =
    selection?.kind === 'item'
      ? plan.items.find((item) => item.id === selection.id)
      : undefined
  const clashing = overlappingTables(plan)
  const tight = [
    ...plan.tables.map((table) => crowdingWarning(table)).filter(Boolean),
    ...(clashing.length > 0
      ? [
          `${plan.tables
            .filter((table) => clashing.includes(table.id))
            .map((table) => tableLabel(table.name))
            .join(
              ', ',
            )} ${clashing.length === 1 ? 'runs' : 'run'} into another table or room item. Drag ${clashing.length === 1 ? 'it' : 'them'} apart or use Auto-arrange tables.`,
        ]
      : []),
  ]

  return (
    <div>
      <SeatingPrintDialog
        open={printing}
        onClose={() => setPrinting(false)}
        plan={plan}
        guests={guests}
        couple={data.couple}
        dateLabel={data.dateLabel}
      />
      <div className="print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
              SEATING CHART
            </p>
            <h1 className="portal-display text-4xl">
              {progress.coming === 0
                ? 'No one to seat yet'
                : `${progress.seated} of ${progress.coming} coming guests seated`}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {progress.coming === 0
                ? 'Only guests who said they\u2019re coming can be seated — as replies land, they show up here.'
                : progress.needSeat > 0
                  ? `${progress.needSeat} still need${progress.needSeat === 1 ? 's' : ''} a seat — coming guests only.`
                  : 'Everyone coming has a seat.'}
            </p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {view === 'tables'
                ? 'How it works: open a table, then add a party to it — parties sit together. The floor plan lives under Arrange room.'
                : 'Drag tables to match your venue. Tap a guest, then tap their table — or drag a name onto a seat.'}
            </p>
            <p className="mt-1 text-sm">
              <Link
                to="/rsvp/seating-tutorial"
                className="font-semibold text-[var(--pink)] underline"
              >
                Watch the seating tutorial
              </Link>{' '}
              <span className="text-[var(--text-muted)]">
                — six short lessons, from tables to the printed chart.
              </span>
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--text-muted)]">
              {/* "✓ Saved" shows only once a save has actually been
                  confirmed by the server in this session (SaveStatus,
                  phase 'saved') — never on first load. */}
              {autosave.phase === 'idle' ? (
                <span>
                  It saves as you go — close it whenever, it&apos;s kept.
                </span>
              ) : (
                <SaveStatus phase={autosave.phase} error={autosave.error} />
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/rsvp/manage"
              hash="ask-martin"
              className={`${rsvpGhostFit}`}
            >
              Ask Martin
            </Link>
            {plan.tables.length === 0 ? null : (
              <button
                type="button"
                className={`${rsvpGhostFit}`}
                onClick={() => setPrinting(true)}
              >
                Print / PDF
              </button>
            )}
          </div>
        </div>

        {notices.length > 0 ? (
          <section
            className="mt-4 rounded-3xl border border-[var(--pink)] bg-[var(--surface)] p-4"
            role="status"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold">New replies changed the seating</h2>
              <button
                type="button"
                className="min-h-11 px-2 text-sm text-[var(--pink-soft)]"
                onClick={() => {
                  setNotices([])
                  void guardedPlanSave('seating', (baseVersion, saveId) =>
                    dismiss({ data: { baseVersion, saveId } }),
                  ).catch(() => undefined)
                }}
              >
                Dismiss
              </button>
            </div>
            <ul className="mt-2 grid gap-1 text-sm text-[var(--text-muted)]">
              {notices.map((notice) => (
                <li key={notice.id}>{notice.text}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {problem ? (
          <p
            className="mt-4 rounded-2xl border border-[var(--pink)] bg-[var(--pink-tint)] px-4 py-3 text-sm text-[var(--text)]"
            role="alert"
          >
            {problem}
          </p>
        ) : null}

        {warn ? (
          <p
            className="mt-4 rounded-2xl border border-amber-400/60 px-4 py-3 text-sm text-[var(--text)]"
            role="status"
          >
            {`⚠ ${warn}`}
          </p>
        ) : null}

        {canUndo ? (
          <div className="mt-3">
            <button type="button" className={`${rsvpGhostFit}`} onClick={undo}>
              ↩ Undo last change
            </button>
          </div>
        ) : null}

        <div className="mt-4">
          <PlanConflictBanner />
        </div>

        {plan.tables.length > 0 ? (
          <div
            className="mt-2 inline-flex rounded-full border border-[var(--border-strong)] p-1"
            role="group"
            aria-label="Seating view"
          >
            <button
              type="button"
              aria-pressed={view === 'tables'}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${view === 'tables' ? 'bg-[var(--pink)] text-[var(--on-accent,#0D0D0D)]' : 'text-[var(--text-muted)]'}`}
              onClick={() => setView('tables')}
            >
              Tables
            </button>
            <button
              type="button"
              aria-pressed={view === 'room'}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${view === 'room' ? 'bg-[var(--pink)] text-[var(--on-accent,#0D0D0D)]' : 'text-[var(--text-muted)]'}`}
              onClick={() => setView('room')}
            >
              Arrange room
            </button>
          </div>
        ) : null}

        {view === 'tables' && openView ? (
          <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              {plan.tables.map((table) => {
                const sitting = guestsAt(plan, table.id).length
                const isOpen = openView.table.id === table.id
                return (
                  <button
                    key={table.id}
                    type="button"
                    aria-pressed={isOpen}
                    className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${isOpen ? 'border-[var(--pink)] bg-[var(--pink)] text-[var(--on-accent,#0D0D0D)]' : 'border-[var(--border-strong)] text-[var(--text)]'}`}
                    onClick={() => setOpenTableId(table.id)}
                  >
                    {`${tableLabel(table.name)} · ${sitting}/${table.seats}`}
                  </button>
                )
              })}
              <button
                type="button"
                className={`${rsvpGhostFit}`}
                disabled={plan.tables.length >= MAX_TABLES}
                onClick={() => addOneTable()}
              >
                + Add a table
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-xl font-semibold">
                {`${tableLabel(openView.table.name)} · ${openView.guests.length} of ${openView.table.seats} seated`}
              </h2>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm">
                  Table number or name
                  <input
                    className={`${smallField} mt-1 block w-36`}
                    value={openView.table.name}
                    maxLength={30}
                    aria-label="Table number or name"
                    onChange={(event) =>
                      patchTable(openView.table.id, {
                        name: event.target.value,
                      })
                    }
                  />
                </label>
                {sidesFor(openView.table) ? null : (
                  <NumberBox
                    label="Change size — seats"
                    value={openView.table.seats}
                    min={1}
                    max={MAX_SEATS}
                    onCommit={(value) =>
                      change(
                        resizeTable(
                          planRef.current,
                          openView.table.id,
                          Math.round(value),
                        ),
                      )
                    }
                  />
                )}
              </div>
            </div>

            {sidesFor(openView.table) ? (
              <div className="mt-3 flex flex-wrap items-end gap-3 [&>label]:w-24">
                <span className="text-sm font-semibold">Change size — seats per side</span>
                <SideSeatFields
                  table={openView.table}
                  onSides={(sides) =>
                    change(
                      resizeTableSides(
                        planRef.current,
                        openView.table.id,
                        sides,
                      ),
                    )
                  }
                />
                <span className="text-sm text-[var(--text-muted)]">
                  {`${openView.table.seats} seats in all`}
                </span>
              </div>
            ) : null}

            {openView.guests.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--text-faint)]">
                No one sits here yet — add a party from the list below.
              </p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {openView.guests.map(({ guest, seat }) => (
                  <li
                    key={guest.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-1 text-sm"
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span>
                        <span className="text-[var(--text-faint)]">
                          {`${seat + 1}. `}
                        </span>
                        <span className="font-semibold">{guest.name}</span>
                        {guest.isPlusOne ? (
                          <span className="text-[var(--text-faint)]">
                            {' · plus-one'}
                          </span>
                        ) : null}
                        {guest.declined ? (
                          <span className="ml-1 rounded-full bg-rose-400/15 px-2 py-0.5 text-xs font-semibold text-rose-300 [.light_&]:text-rose-700">
                            Declined after seating — remove?
                          </span>
                        ) : null}
                      </span>
                      <MealTag meal={guest.meal} child={guest.isChild} />
                      <AllergyMark guest={guest} />
                    </span>
                    <span className="flex items-center gap-2">
                      <TablePicker
                        plan={plan}
                        value={openView.table.id}
                        label={`Move ${guest.name} — splitting the party moves one guest at a time`}
                        onChange={(tableId) => seatGuest(guest.id, tableId)}
                      />
                      <button
                        type="button"
                        className="min-h-11 px-1 text-xs text-[var(--pink-soft)]"
                        onClick={() => seatGuest(guest.id, '')}
                      >
                        Unseat
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {openView.guests.length > 0 ? (
              <div className="mt-3 border-t border-[var(--border)] pt-3 text-sm text-[var(--text-muted)]">
                <p>
                  {'Meals: '}
                  {openView.meals
                    .map((tally) => `${tally.count} ${tally.label.toLowerCase()}`)
                    .join(' · ')}
                </p>
                <p className="mt-1">
                  {'Allergies & needs: '}
                  {openView.needs.length > 0
                    ? openView.needs
                        .map(
                          (tally) =>
                            `${tally.count} ${tally.label.toLowerCase()}`,
                        )
                        .join(' · ')
                    : 'none'}
                </p>
                {openView.allergies > 0 ? (
                  <p className="mt-1 font-semibold text-rose-300 [.light_&]:text-rose-700">
                    {`⚠ ${openView.allergies} ${openView.allergies === 1 ? 'allergy' : 'allergies'} at this table — marked ALLERGY above`}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-3">
              <RemoveButton
                label="Remove this table"
                confirmLabel={
                  openView.guests.length > 0
                    ? `Tap again to confirm — ${openView.guests.length} guest${openView.guests.length === 1 ? '' : 's'} go back to Still need a seat`
                    : 'Tap again to confirm removal'
                }
                onRemove={() => {
                  commit(removeTable(planRef.current, openView.table.id), true)
                  setOpenTableId('')
                }}
              />
            </div>
          </section>
        ) : null}

        {view === 'tables' && plan.tables.length > 0 ? (
          <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="font-semibold">
              {'Still need a seat '}
              <span className="text-[var(--text-muted)]">
                ({progress.needSeat})
              </span>
            </h2>
            {progress.needSeat === 0 ? (
              <p className="mt-2 text-sm text-emerald-500">
                Everyone attending has a seat.
              </p>
            ) : (
              <>
                <ul className="mt-3 grid gap-2">
                  {waitingParties.slice(0, 4).map((party) => {
                    const fits =
                      openView !== null && party.guests.length <= openView.free
                    // The open table can't hold them — can another one?
                    // Naming it beats sending the couple hunting.
                    const roomyTable =
                      !fits && openView
                        ? plan.tables.find(
                            (table) =>
                              table.id !== openView.table.id &&
                              table.seats -
                                guestsAt(plan, table.id).length >=
                                party.guests.length,
                          )
                        : undefined
                    // Growing the open table to hold the whole party:
                    // the seats it already holds plus the party, capped
                    // by the plan's seat limit.
                    const needed = openView
                      ? openView.guests.length + party.guests.length
                      : 0
                    const canGrow =
                      openView !== null && !roomyTable && needed <= MAX_SEATS
                    const splitting = splitPartyId === party.partyId
                    return (
                      <li
                        key={party.partyId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] p-3"
                      >
                        <span className="text-sm">
                          <span className="font-semibold">{party.partyName}</span>
                          <span className="text-[var(--text-muted)]">
                            {` · ${party.guests.length}`}
                          </span>
                          {!fits && openView ? (
                            <span className="mt-1 block text-[var(--text-muted)]">
                              {roomyTable
                                ? `Won't fit here — only ${openView.free} seat${openView.free === 1 ? '' : 's'} free here. ${tableLabel(roomyTable.name)} has room.`
                                : `Won't fit here — only ${openView.free} seat${openView.free === 1 ? '' : 's'} free here.`}
                            </span>
                          ) : null}
                          {!fits && openView && !roomyTable && !canGrow ? (
                            <span className="mt-1 block text-[var(--text-muted)]">
                              {`Even at its biggest — ${MAX_SEATS} seats — this table can't hold them all.`}
                            </span>
                          ) : null}
                        </span>
                        {fits && openView ? (
                          <button
                            type="button"
                            className={`${rsvpButtonFit}`}
                            onClick={() =>
                              change(
                                seatParty(
                                  planRef.current,
                                  party.guests.map((guest) => guest.id),
                                  openView.table.id,
                                ),
                              )
                            }
                          >
                            {`Add to ${tableLabel(openView.table.name)}`}
                          </button>
                        ) : openView && !roomyTable ? (
                          <span className="flex flex-wrap items-center gap-2">
                            {canGrow ? (
                              <button
                                type="button"
                                className={`${rsvpButtonFit}`}
                                onClick={() =>
                                  change(
                                    resizeTable(
                                      planRef.current,
                                      openView.table.id,
                                      needed,
                                    ),
                                  )
                                }
                              >
                                {`Make ${tableLabel(openView.table.name)} hold ${needed}`}
                              </button>
                            ) : null}
                            {openView.free > 0 || splitting ? (
                              <button
                                type="button"
                                className={`${rsvpGhostFit}`}
                                onClick={() =>
                                  setSplitPartyId(
                                    splitting ? '' : party.partyId,
                                  )
                                }
                              >
                                {splitting
                                  ? 'Hide the list'
                                  : 'Seat some of them now'}
                              </button>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-sm font-semibold text-[var(--text-muted)]">
                            Won&apos;t fit here
                          </span>
                        )}
                        {splitting && openView && !fits ? (
                          <ul className="mt-1 grid basis-full gap-1">
                            {party.guests.map((guest) => (
                              <li
                                key={guest.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-1 text-sm"
                              >
                                <span className="flex min-w-0 flex-wrap items-center gap-2">
                                  <span>{guest.name}</span>
                                  {guest.isPlusOne ? (
                                    <span className="text-[var(--text-faint)]">
                                      {' · plus-one'}
                                    </span>
                                  ) : null}
                                  <MealTag
                                    meal={guest.meal}
                                    child={guest.isChild}
                                  />
                                  <AllergyMark guest={guest} />
                                </span>
                                <button
                                  type="button"
                                  className={`${rsvpGhostFit}`}
                                  disabled={openView.free === 0}
                                  onClick={() =>
                                    seatGuest(guest.id, openView.table.id)
                                  }
                                >
                                  {`Seat at ${tableLabel(openView.table.name)}`}
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
                {waitingParties.length > 4 ? (
                  <p className="mt-2 text-sm text-[var(--text-muted)]">
                    {`+ ${waitingParties.length - 4} more parties`}
                  </p>
                ) : null}
              </>
            )}
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              Parties stay together. To split one, seat some of them from
              the list above, or open its table and move a guest at a time.
              The floor plan — dragging tables, the room itself — lives under{' '}
              <button
                type="button"
                className="font-semibold text-[var(--pink-soft)] underline underline-offset-4"
                onClick={() => setView('room')}
              >
                Arrange room
              </button>
              .
            </p>
          </section>
        ) : null}

        {view === 'tables' && data.waiting.length > 0 ? (
          <section className="mt-4 rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-4 opacity-70">
            <h2 className="font-semibold text-[var(--text-muted)]">
              {'Still to reply '}
              <span>({data.waiting.length})</span>
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              They can&apos;t be seated until they say they&apos;re coming, so
              they never sit in Still need a seat.
            </p>
            <ul className="mt-2 grid gap-1 text-sm text-[var(--text-muted)]">
              {data.waiting.map((guest) => (
                <li key={guest.id}>
                  <span>{guest.name}</span>
                  <span className="text-[var(--text-faint)]">
                    {guest.isPlusOne ? ' · plus-one' : ` · ${guest.partyName}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {plan.tables.length === 0 ? (
          <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="font-semibold">Tables</h2>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="text-sm" htmlFor="table-count">
                How many tables?
                <input
                  id="table-count"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_TABLES}
                  className={`${smallField} mt-1 block w-28`}
                  value={count}
                  onChange={(event) => setCount(event.target.value)}
                />
              </label>
              <button
                type="button"
                className={`${rsvpButtonFit}`}
                onClick={() => {
                  const wanted = Number(count)
                  if (!Number.isFinite(wanted) || wanted < 1) {
                    setProblem('Enter how many tables to create, from 1.')
                    return
                  }
                  // Spread the new tables across the room straight away.
                  const result = autoArrange(
                    addTables(planRef.current, wanted, newId),
                  )
                  setEnlarge(result.unplaced)
                  commit(result.plan, true)
                  setFitKey((key) => key + 1)
                }}
              >
                Create tables
              </button>
              <p className="w-full text-sm text-[var(--text-muted)]">
                Each starts as a round table for 8. Tap a table on the floor
                plan to change its number, shape, size and seats.
              </p>
            </div>
          </section>
        ) : null}

        {plan.tables.length === 0 && unassigned.length > 0 ? (
          <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="font-semibold">
              Waiting for a seat
              <span className="text-[var(--text-muted)]">
                {` · ${unassigned.length}`}
              </span>
            </h2>
            <ul className="mt-2 grid gap-1.5 text-sm">
              {unassigned.map((guest) => (
                <li key={guest.id}>
                  <span className="font-medium">{guest.name}</span>
                  <span className="text-[var(--text-muted)]">
                    {guest.isPlusOne ? ' · plus-one' : ` · ${guest.partyName}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Everyone here said they&apos;re coming. Add your tables and they
              drop onto seats.
            </p>
          </section>
        ) : null}

        {/* Toolbar */}
        {view === 'room' ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {plan.tables.length === 0 ? null : (
            <>
              <button
                type="button"
                className={`${rsvpGhostFit}`}
                disabled={plan.tables.length >= MAX_TABLES}
                onClick={() => addOneTable()}
              >
                + Add table
              </button>
              <button
                type="button"
                className={`${rsvpGhostFit}`}
                disabled={plan.tables.length === 0}
                onClick={() => {
                  // Always arranges and saves. A table that finds no clear floor
                  // goes to the nearest spot, and the couple can grow the room.
                  const result = autoArrange(planRef.current)
                  setEnlarge(result.unplaced)
                  setArranged(true)
                  commit(result.plan, true)
                  setFitKey((key) => key + 1)
                }}
              >
                Auto-arrange tables
              </button>
            </>
          )}
          {arranged ? (
            <SaveStatus phase={autosave.phase} error={autosave.error} />
          ) : null}
          <select
            className={`${smallField} w-auto text-sm`}
            aria-label="Add to the room"
            value=""
            disabled={plan.items.length >= MAX_ITEMS}
            onChange={(event) => {
              const kind = event.target.value
              if (!isItemKind(kind)) return
              const item = newRoomItem(kind, planRef.current, newId())
              commit(
                { ...planRef.current, items: [...planRef.current.items, item] },
                true,
              )
              setSelection({ kind: 'item', id: item.id })
            }}
          >
            <option value="">+ Add to room…</option>
            {ROOM_ITEMS.map((item) => (
              <option key={item.kind} value={item.kind}>
                {item.kind === 'label' ? 'Text label' : item.label}
              </option>
            ))}
          </select>
          <label className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] px-3 text-sm">
            <input
              type="checkbox"
              checked={plan.room.snap}
              onChange={(event) =>
                commit({
                  ...planRef.current,
                  room: { ...planRef.current.room, snap: event.target.checked },
                })
              }
            />
            Snap to grid
          </label>
          <button
            type="button"
            className={`${rsvpGhostFit}`}
            aria-expanded={roomOpen}
            onClick={() => setRoomOpen((open) => !open)}
          >
            {`Room ${formatLength(plan.room.width, unit, 'room') ?? ''} × ${formatLength(plan.room.length, unit, 'room') ?? ''}`}
          </button>
          <label className={`${rsvpGhostFit} cursor-pointer`}>
            {image ? 'Replace floor plan' : 'Upload floor plan'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void uploadImage(file)
              }}
            />
          </label>
          {image ? (
            <button
              type="button"
              className="min-h-11 px-3 text-sm font-semibold text-[var(--pink-soft)]"
              onClick={() => {
                if (!removeImageArmed) {
                  setRemoveImageArmed(true)
                  setTimeout(() => setRemoveImageArmed(false), 4000)
                  return
                }
                setRemoveImageArmed(false)
                setImage('')
                setImageNote('')
                void saveImage('').catch(() => undefined)
              }}
            >
              {removeImageArmed ? 'Tap again to remove' : 'Remove picture'}
            </button>
          ) : null}
        </div>
        ) : null}
        {view === 'room' ? (
        <>
        {enlarge > 0 ? (
          <div
            className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--pink)] bg-[var(--pink-tint)] px-4 py-3 text-sm text-[var(--text)]"
            role="alert"
          >
            <span>{`Every table is arranged, but ${enlarge ?? ''} table${enlarge === 1 ? '' : 's'} could not get clear floor in a ${formatLength(plan.room.width, unit, 'room') ?? ''} × ${formatLength(plan.room.length, unit, 'room') ?? ''} room, so ${enlarge === 1 ? 'it sits' : 'they sit'} in the nearest spot.`}</span>
            <button
              type="button"
              className={`${rsvpButtonFit}`}
              onClick={() => {
                const grown = enlargeRoomToFit(planRef.current)
                if (grown.unplaced > 0) {
                  setProblem(
                    'Even the largest room cannot fit every table. Remove a table or seat more guests per table.',
                  )
                  return
                }
                setEnlarge(0)
                setArranged(true)
                commit(grown.plan, true)
              }}
            >
              Enlarge room to fit
            </button>
            <button
              type="button"
              className="min-h-11 px-2 text-[var(--pink-soft)]"
              onClick={() => setEnlarge(0)}
            >
              Not now
            </button>
          </div>
        ) : null}
        {imageNote ? (
          <p className="mt-2 text-sm text-[var(--text-muted)]" role="status">
            {imageNote}
          </p>
        ) : null}

        {roomOpen ? (
          <RoomSettings
            plan={plan}
            onChange={(next) => commit(next)}
            onClose={() => setRoomOpen(false)}
          />
        ) : null}

        {tight.length > 0 ? (
          <ul
            className="mt-3 grid gap-1 rounded-2xl border border-amber-400/60 px-4 py-3 text-sm text-[var(--text)]"
            role="status"
          >
            {tight.map((warning) => (
              <li key={warning}>{`⚠ ${warning ?? ''}`}</li>
            ))}
          </ul>
        ) : null}

        <div className="mt-3 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="min-w-0 scroll-mt-4" ref={planSpot}>
            <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]">
              <FloorPlan
                fitKey={fitKey}
                plan={plan}
                guests={byId}
                image={image}
                selection={selection}
                onSelect={setSelection}
                selectedGuest={selected}
                placing={placing !== ''}
                onChange={(next) => {
                  planRef.current = next
                  setPlan(next)
                }}
                onCommit={(next) => commit(next)}
                onTapSeat={(tableId, seat, guestId) => {
                  if (placing) {
                    if (guestId) {
                      setProblem(
                        'That seat is taken. Tap an empty seat, or move that guest first.',
                      )
                      return
                    }
                    seatGuest(placing, tableId, seat)
                    return
                  }
                  setSelected(guestId ?? '')
                  setSelection({ kind: 'table', id: tableId })
                }}
                onDropGuest={dropGuest}
                dropTarget={
                  guestDrag
                    ? { tableId: guestDrag.tableId, seat: guestDrag.seat }
                    : null
                }
              />
            </div>
            {guestDrag ? (
              <div
                aria-hidden
                className="pointer-events-none fixed z-50 rounded-full bg-[var(--pink)] px-4 py-2 text-sm font-semibold text-[var(--on-accent,#0D0D0D)] shadow-xl"
                style={{ left: guestDrag.x + 16, top: guestDrag.y - 14 }}
              >
                {guestDrag.name}
              </div>
            ) : null}
            <p className="mt-2 text-xs text-[var(--text-faint)]">
              Drag tables to match your venue; drag a corner to resize and the
              round handle to turn. Pinch or use + and − to zoom. Tap a table to
              rename it or change its seats.
            </p>
            {selectedGuest && selectedTable ? (
              <section
                className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4"
                aria-live="polite"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{selectedGuest.name}</p>
                    <p className="text-sm text-[var(--text-muted)]">
                      {`${tableLabel(selectedTable.name) ?? ''} · seat ${(selectedSpot?.seat ?? 0) + 1} · ${selectedGuest.partyName ?? ''}`}
                    </p>
                  </div>
                  <MealTag
                    meal={selectedGuest.meal}
                    child={selectedGuest.isChild}
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <TablePicker
                    plan={plan}
                    value={selectedTable.id}
                    label={`Move ${selectedGuest.name}`}
                    onChange={(tableId) => seatGuest(selectedGuest.id, tableId)}
                  />
                  <button
                    type="button"
                    className={`${rsvpGhostFit}`}
                    onClick={() => {
                      commit(unseat(planRef.current, selectedGuest.id))
                      setSelected('')
                    }}
                  >
                    Unseat
                  </button>
                </div>
              </section>
            ) : null}
          </section>

          <aside className="grid content-start gap-4">
            {pickedTable ? (
              <TablePanel
                key={pickedTable.id}
                table={pickedTable}
                plan={plan}
                byId={byId}
                unit={unit}
                onPatch={(patch) => patchTable(pickedTable.id, patch)}
                onSeats={(seats) =>
                  change(resizeTable(planRef.current, pickedTable.id, seats))
                }
                onSides={(sides) =>
                  change(
                    resizeTableSides(planRef.current, pickedTable.id, sides),
                  )
                }
                onSeatGuest={seatGuest}
                onRemove={() => {
                  commit(removeTable(planRef.current, pickedTable.id), true)
                  setSelection(null)
                }}
                onClose={() => setSelection(null)}
              />
            ) : null}
            {pickedItem ? (
              <ItemPanel
                key={pickedItem.id}
                item={pickedItem}
                unit={unit}
                onPatch={(patch) => patchItem(pickedItem.id, patch)}
                onRemove={() => {
                  commit(
                    {
                      ...planRef.current,
                      items: planRef.current.items.filter(
                        (item) => item.id !== pickedItem.id,
                      ),
                    },
                    true,
                  )
                  setSelection(null)
                }}
                onClose={() => setSelection(null)}
              />
            ) : null}

            <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h2 className="font-semibold">
                {'Waiting for a seat '}
                <span className="text-[var(--text-muted)]">
                  ({unassigned.length})
                </span>
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Tap a guest, then tap their table — that&apos;s the whole flow
                on a phone. On a bigger screen you can also drag a name onto a
                table or seat, or pick a table beside their name. Parties sit
                together by default; move one guest at a time to split a party.
              </p>
              {guests.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--text-muted)]">
                  No one has replied &quot;attending&quot; yet.
                </p>
              ) : unassigned.length === 0 ? (
                <p className="mt-3 text-sm text-emerald-500">
                  Everyone attending has a seat.
                </p>
              ) : null}
              <div className="mt-3 grid gap-3">
                {parties.map((party) => (
                  <article
                    key={party.id}
                    className="rounded-2xl border border-[var(--border)] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">{party.name}</h3>
                      {party.guests.length > 1 && plan.tables.length > 0 ? (
                        <select
                          className={`${smallField} max-w-[11rem] text-sm`}
                          aria-label={`Seat the whole ${party.name} party`}
                          value=""
                          onChange={(event) => {
                            const tableId = event.target.value
                            if (!tableId) {
                              setFitPrompt(null)
                              return
                            }
                            const table = planRef.current.tables.find(
                              (item) => item.id === tableId,
                            )
                            if (!table) return
                            const free =
                              table.seats -
                              guestsAt(planRef.current, tableId).length
                            if (party.guests.length <= free) {
                              setFitPrompt(null)
                              change(
                                seatParty(
                                  planRef.current,
                                  party.guests.map((guest) => guest.id),
                                  tableId,
                                ),
                              )
                            } else {
                              // Too small for the whole party: not a
                              // dead end — the won't-fit exits below
                              // answer the pick, same as the tables
                              // view answers it for the open table.
                              setFitPrompt({ partyId: party.id, tableId })
                            }
                          }}
                        >
                          <option value="">Seat whole party…</option>
                          {plan.tables.map((table) => {
                            const free =
                              table.seats - guestsAt(plan, table.id).length
                            const room = free >= party.guests.length
                            return (
                              <option key={table.id} value={table.id}>
                                {tableLabel(table.name)}
                                {free <= 0
                                  ? ' · full'
                                  : room
                                    ? ` · ${free} free`
                                    : ` · only ${free} free`}
                              </option>
                            )
                          })}
                        </select>
                      ) : null}
                    </div>
                    {fitPrompt?.partyId === party.id
                      ? (() => {
                          const table = plan.tables.find(
                            (item) => item.id === fitPrompt.tableId,
                          )
                          if (!table) return null
                          const seated = guestsAt(plan, table.id).length
                          const free = table.seats - seated
                          // The pick fits after all (the plan moved
                          // since): no panel, the menu seats it whole.
                          if (party.guests.length <= free) return null
                          // The same computation the tables view makes
                          // for its open table: another table with
                          // room is named instead of offering exits
                          // here; otherwise growing this table or
                          // seating some of the party are the ways out.
                          const roomyTable = plan.tables.find(
                            (other) =>
                              other.id !== table.id &&
                              other.seats -
                                guestsAt(plan, other.id).length >=
                                party.guests.length,
                          )
                          const needed = seated + party.guests.length
                          const canGrow =
                            !roomyTable && needed <= MAX_SEATS
                          return (
                            <div className="mt-2 rounded-xl border border-[var(--border)] p-2">
                              <p className="text-sm text-[var(--text-muted)]">
                                {roomyTable
                                  ? `Won't fit here — only ${free} seat${free === 1 ? '' : 's'} free here. ${tableLabel(roomyTable.name)} has room.`
                                  : `Won't fit here — only ${free} seat${free === 1 ? '' : 's'} free here.`}
                              </p>
                              {!roomyTable && !canGrow ? (
                                <p className="mt-1 text-sm text-[var(--text-muted)]">
                                  {`Even at its biggest — ${MAX_SEATS} seats — this table can't hold them all.`}
                                </p>
                              ) : null}
                              {!roomyTable ? (
                                <span className="mt-2 flex flex-wrap items-center gap-2">
                                  {canGrow ? (
                                    <button
                                      type="button"
                                      className={`${rsvpButtonFit}`}
                                      onClick={() => {
                                        if (
                                          change(
                                            resizeTable(
                                              planRef.current,
                                              table.id,
                                              needed,
                                            ),
                                          )
                                        )
                                          setFitPrompt(null)
                                      }}
                                    >
                                      {`Make ${tableLabel(table.name)} hold ${needed}`}
                                    </button>
                                  ) : null}
                                  {free > 0 ? (
                                    <button
                                      type="button"
                                      className={`${rsvpGhostFit}`}
                                      onClick={() => {
                                        if (
                                          change(
                                            seatParty(
                                              planRef.current,
                                              party.guests
                                                .slice(0, free)
                                                .map((guest) => guest.id),
                                              table.id,
                                            ),
                                          )
                                        )
                                          setFitPrompt(null)
                                      }}
                                    >
                                      {'Seat some of them now'}
                                    </button>
                                  ) : null}
                                </span>
                              ) : null}
                            </div>
                          )
                        })()
                      : null}
                    <ul className="mt-2 grid gap-2">
                      {party.guests.map((guest) => (
                        <GuestRow
                          key={guest.id}
                          guest={guest}
                          plan={plan}
                          picked={placing === guest.id}
                          onPick={() => {
                            const next = placing === guest.id ? '' : guest.id
                            setPlacing(next)
                            // On a phone the plan is above this list: bring it
                            // into view so the empty seat can be tapped.
                            if (next && window.innerWidth < 1280) {
                              planSpot.current?.scrollIntoView({
                                behavior: window.matchMedia(
                                  '(prefers-reduced-motion: reduce)',
                                ).matches
                                  ? 'auto'
                                  : 'smooth',
                                block: 'start',
                              })
                            }
                          }}
                          onTable={(tableId) => seatGuest(guest.id, tableId)}
                          onDragBegin={beginGuestDrag}
                          dragGuard={dragClickGuard}
                        />
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </section>

            {data.waiting.length > 0 ? (
              <section className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-4 opacity-70">
                <h2 className="font-semibold text-[var(--text-muted)]">
                  {'Still to reply '}
                  <span>({data.waiting.length})</span>
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  They can&apos;t be seated until they say they&apos;re coming,
                  so they never sit in Waiting for a seat.
                </p>
                <ul className="mt-2 grid gap-1 text-sm text-[var(--text-muted)]">
                  {data.waiting.map((guest) => (
                    <li key={guest.id}>
                      <span>{guest.name}</span>
                      <span className="text-[var(--text-faint)]">
                        {guest.isPlusOne
                          ? ' · plus-one'
                          : ` · ${guest.partyName}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </aside>
        </div>

        {plan.tables.length > 0 ? (
          <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="font-semibold">Who sits where</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {plan.tables.map((table) => {
                const sitting = guestsAt(plan, table.id)
                return (
                  <article
                    key={table.id}
                    data-hit="table"
                    data-id={table.id}
                    className={`rounded-2xl border p-3 ${guestDrag?.tableId === table.id || placing ? 'border-[var(--pink)]' : 'border-[var(--border)]'}`}
                    onClick={(event) => {
                      // The phone flow: a guest is picked, then a tap on
                      // the table card seats them — no drag needed.
                      if (!placing) return
                      if (
                        (event.target as HTMLElement).closest(
                          'button, select, input, a',
                        )
                      ) {
                        return
                      }
                      seatGuest(placing, table.id)
                    }}
                    onDragOver={(event) => {
                      if (
                        event.dataTransfer.types.includes('text/x-rsvp-guest')
                      )
                        event.preventDefault()
                    }}
                    onDrop={(event) => {
                      const guestId =
                        event.dataTransfer.getData('text/x-rsvp-guest')
                      if (!guestId) return
                      event.preventDefault()
                      seatGuest(guestId, table.id)
                    }}
                  >
                    <h3 className="flex justify-between text-sm font-semibold">
                      <button
                        type="button"
                        className="text-left underline-offset-2 hover:underline"
                        onClick={() =>
                          setSelection({ kind: 'table', id: table.id })
                        }
                      >
                        {tableLabel(table.name)}
                      </button>
                      <span className="text-[var(--text-muted)]">
                        {`${sitting.length ?? ''} of ${table.seats ?? ''} seats used`}
                      </span>
                    </h3>
                    <ul className="mt-2 grid gap-2">
                      {sitting.map((guestId) => {
                        const guest = byId.get(guestId)
                        if (!guest) return null
                        return (
                          <GuestRow
                            key={guestId}
                            guest={guest}
                            plan={plan}
                            seat={(plan.seats[guestId]?.seat ?? 0) + 1}
                            onTable={(tableId) => seatGuest(guestId, tableId)}
                            onDragBegin={beginGuestDrag}
                            dragGuard={dragClickGuard}
                          />
                        )
                      })}
                      {sitting.length === 0 ? (
                        <li className="text-sm text-[var(--text-faint)]">
                          Empty
                        </li>
                      ) : null}
                    </ul>
                  </article>
                )
              })}
            </div>
          </section>
        ) : null}
        {placing && byId.get(placing) ? (
          <div
            className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 flex items-center justify-between gap-3 rounded-2xl border border-[var(--pink)] bg-[var(--surface)] px-4 py-3 shadow-lg md:bottom-6 md:left-auto md:right-6 md:max-w-md"
            role="status"
          >
            <span className="min-w-0 text-sm">
              {'Tap an empty seat — or a table below — for '}
              <span className="font-semibold">{byId.get(placing)?.name}</span>
            </span>
            <button
              type="button"
              className="min-h-11 shrink-0 px-2 text-sm text-[var(--pink-soft)] underline"
              onClick={() => setPlacing('')}
            >
              Cancel
            </button>
          </div>
        ) : null}
        </>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-sm text-[var(--text-muted)]">
            Changes save on their own.
          </span>
          <SaveStatus phase={autosave.phase} error={autosave.error} />
        </div>
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          Stuck on the room?{' '}
          <Link
            to="/rsvp/manage"
            hash="ask-martin"
            className="font-semibold text-[var(--pink-soft)] underline underline-offset-4"
          >
            Ask Martin
          </Link>
          {' — table layouts are half his setup conversations anyway.'}
        </p>
      </div>
    </div>
  )
}

/** Shrinks a photo of the venue layout so it fits comfortably in storage. */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const picture = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('unreadable'))
      element.src = url
    })
    let side = 1600
    let quality = 0.72
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(picture.width * scale))
      canvas.height = Math.max(1, Math.round(picture.height * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('no canvas')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(picture, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', quality)
      if (data.length < 1_400_000) return data
      side = Math.round(side * 0.75)
      quality = Math.max(0.5, quality - 0.08)
    }
    throw new Error('too large')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function NumberBox({
  label,
  value,
  min,
  max,
  step = 1,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onCommit: (value: number) => void
}) {
  const [text, setText] = useState(String(value))
  const [editing, setEditing] = useState(false)
  const shown = editing ? text : String(value)
  return (
    <label className="text-sm">
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        className={`${smallField} mt-1 w-full`}
        value={shown}
        onFocus={() => {
          setText(String(value))
          setEditing(true)
        }}
        onChange={(event) => {
          setText(event.target.value)
          const number = Number(event.target.value)
          if (event.target.value !== '' && Number.isFinite(number)) {
            onCommit(Math.min(max, Math.max(min, number)))
          }
        }}
        onBlur={() => setEditing(false)}
      />
    </label>
  )
}

function RotateRow({
  rotation,
  onRotate,
}: {
  rotation: number
  onRotate: (degrees: number) => void
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <button
        type="button"
        className={iconButton}
        aria-label="Turn 15° left"
        onClick={() => onRotate(normalAngle(rotation - 15))}
      >
        ↺
      </button>
      <button
        type="button"
        className={iconButton}
        aria-label="Turn 15° right"
        onClick={() => onRotate(normalAngle(rotation + 15))}
      >
        ↻
      </button>
      <div className="w-24">
        <NumberBox
          label="Angle °"
          value={rotation}
          min={0}
          max={359}
          onCommit={(value) => onRotate(normalAngle(value))}
        />
      </div>
    </div>
  )
}

/** Two-step remove: first tap arms it, second tap within a few seconds removes. */
function RemoveButton({
  label,
  confirmLabel,
  onRemove,
}: {
  label: string
  confirmLabel: string
  onRemove: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(false), 4000)
    return () => clearTimeout(timer)
  }, [confirming])
  return (
    <button
      type="button"
      className="mt-4 min-h-11 text-sm font-semibold text-[var(--pink-soft)]"
      onClick={() => {
        if (confirming) onRemove()
        else setConfirming(true)
      }}
    >
      {confirming ? confirmLabel : label}
    </button>
  )
}

/**
 * The per-side seat counts of a rectangle or banquet table, one box
 * per side. A table saved with a single seat count shows the sides
 * that count has always meant (see sidesFor); setting any side gives
 * the table sides of its own. Renders nothing for round and square
 * tables, whose seats stay a single count.
 */
function SideSeatFields({
  table,
  onSides,
}: {
  table: SeatTable
  onSides: (sides: TableSides) => void
}) {
  const sides = sidesFor(table)
  if (!sides) return null
  const banquet = table.shape === 'banquet'
  const fields: { key: keyof TableSides; label: string }[] = [
    { key: 'top', label: banquet ? 'Along the back' : 'Top side' },
    { key: 'bottom', label: banquet ? 'Along the front' : 'Bottom side' },
    { key: 'left', label: 'Left end' },
    { key: 'right', label: 'Right end' },
  ]
  return (
    <>
      {fields.map((field) => (
        <NumberBox
          key={field.key}
          label={field.label}
          value={sides[field.key]}
          min={0}
          max={MAX_SEATS}
          onCommit={(value) =>
            onSides({ ...sides, [field.key]: Math.round(value) })
          }
        />
      ))}
    </>
  )
}

function TablePanel({
  table,
  plan,
  byId,
  unit,
  onPatch,
  onSeats,
  onSides,
  onSeatGuest,
  onRemove,
  onClose,
}: {
  table: SeatTable
  plan: SeatingPlan
  byId: Map<string, SeatableGuest>
  unit: FloorUnit
  onPatch: (patch: Partial<SeatTable>) => void
  onSeats: (seats: number) => void
  onSides: (sides: TableSides) => void
  onSeatGuest: (guestId: string, tableId: string) => void
  onRemove: () => void
  onClose: () => void
}) {
  const sitting = guestsAt(plan, table.id)
  const even = table.shape === 'round' || table.shape === 'square'
  const warning = crowdingWarning(table)
  const sizeLabel = unit === 'm' ? 'cm' : 'in'
  return (
    <section className="rounded-3xl border border-[var(--pink)] bg-[var(--surface)] p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold">
          {`${tableLabel(table.name) ?? ''} `}
          <span className="font-normal text-[var(--text-muted)]">{`· ${sitting.length ?? ''} of ${table.seats ?? ''} seats used`}</span>
        </h2>
        <button
          type="button"
          className="min-h-11 px-2 text-[var(--text-muted)]"
          aria-label="Close table panel"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="col-span-2 text-sm">
          Table number or name
          <input
            className={`${smallField} mt-1 w-full`}
            value={table.name}
            maxLength={30}
            onChange={(event) => onPatch({ name: event.target.value })}
          />
        </label>
        <label className="text-sm">
          Shape
          <select
            className={`${smallField} mt-1 w-full`}
            value={table.shape}
            onChange={(event) => {
              const shape = event.target.value
              if (!isShape(shape)) return
              onPatch({
                shape,
                // Per-side counts belong to rectangles and banquet
                // tables; a round or square table leaves them behind.
                ...(shape === 'round' || shape === 'square'
                  ? { sides: undefined }
                  : {}),
                ...fitTableSize(shape, table.w, table.h),
              })
            }}
          >
            {TABLE_SHAPES.map((shape) => (
              <option key={shape.id} value={shape.id}>
                {shape.label}
              </option>
            ))}
          </select>
        </label>
        {even ? (
          <>
            <NumberBox
              label="Seats"
              value={table.seats}
              min={1}
              max={MAX_SEATS}
              onCommit={(value) => onSeats(Math.round(value))}
            />
            <NumberBox
              label={`${table.shape === 'round' ? 'Diameter' : 'Side'} (${sizeLabel})`}
              value={fromInches(table.w, unit, 'table')}
              min={1}
              max={unit === 'm' ? 1500 : 600}
              onCommit={(value) => {
                const inches = toInches(value, unit, 'table')
                onPatch(fitTableSize(table.shape, inches, inches))
              }}
            />
          </>
        ) : (
          <>
            <NumberBox
              label={`Length (${sizeLabel})`}
              value={fromInches(table.w, unit, 'table')}
              min={1}
              max={unit === 'm' ? 1500 : 600}
              onCommit={(value) =>
                onPatch(
                  fitTableSize(
                    table.shape,
                    toInches(value, unit, 'table'),
                    table.h,
                  ),
                )
              }
            />
            <NumberBox
              label={`Width (${sizeLabel})`}
              value={fromInches(table.h, unit, 'table')}
              min={1}
              max={unit === 'm' ? 1500 : 600}
              onCommit={(value) =>
                onPatch(
                  fitTableSize(
                    table.shape,
                    table.w,
                    toInches(value, unit, 'table'),
                  ),
                )
              }
            />
            <SideSeatFields table={table} onSides={onSides} />
            <p className="col-span-2 text-sm text-[var(--text-muted)]">
              {`${table.seats} seats in all — set each side on its own.`}
            </p>
          </>
        )}
      </div>
      <div className="mt-3">
        <RotateRow
          rotation={table.rotation}
          onRotate={(rotation) => onPatch({ rotation })}
        />
      </div>
      {warning ? (
        <p className="mt-3 text-sm text-amber-500" role="status">
          {`⚠ ${warning ?? ''}`}
        </p>
      ) : null}
      <h3 className="mt-4 text-sm font-semibold">Guests and meals</h3>
      <ul className="mt-2 grid gap-2">
        {sitting.map((guestId) => {
          const guest = byId.get(guestId)
          if (!guest) return null
          return (
            <li
              key={guestId}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>
                <span className="text-[var(--text-faint)]">
                  {`${(plan.seats[guestId]?.seat ?? 0) + 1}.`}
                </span>
                {` ${guest.name ?? ''}`}
                {guest.declined ? (
                  <span className="ml-2 rounded-full bg-rose-400/15 px-2 py-0.5 text-xs font-semibold text-rose-300 [.light_&]:text-rose-700">
                    Declined after seating
                  </span>
                ) : null}
              </span>
              <span className="flex items-center gap-2">
                <MealTag meal={guest.meal} child={guest.isChild} />
                <button
                  type="button"
                  className="min-h-11 px-1 text-xs text-[var(--pink-soft)]"
                  onClick={() => onSeatGuest(guestId, '')}
                >
                  Unseat
                </button>
              </span>
            </li>
          )
        })}
        {sitting.length === 0 ? (
          <li className="text-sm text-[var(--text-faint)]">No one yet</li>
        ) : null}
      </ul>
      <RemoveButton
        label="Remove this table"
        confirmLabel={
          sitting.length > 0
            ? `Tap again to confirm — ${sitting.length} guest${sitting.length === 1 ? '' : 's'} go back to Waiting for a seat`
            : 'Tap again to confirm removal'
        }
        onRemove={onRemove}
      />
    </section>
  )
}

function ItemPanel({
  item,
  unit,
  onPatch,
  onRemove,
  onClose,
}: {
  item: RoomItem
  unit: FloorUnit
  onPatch: (patch: Partial<RoomItem>) => void
  onRemove: () => void
  onClose: () => void
}) {
  const sizeLabel = unit === 'm' ? 'cm' : 'in'
  return (
    <section className="rounded-3xl border border-[var(--pink)] bg-[var(--surface)] p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold">{item.label || 'Label'}</h2>
        <button
          type="button"
          className="min-h-11 px-2 text-[var(--text-muted)]"
          aria-label="Close item panel"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-sm">
          Kind
          <select
            className={`${smallField} mt-1 w-full`}
            value={item.kind}
            onChange={(event) => {
              const kind = event.target.value
              if (!isItemKind(kind)) return
              const base = ROOM_ITEMS.find((entry) => entry.kind === kind)
              const kept = ROOM_ITEMS.some(
                (entry) => entry.label === item.label,
              )
              onPatch({
                kind,
                label: kept && base ? base.label : item.label,
              })
            }}
          >
            {ROOM_ITEMS.map((entry) => (
              <option key={entry.kind} value={entry.kind}>
                {entry.kind === 'label' ? 'Text label' : entry.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Label
          <input
            className={`${smallField} mt-1 w-full`}
            value={item.label}
            maxLength={40}
            onChange={(event) => onPatch({ label: event.target.value })}
          />
        </label>
        <NumberBox
          label={`Length (${sizeLabel})`}
          value={fromInches(item.w, unit, 'table')}
          min={1}
          max={unit === 'm' ? 12000 : 4800}
          onCommit={(value) =>
            onPatch({
              w: Math.max(12, Math.round(toInches(value, unit, 'table'))),
            })
          }
        />
        <NumberBox
          label={`Width (${sizeLabel})`}
          value={fromInches(item.h, unit, 'table')}
          min={1}
          max={unit === 'm' ? 12000 : 4800}
          onCommit={(value) =>
            onPatch({
              h: Math.max(6, Math.round(toInches(value, unit, 'table'))),
            })
          }
        />
      </div>
      <div className="mt-3">
        <RotateRow
          rotation={item.rotation}
          onRotate={(rotation) => onPatch({ rotation })}
        />
      </div>
      <RemoveButton
        label="Remove from the room"
        confirmLabel="Tap again to confirm removal"
        onRemove={onRemove}
      />
    </section>
  )
}

function RoomSettings({
  plan,
  onChange,
  onClose,
}: {
  plan: SeatingPlan
  onChange: (plan: SeatingPlan) => void
  onClose: () => void
}) {
  const unit = plan.room.unit
  const roomUnit = unit === 'm' ? 'm' : 'ft'
  return (
    <section className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold">Room size</h2>
        <button
          type="button"
          className="min-h-11 px-2 text-[var(--text-muted)]"
          aria-label="Close room size"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        Set the room&apos;s inside size so the grid and tables are to scale.
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <NumberBox
          label={`Width (${roomUnit})`}
          value={fromInches(plan.room.width, unit, 'room')}
          min={unit === 'm' ? 3 : 10}
          max={unit === 'm' ? 120 : 400}
          step={unit === 'm' ? 0.5 : 1}
          onCommit={(value) =>
            onChange(
              resizeRoom(plan, toInches(value, unit, 'room'), plan.room.length),
            )
          }
        />
        <NumberBox
          label={`Length (${roomUnit})`}
          value={fromInches(plan.room.length, unit, 'room')}
          min={unit === 'm' ? 3 : 10}
          max={unit === 'm' ? 120 : 400}
          step={unit === 'm' ? 0.5 : 1}
          onCommit={(value) =>
            onChange(
              resizeRoom(plan, plan.room.width, toInches(value, unit, 'room')),
            )
          }
        />
        <label className="text-sm">
          Units
          <select
            className={`${smallField} mt-1 w-full`}
            value={unit}
            onChange={(event) =>
              onChange({
                ...plan,
                room: {
                  ...plan.room,
                  unit: event.target.value === 'm' ? 'm' : 'ft',
                },
              })
            }
          >
            <option value="ft">Feet</option>
            <option value="m">Metres</option>
          </select>
        </label>
      </div>
    </section>
  )
}

function groupByParty(guests: SeatableGuest[]) {
  const parties = new Map<
    string,
    { id: string; name: string; guests: SeatableGuest[] }
  >()
  for (const guest of guests) {
    const party = parties.get(guest.partyId) ?? {
      id: guest.partyId,
      name: guest.partyName,
      guests: [],
    }
    party.guests.push(guest)
    parties.set(guest.partyId, party)
  }
  return [...parties.values()]
}

function MealTag({ meal, child }: { meal: string; child?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      {child ? (
        <span className="rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
          Child
        </span>
      ) : null}
      <span className="rounded-full bg-[var(--pink-tint)] px-2 py-0.5 text-xs text-[var(--pink-soft)]">
        {meal || 'No meal chosen'}
      </span>
    </span>
  )
}

function TablePicker({
  plan,
  value,
  label,
  onChange,
}: {
  plan: SeatingPlan
  value: string
  label: string
  onChange: (tableId: string) => void
}) {
  return (
    <select
      className={`${smallField} max-w-[10rem] text-sm`}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{value ? 'Waiting for a seat' : 'Table…'}</option>
      {plan.tables.map((table) => {
        const free = table.seats - guestsAt(plan, table.id).length
        const here = table.id === value
        const full = !here && free <= 0
        return (
          <option key={table.id} value={table.id} disabled={full}>
            {tableLabel(table.name)}
            {here ? '' : full ? ' · full' : ` · ${free} free`}
          </option>
        )
      })}
    </select>
  )
}

function GuestRow({
  guest,
  plan,
  seat,
  picked = false,
  onPick,
  onTable,
  onDragBegin,
  dragGuard,
}: {
  guest: SeatableGuest
  plan: SeatingPlan
  seat?: number
  picked?: boolean
  onPick?: () => void
  onTable: (tableId: string) => void
  onDragBegin?: (guest: SeatableGuest, x: number, y: number) => void
  dragGuard?: () => boolean
}) {
  const [showMeal, setShowMeal] = useState(false)
  const spot = plan.seats[guest.id]
  return (
    <li
      className={`group flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-1 ${picked ? 'bg-[var(--pink-tint)]' : ''}`}
    >
      <button
        type="button"
        className="min-h-11 min-w-0 flex-1 cursor-grab touch-none text-left text-sm"
        aria-pressed={onPick ? picked : undefined}
        title={guest.meal ? `Meal: ${guest.meal}` : 'No meal chosen yet'}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return
          onDragBegin?.(guest, event.clientX, event.clientY)
        }}
        onClick={() => {
          if (dragGuard?.()) return
          setShowMeal((current) => !current)
          onPick?.()
        }}
      >
        <span className="font-semibold">
          {seat ? `${seat}. ` : ''}
          {guest.name}
        </span>
        {guest.isPlusOne ? (
          <span className="text-[var(--text-faint)]"> · plus-one</span>
        ) : null}
        {guest.declined ? (
          <span className="ml-2 rounded-full bg-rose-400/15 px-2 py-0.5 align-middle text-xs font-semibold text-rose-300 [.light_&]:text-rose-700">
            Declined after seating — remove?
          </span>
        ) : null}
        <span
          className={`ml-2 align-middle ${showMeal || picked ? 'inline' : 'hidden group-hover:inline group-focus-within:inline'}`}
        >
          <MealTag meal={guest.meal} child={guest.isChild} />
        </span>
      </button>
      {plan.tables.length > 0 ? (
        <TablePicker
          plan={plan}
          value={spot?.tableId ?? ''}
          label={`Table for ${guest.name}`}
          onChange={onTable}
        />
      ) : null}
    </li>
  )
}
