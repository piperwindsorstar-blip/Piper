import { Link, getRouteApi, useRouter } from '@tanstack/react-router'
import { joinNames } from '../../lib/desk-console.ts'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { Check, Mail, Phone, TriangleAlert } from 'lucide-react'
import {
  CoupleName,
  DeskTitle,
  deskCard,
  deskDark,
  deskDanger,
  deskGhost,
  deskPrimary,
  deskSurface,
} from '../desk-ui.tsx'
import { longDate } from '../../lib/crm/dates.ts'
import {
  deleteLead,
  getLeads,
  markLeadResponded,
  moveLeadStage,
  saveLead,
  setLeadFitTag,
} from '../../lib/crm/desk.functions.ts'
import {
  LEAD_FITS,
  LEAD_STAGES,
  leadStageLabel,
  nextStepForLead,
} from '../../lib/crm/lead-ladder.ts'
import type { LeadFit, LeadStage } from '../../lib/crm/lead-ladder.ts'
import { ActionButton } from '../action-button.tsx'
import type { RunResult } from '../action-button.tsx'
import { pairNames } from '../../lib/crm/names.ts'

const deskRoute = getRouteApi('/desk')

type LeadsData = Awaited<ReturnType<typeof getLeads>>

export function LeadsPanel({ leads }: { leads: LeadsData }) {
  const { packages, bookings, externalDates } = deskRoute.useLoaderData()
  const [copied, setCopied] = useState(false)
  const [view, setView] = useState<'ladder' | 'list'>('ladder')
  const same = (a: string, b: string) =>
    a.trim().toLowerCase() === b.trim().toLowerCase()
  /** The booking this inquiry already became (the website makes one when the date is free). */
  const bookingFor = (lead: (typeof leads)[number]) =>
    bookings.find(
      (booking) =>
        (booking.status === 'open' ||
          booking.status === 'hold' ||
          booking.status === 'booked') &&
        booking.eventDate === lead.eventDate &&
        same(booking.partnerOne, lead.partnerOne) &&
        same(booking.partnerTwo, lead.partnerTwo),
    ) ?? null
  /** Who already has a date: your held or booked couples, and Pynx dates. */
  const taken = (date: string | null, ownId: number | null): string | null => {
    if (!date) return null
    const own = bookings.find(
      (booking) =>
        !booking.sample &&
        booking.id !== ownId &&
        (booking.status === 'hold' || booking.status === 'booked') &&
        booking.eventDate === date,
    )
    if (own)
      return `${joinNames(own.partnerOne, own.partnerTwo)}${own.status === 'hold' ? ' (held)' : ''}`
    const other = externalDates.find(
      (row) => !row.released && row.eventDate === date,
    )
    return other ? `${other.company} gig` : null
  }
  return (
    <div className="grid min-w-0 gap-5">
      <DeskTitle kicker="Your book" title="Leads">
        New inquiries from the website, newest first. Email or call straight
        from here. Deleting an inquiry never opens a booked date.
      </DeskTitle>
      {leads.length === 0 ? (
        <section
          aria-labelledby="no-leads"
          className="flex flex-wrap items-center justify-between gap-6 rounded-[20px] border border-[#eadff5] bg-[linear-gradient(135deg,#ffe6f2_0%,#eee8ff_55%,#e3f4fd_100%)] p-7 sm:p-9"
        >
          <div className="grid max-w-xl gap-2">
            <h2
              id="no-leads"
              className="font-display text-3xl leading-[1.05] font-extrabold tracking-[-0.02em] sm:text-[40px]"
            >
              {'No new inquiries. '}
              <em className="font-serif font-normal tracking-normal text-pink-deep italic">
                Yet.
              </em>
            </h2>
            <p className="text-plum-soft sm:text-lg">
              When a couple checks a date on the website, it lands here with
              their date already checked against your book.
            </p>
          </div>
          <button
            type="button"
            className={deskDark}
            onClick={() => {
              void navigator.clipboard
                ?.writeText(`${window.location.origin}/book`)
                .then(() => {
                  setCopied(true)
                  window.setTimeout(() => setCopied(false), 2000)
                })
            }}
          >
            {copied ? 'Link copied' : 'Copy the check-a-date link'}
          </button>
        </section>
      ) : null}
      {leads.length > 0 ? (
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
          {(
            [
              ['ladder', 'Ladder'],
              ['list', 'List'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={
                view === id
                  ? 'rounded-full bg-[#ff007f] px-4 py-2 text-sm font-bold text-white'
                  : 'rounded-full bg-[#ece7f7] px-4 py-2 text-sm font-semibold text-[#55504a]'
              }
            >
              {label}
            </button>
          ))}
          <span className="max-w-full text-sm text-plum-soft sm:ml-auto">
            Off the ladder:{' '}
            <b className="text-[#241d3d]">
              Date Taken (
              {
                leads.filter(
                  (lead) =>
                    effectiveStage(lead, bookingFor(lead)) === 'date-taken',
                ).length
              }
              )
            </b>{' '}
            ·{' '}
            <b className="text-[#241d3d]">
              Went Quiet (
              {
                leads.filter(
                  (lead) =>
                    effectiveStage(lead, bookingFor(lead)) === 'went-quiet',
                ).length
              }
              )
            </b>
          </span>
        </div>
      ) : null}
      {view === 'ladder' && leads.length > 0 ? (
        <LadderBoard
          leads={leads}
          stageFor={(lead) => effectiveStage(lead, bookingFor(lead))}
        />
      ) : (
        <div className="grid gap-3">
          {leads.map((lead) => {
            const booking = bookingFor(lead)
            return (
              <LeadCard
                key={lead.id}
                lead={lead}
                packages={packages}
                bookingId={booking?.id ?? null}
                bookingStatus={booking?.status ?? null}
                clash={taken(lead.eventDate, booking?.id ?? null)}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Booked mirrors the booking itself, so it is derived, never stored twice. */
function effectiveStage(
  lead: LeadsData[number],
  booking: { status: string } | null,
): LeadStage {
  if (lead.stage === 'reviewed') return 'reviewed'
  if (booking?.status === 'booked') return 'booked'
  return lead.stage
}

const BOARD_STAGES: { id: LeadStage; tint: string }[] = [
  { id: 'new', tint: 'bg-[#efeafd]' },
  { id: 'talking', tint: 'bg-[#efeafd]' },
  { id: 'booked', tint: 'bg-[#e2f4ec]' },
  { id: 'reviewed', tint: 'bg-[#fdf0d5]' },
]

function shortDate(iso: string): string {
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

function askedAgo(createdAt: string | null): string {
  if (!createdAt) return ''
  const then = Date.parse(createdAt)
  if (Number.isNaN(then)) return ''
  const hours = Math.floor((Date.now() - then) / 3_600_000)
  if (hours < 1) return 'Asked just now'
  if (hours < 24) return `Asked ${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Asked yesterday'
  return `Asked ${days} days ago`
}

function LadderBoard({
  leads,
  stageFor,
}: {
  leads: LeadsData
  stageFor: (lead: LeadsData[number]) => LeadStage
}) {
  const moveStage = useServerFn(moveLeadStage)
  const router = useRouter()
  const onBoard = leads.filter((lead) =>
    BOARD_STAGES.some((stage) => stage.id === stageFor(lead)),
  )
  return (
    <div className="min-w-0">
      <p className="text-sm text-plum-soft">
        {onBoard.length} on the ladder · who&rsquo;s waiting on you, at a glance
      </p>
      <div className="mt-3 grid min-w-0 gap-3 lg:flex lg:overflow-x-auto lg:pb-2">
        {BOARD_STAGES.map(({ id, tint }) => {
          const inStage = onBoard.filter((lead) => stageFor(lead) === id)
          return (
            <section
              key={id}
              aria-label={leadStageLabel(id)}
              className={`w-full min-w-0 rounded-2xl p-3 lg:w-60 lg:shrink-0 ${tint}`}
            >
              <div className="flex items-center gap-2 px-1 pb-2">
                <h3 className="font-display text-[15px] font-extrabold">
                  {leadStageLabel(id)}
                </h3>
                <span
                  className="ml-auto inline-flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold"
                  style={{ backgroundColor: '#241d3d', color: '#ffffff' }}
                >
                  {inStage.length}
                </span>
              </div>
              <div className="grid gap-2">
                {inStage.map((lead) => {
                  const nextStep = nextStepForLead({
                    stage: id,
                    responded: lead.responded,
                    createdAt: lead.createdAt,
                  })
                  return (
                    <article
                      key={lead.id}
                      className="rounded-xl border border-[#e6def4] bg-white p-3"
                    >
                      <p className="text-[15px] leading-snug font-bold">
                        {lead.partnerTwo
                          ? pairNames(lead.partnerOne, lead.partnerTwo)
                          : lead.partnerOne}
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-plum-soft">
                        {lead.eventDate
                          ? shortDate(lead.eventDate)
                          : 'No date yet'}
                        {lead.venueName ? ` · ${lead.venueName}` : ''}
                        <br />
                        {askedAgo(lead.createdAt)}
                      </p>
                      {lead.fit ? (
                        <span
                          className={
                            lead.fit === 'strong'
                              ? 'mt-2 inline-block rounded-md bg-[#241d3d] px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#ffd27a]'
                              : lead.fit === 'standard'
                                ? 'mt-2 inline-block rounded-md bg-[#ece7f7] px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#55504a]'
                                : 'mt-2 inline-block rounded-md border border-dashed border-[#cfc4e6] px-2 py-0.5 text-[11px] font-bold tracking-wide text-plum-soft'
                          }
                        >
                          {lead.fit === 'strong'
                            ? 'STRONG FIT'
                            : lead.fit === 'standard'
                              ? 'STANDARD'
                              : 'LONG SHOT'}
                        </span>
                      ) : null}
                      <p
                        className={
                          nextStep.tone === 'due'
                            ? 'mt-2 text-[13px] font-bold text-[#c20063]'
                            : nextStep.tone === 'ok'
                              ? 'mt-2 text-[13px] font-bold text-[#0b5e41]'
                              : 'mt-2 text-[13px] font-medium text-plum-soft'
                        }
                      >
                        {nextStep.text}
                      </p>
                      <select
                        aria-label={`Move ${lead.partnerOne}'s enquiry`}
                        className="mt-2 w-full rounded-[10px] border border-[#e6def4] bg-white px-2 py-1.5 text-[13px] font-bold text-[#241d3d]"
                        value={id}
                        onChange={(event) => {
                          void moveStage({
                            data: { id: lead.id, stage: event.target.value },
                          }).then(async (result) => {
                            if (result.ok) await router.invalidate()
                          })
                        }}
                      >
                        {LEAD_STAGES.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </article>
                  )
                })}
                {inStage.length === 0 ? (
                  <p className="px-1 py-2 text-[13px] text-plum-soft">
                    Nobody here right now.
                  </p>
                ) : null}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function LeadCard({
  lead,
  packages,
  clash,
  bookingId,
  bookingStatus,
}: {
  /** The booking this inquiry already became, if any. */
  bookingId: number | null
  /** That booking's status; a confirmed booking means the Booked stage. */
  bookingStatus: string | null
  /** Who already has this date, or null when it is free. */
  clash: string | null
  lead: {
    id: number
    partnerOne: string
    partnerTwo: string
    email: string
    phone: string
    eventDate: string | null
    packageId: string
    packageName: string
    withStag: boolean
    stagDate: string | null
    message: string
    responded: boolean
    stage: LeadStage
    fit: LeadFit
    createdAt: string | null
  }
  packages: { id: string; name: string }[]
}) {
  const save = useServerFn(saveLead)
  const remove = useServerFn(deleteLead)
  const markResponded = useServerFn(markLeadResponded)
  const moveStage = useServerFn(moveLeadStage)
  const setFit = useServerFn(setLeadFitTag)
  const router = useRouter()
  // Booked mirrors the booking itself: a confirmed linked booking shows
  // Booked even if nobody moved the lead by hand (Reviewed still wins —
  // it happens after the wedding).
  const stage: LeadStage =
    lead.stage === 'reviewed'
      ? 'reviewed'
      : bookingStatus === 'booked'
        ? 'booked'
        : lead.stage
  const nextStep = nextStepForLead({
    stage,
    responded: lead.responded,
    createdAt: lead.createdAt,
  })
  const [notice, setNotice] = useState<string | null>(null)
  const [withStag, setWithStag] = useState(lead.withStag)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const names = lead.partnerTwo
    ? `${pairNames(lead.partnerOne, lead.partnerTwo)}`
    : lead.partnerOne
  const phone = lead.phone.replace(/[^\d+]/g, '')
  return (
    <article
      id={`lead-${lead.id}`}
      className={`${deskCard} grid scroll-mt-24 gap-3 target:ring-2 target:ring-[#ff007f]`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {lead.partnerTwo ? (
              <CoupleName one={lead.partnerOne} two={lead.partnerTwo} />
            ) : (
              names
            )}
          </h2>
          <p className="mt-0.5 text-plum-soft">
            {lead.eventDate ? longDate(lead.eventDate) : 'No date yet'}
            {lead.packageName ? ` · ${lead.packageName}` : ''}
            {lead.withStag ? ' · with a stag and doe' : ''}
          </p>
        </div>
        {lead.eventDate ? (
          clash ? (
            <span className="inline-flex items-center gap-2 rounded-[10px] bg-rose-50 px-3 py-2 text-sm font-bold text-rose-800">
              <TriangleAlert className="h-4.5 w-4.5" aria-hidden="true" />
              {`Taken: ${clash ?? ''}`}
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-[10px] bg-[#dcf3e7] px-3 py-2 text-sm font-bold text-[#0b5e41]">
              <Check className="h-4.5 w-4.5" aria-hidden="true" />
              Date is free
            </span>
          )
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {lead.email ? (
          <a className={deskPrimary} href={`mailto:${lead.email}`}>
            <Mail className="h-4 w-4" aria-hidden="true" />
            Email
          </a>
        ) : null}
        {phone ? (
          <a className={deskGhost} href={`tel:${phone}`}>
            <Phone className="h-4 w-4" aria-hidden="true" />
            Call
          </a>
        ) : null}
        {bookingId != null ? (
          <Link
            to="/desk/bookings"
            search={{ couple: bookingId }}
            className={deskDark}
          >
            Open the booking
          </Link>
        ) : (
          <Link
            to="/desk/bookings"
            search={{ lead: lead.id }}
            className={deskDark}
          >
            Make it a booking
          </Link>
        )}
        {lead.responded ? (
          <>
            <span className="inline-flex items-center gap-2 rounded-[10px] bg-[#dcf3e7] px-3 py-2 text-sm font-bold text-[#0b5e41]">
              <Check className="h-4 w-4" aria-hidden="true" />
              Responded
            </span>
            <button
              type="button"
              className={deskGhost}
              onClick={() => {
                void markResponded({
                  data: { id: lead.id, responded: false },
                }).then(async (result) => {
                  setNotice(
                    result.ok ? 'Marked as not responded.' : result.error,
                  )
                  if (result.ok) await router.invalidate()
                })
              }}
            >
              Undo
            </button>
          </>
        ) : (
          <button
            type="button"
            className={deskGhost}
            onClick={() => {
              void markResponded({
                data: { id: lead.id, responded: true },
              }).then(async (result) => {
                setNotice(result.ok ? 'Marked as responded.' : result.error)
                if (result.ok) await router.invalidate()
              })
            }}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Mark responded
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-[#f0ebf8] pt-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-plum-soft">
          Stage
          <select
            aria-label="Enquiry stage"
            className="rounded-[10px] border border-[#e6def4] bg-white px-2.5 py-2 text-sm font-bold text-[#241d3d]"
            value={stage}
            onChange={(event) => {
              const next = event.target.value
              void moveStage({ data: { id: lead.id, stage: next } }).then(
                async (result) => {
                  setNotice(
                    result.ok
                      ? `Stage: ${leadStageLabel(next as LeadStage)}.`
                      : result.error,
                  )
                  if (result.ok) await router.invalidate()
                },
              )
            }}
          >
            {LEAD_STAGES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-plum-soft">
          Fit
          <select
            aria-label="Fit tag"
            className="rounded-[10px] border border-[#e6def4] bg-white px-2.5 py-2 text-sm font-bold text-[#241d3d]"
            value={lead.fit}
            onChange={(event) => {
              const next = event.target.value
              void setFit({ data: { id: lead.id, fit: next } }).then(
                async (result) => {
                  setNotice(result.ok ? 'Fit tag saved.' : result.error)
                  if (result.ok) await router.invalidate()
                },
              )
            }}
          >
            <option value="">Not tagged</option>
            {LEAD_FITS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <span
          className={
            nextStep.tone === 'due'
              ? 'text-sm font-bold text-[#c20063]'
              : nextStep.tone === 'ok'
                ? 'text-sm font-bold text-[#0b5e41]'
                : 'text-sm font-medium text-plum-soft'
          }
        >
          {nextStep.text}
        </span>
      </div>
      {notice ? (
        <p className="text-sm text-white/85" role="status">
          {notice}
        </p>
      ) : null}
      {lead.message.trim() ? (
        <p className="rounded-xl bg-[#faf8fe] px-4 py-3 text-sm whitespace-pre-line text-[#3b3352]">
          {lead.message}
        </p>
      ) : null}
      <p className="mt-2 text-xs text-white/65">
        {[lead.email, lead.phone].filter(Boolean).join(' · ')}
      </p>
      <details className="group mt-3 border-t border-white/10 pt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold text-hot [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Edit details</span>
          <span className="hidden group-open:inline">Hide details</span>
        </summary>
        <form
          className="mt-2 grid gap-3"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <label className="field">
              First partner
              <input
                name="partnerOne"
                required
                defaultValue={lead.partnerOne}
              />
            </label>
            <label className="field">
              Second partner
              <input name="partnerTwo" defaultValue={lead.partnerTwo} />
            </label>
            <label className="field">
              Email
              <input name="email" required defaultValue={lead.email} />
            </label>
            <label className="field">
              Phone
              <input name="phone" defaultValue={lead.phone} />
            </label>
            <label className="field">
              Wedding date
              <input
                name="eventDate"
                type="date"
                defaultValue={lead.eventDate ?? ''}
              />
            </label>
            <label className="field">
              Package
              <select name="packageId" defaultValue={lead.packageId}>
                {packages.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
                {packages.some((item) => item.id === lead.packageId) ? null : (
                  <option value={lead.packageId}>{lead.packageName}</option>
                )}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-3 text-sm text-white/85">
            <input
              name="withStag"
              type="checkbox"
              checked={withStag}
              onChange={(event) => setWithStag(event.target.checked)}
            />
            Add a stag and doe on its own date
          </label>
          {withStag ? (
            <label className="field">
              Stag date
              <input
                name="stagDate"
                type="date"
                defaultValue={lead.stagDate ?? ''}
              />
            </label>
          ) : null}
          <label className="field">
            Note
            <textarea name="message" rows={3} defaultValue={lead.message} />
          </label>
          <div className="flex flex-wrap gap-3">
            <ActionButton
              className={deskPrimary}
              checkForm
              busy="Saving…"
              done="Saved"
              surface={deskSurface}
              onRun={async (form: FormData): Promise<RunResult | undefined> => {
                const stag = form.get('withStag') === 'on'
                const result = await save({
                  data: {
                    id: lead.id,
                    partnerOne: String(form.get('partnerOne') ?? ''),
                    partnerTwo: String(form.get('partnerTwo') ?? ''),
                    email: String(form.get('email') ?? ''),
                    phone: String(form.get('phone') ?? ''),
                    eventDate: String(form.get('eventDate') ?? ''),
                    packageId: String(form.get('packageId') ?? lead.packageId),
                    withStag: stag,
                    stagDate: stag ? String(form.get('stagDate') ?? '') : '',
                    message: String(form.get('message') ?? ''),
                  },
                })
                setNotice(result.ok ? 'Saved.' : result.error)
                if (result.ok) await router.invalidate()
                return {
                  ok: result.ok,
                  message: result.ok ? 'Saved.' : result.error,
                }
              }}
            >
              Save
            </ActionButton>
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  className={deskDanger}
                  onClick={() => {
                    void remove({ data: { id: lead.id } }).then(
                      async (result) => {
                        setNotice(result.ok ? 'Deleted.' : result.error)
                        if (result.ok) await router.invalidate()
                        else setConfirmDelete(false)
                      },
                    )
                  }}
                >
                  Delete this inquiry
                </button>
                <button
                  type="button"
                  className={deskGhost}
                  onClick={() => setConfirmDelete(false)}
                >
                  Keep it
                </button>
              </>
            ) : (
              <button
                type="button"
                className={deskDanger}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </button>
            )}
          </div>
        </form>
      </details>
    </article>
  )
}
