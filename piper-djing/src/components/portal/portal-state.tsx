import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { createPlanAutosaver } from '../../lib/portal/plan-autosave.ts'
import type {
  PlanAutosaver,
  PlanSaveResult,
} from '../../lib/portal/plan-autosave.ts'
import { savePortal } from '../../lib/portal/portal.functions.ts'
import type { PortalRsvpLine } from '../../lib/portal/home-phase.ts'
import { withSkipped } from '../../lib/portal/progress.ts'
import type { MasterMap } from '../../lib/portal/questions.ts'
import type { GalleryCardView } from '../../lib/crm/store.server.ts'
import {
  addCustomMoment,
  addCustomMomentAfter,
  addCustomMomentFirst,
  freshCustomId,
  isCeremonyPackage,
  reorderMoments,
  TIMELINE,
} from '../../lib/crm/planning.ts'
import type { Planning, SongItem, TimelineRow } from '../../lib/crm/planning.ts'

export type PortalPage = {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  /** The booking's package id — 'ceremony' is The Aisle (ceremony only). */
  packageId: string
  packageName: string
  venueName: string
  invoiceSlug: string | null
  slug: string
  today: string
  locked: boolean
  /** Booked inside the final five days: the short essentials plan. */
  essentials?: boolean
  planning: Planning
  master: MasterMap
  /** Uplights in the booking; gates the uplight colours question. */
  uplights: number
  /** The B-Sides gallery + table-card picks for the print page. */
  gallery: GalleryCardView
  shareToken?: string
  shareOn?: boolean
  /**
   * The home screen's one-line RSVP status, present only in the
   * final-weeks and wedding-week phases for a couple whose booking
   * has an RSVP site. Null everywhere else — no empty card.
   */
  rsvpLine?: PortalRsvpLine | null
}

type PlanSave = (planning: Planning) => Promise<PlanSaveResult<Planning>>

type PortalState = {
  page: PortalPage
  planning: Planning
  locked: boolean
  /** Booked inside the final five days: the short essentials plan. */
  essentials: boolean
  saveState: 'idle' | 'saving' | 'saved' | 'error'
  savedLabel: string
  saveError: string
  /**
   * The saver gave up for now — the retry failed too, or the sign-in
   * expired — with edits still unsaved. Distinct from a mid-retry
   * error: nothing is on its way, and the status must say "not saved"
   * plainly until a later request lands the edits.
   */
  saveStuck: boolean
  /**
   * The plan changed on another phone and this tab's saves are
   * refused until it reloads. On-screen edits are never discarded by
   * the conflict itself — they stay put for the couple to copy first.
   */
  saveConflict: boolean
  /** Reload past the conflict, standing down the leave-warning first. */
  reloadForLatest: () => void
  editText: (id: string, value: string) => void
  /**
   * Several text fields in one touch, for an editor whose answer
   * lives in more than one stored field (the Playlists question:
   * four preset fields, the special rows, and the legacy box it
   * clears). One touch means one save carries the whole change —
   * the fields can never be seen half-moved.
   */
  editTexts: (patch: Record<string, string>) => void
  editChips: (chips: string[]) => void
  editTimeline: (index: number, patch: Partial<TimelineRow>) => void
  reorderTimeline: (section: string, fromId: string, toId: string) => void
  addMoment: (section: string, name: string) => void
  addMomentAfter: (afterId: string, name: string) => void
  addMomentFirst: (name: string) => void
  removeMoment: (id: string) => void
  editSongs: (id: 'mustPlay' | 'doNotPlay', items: SongItem[]) => void
  editSameReception: (same: boolean) => void
  markLocked: (planning: Planning) => void
  /**
   * Adopts a whole plan the server just wrote outside the autosaver
   * (the handshake buttons), making it the saver's new base so a
   * later edit saves against the right version.
   */
  adoptPlanning: (planning: Planning) => void
  /** Marks a question as skipped for now. */
  skip: (id: string) => void
  /**
   * Hands the context the booking's date and venue as the server
   * just read them, so the page every surface renders from —
   * header line, home eyebrow, wedding-week lead — re-reads the
   * current booking instead of the copy the page loaded with.
   * Written only by the handshake card's refusal path: a refusal
   * is the one moment the loaded copy is known to lag (the Desk
   * edit that moved the facts is the same one that moved the
   * booking), and it is the moment the header must agree with
   * the refreshed card.
   */
  noteFreshBooking: (booking: { eventDate: string; venueName: string }) => void
  /** True for The Aisle bookings: the portal shows the ceremony only. */
  ceremonyOnly: boolean
  /** The partner name this browser is filling in as, when one is picked. */
  fillingInAs: string
  setFillingInAs: (name: string) => void
}

const PortalContext = createContext<PortalState | null>(null)

export function PortalProvider({
  page,
  children,
  saver,
  attribution,
}: {
  page: PortalPage
  children: ReactNode
  saver?: PlanSave
  /** Couple portal only: enables the "Filling in as" name stamping. */
  attribution?: boolean
}) {
  const save = useServerFn(savePortal)
  const saverRef = useRef(saver)
  saverRef.current = saver
  const saveRef = useRef(save)
  saveRef.current = save
  const [planning, setPlanning] = useState(page.planning)
  const [locked, setLocked] = useState(page.locked)
  const [saveState, setSaveState] = useState<PortalState['saveState']>('idle')
  const [savedLabel, setSavedLabel] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saveStuck, setSaveStuck] = useState(false)
  const [saveConflict, setSaveConflict] = useState(false)
  /** Mirror of locked for the autosaver, which reads it mid-save. */
  const lockedRef = useRef(page.locked)
  lockedRef.current = locked
  const [fillingInAs, setFillingInAsState] = useState('')
  /**
   * The booking's date and venue as last handed back by the
   * server (a handshake refusal), laid over the loaded page for
   * every surface that renders from it. Null until a refusal
   * lands: the loaded page is the reading everywhere else.
   */
  const [freshBooking, setFreshBooking] = useState<{
    eventDate: string
    venueName: string
  } | null>(null)

  useEffect(() => {
    if (!attribution) return
    try {
      const saved = window.localStorage.getItem(`piper-portal-as-${page.slug}`)
      if (saved) setFillingInAsState(saved)
    } catch {
      // A browser that blocks storage just starts unattributed.
    }
  }, [attribution, page.slug])

  function setFillingInAs(name: string) {
    setFillingInAsState(name)
    if (!attribution) return
    try {
      if (name) {
        window.localStorage.setItem(`piper-portal-as-${page.slug}`, name)
      } else {
        window.localStorage.removeItem(`piper-portal-as-${page.slug}`)
      }
    } catch {
      // The choice still holds for this visit.
    }
  }

  /** Stamps the picked name onto the answers an edit just changed. */
  function stamp(next: Planning, ids: string[]): Planning {
    if (!attribution || !fillingInAs) return next
    const answerMeta = { ...next.answerMeta }
    const at = new Date().toISOString()
    for (const id of ids) answerMeta[id] = { by: fillingInAs, at }
    return { ...next, answerMeta }
  }
  const dirty = useRef(false)
  const echo = useRef(false)
  /** True from an edit until the server has it, so leaving can warn. */
  const pending = useRef(false)

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!pending.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  const latest = useRef(planning)
  latest.current = planning

  /**
   * Saves are serialized through the autosaver: one in flight at a
   * time, each stamped with the last version the server confirmed,
   * and edits made during a save go out right behind it. Without
   * that, a second snapshot still naming the old version was refused
   * as a conflict in a single session and the edit was lost.
   */
  const autosaverRef = useRef<PlanAutosaver<Planning> | null>(null)
  if (!autosaverRef.current) {
    autosaverRef.current = createPlanAutosaver<Planning>({
      initial: page.planning,
      latest: () => latest.current,
      canSave: () => !lockedRef.current,
      save: (snapshot) =>
        saverRef.current
          ? saverRef.current(snapshot)
          : saveRef.current({ data: { planning: snapshot } }),
      onSaving: () => {
        setSaveState('saving')
        setSaveStuck(false)
      },
      onSaved: (next) => keep(next),
      onConflict: (error) => noteConflict(error),
      onError: (error, failure) => {
        setSaveState('error')
        if (failure.locked) {
          // A lock refusal means the edits in that save are not on
          // the server and never will be — say so plainly rather than
          // leaving the couple to trust a "saved" that never happened.
          setSaveError(
            "This plan is locked, so your last changes weren't saved.",
          )
          pending.current = false
        } else {
          setSaveError(error)
        }
      },
      onStuck: () => setSaveStuck(true),
    })
  }
  const autosaver = autosaverRef.current

  /**
   * A stuck saver re-tries when the world gives it a chance: the
   * browser coming back online, or the couple returning to the tab.
   * request() is a no-op while a save is in flight, after a conflict,
   * or when nothing is waiting, so these listeners cost nothing in
   * the healthy case.
   */
  useEffect(() => {
    function nudge() {
      autosaver.request()
    }
    function onVisible() {
      if (!document.hidden) nudge()
    }
    window.addEventListener('online', nudge)
    window.addEventListener('focus', nudge)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', nudge)
      window.removeEventListener('focus', nudge)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [autosaver])

  /** A stale save was refused: autosave has stopped; keep the edits. */
  function noteConflict(error: string) {
    setSaveConflict(true)
    setSaveState('error')
    setSaveError(error)
    setSaveStuck(false)
    // pending stays true on purpose: the couple's typed work is not
    // saved, so leaving the page should still warn them first.
  }

  useEffect(() => {
    if (echo.current) {
      echo.current = false
      return
    }
    if (!dirty.current || locked) return
    // Debounced, then serialized by the autosaver — a request that
    // lands while a save is in flight is not a second save; the
    // autosaver sends the newest edits when the first one lands. A
    // conflicted tab's requests are refused there, so no retry storm
    // against a plan that has already moved on.
    const timer = window.setTimeout(() => autosaver.request(), 600)
    return () => window.clearTimeout(timer)
  }, [planning, locked, autosaver])

  function keep(next: Planning) {
    pending.current = false
    echo.current = true
    setPlanning(next)
    setSaveState('saved')
    setSaveError('')
    setSaveStuck(false)
    setSavedLabel(savedClock())
  }

  function touch(next: Planning) {
    if (locked) return
    dirty.current = true
    pending.current = true
    setPlanning(next)
  }

  const value: PortalState = {
    page: freshBooking
      ? {
          ...page,
          eventDate: freshBooking.eventDate,
          venueName: freshBooking.venueName,
        }
      : page,
    noteFreshBooking: (booking) => setFreshBooking(booking),
    ceremonyOnly: isCeremonyPackage(page.packageId),
    planning,
    locked,
    essentials: page.essentials === true && !locked,
    saveState,
    savedLabel,
    saveError,
    saveStuck,
    saveConflict,
    reloadForLatest: () => {
      // The banner told them their typed work stays on screen to copy
      // first; once they choose Reload, the leave-warning stands down
      // so the button does what it says.
      pending.current = false
      window.location.reload()
    },
    fillingInAs,
    setFillingInAs,
    editText: (id, text) => {
      if (id === 'receptionSame') {
        // The choice lives on its own field and drives the older
        // same-reception flag and the address that follows from it.
        const same = text === 'Same place'
        touch(
          stamp(
            {
              ...planning,
              receptionChoice: text,
              receptionSame: same,
              receptionAddress: same
                ? planning.ceremonyAddress
                : planning.receptionAddress,
              fromInquiry: same
                ? planning.fromInquiry.filter(
                    (field) => field !== 'receptionAddress',
                  )
                : planning.fromInquiry,
            },
            ['receptionSame'],
          ),
        )
        return
      }
      if (!(id in planning)) return
      const current = planning[id as keyof Planning]
      if (typeof current !== 'string') return
      touch(
        stamp(
          {
            ...planning,
            [id]: text,
            fromInquiry: planning.fromInquiry.filter((field) => field !== id),
          },
          [id],
        ),
      )
    },
    editTexts: (patch) => {
      const next: Planning = { ...planning }
      const ids: string[] = []
      const writable = next as Record<string, unknown>
      for (const [id, text] of Object.entries(patch)) {
        if (!(id in planning)) continue
        if (typeof planning[id as keyof Planning] !== 'string') continue
        writable[id] = text
        ids.push(id)
      }
      if (ids.length === 0) return
      touch(
        stamp(
          {
            ...next,
            fromInquiry: planning.fromInquiry.filter(
              (field) => !ids.includes(field),
            ),
          },
          ids,
        ),
      )
    },
    editChips: (chips) =>
      touch(stamp({ ...planning, genreChips: chips }, ['genres'])),
    editTimeline: (index, patch) => {
      const timeline = planning.timeline.slice()
      if (index < 0 || index > timeline.length) return
      if (index === timeline.length) {
        if (timeline.length >= TIMELINE.length + 12) return
        timeline.push({
          id: freshCustomId(),
          presetKey: '',
          time: '',
          section: 'Reception',
          activity: 'Added moment',
          song: '',
          artist: '',
          notes: '',
          link: '',
          hidden: false,
          label: '',
          people: '',
          entries: [],
          mode: '',
          direct: false,
          ...patch,
        })
      } else {
        timeline[index] = { ...timeline[index], ...patch }
      }
      const row = timeline[index]
      touch(
        stamp({ ...planning, timeline }, [
          `moment-${row?.presetKey || row?.id || index}`,
        ]),
      )
    },
    reorderTimeline: (section, fromId, toId) =>
      touch({
        ...planning,
        timeline: reorderMoments(planning.timeline, section, fromId, toId),
      }),
    addMoment: (section, name) =>
      touch({
        ...planning,
        timeline: addCustomMoment(planning.timeline, section, name),
      }),
    addMomentAfter: (afterId, name) =>
      touch({
        ...planning,
        timeline: addCustomMomentAfter(planning.timeline, afterId, name),
      }),
    addMomentFirst: (name) =>
      touch({
        ...planning,
        timeline: addCustomMomentFirst(planning.timeline, name),
      }),
    removeMoment: (id) =>
      touch({
        ...planning,
        timeline: planning.timeline.filter(
          (row) => row.id !== id || row.presetKey !== '',
        ),
      }),
    editSongs: (id, items) =>
      touch(
        stamp(
          id === 'mustPlay'
            ? {
                ...planning,
                mustPlayItems: items,
                mustPlay: items
                  .map((item) => item.song)
                  .filter(Boolean)
                  .join(', '),
              }
            : {
                ...planning,
                doNotPlayItems: items,
                doNotPlay: items
                  .map((item) => item.song)
                  .filter(Boolean)
                  .join(', '),
              },
          [id],
        ),
      ),
    editSameReception: (same) =>
      touch({
        ...planning,
        receptionSame: same,
        receptionChoice: same ? 'Same place' : 'Different place',
        receptionAddress: same
          ? planning.ceremonyAddress
          : planning.receptionAddress,
        fromInquiry: planning.fromInquiry.filter(
          (field) => field !== 'receptionAddress',
        ),
      }),
    skip: (id) => {
      const next = withSkipped(planning, id)
      if (next !== planning) touch(next)
    },
    adoptPlanning: (next) => {
      // Same adoption as a lock, minus the lock: the server's copy
      // becomes the screen's copy and the saver's base. Edits still
      // in flight behind it land on top through the saver's own
      // version tracking, exactly as after any external write.
      echo.current = true
      dirty.current = false
      pending.current = false
      autosaver.noteExternal(next)
      setSaveConflict(false)
      setSaveStuck(false)
      setPlanning(next)
      setSaveState('saved')
      setSaveError('')
      setSavedLabel(savedClock())
    },
    markLocked: (next) => {
      echo.current = true
      dirty.current = false
      // Edits still waiting when the lock lands are not saved, and
      // the locked copy replaces them on screen — that must be said,
      // not silent. (A lock with nothing pending is just the lock.)
      const hadPending = pending.current
      pending.current = false
      // A locked plan takes no more saves, so a standing conflict is
      // moot — the copy on screen is now the server's own. Adopting
      // it also stands down any save still in flight behind it.
      lockedRef.current = true
      autosaver.noteExternal(next)
      setSaveConflict(false)
      setSaveStuck(false)
      if (hadPending) {
        setSaveState('error')
        setSaveError(
          "Your last changes weren't saved — the plan is locked now.",
        )
      }
      setPlanning(next)
      setLocked(true)
    },
  }

  return (
    <PortalContext.Provider value={value}>{children}</PortalContext.Provider>
  )
}

export function usePortal(): PortalState {
  const value = useContext(PortalContext)
  if (!value) throw new Error('The portal is missing its page.')
  return value
}

function savedClock(): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date())
}
