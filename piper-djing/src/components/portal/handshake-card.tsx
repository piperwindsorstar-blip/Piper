import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { handshakeStateOf } from '../../lib/crm/planning.ts'
import type { HandshakeFacts } from '../../lib/crm/planning.ts'
import {
  handshakeFacts,
  planUpdatedLabel,
  stampDateLabel,
} from '../../lib/portal/home-phase.ts'
import {
  confirmPortalHandshake,
  flagPortalHandshakeChange,
} from '../../lib/portal/portal.functions.ts'
import { sayHelloHref } from './portal-chrome.tsx'
import { usePortal } from './portal-state.tsx'

/**
 * The final-weeks handshake: the day as Martin has it, and one tap
 * to say it is right. The facts are the plan's own — nothing new is
 * asked — and the two buttons write markers on the plan through
 * the server, never answers. A confirmation covers the facts it
 * was tapped on: the tap carries them, the server records them as
 * the confirmation's snapshot only if they still match its own
 * derivation, and the state read here holds that snapshot against
 * the facts as they move — so what this card claims is always
 * about the facts currently stored, and edits anywhere else in
 * the plan leave it standing.
 */
export function HandshakeCard() {
  const { page, planning, locked, ceremonyOnly, adoptPlanning, noteFreshBooking } =
    usePortal()
  const confirm = useServerFn(confirmPortalHandshake)
  const flag = useServerFn(flagPortalHandshakeChange)
  const [busy, setBusy] = useState<'confirm' | 'flag' | null>(null)
  const [error, setError] = useState('')
  // The facts a refused tap sent back: what the day looks like
  // NOW, from the server's own reading. They lead the card until
  // the plan moves again (any save bumps its version and the
  // card derives fresh) — the page's own booking values can lag
  // a Desk edit until the next load, and the card must not fall
  // back to showing the stale reading in the meantime.
  const [fresh, setFresh] = useState<{
    facts: HandshakeFacts
    version: number
  } | null>(null)
  const state = handshakeStateOf(planning, {
    eventDate: page.eventDate,
    venueName: page.venueName,
  })
  const derived = handshakeFacts(planning, page.eventDate, page.venueName)
  const freshShown = fresh !== null && fresh.version === planning.planVersion
  const facts = freshShown ? fresh.facts : derived
  const updated = planUpdatedLabel(planning)

  function runConfirm() {
    setBusy('confirm')
    setError('')
    void confirm({ data: { facts } }).then((result) => {
      setBusy(null)
      if (!result.ok) {
        if ('factsChanged' in result && result.factsChanged) {
          // Nothing was recorded: the day moved under the open
          // card. Adopt the server's plan, show its facts, and
          // let the couple look again before they tap. The
          // booking the server just read goes to the page too,
          // so the header line above the card re-reads the same
          // date and venue the refreshed card shows — never the
          // stale pair the page loaded with.
          adoptPlanning(result.planning)
          if (result.booking) noteFreshBooking(result.booking)
          setFresh({
            facts: result.facts,
            version: result.planning.planVersion,
          })
          return
        }
        setError(result.error)
        return
      }
      setFresh(null)
      adoptPlanning(result.planning)
    })
  }

  function run(kind: 'confirm' | 'flag') {
    if (kind === 'confirm') {
      runConfirm()
      return
    }
    setBusy(kind)
    setError('')
    void flag({ data: undefined }).then((result) => {
      setBusy(null)
      if (!result.ok) {
        setError(result.error)
        return
      }
      adoptPlanning(result.planning)
    })
  }

  return (
    <section
      aria-label="Here's your day as Martin has it"
      className="mb-6 rounded-[18px] border-[1.5px] border-[var(--pink)] bg-[var(--pink-tint)] p-4 min-[1024px]:mb-8 min-[1024px]:p-5"
    >
      <h2 className="text-xl font-bold">Here&rsquo;s your day as Martin has it</h2>
      <dl className="mt-3 grid gap-2 text-base">
        <Fact label="Date" value={facts.dateLabel} />
        <Fact
          label="Ceremony"
          value={joinTimePlace(facts.ceremonyTime, facts.ceremonyPlace)}
        />
        {ceremonyOnly ? null : (
          <Fact
            label="Reception"
            value={joinTimePlace(facts.receptionTime, facts.receptionPlace)}
          />
        )}
        {ceremonyOnly || !facts.firstDance ? null : (
          <Fact label="First dance" value={facts.firstDance} />
        )}
      </dl>
      {updated ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]">{updated}</p>
      ) : null}
      {freshShown && state.kind !== 'confirmed' ? (
        <p className="mt-3 font-bold">
          Your plan was just updated — here&rsquo;s your day as it stands
          now. Check it over, then tap Looks right.
        </p>
      ) : null}
      {state.kind === 'confirmed' ? (
        <p className="mt-3 font-bold">{`Plan confirmed ${stampDateLabel(state.at)}.`}</p>
      ) : null}
      {state.kind === 'stale' ? (
        <p className="mt-3 font-bold">
          You changed your plan since confirming — tap Looks right when
          it&rsquo;s set again.
        </p>
      ) : null}
      {state.kind === 'flagged' ? (
        <p className="mt-3 font-bold">
          {locked
            ? "You've told Martin something's changed. Your plan is finalized, so he'll make the change himself — message him if you haven't already."
            : "You've told Martin something's changed. Update whatever's different right in the plan, and he'll see it."}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        {state.kind !== 'confirmed' ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run('confirm')}
            className="inline-flex min-h-12 items-center justify-center rounded-[14px] bg-[var(--pink)] px-5 text-base font-bold text-[#0d0d0d] disabled:opacity-60"
          >
            {busy === 'confirm' ? 'Saving…' : 'Looks right'}
          </button>
        ) : null}
        {state.kind !== 'flagged' ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run('flag')}
            className="inline-flex min-h-12 items-center justify-center rounded-[14px] border-[1.5px] border-[var(--border-strong)] px-5 text-base font-bold text-white disabled:opacity-60"
          >
            {busy === 'flag' ? 'Saving…' : "Something's changed"}
          </button>
        ) : null}
      </div>
      {locked && state.kind !== 'flagged' ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]">
          Your plan is finalized — if something&rsquo;s changed,{' '}
          <a href={sayHelloHref()} className="underline">
            tell Martin directly
          </a>{' '}
          and he&rsquo;ll update it.
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-[var(--pink)]" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div className="flex flex-wrap gap-x-3">
      <dt className="w-24 shrink-0 font-bold">{label}</dt>
      <dd className="min-w-0">{value}</dd>
    </div>
  )
}

function joinTimePlace(time: string, place: string): string {
  if (time && place) return `${time} · ${place}`
  return time || place
}

/**
 * The home screen's one-line RSVP status. Renders only when the
 * loader found a line (final weeks or wedding week, a linked RSVP
 * site, at least one party) — a couple without one sees nothing.
 */
export function RsvpStatusLine() {
  const { page } = usePortal()
  const line = page.rsvpLine
  if (!line) return null
  return (
    <p className="mb-6 min-[1024px]:mb-8">
      <Link
        to="/rsvp/manage"
        className="inline-flex min-h-11 items-center text-sm underline"
      >
        {line.text}
      </Link>
    </p>
  )
}
