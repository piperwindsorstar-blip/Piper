import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import {
  Armchair,
  Download,
  Inbox,
  LayoutDashboard,
  Settings as SettingsIcon,
  Users,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  autoRemindToggle,
  countsAreFinal,
  dietaryOptionsByKind,
  partiesChangedSinceExport,
  priceLabel,
  repliesDueLine,
  rsvpPhase,
  shortMonthDay,
} from '../../lib/rsvp/model.ts'
import { madeOnFileStamp } from '../../lib/rsvp/made-on.ts'
import {
  handoffBadges,
  partyHasDietary,
  partyHasNotes,
  songHandoffLine,
} from '../../lib/rsvp/home.ts'
import type { HandoffBadge } from '../../lib/rsvp/home.ts'
import { replyAuthorLabel } from '../../lib/rsvp/questions.ts'
import {
  addRsvpTestParty,
  askRsvpQuestion,
  downloadRsvpCsv,
  emailRsvpInvitations,
  lockRsvpFinalCount,
  removeRsvpParty,
  requestRsvpSignIn,
  renameRsvpSite,
  saveRsvpReplyEmail,
  signOutRsvp,
  saveRsvpSetup,
  saveSongStatus,
  sendTestRsvpEmail,
  setRsvpTheme,
  stampCatererExport,
} from '../../lib/rsvp/rsvp.functions.ts'
import { GuestPaste } from './guest-paste.tsx'
import { guestShareLink, qrFileName, qrPngDataUrl } from './qr-link.ts'
import { ReminderRoundButton } from './home.tsx'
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
  seedWeddingVersion,
  useWeddingConflict,
  useWeddingSave,
} from './wedding-save.ts'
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
  { to: '/rsvp/manage', label: 'Home' },
  { to: '/rsvp/manage/design', label: 'Your page' },
  { to: '/rsvp/manage/guests', label: 'Guests' },
  { to: '/rsvp/manage/replies', label: 'Replies' },
  { to: '/rsvp/manage/seating', label: 'Seating' },
  { to: '/rsvp/manage/timeline', label: 'Timeline' },
  { to: '/rsvp/manage/songs', label: 'Song requests' },
  { to: '/rsvp/manage/exports', label: 'Hand-offs' },
  { to: '/rsvp/manage/settings', label: 'Site settings' },
  { to: '/rsvp/manage/more', label: 'More' },
  { to: '/rsvp/tutorial', label: 'Tutorial' },
] as const

// The five steps are the tab row (Dec 16, 2026 reorganization): Home,
// Guests, Replies, Seating, Hand-offs. Everything else lives behind
// the gear, on the More page and in the sidebar's second list.
const PRIMARY = [
  { to: '/rsvp/manage', label: 'Home', Icon: LayoutDashboard },
  { to: '/rsvp/manage/guests', label: 'Guests', Icon: Users },
  { to: '/rsvp/manage/replies', label: 'Replies', Icon: Inbox },
  { to: '/rsvp/manage/seating', label: 'Seating', Icon: Armchair },
  { to: '/rsvp/manage/exports', label: 'Hand-offs', Icon: Download },
] as const

// The sidebar leads with the five steps; the rest — mostly set-once
// pages — sit under their own heading.
const SIDEBAR_MAIN = LINKS.filter((link) =>
  [
    '/rsvp/manage',
    '/rsvp/manage/guests',
    '/rsvp/manage/replies',
    '/rsvp/manage/seating',
    '/rsvp/manage/exports',
  ].includes(link.to),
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

/**
 * The overwrite guard's one banner: a save from this page lost the
 * race to another phone or tab, so nothing here overwrote anything —
 * the page refreshes to the newest version and asks the couple to
 * check it over, the planning portal's handshake in RSVP words.
 */
function WeddingConflictBanner() {
  const router = useRouter()
  const conflicted = useWeddingConflict()
  if (!conflicted) return null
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

export function ManageShell({
  data,
  children,
}: {
  data: ReadyManage
  children: ReactNode
}) {
  // Every load (and refresh) of Manage names the record version the
  // couple's saves are edited from — the guard's seed.
  useEffect(() => {
    seedWeddingVersion(data.wedding.version)
  }, [data.wedding.version])
  const theme = data.wedding.theme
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
          <div className="flex min-w-0 items-center gap-1">
            <div className="min-w-0 text-right">
              <p className="truncate text-sm font-semibold">{couple}</p>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {when}
              </p>
            </div>
            <Link
              to="/rsvp/manage/more"
              aria-label="More — settings and set-once pages"
              className="grid h-11 w-11 shrink-0 place-items-center text-[var(--text-muted)] data-[status=active]:text-[var(--pink)]"
            >
              <SettingsIcon size={20} aria-hidden="true" />
            </Link>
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
          <WeddingConflictBanner />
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
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] print:hidden md:hidden"
        >
          {PRIMARY.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-[var(--text-muted)] data-[status=active]:text-[var(--pink)]"
              activeOptions={{ exact: to === '/rsvp/manage' }}
            >
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </RsvpThemeProvider>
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
  const save = useWeddingSave(useServerFn(setRsvpTheme))
  const router = useRouter()
  return (
    <button
      type="button"
      className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] px-3 text-sm font-semibold text-[var(--text)]"
      onClick={() => {
        void save({ theme: theme === 'light' ? 'dark' : 'light' }).then(
          async () => {
            await router.invalidate()
          },
        )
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
        {repliesDueLine(data.wedding, data.today) ? (
          <span>{repliesDueLine(data.wedding, data.today)}</span>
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

/**
 * The guest link card (stage 2, from the approved mockup): the link
 * itself, Copy link, and Open beside it — Open is the couple's own
 * preview of their guest page, in a new tab. The link copied and
 * opened is the same share link couples have always sent (carrying
 * the invite code in code mode). Pass H added the QR download: the
 * same link again, as a print-ready PNG for invitation cards.
 */
function GuestLinkCard({ data }: { data: ReadyManage }) {
  const [copied, setCopied] = useState(false)
  const [qrBusy, setQrBusy] = useState(false)
  const [qrFailed, setQrFailed] = useState(false)
  const shareLink = guestShareLink(
    data.publicLink,
    data.wedding.accessMode,
    data.wedding.inviteCode,
  )
  return (
    <section
      aria-label="Your guest link"
      className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h2 className="font-semibold">Your guest link</h2>
      <p className="mt-1 text-sm break-all text-[var(--text-muted)]">
        {shareLink.replace(/^https?:\/\//, '')}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]"
          onClick={() => {
            void navigator.clipboard
              .writeText(shareLink)
              .then(() => setCopied(true))
          }}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <a
          href={shareLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-5 text-sm font-semibold"
        >
          Open
        </a>
        <button
          type="button"
          disabled={qrBusy}
          className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-5 text-sm font-semibold disabled:opacity-60"
          onClick={() => {
            setQrBusy(true)
            setQrFailed(false)
            void qrPngDataUrl(shareLink)
              .then((url) => {
                const anchor = document.createElement('a')
                anchor.href = url
                anchor.download = qrFileName(data.wedding.slug)
                anchor.click()
              })
              .catch(() => setQrFailed(true))
              .finally(() => setQrBusy(false))
          }}
        >
          {qrBusy ? 'Making your QR code…' : 'Download QR code'}
        </button>
      </div>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Open shows your page the way guests see it. Putting this on a
        digital invite? Add the QR code and make it tappable with this
        same link — guests opening it on their phone can&apos;t scan
        their own screen.
      </p>
      {qrFailed ? (
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          The QR code didn&apos;t come out — give it another try in a
          moment.
        </p>
      ) : null}
    </section>
  )
}

/** "2026-07-20T…" → "Jul 20" for a waiting party's invited line. */
function invitedLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Toronto',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

/**
 * The post-deadline Overview: the counts lead — called "final" only
 * once nobody is waiting or the couple locks them — and the main
 * actions are the caterer report and the seating chart. Chasing does
 * NOT stop here (Pass B, Dec 16, 2026): while parties are still to
 * reply, the reminder round is offered with the same 24-hour rule.
 * After the wedding the portal is read-only and this just says so,
 * calmly.
 */
function FinalActions({ data }: { data: ReadyManage }) {
  const { stats } = data
  const lock = useWeddingSave(useServerFn(lockRsvpFinalCount))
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
          ? ' This portal is read-only now; the downloads on Hand-offs still work.'
          : !final
            ? ' Mark replies on the Guests page, move the deadline on Your page, or lock the count as it stands.'
            : ' A reply that still comes in updates these counts and the caterer sheet.'}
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
            confirmMessage="Lock the final count? Anyone still waiting counts as not coming. Moving the deadline unlocks it again. Replies can still come in after you lock — if one does, the counts and the caterer sheet update."
            confirmLabel="Lock the count"
            confirmNote="Not locked."
            onRun={async (): Promise<RunResult> => {
              const result = await lock({})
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
      {!after && stats.waitingParties > 0 ? (
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <p className="text-sm text-[var(--text-muted)]">
            Still chasing? A reminder round still works after the deadline —
            one round every 24 hours, to every waiting party with an email.
            {stats.waitingNoEmailParties > 0
              ? ` ${stats.waitingNoEmailParties} ${stats.waitingNoEmailParties === 1 ? 'has' : 'have'} no email — a reminder can't reach them. Their Guests cards carry their link to send by text.`
              : ''}
          </p>
          <div className="mt-3">
            <ReminderRoundButton
              data={data}
              label={
                stats.waitingEmailParties > 0
                  ? `Send a reminder to all ${stats.waitingEmailParties} ${stats.waitingEmailParties === 1 ? 'party' : 'parties'}`
                  : 'Send a reminder'
              }
              disabled={stats.waitingEmailParties === 0}
              disabledHint="Nobody still waiting has an email on file — send their link by text from their Guests cards."
            />
          </div>
        </div>
      ) : null}
    </section>
  )
}

/**
 * The Replies step (Dec 16, 2026 reorganization, stages 1–2): the
 * reply content that used to share the Overview — counts, the guest
 * link, the chase list, the reminder round, the latest replies —
 * under its own tab. Stage 2 completed the screen to the approved
 * mockup: a three-number counts row, the guest link card with Open
 * beside Copy link, and the not-replied list with the reminder round
 * under it (chasing is a filter on this screen, not a destination).
 * Every control is the one couples already use, unchanged.
 */
export function Replies({ data }: { data: ReadyManage }) {
  const { stats } = data
  const [openReplyId, setOpenReplyId] = useState<string | null>(null)
  const replied = stats.attending + stats.declined
  const phase = rsvpPhase(data.wedding, data.today)
  const waiting = data.wedding.parties.filter(
    (party) => !party.isTest && !party.lastRepliedAt,
  )
  const shownWaiting = waiting.slice(0, 3)
  return (
    <div>
      <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
        REPLIES
      </p>
      <h1 className="portal-display mt-2 text-4xl">
        {stats.guests === 0
          ? 'No replies yet'
          : `${replied} of ${stats.guests} in`}
      </h1>
      <RepliesProgress data={data} />
      <GuestLinkCard data={data} />
      {stats.guests === 0 ? (
        <p className="mt-6 text-sm text-[var(--text-muted)]">
          Replies land here the moment a guest answers. Add your parties on the
          Guests tab, then share your link.
        </p>
      ) : (
        <>
          <section
            aria-label="Reply counts"
            className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-4xl font-semibold">{stats.attending}</p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">coming</p>
              </div>
              <div>
                <p className="text-4xl font-semibold">{stats.declined}</p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  can&apos;t make it
                </p>
              </div>
              <div>
                <p className="text-4xl font-semibold">{stats.waitingGuests}</p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  waiting
                  <span className="block">
                    {`in ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'}`}
                  </span>
                </p>
              </div>
            </div>
          </section>
          {phase === 'open' && stats.waitingParties > 0 ? (
            <section
              aria-label="Not replied"
              className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <h2 className="font-semibold">
                {`Not replied — ${stats.waitingGuests} ${stats.waitingGuests === 1 ? 'guest' : 'guests'} in ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'}`}
              </h2>
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {shownWaiting.map((party) => {
                  const invited = data.invited[party.id]
                  return (
                    <li
                      key={party.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
                    >
                      <span>
                        <span className="font-medium">{party.name}</span>
                        {` · ${party.guests.length}`}
                      </span>
                      {invited ? (
                        <span className="text-[var(--text-faint)]">
                          {`invited ${invitedLabel(invited)}`}
                        </span>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
              {waiting.length > shownWaiting.length ? (
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  {`+ ${waiting.length - shownWaiting.length} more ${waiting.length - shownWaiting.length === 1 ? 'party' : 'parties'}`}
                </p>
              ) : null}
              <p className="mt-3 text-sm text-[var(--text-muted)]">
                One round every 24 hours — it only ever goes to parties still
                waiting.
              </p>
              {stats.waitingNoEmailParties > 0 ? (
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  {`${stats.waitingParties} waiting · ${stats.waitingNoEmailParties} ${stats.waitingNoEmailParties === 1 ? 'has' : 'have'} no email — a reminder can't reach them. Their Guests cards carry their link to send by text.`}
                </p>
              ) : null}
              <div className="mt-3">
                <ReminderRoundButton
                  data={data}
                  label={
                    stats.waitingEmailParties > 0
                      ? `Send a reminder to all ${stats.waitingEmailParties} ${stats.waitingEmailParties === 1 ? 'party' : 'parties'}`
                      : 'Send a reminder'
                  }
                  disabled={stats.waitingEmailParties === 0}
                  disabledHint="Nobody still waiting has an email on file — send their link by text from their Guests cards."
                />
              </div>
            </section>
          ) : null}
          {phase !== 'open' ? <FinalActions data={data} /> : null}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="font-semibold">Latest replies</h2>
              {stats.latest.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--text-muted)]">
                  Nobody has replied yet.
                </p>
              ) : (
                <ul className="mt-3 grid gap-3">
                  {stats.latest.map((party) => {
                    const open = openReplyId === party.partyId
                    return (
                      <li key={party.partyId} className="text-sm">
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() =>
                            setOpenReplyId(open ? null : party.partyId)
                          }
                          className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 text-left"
                        >
                          <span className="truncate font-medium">
                            {party.name}
                          </span>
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
                          <span
                            aria-hidden="true"
                            className="text-[var(--text-faint)]"
                          >
                            {open ? '▴' : '▾'}
                          </span>
                        </button>
                        <p className="mt-1 text-[var(--text-muted)]">
                          {party.people.map((person, index) => (
                            <span key={index}>
                              {index > 0 ? ' · ' : ''}
                              {person.name}
                              {person.plusOne ? (
                                <span className="text-[var(--text-faint)]">
                                  {' · plus-one'}
                                </span>
                              ) : null}
                              {person.child ? (
                                <span className="text-[var(--text-faint)]">
                                  {' · child'}
                                </span>
                              ) : null}
                            </span>
                          ))}
                        </p>
                        {party.allergies.length > 0 ? (
                          <p className="mt-1 font-semibold">
                            {`⚠ ${party.allergies.join(' · ')}`}
                          </p>
                        ) : null}
                        {open ? (
                          <div className="mt-2 border-t border-[var(--border)] pt-2">
                            <p className="text-[var(--text-faint)]">
                              {`Replied ${party.detail.repliedAt}`}
                            </p>
                            <ul className="mt-2 grid gap-2">
                              {party.detail.people.map((person, index) => (
                                <li key={index}>
                                  <p>
                                    <span className="font-medium">
                                      {person.name}
                                    </span>
                                    {person.plusOne ? (
                                      <span className="text-[var(--text-faint)]">
                                        {' · plus-one'}
                                      </span>
                                    ) : null}
                                    {person.child ? (
                                      <span className="text-[var(--text-faint)]">
                                        {' · child'}
                                      </span>
                                    ) : null}
                                    {` — ${person.status}`}
                                  </p>
                                  {person.meal || person.dietary ? (
                                    <p className="text-[var(--text-muted)]">
                                      {[person.meal, person.dietary]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </p>
                                  ) : null}
                                  {person.allergy ? (
                                    <p className="font-semibold">
                                      {`⚠ ${person.allergy}`}
                                    </p>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                            {party.detail.songs.length > 0 ? (
                              <p className="mt-2 text-[var(--text-muted)]">
                                {party.detail.songs
                                  .map(
                                    (song) =>
                                      `Song: ${song.label} (${song.by})`,
                                  )
                                  .join(' · ')}
                              </p>
                            ) : null}
                            {party.detail.note ? (
                              <p className="mt-2 text-[var(--text-muted)]">
                                {`Note to the couple: ${party.detail.note}`}
                              </p>
                            ) : null}
                            {party.detail.seatingNote ? (
                              <p className="mt-2 text-[var(--text-muted)]">
                                {`Seating: ${party.detail.seatingNote}`}
                              </p>
                            ) : null}
                            {party.detail.gettingHome ? (
                              <p className="mt-2 text-[var(--text-muted)]">
                                {`Getting home: ${party.detail.gettingHome}`}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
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
                      {`${event.attending} attending`}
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
        </>
      )}
    </div>
  )
}

/**
 * The auto-reminder switch, on the More page (it lived in Events &
 * questions until the reorganization). It sends only its own field —
 * saveRsvpSetup keeps every other field's saved value, the same
 * contract the settings pages rely on — and past the deadline it
 * renders unticked and disabled, because the automatic reminder can
 * no longer go out then (manual rounds still can; they live on
 * Replies and Guests).
 */
function AutoReminder({ data }: { data: ReadyManage }) {
  const save = useWeddingSave(useServerFn(saveRsvpSetup))
  const router = useRouter()
  const [autoRemind, setRemind] = useState(data.wedding.autoRemind)
  const toggle = autoRemindToggle(
    {
      deadline: data.wedding.deadline,
      eventDate: data.wedding.eventDate,
      autoRemind,
    },
    data.today,
  )
  const autosave = useAutosave<Record<string, unknown>>(async (payload) => {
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
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    autosave.schedule({ autoRemind })
    // Only the couple's own flip triggers a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRemind])
  useEffect(() => () => autosave.flush(), [autosave.flush])
  return (
    <div>
      <label className="flex min-h-11 items-center justify-between gap-3">
        <span>
          <span className="block font-semibold">Automatic reminder</span>
          <span className="text-sm text-[var(--text-muted)]">
            {`7 days before the deadline · ${toggle.checked ? 'On' : 'Off'}`}
          </span>
        </span>
        <input
          type="checkbox"
          checked={toggle.checked}
          disabled={toggle.disabled}
          onChange={(event) => setRemind(event.target.checked)}
        />
      </label>
      <p className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
        Changes save on their own.
        <SaveStatus phase={autosave.phase} error={autosave.error} />
      </p>
    </div>
  )
}

/**
 * The More page (Dec 16, 2026 reorganization, stage 1): set-once
 * things and the fine print, behind the gear. The reminder switch and
 * the reply-notifications address live here; the rest are doors to
 * the pages couples already know. No Delete — deleting an RSVP stays
 * with Martin in the Desk (parked, Dec 16, 2026).
 */
export function More({ data }: { data: ReadyManage }) {
  const access = data.wedding.accessMode
  const accessTitle =
    access === 'code'
      ? 'Invite code'
      : access === 'checkin'
        ? 'Name check-in'
        : 'Open link'
  const accessBody =
    access === 'code'
      ? `Guests enter the code ${data.wedding.inviteCode} on their digital invitation.`
      : access === 'checkin'
        ? 'Guests find their own name on your list to get in.'
        : 'Anyone with the link can open your page and reply.'
  const doors = [
    { to: '/rsvp/manage/design', label: 'Your page' },
    { to: '/rsvp/manage/timeline', label: 'Timeline' },
    { to: '/rsvp/manage/songs', label: 'Song requests' },
    { to: '/rsvp/manage/settings', label: 'Site settings' },
  ] as const
  return (
    <div className="grid max-w-3xl gap-8">
      <div>
        <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
          MORE
        </p>
        <h1 className="portal-display mt-2 text-4xl">More</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Set-once things and the fine print.
        </p>
      </div>
      <section
        aria-label="Reminders"
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <h2 className="text-xs font-semibold tracking-[0.14em] text-[var(--text-muted)]">
          REMINDERS
        </h2>
        <div className="mt-2">
          <AutoReminder data={data} />
        </div>
      </section>
      <section
        aria-label="Who can open your RSVP"
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <h2 className="text-xs font-semibold tracking-[0.14em] text-[var(--text-muted)]">
          WHO CAN OPEN YOUR RSVP
        </h2>
        <p className="mt-2 font-semibold">{accessTitle}</p>
        <p className="mt-0.5 text-sm text-[var(--text-muted)]">{accessBody}</p>
        <Link
          to="/rsvp/manage/settings"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--pink-soft)]"
        >
          Change it in Site settings →
        </Link>
      </section>
      <div>
        <h2 className="mb-2 text-xs font-semibold tracking-[0.14em] text-[var(--text-muted)]">
          REPLY NOTIFICATIONS
        </h2>
        <ReplyEmail data={data} />
      </div>
      <nav aria-label="Set-once pages" className="grid gap-1">
        {doors.map((door) => (
          <Link
            key={door.to}
            to={door.to}
            className="min-h-12 rounded-xl px-3 py-3 text-base data-[status=active]:bg-[var(--field)]"
          >
            {door.label}
          </Link>
        ))}
        <Link
          to="/rsvp/tutorial"
          className="min-h-12 rounded-xl px-3 py-3 text-base"
        >
          Tutorial
          <span className="block text-sm text-[var(--text-muted)]">
            Watch the walkthrough
          </span>
        </Link>
      </nav>
      <AskQuestion questions={data.questions} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
        <p className="text-sm text-[var(--text-muted)]">
          Questions come straight to Martin, the DJ who runs this — not a help
          desk.
        </p>
        <ThemeToggle theme={data.wedding.theme} />
      </div>
    </div>
  )
}

function mealsOf(data: ReadyManage): string[] {
  return (
    data.wedding.questions.find((question) => question.type === 'choice')
      ?.options ?? []
  )
}

function dietsOf(data: ReadyManage): string[] {
  return (
    data.wedding.questions.find((question) => question.type === 'pills')
      ?.options ?? []
  )
}

function allergyDietsOf(data: ReadyManage): string[] {
  return dietaryOptionsByKind(data.wedding).allergies
}

function ReplyEmail({ data }: { data: ReadyManage }) {
  const save = useWeddingSave(useServerFn(saveRsvpReplyEmail))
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
          const result = await save({ email })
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
 * filters on top. The old party drawer is gone: everything it did —
 * names, nicknames, reminder email, invited-to, marking a reply,
 * emailing the invitation, deleting the party — lives in each party's
 * card, and the answers the party sent (meals, dietary needs, songs,
 * seating note, getting home) print on the card too. The chips slice
 * those answers: Not replied is the chase, and Dietary, Notes and
 * Unseated (stage 3 of the reorganization) filter answers and seats
 * that already exist — they change nothing stored.
 */
/**
 * The test-party card (Pass H, Dec 17, 2026): the couple adds a
 * throwaway party of themselves and opens its link to try the guest
 * reply flow end to end. The party is on the record like any other —
 * its link works, its reply saves — but it never counts anywhere:
 * not in the numbers above, not in the caterer report, not in a
 * reminder round. Removing it is the ordinary party removal.
 */
function TestPartyCard({ data }: { data: ReadyManage }) {
  const router = useRouter()
  const add = useWeddingSave(useServerFn(addRsvpTestParty))
  const remove = useWeddingSave(useServerFn(removeRsvpParty))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const testParty = data.wedding.parties.find((party) => party.isTest)
  if (rsvpPhase(data.wedding, data.today) === 'after') return null
  const link = testParty
    ? `${data.publicLink}/p/${testParty.token}`
    : ''
  const run = async (call: () => Promise<{ ok: boolean }>) => {
    setBusy(true)
    setFailed(false)
    const result = await call()
    setBusy(false)
    if (!result.ok) {
      setFailed(true)
      return
    }
    await router.invalidate()
  }
  return (
    <section
      aria-label="Test your RSVP page"
      className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h2 className="font-semibold">Try it as a guest</h2>
      {testParty ? (
        <>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {testParty.lastRepliedAt
              ? 'Your test reply is in. It changed nothing in your counts — open the link any time to try again, or take the test party off.'
              : 'Your test party is ready. Open its link and send a reply, the way a guest would — it never counts toward your numbers.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]"
            >
              Open the test link
            </a>
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-5 text-sm font-semibold"
              onClick={() => {
                void navigator.clipboard
                  .writeText(link)
                  .then(() => setCopied(true))
              }}
            >
              {copied ? 'Copied' : 'Copy test link'}
            </button>
            <button
              type="button"
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-5 text-sm font-semibold disabled:opacity-60"
              onClick={() => {
                void run(() => remove({ id: testParty.id }))
              }}
            >
              {busy ? 'Taking it off…' : 'Remove test party'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Add a test party and open its link to see your page exactly
            as your guests do, and send a practice reply. It never
            counts toward your numbers, and you can take it off any
            time.
          </p>
          <div className="mt-3">
            <button
              type="button"
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)] disabled:opacity-60"
              onClick={() => {
                void run(() => add({}))
              }}
            >
              {busy ? 'Adding…' : 'Add a test party'}
            </button>
          </div>
        </>
      )}
      {failed ? (
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          That didn&apos;t save — give it another try in a moment.
        </p>
      ) : null}
    </section>
  )
}

export function Guests({ data }: { data: ReadyManage }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<
    'all' | 'waiting' | 'dietary' | 'notes' | 'unseated'
  >('all')
  // The couple's test party is not a guest-list party — it lives on
  // its own card below (Pass H) and never counts here.
  const everyone = data.wedding.parties.filter((party) => !party.isTest)
  const unseated = new Set(data.unseatedPartyIds)
  const counts = {
    all: everyone.length,
    waiting: everyone.filter((party) => !party.lastRepliedAt).length,
    dietary: everyone.filter(partyHasDietary).length,
    notes: everyone.filter(partyHasNotes).length,
    unseated: everyone.filter((party) => unseated.has(party.id)).length,
  }
  const visible = everyone.filter((party) => {
    const blob =
      `${party.name} ${party.guests.map((guest) => `${guest.firstName} ${guest.lastName} ${guest.altNames.join(' ')}`).join(' ')}`.toLowerCase()
    if (query && !blob.includes(query.toLowerCase())) return false
    if (filter === 'waiting') return !party.lastRepliedAt
    if (filter === 'dietary') return partyHasDietary(party)
    if (filter === 'notes') return partyHasNotes(party)
    if (filter === 'unseated') return unseated.has(party.id)
    return true
  })
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
            GUESTS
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
              ? ` ${counts.waiting} ${counts.waiting === 1 ? 'party' : 'parties'} still haven't replied — mark their replies on their cards, or leave them out. A reminder round still works — one tap on a waiting party's card, once every 24 hours.`
              : " Everyone's in — nothing left to chase."}
          </>
        ) : counts.waiting > 0 ? (
          <>
            <strong>{`${counts.waiting} ${counts.waiting === 1 ? 'party' : 'parties'} still to reply.`}</strong>
            {
              ' A reminder email is one tap on their card — it goes to every waiting party with an email, and only once every 24 hours.'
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
      <TestPartyCard data={data} />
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
            ['waiting', 'Not replied'],
            ['dietary', 'Dietary'],
            ['notes', 'Notes'],
            ['unseated', 'Unseated'],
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
          diets={dietsOf(data)}
          allergyDiets={allergyDietsOf(data)}
          invited={data.invited}
          visiblePartyIds={visible.map((party) => party.id)}
          reminder={
            rsvpPhase(data.wedding, data.today) !== 'after'
              ? {
                  allowed: data.reminderManual.allowed,
                  lastAt: data.reminderManual.lastAt,
                  waitingCount: counts.waiting,
                  reachableCount:
                    data.stats.waitingEmailParties,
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
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Your guest list is deleted 90 days after your wedding, and backup
        copies are erased within 30 days after that.
      </p>
    </div>
  )
}

function EmailAllButton({ data }: { data: ReadyManage }) {
  const send = useServerFn(emailRsvpInvitations)
  const router = useRouter()
  const surface = useSurface()
  const ready = data.wedding.parties.filter(
    (party) => !party.isTest && party.email.includes('@'),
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
  'deletion-reminder': 'Deletion reminder',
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
  ['deletion-reminder', 'Deletion reminder'],
  ['sign-in', 'Sign-in link'],
] as const

const SONG_CHOICES = [
  { value: 'queued', label: 'Fine to play' },
  { value: 'must', label: 'Must play' },
  { value: 'no', label: 'Do not play' },
] as const

type SongStatus = (typeof SONG_CHOICES)[number]['value']

export function Songs({ data }: { data: ReadyManage }) {
  const save = useWeddingSave(useServerFn(saveSongStatus))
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
                          title: song.title,
                          artist: song.artist,
                          status: choice.value,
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
  // A print only counts as "sent to the caterer" once the couple says
  // so: opening the print dialog and cancelling in the OS flow must
  // not stamp the last-export moment and clear the changed count
  // (checkpoint fix, Dec 16, 2026). The print button records that the
  // flow ran; closing the dialog then asks, in the hand-offs area.
  const [printAttempted, setPrintAttempted] = useState(false)
  const [sentPrompt, setSentPrompt] = useState(false)
  const load = useServerFn(downloadRsvpCsv)
  const stampPrint = useServerFn(stampCatererExport)
  const router = useRouter()
  const test = useServerFn(sendTestRsvpEmail)
  const surface = useSurface()
  const [testKind, setTestKind] = useState<string>('invitation')
  const [testNote, setTestNote] = useState('')
  const today = data.wedding.eventDate || 'rsvp'
  // The Draft/Final labels come from the same derivation Home uses —
  // one rule, two screens (reorganization stage 5). The labels live on
  // this screen only; the downloads are the exports as they always were.
  const badges = handoffBadges(data.wedding, data.stats, data.seating, data.today)
  // Parties whose latest reply landed after the caterer sheet last left
  // the building (download or print) — the same derivation the CSV's
  // "Changed since last export" column uses (Pass A, Dec 16, 2026).
  const changedParties = partiesChangedSinceExport(data.wedding)
  const catererDue = data.wedding.catererDeadline
    ? shortMonthDay(data.wedding.catererDeadline)
    : ''
  async function grab(
    kind: 'caterer' | 'songs' | 'guests' | 'seating' | 'escort' | 'timeline',
    name: string,
  ) {
    const body = await load({ data: { kind } })
    if (body)
      downloadText(
        `${name}-${today}-made-${madeOnFileStamp(new Date())}.csv`,
        body,
        'text/csv;charset=utf-8',
      )
    // A caterer download stamps the wedding's last-export time; refresh so
    // the "last downloaded" line and the change marker stay truthful.
    if (kind === 'caterer') await router.invalidate()
  }
  async function confirmCatererSent() {
    // The couple says the printed sheet reached the caterer: stamp
    // the same last-export moment a download stamps, and refresh so
    // the changed count clears.
    await stampPrint()
    setSentPrompt(false)
    await router.invalidate()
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
          onClose={() => {
            setCatererPrint(false)
            if (printAttempted) {
              setPrintAttempted(false)
              setSentPrompt(true)
            }
          }}
          sheet={sheets.caterer}
          onPrint={() => setPrintAttempted(true)}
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
          HAND-OFFS
        </p>
        <h1 className="portal-display text-4xl">Hand-offs</h1>
        <p className="mt-2 text-[var(--text-muted)]">
          The files everyone else needs from you. Every file opens in Excel
          or Google Sheets, and downloads work any time.
        </p>
        <section
          aria-label="The hand-offs"
          className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <div className="grid gap-5">
            <HandoffRow
              title="Caterer sheet"
              badge={badges.caterer}
              body={`Every coming guest, their meal and dietary needs, table by table.${catererDue ? ` Counts due ${catererDue} — set on Your page.` : ''}`}
              onDownload={() => void grab('caterer', 'caterer-report')}
              onPrint={
                sheets.caterer ? () => setCatererPrint(true) : undefined
              }
            />
            <HandoffRow
              title="Escort cards"
              badge={badges.escort}
              body="Each guest's name and table, ready to print."
              onDownload={() => void grab('escort', 'escort-cards')}
            />
            <HandoffRow
              title="Song list"
              badge={badges.songs}
              body={songHandoffLine(data.wedding)}
              onDownload={() => void grab('songs', 'dj-song-requests')}
            />
          </div>
          {badges.caption ? (
            <p className="mt-4 text-sm text-[var(--text-muted)]">
              {badges.caption}
            </p>
          ) : null}
          {changedParties > 0 ? (
            <p className="mt-4 text-sm font-medium">
              {`${changedParties} ${changedParties === 1 ? 'party' : 'parties'} changed since your last caterer sheet`}
            </p>
          ) : null}
          {sentPrompt ? (
            <div className="mt-4 rounded-2xl border border-[var(--border-strong)] p-4">
              <p className="font-semibold">Did that go to your caterer?</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                If the sheet you just printed is the one your caterer
                will work from, mark it as sent — the count above starts
                again from that copy, so replies that land later stand
                out.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]"
                  onClick={() => void confirmCatererSent()}
                >
                  Mark as sent
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-full border border-[var(--border-strong)] px-4 text-sm"
                  onClick={() => setSentPrompt(false)}
                >
                  Not yet
                </button>
              </div>
            </div>
          ) : null}
        </section>
        <section className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="font-semibold">When is the caterer sheet final?</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Downloads work any time. While anyone coming is still unseated,
            this screen calls the sheet a Draft; it turns Final once every
            coming guest has a seat. Mark a party that never replied as
            coming and it goes back to Draft — they have no seat yet. The
            file itself is the same either way.
          </p>
        </section>
        <h2 className="mt-8 text-xs font-semibold tracking-[0.14em] text-[var(--text-muted)]">
          MORE DOWNLOADS
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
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
        {rsvpPhase(data.wedding, data.today) !== 'after' &&
        data.stats.waitingParties > 0 ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {`Still waiting on ${data.stats.waitingParties ?? ''} ${data.stats.waitingParties === 1 ? 'party' : 'parties'} — send a reminder round from `}
            <Link to="/rsvp/manage/replies" className="underline">
              Replies
            </Link>
            {rsvpPhase(data.wedding, data.today) === 'open'
              ? ', or mark a reply by hand on Guests. The automatic note goes out 7 days before the deadline.'
              : ', or mark a reply by hand on Guests. Rounds keep working after the deadline.'}
          </p>
        ) : null}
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

/**
 * One headline hand-off (stage 5): the file's name, its Draft/Final
 * badge (the pill Home's download rows wear), one plain line about
 * what it is, and a Download that is always enabled — downloads have
 * never waited on anything. The caterer row keeps its print view.
 */
function HandoffRow({
  title,
  badge,
  body,
  onDownload,
  onPrint,
}: {
  title: string
  badge: HandoffBadge
  body: string
  onDownload: () => void
  onPrint?: () => void
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{title}</h2>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide ${
            badge.state === 'final'
              ? 'bg-emerald-400/20 text-emerald-300 [.light_&]:text-emerald-700'
              : badge.state === 'draft'
                ? 'bg-amber-400/20 text-amber-300 [.light_&]:text-amber-700'
                : 'bg-[var(--field)] text-[var(--text-muted)]'
          }`}
        >
          {badge.label}
        </span>
      </div>
      <p className="mt-1 text-sm text-[var(--text-muted)]">{body}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          className="min-h-11 rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]"
          onClick={onDownload}
        >
          Download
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
  const save = useWeddingSave(useServerFn(saveRsvpSetup))
  const rename = useWeddingSave(useServerFn(renameRsvpSite))
  const router = useRouter()
  const [accessMode, setMode] = useState(data.wedding.accessMode)
  const [inviteCode, setCode] = useState(data.wedding.inviteCode)
  const [showContact, setShow] = useState(data.wedding.showContact)
  const [contactPhone, setPhone] = useState(data.wedding.contactPhone)
  const [partnerEmail, setPartnerEmail] = useState(data.wedding.partnerEmail)
  const [partnerNote, setPartnerNote] = useState('')
  const [address, setAddress] = useState(data.wedding.slug)
  const [addressError, setAddressError] = useState('')
  const [addressNote, setAddressNote] = useState('')
  const [addressBusy, setAddressBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const autosave = useAutosave<Record<string, unknown>>(async (payload) => {
    const result = await save(payload)
    if (!result.ok) {
      return {
        ok: false,
        error: 'error' in result ? result.error : 'Could not save.',
        conflict: 'conflict' in result ? result.conflict : undefined,
      }
    }
    setPartnerNote(
      'note' in result && typeof result.note === 'string' ? result.note : '',
    )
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
      partnerEmail,
    })
    // Only the couple's own edits trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessMode, inviteCode, showContact, contactPhone, partnerEmail])
  useEffect(() => () => autosave.flush(), [autosave.flush])
  // The address is not an autosave field: moving a site is a
  // deliberate act with its own button, and its own guarded save —
  // the same version stamp as every other couple save, so a stale
  // tab's rename is refused, never stomped over a newer save.
  const changeAddress = async () => {
    const wanted = address.trim()
    if (!wanted || wanted === data.wedding.slug || addressBusy) return
    setAddressBusy(true)
    setAddressError('')
    setAddressNote('')
    const result = await rename({ newSlug: wanted })
    setAddressBusy(false)
    if (!result.ok) {
      setAddressError(
        'error' in result && result.error
          ? result.error
          : 'That address could not be changed.',
      )
      return
    }
    const landed = result as { slug?: unknown; publicLink?: unknown }
    if (typeof landed.slug === 'string') {
      setAddress(landed.slug)
      setAddressNote(
        `Your address is now ${
          typeof landed.publicLink === 'string'
            ? landed.publicLink.replace(/^https?:\/\//, '')
            : landed.slug
        }. Your old address keeps working.`,
      )
    }
    await router.invalidate()
  }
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
      <div className="text-sm">
        <label htmlFor="site-address">Site address</label>
        <p className="mt-1 text-[var(--text-muted)]">
          This is the address on your digital invitation and in your
          messages. You can change it — your old address keeps working and
          sends guests to the new one.
        </p>
        <div className="mt-2 flex items-stretch gap-2">
          <span className="flex items-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--text-muted)]">
            {data.publicLink
              .slice(0, data.publicLink.length - data.wedding.slug.length)
              .replace(/^https?:\/\//, '')}
          </span>
          <input
            id="site-address"
            className={rsvpField}
            value={address}
            onChange={(event) => {
              setAddress(event.target.value)
              setAddressError('')
              setAddressNote('')
            }}
          />
        </div>
        {addressError ? (
          <p className="mt-2 text-[var(--pink)]">{addressError}</p>
        ) : null}
        {addressNote ? (
          <p className="mt-2 text-[var(--text-muted)]">{addressNote}</p>
        ) : null}
        <button
          type="button"
          className={`${rsvpGhostFit} mt-3`}
          disabled={
            addressBusy ||
            !address.trim() ||
            address.trim() === data.wedding.slug
          }
          onClick={() => void changeAddress()}
        >
          {addressBusy ? 'Changing…' : 'Change address'}
        </button>
      </div>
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
      <label className="text-sm" htmlFor="partner-email">
        Partner&apos;s email
        <input
          id="partner-email"
          type="email"
          autoComplete="email"
          className={`${rsvpField} mt-1`}
          value={partnerEmail}
          onChange={(event) => setPartnerEmail(event.target.value)}
        />
        <span className="mt-1 block text-[var(--text-muted)]">
          Either of you can sign in with your own email.
        </span>
        {partnerNote ? (
          <span
            className="mt-2 block rounded-xl border border-[var(--border-strong)] px-3 py-2"
            role="status"
          >
            {partnerNote}
          </span>
        ) : null}
      </label>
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
      <p className="text-sm text-[var(--text-muted)]">
        The gift registry and guest photo album links live on Your page now —
        they shape what guests see.
      </p>
      <p className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
        Changes save on their own.
        <SaveStatus phase={autosave.phase} error={autosave.error} />
      </p>
    </form>
  )
}
