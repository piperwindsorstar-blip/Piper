import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  CONFIRM_GUARD_MS,
  confirmStart,
  confirmStep,
  type ConfirmState,
} from '../action-confirm.ts'
import {
  asksSong,
  dietaryOptionsByKind,
  eventReplyCount,
  mealOptions,
} from '../../lib/rsvp/model.ts'
import { templateFor } from '../../lib/rsvp/templates.ts'
import { saveRsvpSetup } from '../../lib/rsvp/rsvp.functions.ts'
import { SaveStatus, useAutosave } from './autosave.tsx'
import { useWeddingSave } from './wedding-save.ts'
import { Design } from './design.tsx'
import { DietaryOptions } from './dietary-options.tsx'
import { MealOptions } from './meal-options.tsx'
import { rsvpField, rsvpGhostFit } from './shell.tsx'
import type { ReadyManage } from './manage.tsx'

/**
 * The Your page step (Dec 16, 2026 reorganization, stage 2): everything
 * that shapes what guests see, merged from the old Invitations,
 * Events & questions and Site settings screens into one step of tidy
 * rows — one open at a time, each closed row carrying its current
 * setting as a one-line summary. Every row saves through the exact
 * path its old screen used (saveRsvpSetup's field-selective payloads,
 * saveRsvpInvite inside the studio, saveRsvpMeals for the meals), so
 * no stored data and no save contract changed — only where things sit.
 */
export function YourPage({ data }: { data: ReadyManage }) {
  const [open, setOpen] = useState('look')
  const toggle = (id: string) =>
    setOpen((current) => (current === id ? '' : id))
  const wedding = data.wedding
  const template = templateFor(wedding.template)
  const tintName = template.tints[wedding.tint]?.name ?? ''
  const meals = mealOptions(wedding)
  const dietarySplit = dietaryOptionsByKind(wedding)
  const dietaryCount =
    dietarySplit.preferences.length + dietarySplit.allergies.length
  const enabledEvents = wedding.events.filter((event) => event.enabled)
  const questions = guestQuestions(data)
  const deadlineSummary = data.deadlineLabel
    ? `${data.deadlineLabel}, ${wedding.deadline.slice(0, 4)}`
    : 'Not set'
  return (
    <div className="grid max-w-3xl gap-4">
      <div>
        <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
          YOUR PAGE
        </p>
        <h1 className="portal-display mt-2 text-4xl">Your page</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Set it once. Everything your guests see, in one place.
        </p>
      </div>
      <Row
        id="look"
        title="Look & theme"
        summary={`${template.name}${tintName ? ` · ${tintName}` : ''}`}
        open={open === 'look'}
        onToggle={() => toggle('look')}
      >
        <p className="mb-4 text-sm text-[var(--text-muted)]">
          Pick a style and colour, make the words yours, and add a photo. Guests
          open it from an envelope with their names on it. Your emails wear a
          design of their own, picked in the Email design section at the
          bottom — the advanced controls live here too, in the wording and
          text boxes.
        </p>
        <Design data={data} embedded />
      </Row>
      <Row
        id="events"
        title="Your events"
        summary={
          enabledEvents.length > 0
            ? enabledEvents
                .map((event) => event.name || 'Unnamed event')
                .join(' · ')
            : 'No events on'
        }
        open={open === 'events'}
        onToggle={() => toggle('events')}
      >
        <EventsEditor data={data} />
      </Row>
      <Row
        id="deadline"
        title="RSVP deadline"
        summary={deadlineSummary}
        open={open === 'deadline'}
        onToggle={() => toggle('deadline')}
      >
        <DeadlineFields data={data} />
      </Row>
      <Row
        id="meals"
        title="Meal options"
        summary={
          meals.length > 0
            ? `${meals.length} ${meals.length === 1 ? 'choice' : 'choices'}`
            : 'No choices yet'
        }
        open={open === 'meals'}
        onToggle={() => toggle('meals')}
      >
        <MealOptions meals={meals} />
        <p className="mt-3 text-sm text-[var(--text-muted)]">
          Renaming or removing an option never changes a meal a guest already
          picked — the caterer sheet still counts it under the name they chose.
        </p>
      </Row>
      <Row
        id="dietary"
        title="Dietary options"
        summary={
          dietaryCount > 0
            ? `${dietaryCount} ${dietaryCount === 1 ? 'choice' : 'choices'} · ${dietarySplit.allergies.length} ${dietarySplit.allergies.length === 1 ? 'allergy' : 'allergies'}`
            : 'No choices yet'
        }
        open={open === 'dietary'}
        onToggle={() => toggle('dietary')}
      >
        <DietaryOptions
          preferences={dietarySplit.preferences}
          allergies={dietarySplit.allergies}
        />
        <p className="mt-3 text-sm text-[var(--text-muted)]">
          Renaming or removing an option never changes an answer a guest
          already gave — the caterer sheet still counts it under the name
          they chose.
        </p>
      </Row>
      <Row
        id="questions"
        title="Questions for guests"
        summary={`${questions.length} ${questions.length === 1 ? 'question' : 'questions'}`}
        open={open === 'questions'}
        onToggle={() => toggle('questions')}
      >
        <ul className="grid gap-3">
          {questions.map((question) => (
            <li key={question.label}>
              <p className="font-medium">{question.label}</p>
              <p className="text-sm text-[var(--text-muted)]">
                {question.detail}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          Every couple&apos;s guest form asks this same set of questions. The
          dinner choices themselves are under Meal options, the dietary
          choices under Dietary options, and which events ask for a meal is
          set in Your events.
        </p>
      </Row>
      <Row
        id="registry"
        title="Gift registry"
        summary={wedding.registryUrl ? 'Link added' : 'Not added yet'}
        open={open === 'registry'}
        onToggle={() => toggle('registry')}
      >
        <RegistryField data={data} />
      </Row>
      {wedding.priceKind === 'piper' ? (
        <Row
          id="album"
          title="Guest photo album"
          summary={wedding.photoAlbumUrl ? 'Link added' : 'Not added yet'}
          open={open === 'album'}
          onToggle={() => toggle('album')}
        >
          <AlbumField data={data} />
        </Row>
      ) : null}
    </div>
  )
}

/** One tidy row: a header with its current setting, one open at a time. */
function Row({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string
  title: string
  summary: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="rounded-3xl border border-[var(--border)] bg-[var(--surface)]"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`your-page-${id}`}
        onClick={onToggle}
        className="flex min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-left"
      >
        <span className="font-semibold">{title}</span>
        <span className="flex shrink-0 items-center gap-2">
          {open ? null : (
            <span className="text-sm text-[var(--text-muted)]">{summary}</span>
          )}
          <ChevronDown
            size={20}
            aria-hidden="true"
            className={`text-[var(--text-muted)] transition ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>
      {open ? (
        <div id={`your-page-${id}`} className="px-5 pb-5">
          {children}
        </div>
      ) : null}
    </section>
  )
}

/**
 * The questions on the guest form, exactly as the wedding's real setup
 * produces them. The question SET is the standing one every couple
 * gets — this row presents it, and the choices inside two of the
 * questions are edited in their own rows (Meal options, Dietary
 * options). The dinner question appears once per event that asks for
 * a meal.
 */
function guestQuestions(data: ReadyManage): {
  label: string
  detail: string
}[] {
  const wedding = data.wedding
  const list: { label: string; detail: string }[] = []
  for (const event of wedding.events.filter((item) => item.enabled)) {
    list.push({
      label: `Are you coming to ${event.name || 'this event'}?`,
      detail: event.asksMeal
        ? 'Yes or no — and guests who say yes pick their meal.'
        : 'Yes or no.',
    })
  }
  const dietary = dietaryOptionsByKind(wedding)
  if (dietary.preferences.length + dietary.allergies.length > 0) {
    const parts: string[] = []
    if (dietary.preferences.length > 0) {
      parts.push(`Preferences: ${dietary.preferences.join(', ')}`)
    }
    if (dietary.allergies.length > 0) {
      parts.push(`Allergies: ${dietary.allergies.join(', ')}`)
    }
    list.push({
      label: 'Dietary needs',
      detail: `${parts.join(' · ')} — or their own note for the caterer.`,
    })
  }
  const song = wedding.questions.find((item) => item.type === 'song')
  if (song && asksSong(wedding)) {
    list.push({
      label: song.label,
      detail: 'One song per guest who is coming.',
    })
  }
  list.push(
    {
      label: 'How are you getting home?',
      detail: 'Asked once per party.',
    },
    {
      label: 'Anything about seating?',
      detail: 'Optional, once per party.',
    },
    {
      label: 'Note to the couple',
      detail: 'Optional, once per party.',
    },
  )
  return list
}

/** The shared saveRsvpSetup autosave every Your page field uses. */
function useSetupAutosave() {
  const save = useWeddingSave(useServerFn(saveRsvpSetup))
  const router = useRouter()
  return useAutosave<Record<string, unknown>>(async (payload) => {
    const result = await save(payload)
    if (!result.ok) {
      return {
        ok: false,
        error: 'error' in result ? result.error : 'Could not save.',
        conflict: 'conflict' in result ? result.conflict : undefined,
      }
    }
    await router.invalidate()
    return { ok: true }
  })
}

/**
 * The gift registry link, moved from Site settings to the Your page
 * (stage 2). Same field, same storage on the wedding record, same
 * field-selective save — only its home changed.
 */
function RegistryField({ data }: { data: ReadyManage }) {
  const [registryUrl, setRegistryUrl] = useState(data.wedding.registryUrl)
  const autosave = useSetupAutosave()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    autosave.schedule({ registryUrl })
    // Only the couple's own edits trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registryUrl])
  useEffect(() => () => autosave.flush(), [autosave.flush])
  return (
    <div className="grid gap-2">
      <label className="text-sm" htmlFor="gift-registry">
        Gift registry
        <input
          id="gift-registry"
          className={`${rsvpField} mt-1`}
          type="url"
          placeholder="https://…"
          value={registryUrl}
          onChange={(event) => setRegistryUrl(event.target.value)}
        />
        <span className="mt-1 block text-[var(--text-muted)]">
          Paste the link and guests will find it on your RSVP page.
        </span>
      </label>
      <p className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
        Changes save on their own.
        <SaveStatus phase={autosave.phase} error={autosave.error} />
      </p>
    </div>
  )
}

/**
 * The guest photo album link, moved from Site settings (stage 2) —
 * Piper bookings only; the Your page only renders this row when
 * priceKind is 'piper', exactly as Settings gated the field.
 */
function AlbumField({ data }: { data: ReadyManage }) {
  const [photoAlbumUrl, setAlbumUrl] = useState(data.wedding.photoAlbumUrl)
  const autosave = useSetupAutosave()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    autosave.schedule({ photoAlbumUrl })
    // Only the couple's own edits trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoAlbumUrl])
  useEffect(() => () => autosave.flush(), [autosave.flush])
  return (
    <div className="grid gap-2">
      <label className="text-sm" htmlFor="photo-album">
        Guest photo album link
        <input
          id="photo-album"
          className={`${rsvpField} mt-1`}
          type="url"
          placeholder="https://…"
          value={photoAlbumUrl}
          onChange={(event) => setAlbumUrl(event.target.value)}
        />
        <span className="mt-1 block text-[var(--text-muted)]">
          Guest photos are part of your booking. Paste the album link Martin set
          up for you, and after the wedding your guest page points everyone to
          it. Leave it empty and the page points guests to your printed QR code
          instead.
        </span>
      </label>
      <p className="text-sm text-[var(--text-muted)]">
        Piper P bookings only — couples with a different DJ never see this row.
      </p>
      <p className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
        Changes save on their own.
        <SaveStatus phase={autosave.phase} error={autosave.error} />
      </p>
    </div>
  )
}

/**
 * The deadline row: the reply deadline and the caterer's counts date,
 * with the warning as verified against the code — moving the deadline
 * emails nobody about the move; the reminders key off it; and the move
 * unlocks a locked final count (saveRsvpSetup clears the lock).
 */
function DeadlineFields({ data }: { data: ReadyManage }) {
  const [deadline, setDeadline] = useState(data.wedding.deadline)
  const [caterer, setCaterer] = useState(data.wedding.catererDeadline)
  const autosave = useSetupAutosave()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    autosave.schedule({ deadline, catererDeadline: caterer })
    // Only the couple's own edits trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, caterer])
  useEffect(() => () => autosave.flush(), [autosave.flush])
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm" htmlFor="deadline">
          Deadline
          <input
            id="deadline"
            type="date"
            className={`${rsvpField} mt-1`}
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
          />
        </label>
        <label className="text-sm" htmlFor="caterer">
          Caterer needs counts
          <input
            id="caterer"
            type="date"
            className={`${rsvpField} mt-1`}
            value={caterer}
            onChange={(event) => setCaterer(event.target.value)}
          />
        </label>
      </div>
      <p className="text-sm text-[var(--text-muted)]">
        Moving this doesn&apos;t email anyone by itself. Reminders key off
        this date: the automatic reminder goes out once per party in the
        last 7 days before it, so moving the deadline closer can send it
        sooner — and moving it later never sends anyone a second one.
        Manual reminder rounds don&apos;t stop at the deadline — they keep
        working after it, one round every 24 hours. Moving it also unlocks
        a locked final count.
      </p>
      <p className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
        Changes save on their own.
        <SaveStatus phase={autosave.phase} error={autosave.error} />
      </p>
    </div>
  )
}

/**
 * The events editor, moved out of Events & questions into the Your
 * page's "Your events" row (stage 2). The same list, the same removal
 * confirmation (guest replies are tied to events), the same autosave —
 * sending only { events }, as the field-selective contract allows.
 * The one addition: each event's meal-choice switch (the stored
 * asksMeal flag) is settable here; it was previously only ever set
 * when the wedding was created.
 */
function EventsEditor({ data }: { data: ReadyManage }) {
  const [events, setEvents] = useState(data.wedding.events)
  const [editing, setEditing] = useState('')
  const original = new Set(data.wedding.events.map((item) => item.id))
  const [removeAsk, setRemoveAsk] = useState<{
    id: string
    flow: ConfirmState
  } | null>(null)
  /** The event whose removal was just cancelled, for its "Not removed." note. */
  const [removeNote, setRemoveNote] = useState('')
  const removeCancelRef = useRef<HTMLButtonElement | null>(null)
  const removeButtons = useRef(new Map<string, HTMLButtonElement>())
  const removeNoteTimer = useRef<number | null>(null)

  useEffect(() => {
    if (removeAsk) removeCancelRef.current?.focus()
  }, [removeAsk])

  useEffect(() => {
    return () => {
      if (removeNoteTimer.current !== null) {
        window.clearTimeout(removeNoteTimer.current)
      }
    }
  }, [])

  function doRemoveEvent(id: string) {
    setEditing('')
    setEvents((current) => current.filter((event) => event.id !== id))
  }

  function openRemoveEvent(item: (typeof events)[number]) {
    // An event that was never saved has no replies to lose: no ask.
    if (!original.has(item.id)) {
      doRemoveEvent(item.id)
      return
    }
    const step = confirmStep(confirmStart, 'press', {
      needsConfirm: true,
      busy: false,
      focus: 'cancel',
      now: Date.now(),
    })
    setRemoveAsk({ id: item.id, flow: step.state })
  }

  function confirmRemoveEvent() {
    if (!removeAsk) return
    const step = confirmStep(removeAsk.flow, 'confirm', {
      needsConfirm: true,
      busy: false,
      guardMs: CONFIRM_GUARD_MS,
      now: Date.now(),
    })
    if (!step.run) {
      setRemoveAsk({ id: removeAsk.id, flow: step.state })
      return
    }
    const id = removeAsk.id
    setRemoveAsk(null)
    doRemoveEvent(id)
  }

  function cancelRemoveEvent() {
    if (!removeAsk) return
    const step = confirmStep(removeAsk.flow, 'cancel', {
      needsConfirm: true,
      busy: false,
    })
    const id = removeAsk.id
    setRemoveAsk(null)
    if (step.state.note) {
      setRemoveNote(id)
      if (removeNoteTimer.current !== null) {
        window.clearTimeout(removeNoteTimer.current)
      }
      removeNoteTimer.current = window.setTimeout(() => setRemoveNote(''), 3000)
    }
    window.setTimeout(() => removeButtons.current.get(id)?.focus(), 0)
  }

  /** The removal question, with the real cost counted from the replies on file. */
  function removeQuestion(item: (typeof events)[number]): string {
    const replies = eventReplyCount(data.wedding.parties, item.id)
    if (replies === 0) return `Remove ${item.name || 'this event'}?`
    return `Remove ${item.name || 'this event'}? It has ${replies} ${
      replies === 1 ? 'reply' : 'replies'
    } — those are removed too.`
  }

  const autosave = useSetupAutosave()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (events.some((item) => !item.name.trim())) {
      autosave.hold('Give every event a name to save.')
      return
    }
    // Only this row's field. The deadline, the site settings and the
    // meals save on their own, so sending old copies of them here
    // could undo those changes.
    autosave.schedule({ events })
    // Only the couple's own edits trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events])
  // A change made just before leaving the page still saves.
  useEffect(() => () => autosave.flush(), [autosave.flush])

  function patchEvent(id: string, change: Partial<(typeof events)[number]>) {
    setEvents((current) =>
      current.map((item) => (item.id === id ? { ...item, ...change } : item)),
    )
  }

  return (
    <form className="grid gap-4" onSubmit={(event) => event.preventDefault()}>
      <ul className="grid gap-2">
        {events.map((item) => {
          const open = editing === item.id
          return (
            <li
              key={item.id}
              className={`rounded-2xl border px-4 py-3 ${item.enabled ? 'border-[var(--border)]' : 'border-dashed border-[var(--border)] opacity-80'}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {item.name || 'Name this event'}
                  </span>
                  <span className="block text-sm text-[var(--text-muted)]">
                    {[item.dateLabel, item.time, item.location]
                      .filter(Boolean)
                      .join(' · ') || 'Add a time and place'}
                  </span>
                </span>
                <button
                  type="button"
                  aria-pressed={item.enabled}
                  aria-label={`${item.name}: ${item.enabled ? 'guests are asked' : 'off'}`}
                  className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
                    item.enabled
                      ? 'bg-[var(--pink)] text-[var(--on-accent,#0D0D0D)]'
                      : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                  }`}
                  onClick={() =>
                    patchEvent(item.id, { enabled: !item.enabled })
                  }
                >
                  {item.enabled ? 'On' : 'Off'}
                </button>
              </div>
              {open ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-sm sm:col-span-2">
                    Name
                    <input
                      className={`${rsvpField} mt-1`}
                      maxLength={80}
                      value={item.name}
                      placeholder="Sunday brunch"
                      onChange={(event) =>
                        patchEvent(item.id, { name: event.target.value })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    Day
                    <input
                      className={`${rsvpField} mt-1`}
                      maxLength={80}
                      value={item.dateLabel}
                      placeholder="Saturday, June 12"
                      onChange={(event) =>
                        patchEvent(item.id, { dateLabel: event.target.value })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    Time
                    <input
                      className={`${rsvpField} mt-1`}
                      maxLength={40}
                      value={item.time}
                      placeholder="4:00 PM"
                      onChange={(event) =>
                        patchEvent(item.id, { time: event.target.value })
                      }
                    />
                  </label>
                  <label className="text-sm sm:col-span-2">
                    Place
                    <input
                      className={`${rsvpField} mt-1`}
                      maxLength={80}
                      value={item.location}
                      placeholder={data.wedding.venue || 'The venue'}
                      onChange={(event) =>
                        patchEvent(item.id, { location: event.target.value })
                      }
                    />
                  </label>
                  <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-[var(--pink)]"
                      checked={item.asksMeal}
                      onChange={(event) =>
                        patchEvent(item.id, {
                          asksMeal: event.target.checked,
                        })
                      }
                    />
                    <span>
                      <span className="font-semibold">
                        Ask for a meal choice
                      </span>
                      <span className="block text-[var(--text-muted)]">
                        Guests who say yes to this event pick from your meal
                        options.
                      </span>
                    </span>
                  </label>
                  <span className="flex flex-wrap gap-3 sm:col-span-2">
                    <button
                      type="button"
                      className={`${rsvpGhostFit}`}
                      onClick={() => {
                        setRemoveAsk(null)
                        setEditing('')
                      }}
                    >
                      Done
                    </button>
                    {item.id === 'ceremony' ||
                    events.length <= 1 ? null : removeAsk?.id === item.id ? (
                      <span
                        className="inline-flex max-w-full flex-col items-start gap-2"
                        role="group"
                        aria-label={removeQuestion(item)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.preventDefault()
                            cancelRemoveEvent()
                          }
                        }}
                      >
                        <span className="min-w-0 text-sm font-semibold break-words">
                          {removeQuestion(item)}
                        </span>
                        <span className="inline-flex max-w-full flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className={`${rsvpGhostFit}`}
                            onClick={confirmRemoveEvent}
                          >
                            Remove event
                          </button>
                          <button
                            ref={removeCancelRef}
                            type="button"
                            className="min-h-11 px-2 text-sm font-semibold underline"
                            onClick={cancelRemoveEvent}
                          >
                            Cancel
                          </button>
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          ref={(element) => {
                            if (element) {
                              removeButtons.current.set(item.id, element)
                            } else {
                              removeButtons.current.delete(item.id)
                            }
                          }}
                          className="min-h-11 text-sm text-[var(--text-muted)] underline"
                          onClick={() => openRemoveEvent(item)}
                        >
                          Remove this event
                        </button>
                        {removeNote === item.id ? (
                          <span
                            role="status"
                            className="text-sm text-[var(--text-muted)]"
                          >
                            Not removed.
                          </span>
                        ) : null}
                      </span>
                    )}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="mt-1 min-h-11 text-sm text-[var(--text-muted)] underline"
                  onClick={() => setEditing(item.id)}
                >
                  Edit name, time and place
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {events.length < 8 ? (
        <button
          type="button"
          className={`${rsvpGhostFit} justify-self-start`}
          onClick={() => {
            const id = `event-${Date.now().toString(36)}`
            setEvents((current) => [
              ...current,
              {
                id,
                name: '',
                dateLabel: '',
                time: '',
                location: '',
                note: '',
                enabled: true,
                asksMeal: false,
                hidden: false,
              },
            ])
            setEditing(id)
          }}
        >
          + Add an event
        </button>
      ) : null}
      {events.some((item) => !original.has(item.id)) ? (
        <p className="text-sm text-[var(--text-muted)]">
          Everyone already on your list is invited to a new event. You can
          untick it for a party in Guests.
        </p>
      ) : null}
      <p className="flex flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
        <span className="flex min-h-11 flex-wrap items-center gap-3">
          Changes save on their own.
          <SaveStatus phase={autosave.phase} error={autosave.error} />
        </span>
        <Link
          to="/rsvp/$slug/find"
          params={{ slug: data.wedding.slug }}
          className="ml-auto inline-flex min-h-11 items-center font-semibold text-[var(--pink-soft)]"
        >
          Preview guest form
        </Link>
      </p>
    </form>
  )
}
