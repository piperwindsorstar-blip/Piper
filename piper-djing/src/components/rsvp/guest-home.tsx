import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useEffect, useRef, useState } from 'react'
import { priceLabel } from '../../lib/rsvp/model.ts'
import {
  findInvitation,
  unlockRsvpCode,
} from '../../lib/rsvp/rsvp.functions.ts'
import type { getRsvpHome } from '../../lib/rsvp/rsvp.functions.ts'
import {
  Field,
  RsvpFrame,
  RsvpHeader,
  Steps,
  rsvpButton,
  rsvpButtonFit,
  rsvpField,
  rsvpGhost,
} from './shell.tsx'
import { TheDay } from './timeline.tsx'
import {
  EnvelopeInvitation,
  InviteActions,
  RegistryCard,
} from './invitation.tsx'

export type HomeData = Awaited<ReturnType<typeof getRsvpHome>>
type ShownHome = Exclude<
  HomeData,
  { entry: 'missing' } | { entry: 'unpaid' } | { entry: 'moved' }
>

export function GuestHome({
  data,
  autoCode = '',
}: {
  data: HomeData
  /** Invite code carried in the couple's shared link (?code=…). */
  autoCode?: string
}) {
  if (data.entry === 'missing') {
    return (
      <RsvpFrame>
        <RsvpHeader />
        <h1 className="portal-display text-4xl">That RSVP is not here.</h1>
        <Link to="/rsvp" className={`${rsvpButton} mt-8`}>
          Start an RSVP
        </Link>
      </RsvpFrame>
    )
  }
  if (data.entry === 'unpaid') {
    return (
      <RsvpFrame>
        <RsvpHeader />
        <p className="text-xs tracking-[0.18em] text-[var(--text-muted)]">
          RSVP
        </p>
        <h1 className="portal-display mt-3 text-4xl">{data.couple}</h1>
        <p className="mt-4 text-[var(--text-muted)]">{`This guest link turns on when the ${priceLabel(data.cents) ?? ''} payment is recorded. It's free with a paid Piper date. A standalone RSVP is $79.`}</p>
      </RsvpFrame>
    )
  }
  // An old address never renders: the route's loader turns the
  // 'moved' answer into a redirect to the current address first.
  if (data.entry === 'moved') return null
  if (data.afterWedding) {
    return (
      <RsvpFrame>
        <RsvpHeader />
        <p className="text-xs tracking-[0.18em] text-[var(--text-muted)]">
          RSVP
        </p>
        <h1 className="portal-display mt-3 text-4xl">{data.couple}</h1>
        <p className="mt-3 text-[var(--text-muted)]">
          {data.dateLabel}
          <br />
          {data.venue}
        </p>
        <p className="mt-4 text-[var(--text-muted)]">
          The wedding has happened — thank you for celebrating with{' '}
          {data.couple}. Replies are closed now.
        </p>
        {data.guestPhotos ? (
          <section className="mt-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="portal-display text-2xl">Got photos from the day?</h2>
            <p className="mt-2 text-[var(--text-muted)]">
              {data.couple} would love to see the day through your eyes.
              {data.photoAlbumUrl
                ? ' Add yours to their guest album — just your name, no app and no sign-up.'
                : ' Use the photo QR code from the wedding to add yours — just your name, no app and no sign-up. The album stays up for a year.'}
            </p>
            {data.photoAlbumUrl ? (
              <a
                href={data.photoAlbumUrl}
                target="_blank"
                rel="noreferrer"
                className={`${rsvpButton} mt-4`}
              >
                Share your photos
              </a>
            ) : null}
          </section>
        ) : null}
      </RsvpFrame>
    )
  }
  if (data.entry === 'code')
    return <CodeGate slug={data.slug} home={data} autoCode={autoCode} />
  if (data.entry === 'find') return <FindInvitation slug={data.slug} />
  return <WeddingHome data={data} />
}

function CodeGate({
  slug,
  home,
  autoCode = '',
}: {
  slug: string
  home: ShownHome
  autoCode?: string
}) {
  const unlock = useServerFn(unlockRsvpCode)
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // A code that arrived inside the link is tried on its own, once, so the
  // guest lands straight on the invitation.
  const tried = useRef(false)
  useEffect(() => {
    if (!autoCode || tried.current) return
    tried.current = true
    setCode(autoCode)
    setBusy(true)
    void unlock({ data: { slug, code: autoCode } }).then(async (result) => {
      if (result.ok) {
        // The gate cookie is set; drop the code from the address bar.
        window.history.replaceState(null, '', window.location.pathname)
        await router.invalidate()
      } else {
        setError('That code does not match the invitation.')
      }
      setBusy(false)
    })
  }, [autoCode, slug, unlock, router])
  return (
    <RsvpFrame>
      <RsvpHeader />
      <p className="text-center text-xs tracking-[0.2em] text-[var(--text-muted)]">
        YOU&apos;RE INVITED
      </p>
      <h1 className="portal-display mt-3 text-center text-5xl">
        {home.couple}
      </h1>
      <p className="mt-3 text-center text-[var(--text-muted)]">
        {home.dateLabel}
        <br />
        {home.venue}
      </p>
      <form
        className="mt-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4"
        onSubmit={(event) => {
          event.preventDefault()
          setBusy(true)
          setError('')
          void unlock({ data: { slug, code } }).then(async (result) => {
            if (!result.ok) {
              setError(
                'error' in result && result.error
                  ? result.error
                  : 'That code does not match the invitation.',
              )
              setBusy(false)
              return
            }
            await router.invalidate()
            setBusy(false)
          })
        }}
      >
        <Field id="invite-code" label="Invite code" error={error}>
          <input
            id="invite-code"
            className={rsvpField}
            value={code}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'invite-code-error' : 'invite-help'}
            onChange={(event) => setCode(event.target.value)}
          />
        </Field>
        <p id="invite-help" className="mt-2 text-sm text-[var(--text-faint)]">
          It&apos;s on your invitation, under the QR code.
        </p>
        <button className={`${rsvpButton} mt-4`} type="submit" disabled={busy}>
          Open invitation →
        </button>
      </form>
      <RegistryCard couple={home.couple} url={home.registryUrl} />
      {home.showContact && home.contactPhone ? (
        <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
          {`Trouble getting in? Text ${home.contactName ?? ''} at ${home.contactPhone ?? ''}`}
        </p>
      ) : null}
    </RsvpFrame>
  )
}

function WeddingHome({ data }: { data: ShownHome }) {
  const days =
    data.daysLeft === null
      ? ''
      : data.daysLeft >= 0
        ? `${data.daysLeft} ${data.daysLeft === 1 ? 'day' : 'days'} left · takes about 2 minutes`
        : 'The reply date has passed — late replies still come in'
  return (
    <RsvpFrame hidePhoto>
      <RsvpHeader />
      <h1 className="sr-only">{`${data.couple ?? ''} wedding invitation`}</h1>
      <EnvelopeInvitation view={data.invite} rememberAs={data.slug}>
        <InviteActions
          view={data.invite}
          primary={
            <Link
              to="/rsvp/$slug/find"
              params={{ slug: data.slug }}
              className={`${rsvpButtonFit} px-6`}
            >
              RSVP now
            </Link>
          }
        />
        <section className="mt-8 rounded-3xl border border-[var(--pink)] bg-[var(--surface)] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{`Please RSVP by ${data.deadline ?? ''}`}</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{days}</p>
            </div>
            <span className="rounded-full bg-[var(--pink-tint)] px-3 py-1 text-xs text-[var(--pink-soft)]">
              Open
            </span>
          </div>
          {/* The name search is offered only where it can work: in
              Invite-link mode the server refuses it (M1), because
              guests arrive by their link or the code — so the page
              never offers a search that can only answer "couldn't
              find that name". Name check-in keeps it, and Open link
              renders exactly as before (M1 companion, Dec 17, 2026). */}
          {data.accessMode !== 'code' ? (
            <Link
              to="/rsvp/$slug/find"
              params={{ slug: data.slug }}
              className={`${rsvpButton} mt-4`}
            >
              Find my invitation
            </Link>
          ) : null}
        </section>
        <RegistryCard couple={data.couple} url={data.registryUrl} />
        {data.day.length > 0 ? (
          <TheDay moments={data.day} />
        ) : data.schedule.length === 0 ? null : (
          <>
            <h2 className="mt-8 text-xs tracking-[0.18em] text-[var(--text-muted)]">
              SCHEDULE
            </h2>
            <ul className="mt-3 grid gap-3">
              {data.schedule.map((item) => (
                <li
                  key={`${item.name}-${item.time}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
                >
                  <span>
                    <span className="block font-semibold">{item.name}</span>
                    <span className="text-sm text-[var(--text-muted)]">
                      {item.time}
                      {item.place ? ` · ${item.place}` : ''}
                    </span>
                  </span>
                  {item.note ? (
                    <span className="text-sm text-[var(--text-faint)]">
                      {item.note}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
        {data.notes.length > 0 ? (
          <>
            <h2
              id="details"
              className="mt-8 text-xs tracking-[0.18em] text-[var(--text-muted)]"
            >
              GOOD TO KNOW
            </h2>
            <ul className="mt-3 grid gap-2 text-sm text-[var(--text-muted)]">
              {data.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </>
        ) : null}
        {data.caterer ? (
          <p className="mt-6 text-sm text-[var(--text-faint)]">{`The caterer needs counts by ${data.caterer ?? ''}.`}</p>
        ) : null}
      </EnvelopeInvitation>
    </RsvpFrame>
  )
}

export function FindInvitation({
  slug,
  contact = { name: '', phone: '' },
}: {
  slug: string
  contact?: { name: string; phone: string }
}) {
  const find = useServerFn(findInvitation)
  const router = useRouter()
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [error, setError] = useState('')
  /** True when the name was not on the list, not just too short. */
  const [notListed, setNotListed] = useState(false)
  const [found, setFound] = useState<{
    token: string
    partyName: string
    line: string
  } | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <RsvpFrame>
      <RsvpHeader step="Step 1 of 2" />
      <Steps step={1} total={2} />
      <h1 className="portal-display text-4xl">Find your invitation</h1>
      <p className="mt-2 text-[var(--text-muted)]">
        Enter your name as it appears on the envelope. You&apos;ll be able to
        reply for everyone in your party.
      </p>
      <form
        className="mt-6 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setBusy(true)
          setError('')
          setNotListed(false)
          setFound(null)
          void find({ data: { slug, first, last } }).then((result) => {
            setBusy(false)
            if (!result.ok) {
              setError(result.error)
              setNotListed('reason' in result && result.reason === 'none')
              return
            }
            setFound(result)
          })
        }}
      >
        <Field id="first-name" label="First name">
          <input
            id="first-name"
            className={rsvpField}
            autoComplete="given-name"
            value={first}
            onChange={(event) => setFirst(event.target.value)}
          />
        </Field>
        <Field
          id="last-name"
          label="Last name"
          error={error && !found && !notListed ? error : ''}
        >
          <input
            id="last-name"
            className={rsvpField}
            autoComplete="family-name"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'last-name-error' : undefined}
            value={last}
            onChange={(event) => setLast(event.target.value)}
          />
        </Field>
        <button className={rsvpButton} type="submit" disabled={busy}>
          {busy ? 'Searching…' : found ? 'Search again' : 'Find my invitation'}
        </button>
      </form>
      {found ? (
        <section className="mt-4 rounded-3xl border border-emerald-500/70 bg-[var(--surface)] p-4">
          <p className="text-xs tracking-[0.16em] text-emerald-300 [.light_&]:text-emerald-700">
            WE FOUND YOU
          </p>
          <h2 className="portal-display mt-2 text-2xl">{found.partyName}</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{found.line}</p>
          <button
            type="button"
            className={`${rsvpButton} mt-4`}
            onClick={() => {
              void router.navigate({
                to: '/rsvp/$slug/p/$token',
                params: { slug, token: found.token },
              })
            }}
          >
            Yes, that&apos;s us →
          </button>
        </section>
      ) : null}
      {notListed && !found ? (
        <section
          className="mt-4 rounded-3xl border border-[var(--pink)] bg-[var(--surface)] p-4 text-sm"
          role="alert"
        >
          <p className="font-semibold">We couldn&apos;t find that name</p>
          <ul className="mt-2 grid gap-1 text-[var(--text-muted)]">
            <li>Try the full name on the envelope.</li>
            <li>Try a maiden name or the other name on the envelope.</li>
            <li>Check the spelling.</li>
          </ul>
        </section>
      ) : null}
      <p className="mt-6 text-center text-sm text-[var(--text-faint)]">
        Only your own party is shown — we never list other guests.
      </p>
      {notListed && !found ? (
        contact.phone ? (
          <a
            className={`${rsvpGhost} mt-4`}
            href={`sms:${contact.phone.replace(/[^\d+]/g, '')}`}
          >
            {`Text ${contact.name || 'the couple'} at ${contact.phone ?? ''}`}
          </a>
        ) : (
          <Link
            to="/rsvp/$slug"
            params={{ slug }}
            className={`${rsvpGhost} mt-4`}
          >
            Back to the invitation
          </Link>
        )
      ) : null}
    </RsvpFrame>
  )
}
