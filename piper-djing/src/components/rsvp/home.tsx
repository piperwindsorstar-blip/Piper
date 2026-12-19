import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useWeddingSave } from './wedding-save.ts'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { ActionButton } from '../action-button.tsx'
import type { RunResult } from '../action-button.tsx'
import {
  dietaryTally,
  handoffBadges,
  homeSteps,
  manageHomePhase,
} from '../../lib/rsvp/home.ts'
import { daysUntil } from '../../lib/rsvp/model.ts'
import type { RsvpParty } from '../../lib/rsvp/model.ts'
import {
  downloadRsvpCsv,
  markRsvpReply,
  sendRsvpReminders,
} from '../../lib/rsvp/rsvp.functions.ts'
import type { ReadyManage } from './manage.tsx'
import { downloadText, useRsvpTheme } from './shell.tsx'

const pinkAction =
  'inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-5 text-sm font-semibold text-[var(--on-accent,#0D0D0D)]'
const ghostAction =
  'inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] px-5 text-sm font-semibold'

const STEP_META = [
  { id: 'your-page', title: 'Your page', to: '/rsvp/manage/design' },
  { id: 'guests', title: 'Guests', to: '/rsvp/manage/guests' },
  { id: 'replies', title: 'Replies', to: '/rsvp/manage/replies' },
  { id: 'seating', title: 'Seating', to: '/rsvp/manage/seating' },
  { id: 'handoffs', title: 'Hand-offs', to: '/rsvp/manage/exports' },
] as const

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

/** When the next manual reminder round may go out, in plain words. */
function nextRoundLabel(lastAt: string): string {
  const next = new Date(Date.parse(lastAt) + 86_400_000)
  if (Number.isNaN(next.getTime())) return 'tomorrow'
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Toronto',
    hour: 'numeric',
    minute: '2-digit',
  }).format(next)
  const stamp = (date: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
  if (stamp(next) === stamp(new Date())) return `today at ${time}`
  if (stamp(next) === stamp(new Date(Date.now() + 86_400_000))) {
    return `tomorrow at ${time}`
  }
  return `${stamp(next)} at ${time}`
}

/**
 * The one reminder round, exactly as it has always worked: the same
 * server call the Guests cards use, the same 24-hour refusal, in the
 * server's own words.
 */
export function ReminderRoundButton({
  data,
  label = 'Send a reminder',
  disabled = false,
  disabledHint = '',
}: {
  data: ReadyManage
  /** The button's words; the Replies step names the whole waiting list. */
  label?: string
  /**
   * An extra disable on top of the 24-hour gate — e.g. nobody waiting
   * has an email, so a round would reach nobody. The gate's own hint
   * wins while it applies; this hint shows otherwise.
   */
  disabled?: boolean
  disabledHint?: string
}) {
  const remind = useServerFn(sendRsvpReminders)
  const router = useRouter()
  const surface = useRsvpTheme()
  const allowed = data.reminderManual.allowed
  return (
    <ActionButton
      className={pinkAction}
      busy="Sending…"
      done="Sent"
      surface={surface}
      disabled={!allowed || disabled}
      disabledHint={
        !allowed
          ? data.reminderManual.lastAt
            ? `One already went out — you can send another ${nextRoundLabel(data.reminderManual.lastAt)}.`
            : 'A manual reminder already went out in the last 24 hours.'
          : disabledHint
      }
      onRun={async (): Promise<RunResult> => {
        const result = await remind({ data: { now: true } })
        if (result.ok) await router.invalidate()
        return { ok: result.ok, message: result.detail }
      }}
    >
      {label}
    </ActionButton>
  )
}

function StepsHome({
  data,
  phase,
}: {
  data: ReadyManage
  phase: 'setup' | 'collecting' | 'after-deadline'
}) {
  const { stats } = data
  const { lead, steps } = homeSteps(
    data.wedding,
    stats,
    data.seating,
    data.today,
  )
  const replied = stats.attending + stats.declined
  const headline =
    phase === 'setup'
      ? "Let's get your page set up."
      : phase === 'after-deadline'
        ? "The deadline's passed."
        : replied > 0
          ? 'Replies are coming in.'
          : 'Share your link to get replies.'
  const daysToDeadline = daysUntil(data.wedding.deadline, data.today)
  return (
    <div>
      <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">HOME</p>
      <h1 className="portal-display mt-2 text-4xl">{headline}</h1>
      {phase === 'collecting' && stats.waitingParties > 0 ? (
        <section
          aria-label="Needs you now"
          className="mt-6 rounded-3xl border border-[var(--pink)] bg-[var(--pink-tint)] p-5"
        >
          <p className="text-xs font-semibold tracking-[0.14em] text-[var(--pink)]">
            NEEDS YOU NOW
          </p>
          <h2 className="portal-display mt-1.5 text-2xl">
            {`${stats.waitingGuests} ${plural(stats.waitingGuests, 'guest', 'guests')} in ${stats.waitingParties} ${plural(stats.waitingParties, 'party', 'parties')} haven't replied`}
            {daysToDeadline !== null && daysToDeadline >= 0
              ? daysToDeadline === 0
                ? ' · the deadline is today'
                : ` · ${daysToDeadline} ${plural(daysToDeadline, 'day', 'days')} left`
              : ''}
          </h2>
          <div className="mt-3">
            <ReminderRoundButton
              data={data}
              disabled={stats.waitingEmailParties === 0}
              disabledHint="Nobody still waiting has an email on file — send their link by text from their Guests cards."
            />
          </div>
          {stats.waitingNoEmailParties > 0 ? (
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              {`${stats.waitingNoEmailParties} ${plural(stats.waitingNoEmailParties, 'party has', 'parties have')} no email — a reminder can't reach them. Their Guests cards carry their link to send by text.`}
            </p>
          ) : null}
        </section>
      ) : null}
      <ol className="mt-6 grid gap-3">
        {STEP_META.map((meta, index) => {
          const step = steps.find((item) => item.id === meta.id)!
          const isLead = lead === meta.id
          return (
            <li key={meta.id}>
              <Link
                to={meta.to}
                className={`flex items-start gap-3 rounded-3xl border p-5 ${
                  isLead
                    ? 'border-[var(--pink)] bg-[var(--surface)]'
                    : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                    step.done
                      ? 'bg-emerald-400/20 text-emerald-300 [.light_&]:text-emerald-700'
                      : 'bg-[var(--field)] text-[var(--text-muted)]'
                  }`}
                >
                  {step.done ? <Check size={16} /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span className="font-semibold">
                    {meta.title}
                    {isLead ? (
                      <span className="text-[var(--pink)]">
                        {" · you're here"}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-[var(--text-muted)]">
                    {step.status}
                  </span>
                  {step.sub ? (
                    <span className="mt-0.5 block text-sm text-[var(--text-faint)]">
                      {step.sub}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** One waiting party's row on the final-week home: mark it by hand. */
function MarkPartyRow({ party }: { party: RsvpParty }) {
  const mark = useWeddingSave(useServerFn(markRsvpReply))
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function apply(status: 'attending' | 'declined') {
    setBusy(true)
    setError('')
    const result = await mark({
      partyId: party.id,
      guests: party.guests.map((guest) => ({
        id: guest.id,
        replies: Object.fromEntries(party.eventIds.map((id) => [id, status])),
        meal: guest.meal,
      })),
    })
    setBusy(false)
    if (result.ok) {
      await router.invalidate()
    } else {
      setError('error' in result ? result.error : 'Could not save that.')
    }
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="text-sm">
        <span className="font-medium">{party.name}</span>
        {` · ${party.guests.length}`}
      </span>
      <span className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void apply('attending')}
          className="min-h-11 rounded-full border border-[var(--border-strong)] px-4 text-sm font-semibold disabled:opacity-50"
        >
          Coming
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void apply('declined')}
          className="min-h-11 rounded-full border border-[var(--border-strong)] px-4 text-sm font-semibold disabled:opacity-50"
        >
          Not coming
        </button>
      </span>
      {error ? (
        <span className="w-full text-sm text-rose-300 [.light_&]:text-rose-700">
          {error}
        </span>
      ) : null}
    </li>
  )
}

function DownloadRow({
  data,
  kind,
  title,
  badge,
}: {
  data: ReadyManage
  kind: 'caterer' | 'escort' | 'songs'
  title: string
  badge: { state: 'final' | 'draft' | 'ready'; label: string }
}) {
  const load = useServerFn(downloadRsvpCsv)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const names = {
    caterer: 'caterer-report',
    escort: 'escort-cards',
    songs: 'dj-song-requests',
  } as const
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="flex items-center gap-2 text-sm">
        <span className="font-medium">{title}</span>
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
      </span>
      <button
        type="button"
        disabled={busy}
        className={`${ghostAction} disabled:opacity-50`}
        onClick={async () => {
          setBusy(true)
          const body = await load({ data: { kind } })
          if (body) {
            downloadText(
              `${names[kind]}-${data.wedding.eventDate || 'rsvp'}.csv`,
              body,
              'text/csv;charset=utf-8',
            )
          }
          // A caterer download stamps the last-export time (existing
          // behaviour); refresh so the labels stay truthful.
          if (kind === 'caterer') await router.invalidate()
          setBusy(false)
        }}
      >
        Download
      </button>
    </div>
  )
}

/** The final week (and the days after): counts and downloads only. */
function FinalHome({ data, after }: { data: ReadyManage; after: boolean }) {
  const { stats } = data
  const badges = handoffBadges(data.wedding, stats, data.seating, data.today)
  const allSeated =
    stats.attending > 0 && data.seating.seated >= stats.attending
  const waiting = data.wedding.parties.filter(
    (party) => !party.isTest && !party.lastRepliedAt,
  )
  const shown = waiting.slice(0, 3)
  const headline = after
    ? 'Your wedding day has passed.'
    : data.daysLeft === 0
      ? "Today's the day."
      : data.daysLeft === 1
        ? 'One day to go.'
        : `${data.daysLeft ?? ''} days to go.`
  const deadlinePassed =
    daysUntil(data.wedding.deadline, data.today) !== null &&
    daysUntil(data.wedding.deadline, data.today)! < 0
  return (
    <div>
      <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">HOME</p>
      <h1 className="portal-display mt-2 text-4xl">{headline}</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        {after
          ? 'The counts below are final. The downloads still work.'
          : deadlinePassed
            ? `Your deadline was ${data.deadlineLabel} — late replies still come in.`
            : 'Replies are still coming in.'}
      </p>
      <div className="mt-6 flex gap-8">
        {[
          { n: stats.attending, label: 'coming' },
          { n: stats.declined, label: "can't make it" },
          { n: data.seating.tables, label: 'tables' },
        ].map((item) => (
          <div key={item.label}>
            <p className="text-4xl font-semibold">{item.n}</p>
            <p className="text-sm text-[var(--text-muted)]">{item.label}</p>
          </div>
        ))}
      </div>
      {!after && stats.waitingParties > 0 ? (
        <section
          aria-label="Still open"
          className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <p className="text-xs font-semibold tracking-[0.14em] text-[var(--pink)]">
            STILL OPEN
          </p>
          <h2 className="portal-display mt-1.5 text-2xl">
            {`${stats.waitingGuests} ${plural(stats.waitingGuests, 'guest', 'guests')} in ${stats.waitingParties} ${plural(stats.waitingParties, 'party', 'parties')} never replied`}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Heard from them another way? Mark each party&apos;s reply here.
          </p>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {shown.map((party) => (
              <MarkPartyRow key={party.id} party={party} />
            ))}
          </ul>
          {waiting.length > shown.length ? (
            <Link
              to="/rsvp/manage/guests"
              className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--pink-soft)]"
            >
              {`+ ${waiting.length - shown.length} more ${plural(waiting.length - shown.length, 'party', 'parties')}`}
            </Link>
          ) : null}
          {allSeated ? (
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Mark a party as coming and they join the count — with no seat yet,
              so the downloads go back to Draft.
            </p>
          ) : null}
        </section>
      ) : null}
      <section
        aria-label="Seating and meals"
        className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <p className="font-semibold">
          {stats.attending === 0
            ? 'No guests are coming yet'
            : allSeated
              ? 'Everyone coming has a seat ✓'
              : `${data.seating.seated} of ${stats.attending} coming guests seated`}
        </p>
        {stats.meals.length > 0 ? (
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {`Meals: ${stats.meals.map((meal) => `${meal.count} ${meal.label}`).join(' · ')}`}
          </p>
        ) : null}
        {dietaryTally(data.wedding).preferences.length > 0 ? (
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {`Dietary preferences: ${dietaryTally(data.wedding)
              .preferences.map(
                (item) => `${item.count} ${item.label.toLowerCase()}`,
              )
              .join(' · ')}`}
          </p>
        ) : null}
        {dietaryTally(data.wedding).allergies.length > 0 ? (
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {`Allergies: ${dietaryTally(data.wedding)
              .allergies.map(
                (item) => `${item.count} ${item.label.toLowerCase()}`,
              )
              .join(' · ')}`}
          </p>
        ) : null}
        <div className="mt-3">
          <Link to="/rsvp/manage/seating" className={ghostAction}>
            Open the seating chart
          </Link>
        </div>
      </section>
      <section
        aria-label="Downloads"
        className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="divide-y divide-[var(--border)]">
          <DownloadRow
            data={data}
            kind="caterer"
            title="Caterer sheet"
            badge={badges.caterer}
          />
          <DownloadRow
            data={data}
            kind="escort"
            title="Escort cards"
            badge={badges.escort}
          />
          <DownloadRow
            data={data}
            kind="songs"
            title="Song list"
            badge={badges.songs}
          />
        </div>
        {badges.caption ? (
          <p className="mt-3 text-sm text-[var(--text-muted)]">
            {badges.caption}
          </p>
        ) : null}
      </section>
    </div>
  )
}

/**
 * The way back to the couple's planning portal, for a couple whose
 * RSVP belongs to a booking. It sits under every home phase — the
 * portal is a standing place in their planning, not a step — and a
 * couple with no linked booking (portalSlug empty) sees nothing here.
 */
function PortalCard({ data }: { data: ReadyManage }) {
  if (!data.portalSlug) return null
  return (
    <a
      href={`/c/${data.portalSlug}`}
      className="mt-6 flex items-start gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <span className="min-w-0">
        <span className="font-semibold">Your wedding plan</span>
        <span className="mt-0.5 block text-sm text-[var(--text-muted)]">
          Your songs, your timeline and the rest of your planning live in
          your wedding plan — pick up right where you left off.
        </span>
      </span>
    </a>
  )
}

export function ManageHome({ data }: { data: ReadyManage }) {
  const phase = manageHomePhase(data.wedding, data.stats, data.today)
  return (
    <>
      {phase === 'final-week' ? (
        <FinalHome data={data} after={false} />
      ) : phase === 'after' ? (
        <FinalHome data={data} after />
      ) : (
        <StepsHome data={data} phase={phase} />
      )}
      <PortalCard data={data} />
    </>
  )
}
