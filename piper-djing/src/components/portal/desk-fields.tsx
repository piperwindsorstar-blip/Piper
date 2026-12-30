import { useServerFn } from '@tanstack/react-start'
import { useEffect, useState } from 'react'
import { getCouple, savePortalDesk } from '../../lib/crm/desk.functions.ts'
import { longDate } from '../../lib/crm/dates.ts'
import { stampDateLabel } from '../../lib/portal/home-phase.ts'
import {
  djArrivalTime,
  planFinishBy,
  planLockState,
  type PlanChangeRequest,
  type PlanLockState,
} from '../../lib/crm/planning.ts'
import { torontoToday } from '../../lib/piper/rules.ts'

const LOCK_LABELS: Record<PlanLockState, string> = {
  open: 'Open',
  'finalized-date': 'Finalized (by date)',
  'finalized-manual': 'Finalized (manual)',
  reopened: 'Reopened',
  essentials: 'Essentials plan',
}

const LOCK_NOTES: Partial<Record<PlanLockState, string>> = {
  'finalized-date':
    'It finalized on its finish-by date. Reopen it to let the couple keep editing.',
  'finalized-manual':
    'You finalized this plan. Reopen it to let the couple keep editing.',
  reopened: 'You reopened this plan. It stays open until you finalize it.',
  essentials:
    'Booked inside the final five days, so the couple gets the short essentials plan instead of a finalized empty one. It closes when they send it.',
}

export function PortalDeskFields({ slug }: { slug: string }) {
  const load = useServerFn(getCouple)
  const save = useServerFn(savePortalDesk)
  const [finish, setFinish] = useState('')
  const [arrival, setArrival] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [lock, setLock] = useState<PlanLockState>('open')
  const [bookedOn, setBookedOn] = useState<string | null>(null)
  const [requests, setRequests] = useState<PlanChangeRequest[]>([])
  const [ready, setReady] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    let cancel = false
    void load({ data: { slug } }).then((page) => {
      if (cancel || !page) return
      setFinish(planFinishBy(page.eventDate))
      setArrival(djArrivalTime(page.planning))
      setEventDate(page.eventDate)
      setBookedOn(page.bookedOn ?? null)
      setLock(
        planLockState(
          page.planning,
          page.eventDate,
          torontoToday(),
          page.bookedOn ?? null,
        ),
      )
      setRequests(page.planning.planChangeRequests ?? [])
      setReady(true)
    })
    return () => {
      cancel = true
    }
  }, [load, slug])

  if (!ready) return null

  const run = (action: 'finalize' | 'reopen') => {
    setNote('')
    void save({
      data: {
        slug,
        unlock: false,
        finalize: action === 'finalize',
        reopen: action === 'reopen',
      },
    }).then((result) => {
      if (!result.ok) {
        setNote(result.error)
        return
      }
      setLock(planLockState(result.planning, eventDate, torontoToday(), bookedOn))
      setRequests(result.planning.planChangeRequests ?? [])
      setNote(action === 'finalize' ? 'Plan finalized.' : 'Plan reopened.')
    })
  }

  const closeRequest = (at: string) => {
    setNote('')
    void save({
      data: { slug, unlock: false, closeChangeRequestAt: at },
    }).then((result) => {
      if (!result.ok) {
        setNote(result.error)
        return
      }
      setRequests(result.planning.planChangeRequests ?? [])
      setNote('Change request marked done.')
    })
  }

  const openRequests = requests.filter((request) => !request.done)

  return (
    <form
      className="grid gap-3 rounded-2xl border border-white/10 p-4"
      onSubmit={(event) => event.preventDefault()}
    >
      <p className="text-sm font-semibold">Couple portal</p>
      <div className="grid gap-2 text-sm">
        <p className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-white/65">Finish by</span>
          <span className="font-semibold">
            {`${longDate(finish) ?? finish} · automatic`}
          </span>
        </p>
        <p className="text-sm text-plum-muted">
          Always 5 days before the wedding. Their reminders count down to it.
        </p>
        <p className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-white/65">DJ arrival</span>
          <span className="font-semibold">
            {arrival ? `${arrival} · automatic` : '3 hours before the ceremony'}
          </span>
        </p>
        <p className="text-sm text-plum-muted">
          Always 3 hours before the ceremony, from the ceremony time in their
          timeline.
        </p>
        <p className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-white/65">Plan</span>
          <span className="font-semibold">{LOCK_LABELS[lock]}</span>
        </p>
        {LOCK_NOTES[lock] ? (
          <p className="text-sm text-plum-muted">{LOCK_NOTES[lock]}</p>
        ) : null}
      </div>
      {openRequests.length > 0 ? (
        <div className="grid gap-2">
          <p className="text-sm font-semibold">
            {openRequests.length === 1
              ? '1 change request open'
              : `${openRequests.length} change requests open`}
          </p>
          {openRequests.map((request) => (
            <div
              key={request.at}
              className="grid gap-1 rounded-xl border border-white/10 p-3"
            >
              <p className="text-sm whitespace-pre-wrap">{request.note}</p>
              <p className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-white/50">
                  {stampDateLabel(request.at)}
                </span>
                <button
                  type="button"
                  onClick={() => closeRequest(request.at)}
                  className="min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black"
                >
                  Done
                </button>
              </p>
            </div>
          ))}
        </div>
      ) : null}
      {lock === 'finalized-date' || lock === 'finalized-manual' ? (
        <button
          type="button"
          onClick={() => run('reopen')}
          className="min-h-11 w-fit rounded-full bg-white px-4 text-sm font-semibold text-black"
        >
          Reopen plan
        </button>
      ) : (
        <button
          type="button"
          onClick={() => run('finalize')}
          className="min-h-11 w-fit rounded-full bg-white px-4 text-sm font-semibold text-black"
        >
          Finalize now
        </button>
      )}
      {note ? <p className="text-sm text-plum-muted">{note}</p> : null}
    </form>
  )
}
