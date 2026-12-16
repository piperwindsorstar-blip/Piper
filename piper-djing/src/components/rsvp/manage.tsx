import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { Armchair, Ellipsis, LayoutDashboard, Users, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  autoRemindToggle,
  countsAreFinal,
  eventReplyCount,
  overviewNote,
  priceLabel,
  rsvpPhase,
} from '../../lib/rsvp/model.ts'
import {
  CONFIRM_GUARD_MS,
  confirmStart,
  confirmStep,
  type ConfirmState,
} from '../action-confirm.ts'
import { replyAuthorLabel } from '../../lib/rsvp/questions.ts'
import {
  askRsvpQuestion,
  downloadRsvpCsv,
  emailRsvpInvitations,
  lockRsvpFinalCount,
  requestRsvpSignIn,
  saveRsvpReplyEmail,
  signOutRsvp,
  saveRsvpSetup,
  saveSongStatus,
  sendTestRsvpEmail,
  setRsvpTheme,
} from '../../lib/rsvp/rsvp.functions.ts'
import { GuestPaste } from './guest-paste.tsx'
import {
  SIGN_IN_LINK_FAILED,
  SIGN_IN_LINK_SENT,
  SIGN_IN_LINK_START,
  signInLinkFailureNote,
  signInLinkOutcome,
  signInLinkStep,
  type SignInLinkStage,
} from './sign-in-link.ts'
import { SaveStatus, useAutosave } from './autosave.tsx'
import {
  CatererPrintDialog,
  PrintTimeline,
  SeatingPrintDialog,
  usePrintSheet,
} from './print.tsx'
import type { CatererSheet } from '../../lib/rsvp/caterer.ts'
import type { SeatingData } from './seating.tsx'
import type { TimelineData } from './timeline.tsx'
import type { getRsvpManage } from '../../lib/rsvp/rsvp.functions.ts'
import {
  RsvpLogo,
  RsvpThemeProvider,
  downloadText,
  rsvpButtonFit,
  rsvpField,
  rsvpGhost,
  rsvpGhostFit,
  useRsvpTheme,
} from './shell.tsx'
import { ActionButton } from '../action-button.tsx'
import type { RunResult } from '../action-button.tsx'

export type ManageData = NonNullable<Awaited<ReturnType<typeof getRsvpManage>>>
export type ReadyManage = Extract<ManageData, { mode: 'ready' }>

const LINKS = [
  { to: '/rsvp/manage', label: 'Overview' },
  { to: '/rsvp/manage/design', label: 'Invitations' },
  { to: '/rsvp/manage/guests', label: 'Guests & parties' },
  { to: '/rsvp/manage/events', label: 'Events & questions' },
  { to: '/rsvp/manage/seating', label: 'Seating chart' },
  { to: '/rsvp/manage/timeline', label: 'Timeline' },
  { to: '/rsvp/manage/songs', label: 'Song requests' },
  { to: '/rsvp/manage/exports', label: 'Exports' },
  { to: '/rsvp/manage/settings', label: 'Site settings' },
  { to: '/rsvp/tutorial', label: 'Tutorial' },
] as const

const PRIMARY = [
  { to: '/rsvp/manage', label: 'Overview', Icon: LayoutDashboard },
  { to: '/rsvp/manage/guests', label: 'Guests', Icon: Users },
  { to: '/rsvp/manage/seating', label: 'Seating', Icon: Armchair },
] as const

const MORE = LINKS.filter(
  (link) => !PRIMARY.some((primary) => primary.to === link.to),
)

// The sidebar leads with the three sections couples live in; the rest —
// mostly set-once pages — sit under their own heading.
const SIDEBAR_MAIN = LINKS.filter((link) =>
  ['/rsvp/manage', '/rsvp/manage/guests', '/rsvp/manage/seating'].includes(
    link.to,
  ),
)
const SIDEBAR_MORE = LINKS.filter(
  (link) => !SIDEBAR_MAIN.some((main) => main.to === link.to),
)

/**
 * Emails the signed-in couple a fresh sign-in link to their own
 * address. The state follows the call's RESULT (sign-in-link.ts):
 * the old button flipped to "Link sent" on any answer at all,
 * including the one that says the mail never went out.
 */
function SignInLinkButton({ email }: { email: string }) {
  const send = useServerFn(requestRsvpSignIn)
  const [stage, setStage] = useState<SignInLinkStage>(SIGN_IN_LINK_START)
  const [note, setNote] = useState(SIGN_IN_LINK_FAILED)
  if (stage === 'sent') return <span>{SIGN_IN_LINK_SENT}</span>
  return (
    <>
      <button
        type="button"
        className="underline underline-offset-2 hover:text-[var(--pink-soft)]"
        disabled={stage === 'sending'}
        onClick={() => {
          if (stage !== 'idle' && stage !== 'failed') return
          setStage((current) => signInLinkStep(current, 'click'))
          void send({ data: { email } })
            .then((result) => {
              setNote(signInLinkFailureNote(result))
              setStage((current) =>
                signInLinkStep(current, signInLinkOutcome(result)),
              )
            })
            .catch(() => {
              setNote(SIGN_IN_LINK_FAILED)
              setStage((current) =>
                signInLinkStep(current, signInLinkOutcome(null)),
              )
            })
        }}
      >
        {stage === 'sending'
          ? 'Sending…'
          : 'Email yourself a fresh sign-in link'}
      </button>
      {stage === 'failed' ? <span role="status"> {note}</span> : null}
    </>
  )
}

/** Signs this browser out of the RSVP, back to the sign-in page. */
function SignOutButton() {
  const signOut = useServerFn(signOutRsvp)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="underline underline-offset-2 hover:text-[var(--pink-soft)]"
      disabled={busy}
      onClick={() => {
        setBusy(true)
        void signOut()
          .then(() => router.navigate({ to: '/rsvp/sign-in' }))
          .catch(() => setBusy(false))
      }}
    >
      Sign out
    </button>
  )
}

export function ManageShell({
  data,
  children,
}: {
  data: ReadyManage
  children: ReactNode
}) {
  const theme = data.wedding.theme
  const [more, setMore] = useState(false)
  const couple = `${data.wedding.partnerOne} & ${data.wedding.partnerTwo}`
  const days =
    data.daysLeft === null
      ? ''
      : data.daysLeft === 0
        ? ' · today'
        : data.daysLeft < 0
          ? ''
          : ` · ${data.daysLeft} ${data.daysLeft === 1 ? 'day' : 'days'}`
  const when = `${headerDate(data.wedding.eventDate)}${days}`
  return (
    <RsvpThemeProvider theme={theme}>
      <div
        className={`portal min-h-screen print:block print:min-h-0 print:!bg-none md:grid md:grid-cols-[240px_1fr] ${theme === 'light' ? 'light' : ''}`}
        style={
          theme === 'light'
            ? ({ '--on-accent': '#FFFFFF' } as React.CSSProperties)
            : {
                backgroundImage:
                  'radial-gradient(ellipse at left, #2A1220 0%, #0D0D0D 55%)',
              }
        }
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 print:hidden md:hidden">
          <RsvpLogo className="h-8 w-auto" />
          <div className="min-w-0 text-right">
            <p className="truncate text-sm font-semibold">{couple}</p>
            <p className="truncate text-xs text-[var(--text-muted)]">{when}</p>
          </div>
        </header>
        <aside className="hidden p-4 print:hidden md:block md:border-r md:border-[var(--border)]">
          <div className="mb-6">
            <RsvpLogo />
          </div>
          <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
            WEDDING
          </p>
          <p className="mt-1 font-semibold">{couple}</p>
          <p className="text-sm text-[var(--text-muted)]">{when}</p>
          <nav className="mt-6 grid gap-1" aria-label="Wedding sections">
            {SIDEBAR_MAIN.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="min-h-11 whitespace-nowrap rounded-xl px-3 py-2 text-sm text-[var(--text-muted)] data-[status=active]:bg-[var(--field)] data-[status=active]:text-[var(--text)]"
                activeOptions={{ exact: link.to === '/rsvp/manage' }}
              >
                {link.label}
              </Link>
            ))}
            <p className="mt-4 px-3 text-xs tracking-[0.16em] text-[var(--text-faint)]">
              MORE
            </p>
            {SIDEBAR_MORE.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="min-h-11 whitespace-nowrap rounded-xl px-3 py-2 text-sm text-[var(--text-muted)] data-[status=active]:bg-[var(--field)] data-[status=active]:text-[var(--text)]"
                activeOptions={{ exact: link.to === '/rsvp/manage' }}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <ThemeToggle theme={theme} />
          <p className="mt-8 text-sm text-[var(--text-faint)]">
            DJ Piper P keeps the song requests with the wedding plan.
          </p>
        </aside>
        <div className="min-w-0 p-4 pb-28 print:p-0 md:p-8 md:pb-8">
          {children}
          <footer className="mt-10 border-t border-[var(--border)] pt-4 text-sm text-[var(--text-muted)] print:hidden">
            {`Signed in as ${couple}. `}
            {data.wedding.email ? (
              <SignInLinkButton email={data.wedding.email} />
            ) : (
              <Link to="/rsvp/sign-in" className="underline underline-offset-2">
                Email yourself a fresh sign-in link
              </Link>
            )}
            {' — no password, ever. '}
            <SignOutButton />
          </footer>
        </div>
        <nav
          aria-label="Wedding sections"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] print:hidden md:hidden"
        >
          {PRIMARY.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMore(false)}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-[var(--text-muted)] data-[status=active]:text-[var(--pink)]"
              activeOptions={{ exact: to === '/rsvp/manage' }}
            >
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          ))}
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore((open) => !open)}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${more ? 'text-[var(--pink)]' : 'text-[var(--text-muted)]'}`}
          >
            <Ellipsis size={20} aria-hidden="true" />
            More
          </button>
        </nav>
        {more ? (
          <div
            className="fixed inset-0 z-40 bg-black/50 print:hidden md:hidden"
            onClick={() => setMore(false)}
          >
            <div
              role="dialog"
              aria-label="More sections"
              className="absolute inset-x-0 bottom-0 rounded-t-[24px] border border-[var(--border)] bg-[var(--surface)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <p className="font-semibold">More</p>
                <button
                  type="button"
                  aria-label="Close"
                  className="grid h-11 w-11 place-items-center"
                  onClick={() => setMore(false)}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <nav className="mt-2 grid gap-1">
                {MORE.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMore(false)}
                    className="min-h-12 rounded-xl px-3 py-3 text-base data-[status=active]:bg-[var(--field)]"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <ThemeToggle theme={theme} />
            </div>
          </div>
        ) : null}
      </div>
    </RsvpThemeProvider>
  )
}

/** A party that has a plus-one, or a guest allowed to bring one. */
function mayBringSomeone(
  party: ReadyManage['wedding']['parties'][number],
): boolean {
  return (
    party.plusOneAllowed ||
    party.guests.some((guest) => guest.isPlusOne || guest.plusOneAllowed)
  )
}

/** "2027-06-12" → "Sat, Jun 12, 2027" for the dashboard header. */
function headerDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function ThemeToggle({ theme }: { theme: 'dark' | 'light' }) {
  const save = useServerFn(setRsvpTheme)
  const router = useRouter()
  return (
    <button
      type="button"
      className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] px-3 text-sm font-semibold text-[var(--text)]"
      onClick={() => {
        void save({
          data: { theme: theme === 'light' ? 'dark' : 'light' },
        }).then(async () => {
          await router.invalidate()
        })
      }}
    >
      {theme === 'light' ? 'Switch to dark' : 'Switch to light'}
    </button>
  )
}

export function PayWall({
  data,
}: {
  data: Extract<ManageData, { mode: 'pay' }>
}) {
  const piper = data.kind === 'piper'
  return (
    <main className="portal mx-auto grid min-h-screen max-w-xl content-center px-6">
      <p className="text-xs tracking-[0.18em] text-[var(--text-muted)]">RSVP</p>
      <h1 className="portal-display mt-3 text-5xl">{data.couple}</h1>
      <p className="mt-4 text-3xl font-semibold">{priceLabel(data.cents)}</p>
      <p className="mt-3 text-[var(--text-muted)]">
        {piper
          ? 'This is free because this email is on a paid Piper date.'
          : 'This is the $79 standalone price. It is free for a couple who has already paid Piper.'}
      </p>
      <p className="mt-3 text-[var(--text-muted)]">{`The guest link ${data.path ?? ''} turns on when Piper records the payment.`}</p>
    </main>
  )
}

/**
 * The couple's path through the product, in four steps. Every state comes
 * from the wedding's real numbers, so steps tick themselves off: guests
 * added, a reply in (the link must have been shared), nobody waiting, and
 * the caterer report — the one step that is an action, not a state.
 */
/** Replies progress: the count, the deadline, and the replies bar. */
function RepliesProgress({ data }: { data: ReadyManage }) {
  const { stats } = data
  if (stats.guests === 0) return null
  const replied = stats.attending + stats.declined
  const total = Math.max(stats.guests, 1)
  return (
    <section aria-label="Replies so far" className="mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-[var(--text-muted)]">
        <span>
          <span className="font-semibold text-[var(--text)]">{replied}</span>
          {` of ${stats.guests} replies in`}
        </span>
        {data.deadlineLabel ? (
          <span>
            {rsvpPhase(data.wedding, data.today) === 'open'
              ? `Reply by ${data.deadlineLabel}`
              : `Deadline was ${data.deadlineLabel} — passed`}
          </span>
        ) : null}
      </div>
      <div
        className="mt-2 flex h-3 overflow-hidden rounded-full bg-[var(--field)]"
        role="img"
        aria-label={`${stats.attending} attending, ${stats.declined} can't make it, ${stats.waitingGuests} waiting`}
      >
        <span
          className="bg-emerald-400"
          style={{ width: `${(stats.attending / total) * 100}%` }}
        />
        <span
          className="bg-rose-400"
          style={{ width: `${(stats.declined / total) * 100}%` }}
        />
        <span
          className="bg-amber-400"
          style={{ width: `${(stats.waitingGuests / total) * 100}%` }}
        />
      </div>
    </section>
  )
}

/** The one setup step the couple needs next, out of the four. */
function NextStep({ data }: { data: ReadyManage }) {
  const { stats } = data
  const [copied, setCopied] = useState(false)
  const replied = stats.attending + stats.declined
  const parties = data.wedding.parties.length
  const codeMode = data.wedding.accessMode === 'code'
  // The code rides inside the link, so guests who open it skip the code box.
  const shareLink = codeMode
    ? `${data.publicLink}?code=${data.wedding.inviteCode}`
    : data.publicLink
  const pinkAction =
    'inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]'
  const ghostAction =
    'inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-5 text-sm font-semibold'
  const steps: {
    title: string
    done: boolean
    body: string
    extra?: string
    action: ReactNode
  }[] = [
    {
      title: 'Add your guests',
      done: stats.guests > 0,
      body:
        stats.guests > 0
          ? `Done — ${stats.guests} guests in ${parties} ${parties === 1 ? 'party' : 'parties'}. Add more any time; each party gets its own reply link.`
          : 'Start with the guest list below — paste the names, and each party gets one link to reply.',
      action: (
        <Link to="/rsvp/manage/guests" className={ghostAction}>
          Open guest list
        </Link>
      ),
    },
    {
      title: 'Share your link',
      done: replied > 0,
      body: codeMode
        ? 'One link for everybody — the invite code is inside it, so guests never type anything. Text it, email it, or print it.'
        : 'One link for everybody — guests open it and find their name. Text it, email it, or print it.',
      extra: codeMode
        ? `Anyone who types the address by hand uses the code ${data.wedding.inviteCode}.`
        : undefined,
      action: (
        <button
          type="button"
          className={pinkAction}
          onClick={() => {
            void navigator.clipboard
              .writeText(shareLink)
              .then(() => setCopied(true))
          }}
        >
          {copied ? 'Copied' : 'Copy guest link'}
        </button>
      ),
    },
    {
      title: 'Watch the replies',
      done: stats.guests > 0 && stats.waitingParties === 0 && replied > 0,
      body:
        stats.guests === 0
          ? 'Replies land here the moment a guest answers.'
          : `${replied} of ${stats.guests} guests in · ${stats.attending} coming · ${stats.declined} can't make it${
              stats.waitingParties > 0
                ? ` · ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'} still to reply`
                : ''
            }.`,
      action: (
        <Link to="/rsvp/manage/guests" className={ghostAction}>
          {stats.waitingParties > 0 ? "See who's waiting" : 'Open guest list'}
        </Link>
      ),
    },
    {
      title: 'Hand your caterer the numbers',
      done: false,
      body: `One page: every meal, every dietary need, table by table — kids flagged. It's ready when the replies are.${data.catererLabel ? ` Caterer counts due ${data.catererLabel}.` : ''}`,
      action: (
        <Link to="/rsvp/manage/exports" className={ghostAction}>
          Caterer report
        </Link>
      ),
    },
  ]
  const current = steps.findIndex((step) => !step.done)
  const step = steps[current] ?? steps[steps.length - 1]!
  return (
    <section
      aria-label="Your next step"
      className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <p className="text-xs font-semibold tracking-[0.14em] text-[var(--pink)]">
        {`NEXT STEP · ${current + 1} OF 4`}
      </p>
      <h2 className="portal-display mt-1.5 text-2xl">{step.title}</h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">{step.body}</p>
      {step.extra ? (
        <p className="mt-1 text-sm text-[var(--text-faint)]">{step.extra}</p>
      ) : null}
      <div className="mt-3">{step.action}</div>
    </section>
  )
}

/** Martin's note under the greeting, in his words, from the live counts. */
function martinNote(data: ReadyManage): string {
  return overviewNote(
    data.stats,
    rsvpPhase(data.wedding, data.today),
    countsAreFinal(data.wedding, data.stats, data.today),
  )
}

/**
 * The permanent, quiet copy control for the one guest link — the same
 * link (invite code inside it, in code mode) and the same copy behaviour
 * as the step card's button.
 */
function CopyGuestLink({ data }: { data: ReadyManage }) {
  const [copied, setCopied] = useState(false)
  const shareLink =
    data.wedding.accessMode === 'code'
      ? `${data.publicLink}?code=${data.wedding.inviteCode}`
      : data.publicLink
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-4 text-sm"
      onClick={() => {
        void navigator.clipboard
          .writeText(shareLink)
          .then(() => setCopied(true))
      }}
    >
      {copied ? 'Copied' : 'Copy guest link'}
    </button>
  )
}

/**
 * The post-deadline Overview: no more chasing. The counts lead — called
 * "final" only once nobody is waiting or the couple locks them — and the
 * two main actions are the caterer report and the seating chart. After
 * the wedding the portal is read-only and this just says so, calmly.
 */
function FinalActions({ data }: { data: ReadyManage }) {
  const { stats } = data
  const lock = useServerFn(lockRsvpFinalCount)
  const router = useRouter()
  const surface = useSurface()
  const phase = rsvpPhase(data.wedding, data.today)
  const after = phase === 'after'
  const final = countsAreFinal(data.wedding, stats, data.today)
  const pinkAction =
    'inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]'
  const ghostAction =
    'inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-5 text-sm font-semibold'
  return (
    <section
      aria-label={after ? 'The wedding has happened' : 'Final counts'}
      className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <p className="text-xs font-semibold tracking-[0.14em] text-[var(--pink)]">
        {after
          ? 'THE WEDDING HAS HAPPENED'
          : final
            ? 'FINAL COUNTS'
            : 'DEADLINE PASSED'}
      </p>
      <h2 className="portal-display mt-1.5 text-2xl">
        {after
          ? 'These are the final counts'
          : final
            ? 'Counts are locked in'
            : 'Counts so far — not final yet'}
      </h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {`${stats.attending} coming · ${stats.declined} can't make it`}
        {stats.waitingParties > 0
          ? ` · ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'} still to reply${final ? ' — counted as not coming' : ''}`
          : ''}
        .
        {after
          ? ' This portal is read-only now; the exports below still work.'
          : !final
            ? ' Mark replies on the Guests page, move the deadline in Events & questions, or lock the count as it stands.'
            : ''}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link to="/rsvp/manage/exports" className={pinkAction}>
          Caterer report
        </Link>
        <Link to="/rsvp/manage/seating" className={ghostAction}>
          Seating chart
        </Link>
        {!after && !final ? (
          <ActionButton
            className={ghostAction}
            busy="Locking…"
            done="Locked"
            surface={surface}
            confirmMessage="Lock the final count? Anyone still waiting counts as not coming. Moving the deadline unlocks it again."
            confirmLabel="Lock the count"
            confirmNote="Not locked."
            onRun={async (): Promise<RunResult> => {
              const result = await lock()
              if (result.ok) await router.invalidate()
              return {
                ok: result.ok,
                message: result.ok ? 'Final count locked.' : result.error,
              }
            }}
          >
            Lock final count
          </ActionButton>
        ) : null}
      </div>
    </section>
  )
}

export function Overview({ data }: { data: ReadyManage }) {
  const { stats } = data
  const replied = stats.attending + stats.declined
  const empty = stats.guests === 0
  const setup = (
    <section aria-labelledby="rsvp-setup">
      <h2 id="rsvp-setup" className="portal-display text-2xl">
        {empty ? 'Start with your guest list' : 'When you need them'}
      </h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {empty
          ? 'Paste the names, and each party gets one link to reply.'
          : 'Your guest list, meal choices and reply email.'}
      </p>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <GuestPaste
          key={data.wedding.parties
            .map(
              (party) =>
                `${party.id}:${party.token}:${party.guests.map((guest) => guest.id).join('.')}`,
            )
            .join('|')}
          parties={data.wedding.parties}
          publicLink={data.publicLink}
          events={data.wedding.events}
          meals={mealsOf(data)}
          invited={data.invited}
        />
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
          <ReplyEmail data={data} />
        </div>
      </div>
    </section>
  )
  return (
    <div>
      <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
        OVERVIEW
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="portal-display text-4xl">{data.greeting}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <CopyGuestLink data={data} />
          <Link
            to="/rsvp/$slug"
            params={{ slug: data.wedding.slug }}
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-4 text-sm"
          >
            View guest site →
          </Link>
        </div>
      </div>
      <p className="mt-4 rounded-2xl border-l-4 border-[var(--pink)] bg-[var(--field)] px-4 py-3 text-sm">
        {martinNote(data)}
      </p>
      <RepliesProgress data={data} />
      {empty ? (
        <>
          <NextStep data={data} />
          <div className="mt-6">{setup}</div>
        </>
      ) : (
        <>
          <section
            aria-label="Replies"
            className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div>
              <p className="text-xs tracking-[0.14em] text-[var(--text-muted)]">
                REPLIES
              </p>
              <p className="mt-1 text-4xl font-semibold">
                {replied}
                <span className="text-xl font-normal text-[var(--text-muted)]">
                  {` of ${stats.guests ?? ''} guests`}
                </span>
              </p>
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <Legend
                dot="bg-emerald-400"
                text={`${stats.attending} attending`}
              />
              <Legend
                dot="bg-rose-400"
                text={`${stats.declined} can't make it`}
              />
              <Legend
                dot="bg-amber-400"
                text={`${stats.waitingGuests} waiting · ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'} still to reply`}
              />
            </ul>
            {stats.waitingParties > 0 &&
            rsvpPhase(data.wedding, data.today) === 'open' ? (
              <Link
                to="/rsvp/manage/guests"
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]"
              >
                See who is still waiting →
              </Link>
            ) : null}
          </section>
          {rsvpPhase(data.wedding, data.today) === 'open' ? (
            <NextStep data={data} />
          ) : (
            <FinalActions data={data} />
          )}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="font-semibold">Latest replies</h2>
              {stats.latest.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--text-muted)]">
                  Nobody has replied yet.
                </p>
              ) : (
                <ul className="mt-3 grid gap-3">
                  {stats.latest.map((party) => (
                    <li
                      key={party.partyId}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 text-sm"
                    >
                      <span className="truncate font-medium">{party.name}</span>
                      <span className="text-[var(--text-faint)]">
                        {party.ago}
                      </span>
                      <span
                        className={
                          party.tone === 'no'
                            ? 'text-rose-300 [.light_&]:text-rose-700'
                            : 'text-emerald-300 [.light_&]:text-emerald-700'
                        }
                      >
                        {party.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="font-semibold">By event</h2>
              <ul className="mt-3 grid gap-2 text-sm">
                {stats.byEvent.map((event) => (
                  <li key={event.id} className="flex justify-between gap-3">
                    <span>{event.name}</span>
                    <span className="shrink-0">
                      {`${event.attending ?? ''} attending`}
                    </span>
                  </li>
                ))}
              </ul>
              <h2 className="mt-5 font-semibold">Meals so far</h2>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                {stats.meals.length === 0
                  ? 'No meals yet.'
                  : stats.meals
                      .map((meal) => `${meal.label} ${meal.count}`)
                      .join(' · ')}
              </p>
              <h2 className="mt-5 font-semibold">Getting home</h2>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                {stats.gettingHome.length === 0
                  ? 'No answers yet.'
                  : stats.gettingHome
                      .map(
                        (home) =>
                          `${home.label} ${home.count} ${home.count === 1 ? 'party' : 'parties'}`,
                      )
                      .join(' · ')}
              </p>
            </section>
          </div>
          <div className="mt-6">
            <AskQuestion questions={data.questions} />
          </div>
          <div className="mt-8">{setup}</div>
        </>
      )}
    </div>
  )
}

function Legend({ dot, text }: { dot: string; text: string }) {
  return (
    <li className="flex items-center gap-2 text-[var(--text-muted)]">
      <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
      {text}
    </li>
  )
}

function mealsOf(data: ReadyManage): string[] {
  return (
    data.wedding.questions.find((question) => question.type === 'choice')
      ?.options ?? []
  )
}

function ReplyEmail({ data }: { data: ReadyManage }) {
  const save = useServerFn(saveRsvpReplyEmail)
  const router = useRouter()
  const [email, setEmail] = useState(data.wedding.replyEmail)
  const surface = useSurface()
  const hint = data.wedding.replyEmail
    ? 'A confirmed RSVP is emailed to the couple at this address.'
    : data.replyTarget
      ? 'A confirmed RSVP is emailed to the address on their Piper date. Save a couple address here to use that instead.'
      : "Enter the couple's email. A confirmed RSVP is emailed to them."
  return (
    <form
      className="grid gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4"
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="flex items-center justify-between gap-3">
        <label className="text-sm font-medium" htmlFor="reply-email">
          Couple's email
        </label>
        {email.trim() !== '' && email === data.wedding.replyEmail ? (
          <span className="text-sm text-emerald-400 [.light_&]:text-emerald-700">
            ✓ Saved
          </span>
        ) : null}
      </div>
      <input
        id="reply-email"
        type="email"
        autoComplete="email"
        className={rsvpField}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <p className="text-sm text-[var(--text-muted)]">{hint}</p>
      <ActionButton
        className={`${rsvpButtonFit} justify-self-start px-6`}
        busy="Saving…"
        done="Saved"
        surface={surface}
        onRun={async () => {
          const result = await save({ data: { email } })
          if (result.ok) await router.invalidate()
          return {
            ok: result.ok,
            message: result.ok ? 'Saved.' : result.error,
          }
        }}
      >
        Save
      </ActionButton>
    </form>
  )
}

function AskQuestion({ questions }: { questions: ReadyManage['questions'] }) {
  const ask = useServerFn(askRsvpQuestion)
  const router = useRouter()
  const [text, setText] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <section
      id="ask-martin"
      className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h2 className="text-lg font-semibold">Stuck? Ask Martin.</h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        Questions about your RSVP page — or the day itself. Martin reads these
        himself.
      </p>
      <form
        className="mt-3 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim() || busy) return
          setBusy(true)
          setNotice('')
          void ask({ data: { text } }).then(async (result) => {
            setBusy(false)
            if (!result.ok) {
              setNotice(result.error)
              return
            }
            setText('')
            setNotice(result.notice)
            await router.invalidate()
          })
        }}
      >
        <label className="text-sm" htmlFor="ask-question">
          Your question
          <textarea
            id="ask-question"
            className={`${rsvpField} mt-1 min-h-28 py-3`}
            placeholder="Type your question…"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button className={`${rsvpButtonFit}`} type="submit" disabled={busy}>
          Send
        </button>
      </form>
      {notice ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]">{notice}</p>
      ) : null}
      <ul className="mt-4 grid gap-3">
        {questions.map((question) => (
          <li key={question.id} className="text-sm">
            <p>{question.text}</p>
            <p className="mt-1 text-[var(--text-faint)]">
              {askedWhen(question.askedAt)}
            </p>
            {question.reply ? (
              <>
                <p className="mt-2 rounded-2xl bg-[var(--field)] p-3">
                  {question.reply}
                </p>
                <p className="mt-1 text-xs text-[var(--text-faint)]">
                  {question.repliedAt
                    ? `${replyAuthorLabel(question)} · ${askedWhen(question.repliedAt)}`
                    : replyAuthorLabel(question)}
                </p>
              </>
            ) : (
              <p className="mt-2 text-[var(--text-muted)]">
                Waiting for a reply
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function askedWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

/**
 * The Guests page is the one guest editor (GuestPaste) with a search and
 * reply-state filters on top. The old party drawer is gone: everything it
 * did — names, nicknames, reminder email, invited-to, marking a reply,
 * emailing the invitation, deleting the party — lives in each party's card.
 */
export function Guests({ data }: { data: ReadyManage }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'waiting' | 'replied' | 'plus'>(
    'all',
  )
  const everyone = data.wedding.parties
  const counts = {
    all: everyone.length,
    waiting: everyone.filter((party) => !party.lastRepliedAt).length,
    replied: everyone.filter((party) => party.lastRepliedAt).length,
    plus: everyone.filter(mayBringSomeone).length,
  }
  const visible = everyone.filter((party) => {
    const blob =
      `${party.name} ${party.guests.map((guest) => `${guest.firstName} ${guest.lastName} ${guest.altNames.join(' ')}`).join(' ')}`.toLowerCase()
    if (query && !blob.includes(query.toLowerCase())) return false
    if (filter === 'waiting') return !party.lastRepliedAt
    if (filter === 'replied') return Boolean(party.lastRepliedAt)
    if (filter === 'plus') return mayBringSomeone(party)
    return true
  })
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
            GUESTS & PARTIES
          </p>
          <h1 className="portal-display text-4xl">
            {`${data.stats.guests ?? ''} ${data.stats.guests === 1 ? 'guest' : 'guests'} in ${data.stats.parties ?? ''} ${data.stats.parties === 1 ? 'party' : 'parties'}`}
          </h1>
        </div>
        <EmailAllButton data={data} />
      </div>
      <p className="mt-4 rounded-2xl border-l-4 border-[var(--pink)] bg-[var(--field)] px-4 py-3 text-sm">
        {rsvpPhase(data.wedding, data.today) === 'after' ? (
          <>
            <strong>The wedding has happened.</strong>
            {' This page is read-only now — the list below is the final one.'}
          </>
        ) : rsvpPhase(data.wedding, data.today) === 'final' ? (
          <>
            <strong>The reply deadline has passed.</strong>
            {counts.waiting > 0
              ? ` ${counts.waiting} ${counts.waiting === 1 ? 'party' : 'parties'} still haven't replied — mark their replies on their cards, or leave them out. Reminders are off now.`
              : " Everyone's in — nothing left to chase."}
          </>
        ) : counts.waiting > 0 ? (
          <>
            <strong>{`${counts.waiting} ${counts.waiting === 1 ? 'party' : 'parties'} still to reply.`}</strong>
            {
              ' A reminder email is one tap on their card — it goes only to the parties still waiting, and only once a day.'
            }
          </>
        ) : (
          <>
            <strong>Everyone&apos;s replied.</strong>
            {
              ' Nothing left to chase — the list below is final unless someone updates their answer.'
            }
          </>
        )}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <input
          className={`${rsvpField} max-w-xs`}
          placeholder="Search names, nicknames..."
          aria-label="Search guests"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {(
          [
            ['all', 'All'],
            ['waiting', 'Still waiting'],
            ['replied', 'Replied'],
            ['plus', 'Plus-ones'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            className={`min-h-11 rounded-full border px-3 text-sm ${filter === id ? 'border-[var(--pink)] bg-[var(--pink-tint)] text-[var(--text)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
            onClick={() => setFilter(id)}
          >
            {label}
            <span className="ml-1.5 text-[var(--text-faint)]">
              {counts[id]}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-4">
        <GuestPaste
          key={data.wedding.parties
            .map(
              (party) =>
                `${party.id}:${party.token}:${party.guests.map((guest) => guest.id).join('.')}`,
            )
            .join('|')}
          parties={[...everyone].sort(
            (a, b) =>
              Number(Boolean(a.lastRepliedAt)) -
              Number(Boolean(b.lastRepliedAt)),
          )}
          publicLink={data.publicLink}
          events={data.wedding.events}
          meals={mealsOf(data)}
          invited={data.invited}
          visiblePartyIds={visible.map((party) => party.id)}
          reminder={
            rsvpPhase(data.wedding, data.today) === 'open'
              ? {
                  allowed: data.reminderManual.allowed,
                  lastAt: data.reminderManual.lastAt,
                  waitingCount: counts.waiting,
                }
              : undefined
          }
        />
      </div>
      {visible.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]">
          No parties match that search.
        </p>
      ) : null}
      <p className="mt-4 text-sm text-[var(--text-muted)]">
        Got an answer by phone or a paper card? Open the party and tap Mark
        their reply — it counts everywhere (replies, meals, the caterer report),
        and no email is sent.
      </p>
    </div>
  )
}

function EmailAllButton({ data }: { data: ReadyManage }) {
  const send = useServerFn(emailRsvpInvitations)
  const router = useRouter()
  const surface = useSurface()
  const ready = data.wedding.parties.filter((party) =>
    party.email.includes('@'),
  ).length
  const label = ready === 1 ? '1 party' : `${ready} parties`
  return (
    <ActionButton
      className={`${rsvpGhost} !w-auto`}
      busy="Sending…"
      done="Sent"
      surface={surface}
      disabled={ready === 0}
      disabledHint="Add an email to a party first."
      lastUsed={data.invitedAt ? `Sent ${shortWhen(data.invitedAt)}` : ''}
      confirmMessage={`Email the invitation to ${label}?`}
      confirmLabel="Send invitations"
      onRun={async (): Promise<RunResult> => {
        try {
          const result = await send({ data: { all: true } })
          await router.invalidate()
          return { ok: result.ok, message: result.detail }
        } catch {
          return { ok: false, message: 'The invitations did not send.' }
        }
      }}
    >
      Email all invitations
    </ActionButton>
  )
}

const EMAIL_LABELS: Record<string, string> = {
  invitation: 'Invitation',
  confirmation: 'Guest confirmation',
  reminder: 'Reminder',
  'reply-notice': 'Reply notice',
  welcome: 'Welcome receipt',
  'deadline-summary': 'Deadline summary',
  'piper-question': 'Question to Piper',
  'piper-signup': 'Signup to Piper',
  'piper-payment': 'Payment to Piper',
  'sign-in': 'Sign-in link',
  test: 'Test',
}

function emailLabel(row: { kind: string; testOf?: string }): string {
  if (row.kind === 'test' && row.testOf) {
    return `Test · ${EMAIL_LABELS[row.testOf] ?? row.testOf}`
  }
  return EMAIL_LABELS[row.kind] ?? row.kind
}

/** The portal's own light/dark choice, for the feedback colours. */
function useSurface(): 'dark' | 'light' {
  return useRsvpTheme()
}

const TORONTO = 'America/Toronto'

function dayStamp(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TORONTO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/** "today 8:15 AM", "yesterday 6:02 PM" or "Oct 13". */
function shortWhen(iso: string): string {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  const now = new Date()
  const stamp = dayStamp(then)
  if (stamp === dayStamp(now)) {
    return `today ${new Intl.DateTimeFormat('en-US', {
      timeZone: TORONTO,
      hour: 'numeric',
      minute: '2-digit',
    }).format(then)}`
  }
  if (stamp === dayStamp(new Date(now.getTime() - 86_400_000))) {
    return `yesterday ${new Intl.DateTimeFormat('en-US', {
      timeZone: TORONTO,
      hour: 'numeric',
      minute: '2-digit',
    }).format(then)}`
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TORONTO,
    month: 'short',
    day: 'numeric',
  }).format(then)
}

function emailWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

const TEST_EMAILS = [
  ['invitation', 'Invitation'],
  ['confirmation', 'Guest confirmation'],
  ['reminder', 'Reminder'],
  ['reply-notice', 'Reply notice'],
  ['welcome', 'Welcome receipt'],
  ['deadline-summary', 'Deadline summary'],
  ['sign-in', 'Sign-in link'],
] as const

export function Events({ data }: { data: ReadyManage }) {
  const save = useServerFn(saveRsvpSetup)
  const router = useRouter()
  const [events, setEvents] = useState(data.wedding.events)
  const [deadline, setDeadline] = useState(data.wedding.deadline)
  const [caterer, setCaterer] = useState(data.wedding.catererDeadline)
  const [autoRemind, setRemind] = useState(data.wedding.autoRemind)
  const [editing, setEditing] = useState('')
  // Past the deadline the switch must not pretend a reminder can
  // still go out: it renders unticked and disabled (autoRemindToggle).
  // It reads the form's own deadline, so moving the date back into
  // the future revives the switch without a reload.
  const remindToggle = autoRemindToggle(
    { deadline, eventDate: data.wedding.eventDate, autoRemind },
    data.today,
  )
  const original = new Set(data.wedding.events.map((item) => item.id))
  /**
   * Removing a saved event asks first, in the page (the shared
   * ActionButton state machine, safe focus policy): guest replies are
   * tied to events, so the question states how many would go with it.
   */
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
      removeNoteTimer.current = window.setTimeout(
        () => setRemoveNote(''),
        3000,
      )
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
  const autosave = useAutosave<Record<string, unknown>>(async (payload) => {
    const result = await save({ data: payload })
    if (!result.ok) {
      return {
        ok: false,
        error: 'error' in result ? result.error : 'Could not save.',
      }
    }
    await router.invalidate()
    return { ok: true }
  })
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
    // Only this page's fields. The meals and site settings save on their
    // own, so sending old copies of them here could undo those changes.
    autosave.schedule({
      deadline,
      catererDeadline: caterer,
      autoRemind,
      events,
    })
    // Only the couple's own edits trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, deadline, caterer, autoRemind])
  // A change made just before leaving the page still saves.
  useEffect(() => () => autosave.flush(), [autosave.flush])
  function patchEvent(id: string, change: Partial<(typeof events)[number]>) {
    setEvents((current) =>
      current.map((item) => (item.id === id ? { ...item, ...change } : item)),
    )
  }
  return (
    <div className="grid max-w-3xl gap-8">
      <form className="grid gap-4" onSubmit={(event) => event.preventDefault()}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
              EVENTS & QUESTIONS
            </p>
            <h1 className="portal-display text-4xl">What guests are asked</h1>
          </div>
          <Link
            to="/rsvp/$slug/find"
            params={{ slug: data.wedding.slug }}
            className={`${rsvpButtonFit}`}
          >
            Preview guest form
          </Link>
        </div>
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
                      {item.id === 'ceremony' || events.length <= 1 ? null : removeAsk?.id ===
                        item.id ? (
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
        <label className="flex min-h-11 items-center justify-between">
          Auto-reminder 7 days before deadline
          <input
            type="checkbox"
            checked={remindToggle.checked}
            disabled={remindToggle.disabled}
            onChange={(event) => setRemind(event.target.checked)}
          />
        </label>
        <p className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
          Changes save on their own.
          <SaveStatus phase={autosave.phase} error={autosave.error} />
        </p>
      </form>
    </div>
  )
}

const SONG_CHOICES = [
  { value: 'queued', label: 'Fine to play' },
  { value: 'must', label: 'Must play' },
  { value: 'no', label: 'Do not play' },
] as const

type SongStatus = (typeof SONG_CHOICES)[number]['value']

export function Songs({ data }: { data: ReadyManage }) {
  const save = useServerFn(saveSongStatus)
  const router = useRouter()
  /** Choices shown straight away while the save is on its way. */
  const [picked, setPicked] = useState<Record<string, SongStatus>>({})
  const [error, setError] = useState('')
  const unique = data.songs.length
  const requests = data.songs.reduce((sum, song) => sum + song.count, 0)
  return (
    <div>
      <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
        SONG REQUESTS
      </p>
      <h1 className="portal-display text-4xl">
        {requests === 0
          ? 'No requests yet'
          : `${requests} ${requests === 1 ? 'request' : 'requests'} · ${unique} ${unique === 1 ? 'song' : 'songs'}`}
      </h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        {requests === 0
          ? 'Guests can ask for a song when they reply. Their picks land here.'
          : 'Mark the ones that have to play, and any you never want played.'}
      </p>
      {error ? (
        <p className="mt-3 text-sm text-[var(--danger,#f87171)]" role="alert">
          {error}
        </p>
      ) : null}
      <ol className="mt-4 grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-3">
        {data.songs.map((song, index) => {
          const key = `${song.title}\u0000${song.artist}`
          const status = picked[key] ?? (song.status as SongStatus)
          return (
            <li
              key={key}
              className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {`${index + 1}. `}
                    {song.title}
                  </p>
                  <p className="text-sm text-[var(--text-muted)]">
                    {song.artist || 'Artist not given'}
                  </p>
                </div>
                <p className="shrink-0 text-sm text-[var(--text-muted)]">
                  {`${song.count ?? ''} ${song.count === 1 ? 'request' : 'requests'}`}
                </p>
              </div>
              {song.who ? (
                <p className="mt-1 text-sm text-[var(--text-faint)]">
                  {`Asked by ${song.who ?? ''}`}
                </p>
              ) : null}
              <div
                className="mt-3 grid grid-cols-3 gap-1 rounded-full border border-[var(--border-strong)] p-1 sm:max-w-md"
                role="group"
                aria-label={`What to do with ${song.title}`}
              >
                {SONG_CHOICES.map((choice) => {
                  const on = status === choice.value
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      aria-pressed={on}
                      className={`min-h-11 rounded-full px-2 text-sm font-semibold ${
                        on
                          ? choice.value === 'no'
                            ? 'bg-[var(--text)] text-[var(--bg,#0d0d0d)]'
                            : 'bg-[var(--pink)] text-[var(--on-accent,#0D0D0D)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                      onClick={() => {
                        if (on) return
                        setError('')
                        setPicked((current) => ({
                          ...current,
                          [key]: choice.value,
                        }))
                        void save({
                          data: {
                            title: song.title,
                            artist: song.artist,
                            status: choice.value,
                          },
                        })
                          .then((result) => {
                            if (!result.ok) throw new Error('not saved')
                            return router.invalidate()
                          })
                          .catch(() => {
                            setPicked((current) => {
                              const next = { ...current }
                              delete next[key]
                              return next
                            })
                            setError(
                              `Couldn't save the change to ${song.title}. Try again.`,
                            )
                          })
                      }}
                    >
                      {choice.label}
                    </button>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export type ExportSheets = {
  seating: SeatingData | null
  timeline: TimelineData | null
  caterer: CatererSheet | null
}

export function Exports({
  data,
  sheets,
}: {
  data: ReadyManage
  sheets: ExportSheets
}) {
  const { sheet, print } = usePrintSheet()
  const [seatingPrint, setSeatingPrint] = useState(false)
  const [catererPrint, setCatererPrint] = useState(false)
  const load = useServerFn(downloadRsvpCsv)
  const router = useRouter()
  const test = useServerFn(sendTestRsvpEmail)
  const surface = useSurface()
  const [testKind, setTestKind] = useState<string>('invitation')
  const [testNote, setTestNote] = useState('')
  const today = data.wedding.eventDate || 'rsvp'
  async function grab(
    kind: 'caterer' | 'songs' | 'guests' | 'seating' | 'escort' | 'timeline',
    name: string,
  ) {
    const body = await load({ data: { kind } })
    if (body)
      downloadText(`${name}-${today}.csv`, body, 'text/csv;charset=utf-8')
    // A caterer download stamps the wedding's last-export time; refresh so
    // the "last downloaded" line and the change marker stay truthful.
    if (kind === 'caterer') await router.invalidate()
  }
  return (
    <div>
      {sheets.seating ? (
        <SeatingPrintDialog
          open={seatingPrint}
          onClose={() => setSeatingPrint(false)}
          plan={sheets.seating.plan}
          guests={sheets.seating.guests}
          couple={sheets.seating.couple}
          dateLabel={sheets.seating.dateLabel}
        />
      ) : null}
      {sheets.caterer ? (
        <CatererPrintDialog
          open={catererPrint}
          onClose={() => setCatererPrint(false)}
          sheet={sheets.caterer}
        />
      ) : null}
      {sheet === 'timeline' && sheets.timeline ? (
        <div className="hidden print:block">
          <PrintTimeline
            timeline={sheets.timeline.timeline}
            venue={sheets.timeline.venue}
            couple={sheets.timeline.couple}
            dateLabel={sheets.timeline.dateLabel}
          />
        </div>
      ) : null}
      <div className="print:hidden">
        <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
          EXPORTS
        </p>
        <h1 className="portal-display text-4xl">Send the numbers</h1>
        <p className="mt-2 text-[var(--text-muted)]">
          Every file opens in Excel or Google Sheets. Accents and commas are
          handled.
        </p>
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <ExportCard
            title="Caterer report"
            body="Attending guests per event: name, party, meal, dietary needs, child"
            onClick={() => void grab('caterer', 'caterer-report')}
            onPrint={sheets.caterer ? () => setCatererPrint(true) : undefined}
          />
          <ExportCard
            title="DJ song list"
            body="Unique songs, artist, request count, who asked, do-not-play"
            onClick={() => void grab('songs', 'dj-song-requests')}
          />
          <ExportCard
            title="Full guest list"
            body="Every guest, every event, status, contact email"
            onClick={() => void grab('guests', 'guest-list')}
          />
          <ExportCard
            title="Seating chart"
            body="Table, seat, party, guest, child, meal, event. Unseated attending guests are listed last."
            onClick={() => void grab('seating', 'seating-chart')}
            onPrint={sheets.seating ? () => setSeatingPrint(true) : undefined}
          />
          <ExportCard
            title="Escort cards list"
            body="Every confirmed guest A–Z with their table and seat — for escort cards and the door."
            onClick={() => void grab('escort', 'escort-cards')}
          />
          <ExportCard
            title="Timeline"
            body="Every moment of the day, private ones included, for you and the DJ"
            onClick={() => void grab('timeline', 'timeline')}
            onPrint={sheets.timeline ? () => print('timeline') : undefined}
          />
        </div>
        {data.wedding.lastCatererExportAt ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {`Caterer report last downloaded ${shortWhen(data.wedding.lastCatererExportAt)}. In the next download, any party that replied since then is marked "Changed since last export: Yes" — and the mark clears on the download after that.`}
          </p>
        ) : null}
        {rsvpPhase(data.wedding, data.today) === 'open' ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {`Still waiting on ${data.stats.waitingParties ?? ''} ${data.stats.waitingParties === 1 ? 'party' : 'parties'} — the reminder button is on `}
            <Link to="/rsvp/manage/guests" className="underline">
              Guests &amp; parties
            </Link>
            {
              ", on each waiting party's card. The automatic note goes out 7 days before the deadline."
            }
          </p>
        ) : (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            The reply deadline has passed, so reminders are off.
          </p>
        )}
        <section className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="font-semibold">Send me a test</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Any email goes to the couple&apos;s own address only.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              className={`${rsvpField} max-w-xs`}
              aria-label="Email to test"
              value={testKind}
              onChange={(event) => {
                setTestKind(event.target.value)
                setTestNote('')
              }}
            >
              {TEST_EMAILS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <ActionButton
              className={`${rsvpGhostFit}`}
              busy="Sending…"
              done="Sent"
              surface={surface}
              lastUsed={
                !testNote && data.testedAt
                  ? `Last test sent ${shortWhen(data.testedAt)}`
                  : ''
              }
              onRun={async (): Promise<RunResult> => {
                setTestNote('')
                try {
                  const result = await test({ data: { kind: testKind } })
                  if (result.ok) {
                    const label =
                      TEST_EMAILS.find(([id]) => id === testKind)?.[1] ?? 'Test'
                    setTestNote(
                      `✓ ${result.detail.replace(/\.$/, '')} · ${label} · ${shortWhen(new Date().toISOString())}`,
                    )
                  }
                  await router.invalidate()
                  return {
                    ok: result.ok,
                    message: result.ok
                      ? ''
                      : result.detail || 'The test did not send.',
                  }
                } catch {
                  return {
                    ok: false,
                    message: 'The test did not send. Check your connection.',
                  }
                }
              }}
            >
              Send me a test
            </ActionButton>
          </div>
          {testNote ? (
            <p
              className={`mt-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${surface === 'light' ? 'border-emerald-600/40 text-emerald-700' : 'border-emerald-400/40 text-emerald-300'}`}
              role="status"
              aria-live="polite"
            >
              {testNote}
            </p>
          ) : null}
        </section>
        <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="font-semibold">Emails sent</h2>
          {data.emails.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Nothing sent yet.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2 text-sm">
              {data.emails.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    <span className="font-semibold">{emailLabel(row)}</span>
                    <span className="text-[var(--text-muted)]">{` → ${row.to ?? ''}`}</span>
                  </span>
                  <span
                    className={
                      row.delivered
                        ? 'text-emerald-300'
                        : 'text-[var(--text-faint)]'
                    }
                  >
                    {`${row.delivered ? 'Sent' : 'Not sent'} · ${emailWhen(row.sentAt) ?? ''}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function ExportCard({
  title,
  body,
  onClick,
  onPrint,
}: {
  title: string
  body: string
  onClick: () => void
  onPrint?: () => void
}) {
  return (
    <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex h-full flex-col justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{body}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded-full border border-[var(--border-strong)] px-4 text-sm"
            onClick={onClick}
          >
            Download CSV
          </button>
          {onPrint ? (
            <button
              type="button"
              className="min-h-11 rounded-full border border-[var(--border-strong)] px-4 text-sm"
              onClick={onPrint}
            >
              Print / PDF
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}

export function Settings({ data }: { data: ReadyManage }) {
  const save = useServerFn(saveRsvpSetup)
  const router = useRouter()
  const [accessMode, setMode] = useState(data.wedding.accessMode)
  const [inviteCode, setCode] = useState(data.wedding.inviteCode)
  const [showContact, setShow] = useState(data.wedding.showContact)
  const [contactPhone, setPhone] = useState(data.wedding.contactPhone)
  const [photoAlbumUrl, setAlbumUrl] = useState(data.wedding.photoAlbumUrl)
  const [registryUrl, setRegistryUrl] = useState(data.wedding.registryUrl)
  const [copied, setCopied] = useState(false)
  const autosave = useAutosave<Record<string, unknown>>(async (payload) => {
    const result = await save({ data: payload })
    if (!result.ok) {
      return {
        ok: false,
        error: 'error' in result ? result.error : 'Could not save.',
      }
    }
    await router.invalidate()
    return { ok: true }
  })
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (accessMode === 'code' && !inviteCode.trim()) {
      autosave.hold('Add an invite code, or pick another way in.')
      return
    }
    autosave.schedule({
      accessMode,
      inviteCode,
      showContact,
      contactPhone,
      photoAlbumUrl,
      registryUrl,
    })
    // Only the couple's own edits trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessMode, inviteCode, showContact, contactPhone, photoAlbumUrl, registryUrl])
  useEffect(() => () => autosave.flush(), [autosave.flush])
  return (
    <form
      className="grid max-w-xl gap-4"
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
            SITE SETTINGS
          </p>
          <h1 className="portal-display text-4xl">Share & privacy</h1>
        </div>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm text-[var(--text-muted)]">
          Who can open your site
        </legend>
        {(
          [
            [
              'code',
              'Invite link (easiest)',
              'Your link carries the code inside it — guests tap and they are in. Anyone who types the address by hand uses the code.',
            ],
            [
              'checkin',
              'Name check-in',
              'Guests find their own name on your list to get in. No code.',
            ],
            [
              'public',
              'Open link',
              'Anyone with the link can open it and reply. Not recommended.',
            ],
          ] as const
        ).map(([id, label, hint]) => (
          <label
            key={id}
            className={`flex min-h-11 items-start gap-3 rounded-2xl border p-3 ${accessMode === id ? 'border-[var(--pink)]' : 'border-[var(--border)]'}`}
          >
            <input
              type="radio"
              name="access"
              checked={accessMode === id}
              onChange={() => setMode(id)}
            />
            <span>
              <span className="block font-semibold">{label}</span>
              <span className="text-sm text-[var(--text-muted)]">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {accessMode === 'code' ? (
        <label className="text-sm" htmlFor="invite-code">
          Invite code
          <input
            id="invite-code"
            className={`${rsvpField} mt-1`}
            value={inviteCode}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
      ) : null}
      <label className="text-sm" htmlFor="site-address">
        Site address
        <input
          id="site-address"
          className={`${rsvpField} mt-1`}
          readOnly
          value={data.publicLink.replace(/^https?:\/\//, '')}
        />
      </label>
      <button
        type="button"
        className={rsvpGhost}
        onClick={() => {
          void navigator.clipboard
            .writeText(
              accessMode === 'code'
                ? `${data.publicLink}?code=${inviteCode}`
                : data.publicLink,
            )
            .then(() => setCopied(true))
        }}
      >
        {copied ? 'Copied' : 'Copy RSVP link'}
      </button>
      <label className="flex min-h-11 items-center justify-between text-sm">
        Show home address or phone numbers
        <input
          type="checkbox"
          checked={showContact}
          onChange={(event) => setShow(event.target.checked)}
        />
      </label>
      {showContact ? (
        <label className="text-sm" htmlFor="phone">
          Phone guests can text
          <input
            id="phone"
            className={`${rsvpField} mt-1`}
            value={contactPhone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
      ) : null}
      {data.wedding.priceKind === 'piper' ? (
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
            Guest photos are part of your booking. Paste the album link
            Martin set up for you, and after the wedding your guest page
            points everyone to it. Leave it empty and the page points
            guests to your printed QR code instead.
          </span>
        </label>
      ) : null}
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
    </form>
  )
}
