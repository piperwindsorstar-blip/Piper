import { useServerFn } from '@tanstack/react-start'
import { useEffect, useState } from 'react'
import { getCouple, savePortalDesk } from '../../lib/crm/desk.functions.ts'
import { longDate } from '../../lib/crm/dates.ts'
import { djArrivalTime, isPlanLocked, planFinishBy } from '../../lib/crm/planning.ts'

export function PortalDeskFields({ slug }: { slug: string }) {
  const load = useServerFn(getCouple)
  const save = useServerFn(savePortalDesk)
  const [finish, setFinish] = useState('')
  const [arrival, setArrival] = useState('')
  const [locked, setLocked] = useState(false)
  const [unlock, setUnlock] = useState(false)
  const [ready, setReady] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    let cancel = false
    void load({ data: { slug } }).then((page) => {
      if (cancel || !page) return
      setFinish(planFinishBy(page.eventDate))
      setArrival(djArrivalTime(page.planning))
      setLocked(isPlanLocked(page.planning))
      setReady(true)
    })
    return () => {
      cancel = true
    }
  }, [load, slug])

  if (!ready) return null

  return (
    <form
      className="grid gap-3 rounded-2xl border border-white/10 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        setNote('')
        void save({
          data: { slug, unlock },
        }).then((result) => {
          if (!result.ok) {
            setNote(result.error)
            return
          }
          setLocked(false)
          setUnlock(false)
          setNote('Portal fields saved.')
        })
      }}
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
      </div>
      {locked ? (
        <>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={unlock}
              onChange={(event) => setUnlock(event.target.checked)}
            />
            Unlock the plan
          </label>
          <button
            type="submit"
            className="min-h-11 w-fit rounded-full bg-white px-4 text-sm font-semibold text-black"
          >
            Save portal fields
          </button>
        </>
      ) : null}
      {note ? <p className="text-sm text-plum-muted">{note}</p> : null}
    </form>
  )
}
