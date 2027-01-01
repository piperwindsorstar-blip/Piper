import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { clientKey, isDesk } from '../auth/session.server.ts'
import { afterResponse } from '../background.server.ts'
import { PUBLIC_EMAIL } from '../crm/defaults.ts'
import { publicUrl } from '../crm/safe-origin.ts'
import { torontoToday } from '../piper/rules.ts'
import {
  addTestParty,
  catererCsv,
  countedParties,
  priceLabel,
  applyCoupleReply,
  applyHousehold,
  applyPartyDraft,
  asksSong,
  calendarIcs,
  coupleReplyAddress,
  coupleTitle,
  csvFor,
  daysUntil,
  deleteParty,
  dietaryOptions,
  dietaryOptionsByKind,
  codesMatch,
  bookingMatchesForWedding,
  portalSlugForWedding,
  emailSignsIntoAnotherWedding,
  findParty,
  guestEntry,
  guestPhotosIncluded,
  greeting,
  invitedEvents,
  isPastDeadline,
  longWeddingDate,
  mealOptions,
  noteLookup,
  overviewStats,
  parseWedding,
  partiesWaiting,
  partyByToken,
  photoAlbumHref,
  partyLine,
  replyOnFileLines,
  renameSlugProblem,
  restoreHandMark,
  rsvpPath,
  rsvpPhase,
  setSongStatus,
  shortMonthDay,
  songRows,
} from './model.ts'
import type {
  AccessMode,
  CsvKind,
  HouseholdGuestPatch,
  PriceKind,
  RsvpParty,
  RsvpStatus,
  RsvpWedding,
  SongStatus,
} from './model.ts'
import {
  cleanMealList,
  cleanPillList,
  confirmGuestList,
  setDietaryOptions,
  setMealOptions,
} from './guest-list.ts'
import type { GuestListRow } from './guest-list.ts'
import {
  confirmationEmail,
  deadlineSummaryEmail,
  deletionReminderEmail,
  invitationEmail,
  piperQuestionEmail,
  reminderEmail,
  replyNoticeEmail,
  signInEmail,
  welcomeEmail,
} from './emails.ts'
import type { RsvpEmail } from './emails.ts'
import { deletionDate } from './lifecycle.ts'
import { parseEmailBorder, parseEmailTheme } from './email-design.ts'
import { listRsvpEmails, sendKey, sendRsvpEmail } from './mailer.server.ts'
import { requestRsvpSignInLink } from './signin-request.server.ts'
import { parsePhotoUpload } from './photo.ts'
import { photoPath, parseTemplateId, parseTint } from './templates.ts'
import { seatingSummary, unseatedPartyIds } from './home.ts'
import { inviteView } from './invite.ts'
import { parseWording } from './invite-words.ts'
import { notifyCouplePaid, notifyPiperSignup } from './notify.server.ts'
import { catererSheet } from './caterer.ts'
import {
  FLOOR_IMAGE_MAX,
  PlanConflictError,
  listTimelines,
  readFloorImage,
  readSeating,
  readTimeline,
  saveCoupleFloorImage,
  saveCoupleSeating,
  saveCoupleTimeline,
  updateSeating,
} from './plans.server.ts'
import type { PlanSaveResult } from './plans.server.ts'
import {
  declinedGuests,
  escortCardCsv,
  parseSeating,
  pruneSeating,
  seatableGuests,
  seatingChartCsv,
  unrepliedGuests,
  validateSeating,
} from './seating.ts'
import {
  emptyTimeline,
  guestMoments,
  orderedMoments,
  parseTimeline,
  timeLabel,
  timelineCsv,
  validateTimeline,
} from './timeline.ts'
import {
  RsvpConflictError,
  RsvpSlugTakenError,
  coupleBookings,
  coupleRegistryUrl,
  createRsvpWedding,
  deleteRsvp,
  ensureFixtureRsvp,
  ensureSampleRsvp,
  insertCoupleQuestion,
  listCoupleQuestions,
  listRsvps,
  newToken,
  openRsvpSignInToken,
  peekRsvpSignInToken,
  quoteRsvpPrice,
  readRsvp,
  removeRsvpPhoto as dropRsvpPhoto,
  renameRsvpWedding,
  resolveRsvpSlug,
  saveRsvpPhoto as storeRsvpPhoto,
  saveCoupleRsvpWedding,
  saveRsvpWedding,
  updateRsvpWedding,
} from './store.server.ts'
import type { RsvpSaveResult } from './store.server.ts'
import {
  forgetRsvpSlug,
  gateOpen,
  rememberGate,
  rememberRsvpSlug,
  rsvpSlugFromCookie,
} from './session.server.ts'

import {
  cardStatus,
  quoteRsvpPurchase,
  startRsvpCheckout,
} from '../crm/stripe.server.ts'
import { openPurchasedSite } from './purchase.server.ts'

const lookups = new Map<string, number[]>()

function clientIp(): string {
  const request = getRequest()
  const forwarded =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for') ||
    ''
  return forwarded.split(',')[0]?.trim() || 'local'
}

function allowLookup(ip: string): boolean {
  const next = noteLookup(lookups.get(ip) ?? [], Date.now())
  lookups.set(ip, next.stamps)
  return next.ok
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function guestRows(value: unknown): GuestListRow[] | null {
  if (!Array.isArray(value)) return null
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    return [
      {
        id: text(row.id, 40),
        name: text(row.name, 80),
        partyId: text(row.partyId, 40),
        plusOneAllowed: row.plusOneAllowed === true,
        isChild: row.isChild === true,
        altNames: Array.isArray(row.altNames)
          ? row.altNames
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.slice(0, 40))
              .slice(0, 6)
          : undefined,
      },
    ]
  })
}

/** Party email / invited-to edits riding along with a guest-list save. */
function partyEdits(
  value: unknown,
): Record<string, { email?: string; eventIds?: string[] }> | undefined {
  if (!Array.isArray(value)) return undefined
  const edits: Record<string, { email?: string; eventIds?: string[] }> = {}
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const party = item as Record<string, unknown>
    const id = text(party.id, 60)
    if (!id) continue
    edits[id] = {
      email:
        typeof party.email === 'string' ? party.email.slice(0, 120) : undefined,
      eventIds: Array.isArray(party.eventIds)
        ? party.eventIds
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.slice(0, 60))
            .slice(0, 12)
        : undefined,
    }
  }
  return Object.keys(edits).length > 0 ? edits : undefined
}

function plusOneDrafts(value: unknown) {
  if (!Array.isArray(value)) return null
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const plus = item as Record<string, unknown>
    const hostId = text(plus.hostId, 40)
    if (!hostId) return []
    return [
      {
        id: text(plus.id, 40) || newToken(),
        hostId,
        name: text(plus.name, 80),
        meal: text(plus.meal, 80),
        dietary: Array.isArray(plus.dietary)
          ? plus.dietary.map((diet) => text(diet, 40)).filter(Boolean)
          : [],
        dietaryNote: text(plus.dietaryNote, 240),
      },
    ]
  })
}

function torontoHour(): number {
  const hour = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(new Date())
  const number = Number(hour)
  return Number.isFinite(number) ? number : 12
}

function editUrl(slug: string, token: string): string {
  return publicUrl(`${rsvpPath(slug)}/p/${token}`)
}

async function ownedWedding(): Promise<RsvpWedding | null> {
  const slug = rsvpSlugFromCookie()
  if (!slug) return null
  const direct = await readRsvp(slug)
  if (direct) return direct
  // The cookie can hold an address the site no longer lives at —
  // the couple renamed it on another phone. The old address still
  // knows the way: heal the cookie to the current address and carry
  // on, so a rename never signs the couple out of their own Manage.
  const canonical = await resolveRsvpSlug(slug)
  if (!canonical || canonical === slug) return null
  const wedding = await readRsvp(canonical)
  if (wedding) rememberRsvpSlug(canonical)
  return wedding
}

/**
 * The overwrite guard's fields, as the couple's browser sends them:
 * the version the page was loaded at, and the id of this one save.
 * An older open tab sends neither — and its saves are refused with
 * the conflict answer, never waved onto the store's re-apply road:
 * that road is for guest replies, system stamps, and the desk, who
 * call the store directly and never pass through coupleSave.
 */
function guardFields(data: Record<string, unknown> | undefined): {
  baseVersion?: number
  saveId?: string
} {
  const version = data?.baseVersion
  return {
    baseVersion:
      typeof version === 'number' &&
      Number.isInteger(version) &&
      version >= 0
        ? version
        : undefined,
    saveId: data ? text(data.saveId, 80) || undefined : undefined,
  }
}

/** The plain answer a couple save gets when it loses the race. */
const RSVP_CONFLICT_MESSAGE =
  'This RSVP was just changed on another phone or tab.'

function conflictAnswer() {
  return {
    ok: false as const,
    conflict: true as const,
    error: RSVP_CONFLICT_MESSAGE,
  }
}

/**
 * A couple save through the guard. The build runs against the fresh
 * record inside the store; a lost race comes back as the conflict
 * answer, never as an overwrite and never as a plain failure. The
 * store's couple seam (saveCoupleRsvpWedding) refuses a save that
 * arrives without the version it was edited from, so an unstamped
 * call — an older open tab, a caller that never learned the guard —
 * gets the same conflict answer and writes nothing, instead of
 * falling onto the re-apply road where a stale whole-form payload
 * would silently win.
 */
async function coupleSave(
  slug: string,
  data: { baseVersion?: number; saveId?: string },
  build: (fresh: RsvpWedding) => RsvpWedding | null,
): Promise<RsvpSaveResult | { conflict: true }> {
  try {
    return await saveCoupleRsvpWedding(
      slug,
      { baseVersion: data.baseVersion, saveId: data.saveId },
      build,
    )
  } catch (error) {
    if (error instanceof RsvpConflictError) return { conflict: true }
    throw error
  }
}

/**
 * A couple save of a seating or timeline record through its guard —
 * coupleSave's twin for the plans store. A lost race comes back as
 * the same conflict answer the wedding record's saves give, so the
 * seating and timeline screens show the same banner language.
 */
async function planSave<T>(
  call: () => Promise<PlanSaveResult<T>>,
): Promise<PlanSaveResult<T> | { conflict: true }> {
  try {
    return await call()
  } catch (error) {
    if (error instanceof PlanConflictError) return { conflict: true }
    throw error
  }
}

export const READ_ONLY_AFTER_WEDDING =
  'The wedding has happened, so this page is read-only now. Exports still work.'

/**
 * Once the wedding day has passed, the couple's portal is read-only:
 * exports and downloads still work, nothing saves. The desk (Martin) can
 * still fix a record after the day.
 */
async function readOnlyAfterWedding(wedding: RsvpWedding): Promise<boolean> {
  if (rsvpPhase(wedding, torontoToday()) !== 'after') return false
  return !(await isDesk())
}

export const quoteRsvpPage = createServerFn({ method: 'POST' })
  .validator((data: { email?: string }) => ({
    email: text(data.email, 120),
  }))
  .handler(async ({ data }) => quoteRsvpPrice(data.email))

export const startRsvp = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      partnerOne?: string
      partnerTwo?: string
      email?: string
      eventDate?: string
      venue?: string
    }) => ({
      partnerOne: text(data.partnerOne, 40),
      partnerTwo: text(data.partnerTwo, 40),
      email: text(data.email, 120),
      eventDate: text(data.eventDate, 10),
      venue: text(data.venue, 120),
    }),
  )
  .handler(async ({ data }) => {
    if (!data.partnerOne || !data.partnerTwo) {
      return { ok: false as const, error: 'Enter both names.' }
    }
    if (!data.email.includes('@')) {
      return {
        ok: false as const,
        error: "Enter the couple's email.",
      }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.eventDate)) {
      return { ok: false as const, error: 'Choose the wedding date.' }
    }
    const wedding = await createRsvpWedding(data)
    rememberRsvpSlug(wedding.slug)
    await notifyPiperSignup(wedding)
    return {
      ok: true as const,
      slug: wedding.slug,
      cents: wedding.priceCents,
      kind: wedding.priceKind,
      path: rsvpPath(wedding.slug),
    }
  })

/** Whether the /rsvp page can sell by card right now. */
export const getRsvpSale = createServerFn({ method: 'GET' }).handler(
  async () => {
    const status = await cardStatus().catch(() => ({ enabled: false }))
    return { card: status.enabled }
  },
)

/** The price and total for what the couple typed. Server-side only. */
export const quoteRsvpCard = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    try {
      return await quoteRsvpPurchase(data)
    } catch {
      return {
        ok: false as const,
        error: 'The price could not be worked out. Try again.',
      }
    }
  })

/** Opens Stripe Checkout for the RSVP page. */
export const startRsvpCard = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    try {
      return await startRsvpCheckout(data)
    } catch {
      return {
        ok: false as const,
        error: 'Card payment could not start. Please try again.',
      }
    }
  })

/** Back from Stripe: straight into the new dashboard once it is built. */
export const openRsvpPurchase = createServerFn({ method: 'POST' })
  .validator((data: { session?: string }) => ({
    session: text(data.session, 200),
  }))
  .handler(async ({ data }) => {
    const result = await openPurchasedSite(data.session)
    if (result.state === 'ready') rememberRsvpSlug(result.slug)
    return { state: result.state }
  })

/**
 * The owner makes a couple's RSVP site by hand, free and already paid, and
 * can email them a sign-in link.
 */
export const createRsvpByHand = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => ({
    partnerOne: text(data.partnerOne, 40),
    partnerTwo: text(data.partnerTwo, 40),
    email: text(data.email, 120).toLowerCase(),
    eventDate: text(data.eventDate, 10),
    venue: text(data.venue, 120),
    sendLink: data.sendLink === true,
    rescue: data.rescue === true,
  }))
  .handler(async ({ data }) => {
    if (!(await isDesk()))
      return { ok: false as const, error: 'Sign in to the desk.' }
    if (!data.partnerOne || !data.partnerTwo) {
      return { ok: false as const, error: 'Enter both names.' }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      return { ok: false as const, error: "Enter the couple's email." }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.eventDate)) {
      return { ok: false as const, error: 'Choose the wedding date.' }
    }
    const existing = (await listRsvps()).find(
      (item) => item.email.toLowerCase() === data.email,
    )
    if (existing) {
      return {
        ok: false as const,
        error: `That email already has an RSVP site: /rsvp/${existing.slug}.`,
      }
    }
    const created = await createRsvpWedding(data)
    // The explicit link: when the names and date Martin typed belong
    // to exactly one booking on the book, the new site carries that
    // booking's slug, so the couple's portal finds this RSVP by link
    // instead of hoping the name-and-date match lines up. Zero or
    // two-plus matches write nothing — a link is never guessed.
    const bookingMatches = bookingMatchesForWedding(
      data,
      await coupleBookings(),
    )
    const bookingSlug = bookingMatches.length === 1 ? bookingMatches[0] : ''
    const token = data.sendLink ? newToken() : ''
    const expires = new Date(Date.now() + 7 * 86_400_000).toISOString()
    // The site is brand new, but its second write still goes through
    // the guard like every other write to an existing record.
    const saved = await updateRsvpWedding(created.slug, (fresh) => ({
      ...fresh,
      paid: true,
      priceCents: 0,
      ...(bookingSlug ? { bookingSlug } : {}),
      ...(data.rescue ? { rescue: true } : {}),
      ...(token ? { signInToken: token, signInExpires: expires } : {}),
    }))
    const wedding = saved.wedding
    let mailed = false
    if (data.sendLink) {
      const sent = await sendRsvpEmail({
        slug: wedding.slug,
        kind: 'welcome',
        to: wedding.email,
        email: welcomeEmail(wedding, {
          amountLabel: 'No charge',
          dashboardUrl: publicUrl(`/rsvp/open/${token}`),
          guestUrl: publicUrl(rsvpPath(wedding.slug)),
        }),
      })
      mailed = sent.delivered
    }
    return {
      ok: true as const,
      slug: wedding.slug,
      mailed,
      linked: bookingSlug !== '',
    }
  })

export const getRsvpHome = createServerFn({ method: 'GET' })
  .validator((data: { slug?: string }) => ({ slug: text(data.slug, 80) }))
  .handler(async ({ data }) => {
    const wedding = await readRsvp(data.slug)
    if (!wedding) {
      // An old address off a printed card: it still knows the way.
      // The route's loader turns this answer into a redirect to the
      // current address, so the guest lands where the couple lives
      // now and every link on the page is the current one.
      const canonical = await resolveRsvpSlug(data.slug)
      if (canonical && canonical !== data.slug) {
        return { entry: 'moved' as const, to: canonical }
      }
    }
    const entry = guestEntry(
      wedding ? { paid: wedding.paid, accessMode: wedding.accessMode } : null,
      wedding ? gateOpen(wedding.slug) : false,
    )
    if (!wedding || entry === 'missing') return { entry: 'missing' as const }
    if (entry === 'unpaid') {
      return {
        entry,
        theme: wedding.theme,
        template: wedding.template,
        tint: wedding.tint,
        photo: photoView(wedding),
        couple: coupleTitle(wedding),
        cents: wedding.priceCents,
        kind: wedding.priceKind,
      }
    }
    // The registry link and the day's timeline are independent reads;
    // run them together instead of one after the other.
    const [registryUrl, timeline] = await Promise.all([
      coupleRegistryUrl(wedding),
      readTimeline(wedding.slug),
    ])
    return {
      entry,
      accessMode: wedding.accessMode,
      theme: wedding.theme,
      template: wedding.template,
      tint: wedding.tint,
      photo: photoView(wedding),
      slug: wedding.slug,
      couple: coupleTitle(wedding),
      dateLabel: longWeddingDate(wedding.eventDate),
      venue: wedding.venue,
      deadline: shortMonthDay(wedding.deadline),
      daysLeft: daysUntil(wedding.deadline, torontoToday()),
      afterWedding: rsvpPhase(wedding, torontoToday()) === 'after',
      // Guest photos come with a Piper booking only. The day-after page
      // points guests at the album: the link when the couple has pasted
      // it in, the printed QR code otherwise.
      guestPhotos: guestPhotosIncluded(wedding),
      photoAlbumUrl: photoAlbumHref(wedding),
      // The couple's gift registry link, from their RSVP Manage
      // settings, with their old portal-plan link as the fallback
      // (see coupleRegistryUrl). '' — and no registry section on the
      // page — until they paste a valid one.
      registryUrl,
      caterer: shortMonthDay(wedding.catererDeadline),
      // Shown when the couple has no timeline yet. It comes from their
      // events, which they can edit, so guests never see a made-up time.
      schedule: guestSchedule(wedding),
      day: guestMoments(timeline, wedding.venue),
      notes: wedding.notes,
      showContact: wedding.showContact,
      contactPhone: wedding.showContact ? wedding.contactPhone : '',
      contactName: wedding.partnerOne,
      invite: inviteView(wedding, { photo: photoView(wedding) }),
    }
  })

export const unlockRsvpCode = createServerFn({ method: 'POST' })
  .validator((data: { slug?: string; code?: string }) => ({
    slug: text(data.slug, 80),
    code: text(data.code, 20),
  }))
  .handler(async ({ data }) => {
    const wedding = await readRsvp(data.slug)
    if (!wedding || !wedding.paid) return { ok: false as const }
    if (!codesMatch(data.code, wedding.inviteCode)) {
      return {
        ok: false as const,
        error: 'That code does not match the invitation.',
      }
    }
    rememberGate(wedding.slug)
    return { ok: true as const }
  })

export const findInvitation = createServerFn({ method: 'POST' })
  .validator((data: { slug?: string; first?: string; last?: string }) => ({
    slug: text(data.slug, 80),
    first: text(data.first, 40),
    last: text(data.last, 40),
  }))
  .handler(async ({ data }) => {
    if (!allowLookup(clientIp())) {
      return {
        ok: false as const,
        reason: 'limit' as const,
        error: 'Too many tries. Wait a few minutes and try again.',
      }
    }
    const wedding = await readRsvp(data.slug)
    if (!wedding || !wedding.paid) {
      return {
        ok: false as const,
        reason: 'none' as const,
        error: 'That RSVP is not open.',
      }
    }
    if (wedding.accessMode === 'code') {
      return {
        ok: false as const,
        reason: 'none' as const,
        error: "We couldn't find that name.",
      }
    }
    const found = findParty(wedding, data.first, data.last)
    if (!found.ok) {
      return {
        ok: false as const,
        reason: found.reason,
        error:
          found.reason === 'short'
            ? 'Enter the first and last name from the envelope.'
            : "We couldn't find that name.",
      }
    }
    if (wedding.accessMode === 'checkin') rememberGate(wedding.slug)
    return {
      ok: true as const,
      token: found.party.token,
      partyName: found.party.name,
      line: partyLine(found.party),
    }
  })

function guestSchedule(
  wedding: RsvpWedding,
): { name: string; time: string; place: string; note: string }[] {
  const weddingDay = longWeddingDate(wedding.eventDate)
  return wedding.events
    .filter((event) => event.enabled && !event.hidden)
    .map((event) => ({
      name: event.name,
      time: [event.dateLabel === weddingDay ? '' : event.dateLabel, event.time]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(' · '),
      place: event.location,
      note: '',
    }))
}

function householdPayload(
  wedding: RsvpWedding,
  token: string,
  day: ReturnType<typeof guestMoments> = [],
  registryUrl = '',
) {
  const party = partyByToken(wedding, token)
  if (!party) return null
  return {
    slug: wedding.slug,
    theme: wedding.theme,
    template: wedding.template,
    tint: wedding.tint,
    photo: photoView(wedding),
    invite: inviteView(wedding, {
      addressee: party.name,
      photo: photoView(wedding),
    }),
    couple: coupleTitle(wedding),
    deadline: shortMonthDay(wedding.deadline),
    // The reply form never closes at the deadline — a late reply is
    // accepted and flagged to the couple. It closes only once the
    // wedding itself has happened.
    pastDeadline: isPastDeadline(wedding, torontoToday()),
    afterWedding: rsvpPhase(wedding, torontoToday()) === 'after',
    locked: rsvpPhase(wedding, torontoToday()) === 'after',
    // Same photo pointer as the shared guest page: a Piper booking
    // includes guest photos, a standalone RSVP does not.
    guestPhotos: guestPhotosIncluded(wedding),
    photoAlbumUrl: photoAlbumHref(wedding),
    // The couple's gift registry link, from their RSVP Manage
    // settings (portal-plan link as fallback) — the opened invitation
    // is where guests in every access mode end up, so the link rides
    // this payload too ('' and no card until they paste a valid one).
    registryUrl,
    party: {
      name: party.name,
      email: party.email,
      note: party.note,
      seatingNote: party.seatingNote,
      gettingHome: party.gettingHome,
      token: party.token,
      // The reply state the form loads against: the revision its
      // final send must name (see applyHousehold), whether a reply
      // is already on file, and the guest's own unsent draft, which
      // pre-fills the form when they come back to it.
      replyRevision: party.replyRevision,
      lastRepliedAt: party.lastRepliedAt,
      draft: party.draftReply,
      plusOneAllowed: party.plusOneAllowed,
      eventIds: party.eventIds,
      guests: party.guests.map((guest) => ({
        id: guest.id,
        firstName: guest.firstName,
        lastName: guest.lastName,
        isChild: guest.isChild,
        isPlusOne: guest.isPlusOne,
        plusOneAllowed: guest.plusOneAllowed,
        plusOneOf: guest.plusOneOf,
        replies: guest.replies,
        meal: guest.meal,
        dietary: guest.dietary,
        dietaryNote: guest.dietaryNote,
        song: [guest.songTitle, guest.songArtist].filter(Boolean).join(' – '),
      })),
    },
    events: invitedEvents(wedding, party).map((event) => ({
      id: event.id,
      name: event.name,
      dateLabel: event.dateLabel,
      time: event.time,
      location: event.location,
      asksMeal: event.asksMeal,
    })),
    meals: mealOptions(wedding),
    dietary: dietaryOptions(wedding),
    // The allergy-classified subset of the pill set, by the couple's
    // configured kinds — the form draws its two fields from this,
    // never from a pill's name.
    dietaryAllergies: dietaryOptionsByKind(wedding).allergies,
    song: asksSong(wedding),
    venue: wedding.venue,
    address: wedding.address,
    eventDate: wedding.eventDate,
    dateLabel: longWeddingDate(wedding.eventDate),
    showContact: wedding.showContact,
    contactPhone: wedding.showContact ? wedding.contactPhone : '',
    contactName: `${wedding.partnerOne} & ${wedding.partnerTwo}`,
    day,
  }
}

export const getHousehold = createServerFn({ method: 'GET' })
  .validator((data: { slug?: string; token?: string }) => ({
    slug: text(data.slug, 80),
    token: text(data.token, 80),
  }))
  .handler(async ({ data }) => {
    const wedding = await readRsvp(data.slug)
    if (!wedding || !wedding.paid) return null
    if (!partyByToken(wedding, data.token)) return null
    return householdPayload(
      wedding,
      data.token,
      guestMoments(await readTimeline(wedding.slug), wedding.venue),
      await coupleRegistryUrl(wedding),
    )
  })

export const saveHouseholdReply = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const slug = text(data.slug, 80)
    const token = text(data.token, 80)
    let wedding = await readRsvp(slug)
    if (!wedding) {
      // A form opened before a rename still carries the old address.
      // The reply must not be eaten by the move: resolve the alias
      // and land it on the record at its current address.
      const canonical = await resolveRsvpSlug(slug)
      if (canonical) wedding = await readRsvp(canonical)
    }
    if (!wedding || !wedding.paid) {
      return { ok: false as const, error: 'That RSVP is not open.' }
    }
    if (rsvpPhase(wedding, torontoToday()) === 'after') {
      return {
        ok: false as const,
        error: 'The wedding has happened — replies are closed.',
      }
    }
    const guests = Array.isArray(data.guests) ? data.guests : []
    const patchGuests: HouseholdGuestPatch[] = guests.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const guest = item as Record<string, unknown>
      const replies: Record<string, RsvpStatus> = {}
      if (guest.replies && typeof guest.replies === 'object') {
        for (const [key, value] of Object.entries(
          guest.replies as Record<string, unknown>,
        )) {
          if (
            value === 'attending' ||
            value === 'declined' ||
            value === 'pending'
          ) {
            replies[key.slice(0, 40)] = value
          }
        }
      }
      return [
        {
          id: text(guest.id, 40),
          replies,
          meal: text(guest.meal, 80),
          dietary: Array.isArray(guest.dietary)
            ? guest.dietary.map((diet) => text(diet, 40)).filter(Boolean)
            : [],
          dietaryNote: text(guest.dietaryNote, 240),
          song: text(guest.song, 180),
          plusOneName: text(guest.plusOneName, 80),
        },
      ]
    })
    const add =
      data.addPlusOne && typeof data.addPlusOne === 'object'
        ? (data.addPlusOne as Record<string, unknown>)
        : null
    const patch = {
      email: text(data.email, 120),
      note: text(data.note, 400),
      seatingNote:
        typeof data.seatingNote === 'string'
          ? text(data.seatingNote, 400)
          : undefined,
      gettingHome:
        typeof data.gettingHome === 'string'
          ? text(data.gettingHome, 40)
          : undefined,
      final: data.final === true,
      draft: data.draft === true,
      baseRevision:
        typeof data.baseRevision === 'number' &&
        Number.isInteger(data.baseRevision) &&
        data.baseRevision >= 0
          ? data.baseRevision
          : undefined,
      today: torontoToday(),
      now: new Date().toISOString(),
      guests: patchGuests,
      removePlusOneIds: Array.isArray(data.removePlusOneIds)
        ? data.removePlusOneIds.map((id) => text(id, 40)).filter(Boolean)
        : [],
      addPlusOne: add ? { id: newToken(), name: text(add.name, 80) } : null,
      plusOnes: plusOneDrafts(data.plusOnes),
    }
    // A guest write goes through the guard's re-apply road: if the
    // couple saved while this reply was in flight, the reply is
    // applied again to their fresh record — never overwritten by
    // it, never overwriting it. The emails below read the attempt
    // that actually landed.
    const landed: { value: ReturnType<typeof applyHousehold> | null } = {
      value: null,
    }
    await saveRsvpWedding(wedding.slug, {}, (fresh) => {
      const applied = applyHousehold(fresh, token, patch)
      landed.value = applied
      return applied.ok ? applied.wedding : null
    })
    if (!landed.value || !landed.value.ok) {
      const value = landed.value
      if (value && !value.ok && 'conflict' in value && value.conflict) {
        // The reply on file moved while this guest was filling the
        // form in. Nothing was written; the guest gets the reply
        // that IS on file, in plain lines, and chooses — keep it,
        // or replace it with a send that names the new revision.
        return {
          ok: false as const,
          conflict: true as const,
          error: value.error,
          revision: value.party.replyRevision,
          current: replyOnFileLines(value.party),
        }
      }
      return (
        landed.value ?? { ok: false as const, error: 'That RSVP is not open.' }
      )
    }
    const result = landed.value
    // A draft autosave landed: no confirmation, no reply notice —
    // it is not a reply, and nobody hears about it.
    if (patch.draft) return { ok: true as const, mailed: false }
    if (data.final !== true) return { ok: true as const, mailed: true }
    if (!result.party.email.includes('@')) {
      return {
        ok: true as const,
        mailed: false,
        detail: 'Enter an email for the confirmation.',
      }
    }
    const url = editUrl(result.wedding.slug, result.party.token)
    const guest = await sendRsvpEmail({
      slug: result.wedding.slug,
      kind: 'confirmation',
      partyId: result.party.id,
      to: result.party.email,
      email: confirmationEmail(result.wedding, result.party, url),
    })
    const couple = coupleReplyAddress(result.wedding, await coupleBookings())
    if (couple.includes('@')) {
      await sendRsvpEmail({
        slug: result.wedding.slug,
        kind: 'reply-notice',
        partyId: result.party.id,
        to: couple,
        email: replyNoticeEmail(
          result.wedding,
          result.party,
          overviewStats(result.wedding, Date.now()),
          publicUrl('/rsvp/manage'),
        ),
      })
    }
    if (!guest.delivered) {
      return { ok: true as const, mailed: false, detail: guest.detail }
    }
    return { ok: true as const, mailed: true }
  })

export const getRsvpCalendar = createServerFn({ method: 'GET' })
  .validator((data: { slug?: string; token?: string }) => ({
    slug: text(data.slug, 80),
    token: text(data.token, 80),
  }))
  .handler(async ({ data }) => {
    const wedding = await readRsvp(data.slug)
    if (!wedding || !partyByToken(wedding, data.token)) return ''
    return calendarIcs(wedding)
  })

export const requestRsvpSignIn = createServerFn({ method: 'POST' })
  .validator((data: { email?: string }) => ({ email: text(data.email, 120) }))
  .handler(async ({ data }) => {
    // The decision — match, cap, issue — lives in the request core
    // (signin-request.server.ts); this handler only turns its
    // answer into a send and a reply.
    const request = await requestRsvpSignInLink(
      data.email,
      clientKey(),
      rsvpSlugFromCookie(),
    )
    if (request.answer === 'invalid') {
      return { ok: false as const, error: 'Enter the email on the RSVP.' }
    }
    if (request.answer === 'capped') {
      // A capped request sent nothing and changed nothing. The
      // signed-in own-address caller is told the truth — there is
      // nothing to leak to themselves. Everyone else gets the same
      // answer as always: capped or not, matched or not, this reply
      // must not become a way to probe for a plan, or to learn that
      // a cap even exists.
      if (request.own) {
        return {
          ok: false as const,
          capped: true as const,
          error:
            'Too many link requests just now — wait a few minutes and try again.',
        }
      }
      return { ok: true as const }
    }
    if (request.answer === 'miss') return { ok: true as const }

    const letter = {
      slug: request.wedding.slug,
      kind: 'sign-in' as const,
      to: data.email.toLowerCase(),
      email: signInEmail(publicUrl(`/rsvp/open/${request.token}`)),
    }
    if (request.own) {
      // The caller is already signed in to THIS wedding — Manage's
      // "email yourself a fresh sign-in link" button — and is told
      // the send's real result. There is nothing to leak to
      // themselves, and an honest failure beats a false "sent".
      const mailed = await sendRsvpEmail(letter)
      if (!mailed.delivered) {
        return {
          ok: false as const,
          error:
            "We couldn't send the sign-in email. Text or email DJ Piper P and he'll send you a link.",
        }
      }
    } else {
      // Everyone else gets the same answer whether or not the
      // email matched, and the send goes out after it
      // (afterResponse): an awaited send would make a matching
      // email answer a full mail round trip slower than a miss —
      // and this mail-failure error would name the match outright.
      // A failed deferred send still lands in the Desk email log,
      // which is where the mailer records every attempt.
      afterResponse(sendRsvpEmail(letter), 'rsvp sign-in link email')
    }
    return { ok: true as const }
  })

/**
 * Looks at an emailed sign-in link WITHOUT spending it. The link
 * lands on a page with a Sign in button; mail scanners fetch links
 * on their own, so the fetch that loads that page must not use the
 * token up — only the button's POST (below) does.
 */
export const checkRsvpSignIn = createServerFn({ method: 'GET' })
  .validator((data: { token?: string }) => ({ token: text(data.token, 80) }))
  .handler(async ({ data }) => ({
    ok: (await peekRsvpSignInToken(data.token)) !== null,
  }))

/** Opens an emailed sign-in link: spends the token, starts the session. */
export const openRsvpSignIn = createServerFn({ method: 'POST' })
  .validator((data: { token?: string }) => ({ token: text(data.token, 80) }))
  .handler(async ({ data }) => {
    const slug = await openRsvpSignInToken(data.token)
    if (!slug) return { ok: false as const }
    rememberRsvpSlug(slug)
    return { ok: true as const, slug }
  })

/** Signs this browser out of the couple's RSVP, back to the sign-in page. */
export const signOutRsvp = createServerFn({ method: 'POST' }).handler(
  async () => {
    forgetRsvpSlug()
    return { ok: true as const }
  },
)

/**
 * The photo as the guest pages and the dashboard show it: the whole picture,
 * at its own proportions. There is one image per couple and nothing else, so a
 * record that once carried a crop is simply the photo the couple uploaded.
 */
function photoView(wedding: RsvpWedding) {
  const photo = wedding.photo
  if (!photo) return null
  return {
    url: publicUrl(photoPath(wedding.slug, photo)),
    alt: `${coupleTitle(wedding)} photo`,
    bytes: photo.bytes,
    version: photo.version,
    width: photo.width,
    height: photo.height,
  }
}

/** When each once-only email last went out, read from the desk's own log. */
function lastSends(emails: Awaited<ReturnType<typeof listRsvpEmails>>) {
  const invited: Record<string, string> = {}
  let testedAt = ''
  for (const row of emails) {
    if (!row.delivered) continue
    if (row.kind === 'invitation' && row.partyId && !invited[row.partyId]) {
      invited[row.partyId] = row.sentAt
    }
    if (row.kind === 'test' && !testedAt) testedAt = row.sentAt
  }
  return { invited, testedAt }
}

async function manageView(
  wedding: RsvpWedding,
  desk: boolean,
  replyTarget: string,
  portalSlug: string,
) {
  const copy = structuredClone(wedding)
  copy.signInToken = ''
  copy.signInExpires = ''
  // The save id is the browser's own business, like the token.
  copy.lastSaveId = ''
  const questions = await listCoupleQuestions(copy.slug)
  const emails = await listRsvpEmails(copy.slug)
  const sends = lastSends(emails)
  // The Manage home's read of the seating chart: the raw stored plan,
  // counted read-only (loadSeating would prune and write — a home page
  // load must never save anything). The Guests screen's Unseated chip
  // reads the same plan, the same way.
  const rawPlan = await readSeating(copy.slug)
  const seating = seatingSummary(copy, rawPlan)
  const unseatedParties = unseatedPartyIds(copy, rawPlan)
  return {
    photo: photoView(copy),
    invited: sends.invited,
    /** Only "Email all invitations" sets this, never a single party's send. */
    invitedAt: copy.invitedAllAt,
    testedAt: sends.testedAt,
    mode: 'ready' as const,
    desk,
    wedding: copy,
    stats: overviewStats(copy, Date.now()),
    seating,
    unseatedPartyIds: unseatedParties,
    songs: songRows(copy),
    greeting: greeting(copy.partnerOne, torontoHour()),
    today: torontoToday(),
    daysLeft: daysUntil(copy.eventDate, torontoToday()),
    deadlineLabel: shortMonthDay(copy.deadline),
    catererLabel: shortMonthDay(copy.catererDeadline),
    path: rsvpPath(copy.slug),
    publicLink: publicUrl(rsvpPath(copy.slug)),
    replyTarget,
    /**
     * The couple's planning portal, when their RSVP belongs to a
     * booking: the Manage home's way back to it. Empty for a couple
     * with no linked booking — they see nothing extra.
     */
    portalSlug,
    reminderManual: {
      allowed: manualReminderAllowed(copy.remindedManualAt),
      lastAt: copy.remindedManualAt,
    },
    emails: emails.slice(0, 25),
    questions,
  }
}

export const setRsvpTheme = createServerFn({ method: 'POST' })
  .validator((data: { theme?: string; baseVersion?: unknown; saveId?: unknown }) => ({
    theme: data.theme === 'light' ? ('light' as const) : ('dark' as const),
    ...guardFields(data as Record<string, unknown>),
  }))
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    if (!wedding) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      theme: data.theme,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return {
      ok: true as const,
      theme: saved.wedding.theme,
      version: saved.wedding.version,
    }
  })

/** The couple picks one of the five invitation templates. */
export const saveRsvpTemplate = createServerFn({ method: 'POST' })
  .validator(
    (data: { template?: string; baseVersion?: unknown; saveId?: unknown }) => ({
      template: parseTemplateId(data.template),
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      template: data.template,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return {
      ok: true as const,
      template: saved.wedding.template,
      version: saved.wedding.version,
    }
  })

/**
 * The couple's invitation choices from the studio: style, colourway, wording,
 * monogram and envelope. Each value is checked here; the browser is never
 * trusted for any of it.
 */
export const saveRsvpInvite = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      template?: unknown
      tint?: unknown
      wording?: unknown
      monogram?: unknown
      envelope?: unknown
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      template: parseTemplateId(data.template),
      tint: parseTint(data.tint),
      wording: parseWording(data.wording),
      monogram: data.monogram !== false,
      envelope: data.envelope !== false,
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      template: data.template,
      tint: data.tint,
      wording: data.wording,
      monogram: data.monogram,
      envelope: data.envelope,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, version: saved.wedding.version }
  })

/**
 * The JPEG the browser made from the couple's photo. It is the whole picture,
 * at its own proportions — the upload path never crops. It lands in the site's
 * own storage and is served from the site's own domain, so no third party ever
 * holds a guest's photo. A new upload replaces the old one and changes the
 * version, so the image guests fetch is never stale.
 */
export const saveRsvpPhoto = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      dataUrl?: unknown
      width?: unknown
      height?: unknown
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      dataUrl: typeof data.dataUrl === 'string' ? data.dataUrl : '',
      width: data.width,
      height: data.height,
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const parsed = parsePhotoUpload(data.dataUrl, data.width, data.height)
    if (!parsed.ok) return { ok: false as const, error: parsed.error }
    const photo = await storeRsvpPhoto({
      slug: wedding.slug,
      mime: parsed.photo.mime,
      bytes: parsed.photo.bytes,
      width: parsed.photo.width,
      height: parsed.photo.height,
    })
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      photo,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, photo, version: saved.wedding.version }
  })

/** "Remove photo" puts the invitation back to its template without one. */
export const clearRsvpPhoto = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown> | undefined) =>
    guardFields(data),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    await dropRsvpPhoto(wedding.slug)
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      photo: null,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, version: saved.wedding.version }
  })

/**
 * The couple's email design: the colour theme and the border their
 * invitation, reminder and confirmation emails wear (the email-card
 * set, Dec 18, 2026). The web invitation keeps its own style above —
 * these two fields dress the letters only, and a wedding that never
 * picks reads as the defaults, Ivory and No border. Each value is
 * parsed here; the browser is never trusted for any of it.
 */
export const saveRsvpEmailDesign = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      emailTheme?: unknown
      emailBorder?: unknown
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      emailTheme: parseEmailTheme(data.emailTheme),
      emailBorder: parseEmailBorder(data.emailBorder),
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      emailTheme: data.emailTheme,
      emailBorder: data.emailBorder,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return {
      ok: true as const,
      emailTheme: saved.wedding.emailTheme,
      emailBorder: saved.wedding.emailBorder,
      version: saved.wedding.version,
    }
  })

/**
 * The stand-in party the email preview is addressed to when the
 * couple has no parties yet: the letter still renders, addressed to
 * "Your guests", the way the studio's card preview addresses its
 * sample. Never stored, never sent anywhere.
 */
function previewParty(): RsvpParty {
  return {
    id: '',
    name: 'Your guests',
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: '',
    lastRepliedAt: '',
    phoneReply: false,
    isTest: false,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    lateReplyAt: '',
    replyRevision: 0,
    draftReply: null,
    plusOneAllowed: false,
    eventIds: [],
    guests: [],
  }
}

/**
 * The invitation email itself, rendered by the very code that sends
 * it, with the design the couple is looking at — saved or not — so
 * the picker's preview is the letter exactly as a guest receives it.
 * A read, never a send: nothing is mailed, logged or stored, and the
 * couple's photo rides along from the record, as it does in the real
 * send.
 */
export const previewRsvpInvitationEmail = createServerFn({ method: 'GET' })
  .validator(
    (data: { emailTheme?: unknown; emailBorder?: unknown } | undefined) => ({
      emailTheme: parseEmailTheme(data?.emailTheme),
      emailBorder: parseEmailBorder(data?.emailBorder),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    const party =
      wedding.parties.find((item) => item.name.trim()) ?? previewParty()
    const url = party.token
      ? partyLink(wedding, party)
      : publicUrl(rsvpPath(wedding.slug))
    const email = invitationEmail(
      {
        ...wedding,
        emailTheme: data.emailTheme,
        emailBorder: data.emailBorder,
      },
      party,
      url,
    )
    return { ok: true as const, subject: email.subject, html: email.html }
  })

export const getRsvpManage = createServerFn({ method: 'GET' }).handler(
  async () => {
    const wedding = await ownedWedding()
    if (!wedding) return null
    const { deliverDueReminders } = await import('./reminders.server.ts')
    await deliverDueReminders(wedding)
    // The reminder run writes through the guard now, so the copy in
    // hand is behind the stored record — read it back, so the page
    // (and the version the couple's next save is based on) is the
    // record as it stands.
    const current = (await readRsvp(wedding.slug)) ?? wedding
    const desk = await isDesk()
    if (!current.paid && !desk) {
      return {
        mode: 'pay' as const,
        slug: current.slug,
        couple: coupleTitle(current),
        cents: current.priceCents,
        kind: current.priceKind satisfies PriceKind,
        path: rsvpPath(current.slug),
      }
    }
    const bookings = await coupleBookings()
    return manageView(
      current,
      desk,
      coupleReplyAddress(current, bookings),
      portalSlugForWedding(current, bookings),
    )
  },
)

export const askRsvpQuestion = createServerFn({ method: 'POST' })
  .validator((data: { text?: string }) => ({ text: text(data.text, 2000) }))
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (!data.text) return { ok: false as const, error: 'Write your question.' }
    const question = await insertCoupleQuestion({
      slug: wedding.slug,
      couple: coupleTitle(wedding),
      text: data.text,
      askedAt: new Date().toISOString(),
    })
    const mailed = await sendRsvpEmail({
      slug: wedding.slug,
      kind: 'piper-question',
      to: PUBLIC_EMAIL,
      email: piperQuestionEmail(question),
    })
    return {
      ok: true as const,
      notice: mailed.delivered
        ? 'Sent. Piper has your question.'
        : 'Saved on your RSVP. The email to Piper did not send.',
    }
  })

export const saveRsvpGuestList = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      guests?: unknown
      meals?: unknown
      parties?: unknown
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      guests: guestRows(data.guests),
      parties: partyEdits(data.parties),
      // The meals have their own boxes and their own save now. A list that
      // still sends them (an older open tab) keeps working.
      meals:
        typeof data.meals === 'string'
          ? data.meals.split(',')
          : Array.isArray(data.meals)
            ? data.meals.filter(
                (item): item is string => typeof item === 'string',
              )
            : null,
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    if (!data.guests) {
      return { ok: false as const, error: 'Send the guest list.' }
    }
    const guests = data.guests
    let failure: { ok: false; error: string } | null = null
    const saved = await coupleSave(wedding.slug, data, (fresh) => {
      const result = confirmGuestList(
        fresh,
        guests,
        data.meals,
        newToken,
        data.parties,
      )
      if (!result.ok) {
        failure = result
        return null
      }
      return result.wedding
    })
    if ('conflict' in saved) return conflictAnswer()
    if (failure) return failure
    return { ok: true as const, version: saved.wedding.version }
  })

/**
 * The dinner choices guests pick from, one meal per box. This is the same list
 * the guest dinner dropdown reads, so guests see exactly these options.
 */
export const saveRsvpMeals = createServerFn({ method: 'POST' })
  .validator(
    (data: { meals?: unknown; baseVersion?: unknown; saveId?: unknown }) => ({
      meals: Array.isArray(data.meals)
        ? data.meals
            .filter((item): item is string => typeof item === 'string')
            .slice(0, 60)
            .map((item) => item.slice(0, 200))
        : null,
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    if (!data.meals) return { ok: false as const, error: 'Send the meals.' }
    const cleaned = cleanMealList(data.meals)
    if (!cleaned.ok) return cleaned
    const meals = cleaned.meals
    const saved = await coupleSave(wedding.slug, data, (fresh) => {
      const next = structuredClone(fresh)
      setMealOptions(next, meals)
      return next
    })
    if ('conflict' in saved) return conflictAnswer()
    return {
      ok: true as const,
      meals: mealOptions(saved.wedding),
      version: saved.wedding.version,
    }
  })

/**
 * The dietary pill set guests pick from, kept as the two fields the
 * guest form asks: dietary preferences and allergies. A pill's kind
 * is chosen here, where the pill is added — it is stored on the
 * question itself, so no surface ever classifies a pill by its name.
 * Renaming or removing a pill never touches a guest's saved answers.
 */
export const saveRsvpDietary = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      preferences?: unknown
      allergies?: unknown
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      preferences: Array.isArray(data.preferences)
        ? data.preferences
            .filter((item): item is string => typeof item === 'string')
            .slice(0, 60)
            .map((item) => item.slice(0, 200))
        : null,
      allergies: Array.isArray(data.allergies)
        ? data.allergies
            .filter((item): item is string => typeof item === 'string')
            .slice(0, 60)
            .map((item) => item.slice(0, 200))
        : null,
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    if (!data.preferences || !data.allergies) {
      return { ok: false as const, error: 'Send the dietary options.' }
    }
    const preferences = cleanPillList(data.preferences)
    if (!preferences.ok) return preferences
    const allergies = cleanPillList(data.allergies)
    if (!allergies.ok) return allergies
    // A pill is one kind or the other — never both.
    const allergyKeys = new Set(
      allergies.pills.map((pill) => pill.toLowerCase()),
    )
    const both = preferences.pills.find((pill) =>
      allergyKeys.has(pill.toLowerCase()),
    )
    if (both) {
      return {
        ok: false as const,
        error: `"${both}" is listed as both a preference and an allergy. Remove one.`,
      }
    }
    const saved = await coupleSave(wedding.slug, data, (fresh) => {
      const next = structuredClone(fresh)
      setDietaryOptions(next, preferences.pills, allergies.pills)
      return next
    })
    if ('conflict' in saved) return conflictAnswer()
    const split = dietaryOptionsByKind(saved.wedding)
    return {
      ok: true as const,
      preferences: split.preferences,
      allergies: split.allergies,
      version: saved.wedding.version,
    }
  })

export const saveRsvpReplyEmail = createServerFn({ method: 'POST' })
  .validator(
    (data: { email?: string; baseVersion?: unknown; saveId?: unknown }) => ({
      email: text(data.email, 120),
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    if (data.email && !data.email.includes('@')) {
      return { ok: false as const, error: "Enter the couple's email." }
    }
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      replyEmail: data.email,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, version: saved.wedding.version }
  })

export const saveRsvpParty = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const guests = Array.isArray(data.guests) ? data.guests : []
    const draft = {
      id: text(data.id, 40) || newToken(),
      name: text(data.name, 80),
      email: text(data.email, 120),
      plusOneAllowed: data.plusOneAllowed === true,
      eventIds: Array.isArray(data.eventIds)
        ? data.eventIds.map((id) => text(id, 40)).filter(Boolean)
        : [],
      guests: guests.flatMap((item) => {
        if (!item || typeof item !== 'object') return []
        const guest = item as Record<string, unknown>
        return [
          {
            id: text(guest.id, 40) || newToken(),
            firstName: text(guest.firstName, 40),
            lastName: text(guest.lastName, 40),
            altNames: text(guest.altNames, 200)
              .split(',')
              .map((name) => name.trim())
              .filter(Boolean),
            isChild: guest.isChild === true,
            isPlusOne: guest.isPlusOne === true,
            plusOneAllowed: guest.plusOneAllowed === true,
          },
        ]
      }),
    }
    const stamp = newToken()
    let failure: { ok: false; error: string } | null = null
    const saved = await coupleSave(wedding.slug, guardFields(data), (fresh) => {
      const result = applyPartyDraft(fresh, draft, stamp)
      if (!result.ok) {
        failure = result
        return null
      }
      return result.wedding
    })
    if ('conflict' in saved) return conflictAnswer()
    if (failure) return failure
    return { ok: true as const, version: saved.wedding.version }
  })

/**
 * The couple marks a guest's reply themselves (phone or paper RSVP). Saved
 * straight to their list; no confirmation email goes to anyone.
 */
export const markRsvpReply = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const guests = Array.isArray(data.guests) ? data.guests : []
    const marks = guests.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const guest = item as Record<string, unknown>
      const replies: Record<string, unknown> = {}
      if (guest.replies && typeof guest.replies === 'object') {
        for (const [key, value] of Object.entries(
          guest.replies as Record<string, unknown>,
        )) {
          replies[key.slice(0, 40)] = value
        }
      }
      return [
        {
          id: text(guest.id, 40),
          replies,
          meal: text(guest.meal, 80),
          dietary: Array.isArray(guest.dietary)
            ? guest.dietary.map((diet) => text(diet, 40)).filter(Boolean)
            : undefined,
          dietaryNote:
            typeof guest.dietaryNote === 'string'
              ? text(guest.dietaryNote, 240)
              : undefined,
        },
      ]
    })
    const partyId = text(data.partyId, 40)
    const now = new Date().toISOString()
    let failure: { ok: false; error: string } | null = null
    const saved = await coupleSave(wedding.slug, guardFields(data), (fresh) => {
      const result = applyCoupleReply(fresh, partyId, marks, now)
      if (!result.ok) {
        failure = result
        return null
      }
      return result.wedding
    })
    if ('conflict' in saved) return conflictAnswer()
    if (failure) return failure
    return { ok: true as const, version: saved.wedding.version }
  })

export const removeRsvpParty = createServerFn({ method: 'POST' })
  .validator(
    (data: { id?: string; baseVersion?: unknown; saveId?: unknown }) => ({
      id: text(data.id, 40),
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) return { ok: false as const }
    if (await readOnlyAfterWedding(wedding)) return { ok: false as const }
    const saved = await coupleSave(wedding.slug, data, (fresh) =>
      deleteParty(fresh, data.id),
    )
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, version: saved.wedding.version }
  })

/**
 * Adds the couple's throwaway test party (Pass H, Dec 17, 2026): a
 * party of themselves, on the record with a working link, that never
 * counts anywhere. Removal is the ordinary party removal — the card
 * on the Guests screen calls removeRsvpParty with its id.
 */
export const addRsvpTestParty = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    let partyId = ''
    let token = ''
    const saved = await coupleSave(wedding.slug, guardFields(data), (fresh) => {
      const result = addTestParty(fresh, newToken)
      partyId = result.party.id
      token = result.party.token
      return result.wedding
    })
    if ('conflict' in saved) return conflictAnswer()
    return {
      ok: true as const,
      version: saved.wedding.version,
      partyId,
      link: publicUrl(`${rsvpPath(saved.wedding.slug)}/p/${token}`),
    }
  })

export const saveRsvpSetup = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    // The guard's own fields ride along in the payload; they are not
    // settings and never reach the record.
    const { baseVersion: _base, saveId: _save, ...fields } = data
    const guard = guardFields(data)
    let unparseable = false
    const saved = await coupleSave(wedding.slug, guard, (fresh) => {
      // Each page sends only its own fields; anything left out keeps its
      // saved value, so the events page can never reset the access setting.
      // The parse runs against the record as it stands in the store, so a
      // guest reply that landed while this page was open survives the save.
      const accessMode: AccessMode =
        fields.accessMode === undefined
          ? fresh.accessMode
          : fields.accessMode === 'checkin' || fields.accessMode === 'public'
            ? fields.accessMode
            : 'code'
      const parsed = parseWedding(
        {
          ...fresh,
          ...fields,
          accessMode,
          parties: fresh.parties,
          songStatus: fresh.songStatus,
          paid: fresh.paid,
          priceCents: fresh.priceCents,
          priceKind: fresh.priceKind,
          sample: fresh.sample,
          email: fresh.email,
          signInToken: '',
        },
        fresh.slug,
      )
      if (!parsed) {
        unparseable = true
        return null
      }
      parsed.paid = fresh.paid
      parsed.priceCents = fresh.priceCents
      parsed.priceKind = fresh.priceKind
      parsed.sample = fresh.sample
      parsed.email = fresh.email
      // Old addresses are written by a rename and nothing else: a
      // settings payload that carries a list of its own (an older
      // tab, a forged one) never reaches the record.
      parsed.previousSlugs = fresh.previousSlugs
      parsed.partnerOne = fresh.partnerOne
      parsed.partnerTwo = fresh.partnerTwo
      parsed.eventDate = fresh.eventDate
      const ids = new Set(parsed.events.map((event) => event.id))
      // An event the couple just added starts with everyone already invited;
      // they can untick it for a party in the guest list.
      const before = new Set(fresh.events.map((event) => event.id))
      const added = parsed.events
        .map((event) => event.id)
        .filter((id) => !before.has(id))
      for (const party of parsed.parties) {
        const kept = party.eventIds.filter((id) => ids.has(id))
        party.eventIds = [...kept, ...added.filter((id) => !kept.includes(id))]
      }
      // Moving the deadline reverses the post-deadline state cleanly: a
      // locked final count unlocks, and the phase follows the new date.
      if (parsed.deadline !== fresh.deadline) parsed.countsLockedAt = ''
      return parsed
    })
    if ('conflict' in saved) return conflictAnswer()
    if (unparseable) {
      return { ok: false as const, error: 'Those settings could not be saved.' }
    }
    // A partner email that already signs in to another wedding is
    // worth one plain note at save time: the sign-in matcher issues
    // a link for just one of the weddings an email matches, so the
    // partner may not land here. The save itself stands — the note
    // carries no detail about the other site, only what sign-in
    // will do (checkpoint fix, Dec 16, 2026).
    let note = ''
    if (typeof fields.partnerEmail === 'string' && saved.wedding.partnerEmail) {
      const others = await listRsvps()
      if (
        emailSignsIntoAnotherWedding(
          others,
          wedding.slug,
          saved.wedding.partnerEmail,
        )
      ) {
        note =
          'That email is also on another RSVP site. A sign-in link sent to it opens one site only, and it might not be this one — if your partner has an email of their own, use that one here instead.'
      }
    }
    return note
      ? { ok: true as const, version: saved.wedding.version, note }
      : { ok: true as const, version: saved.wedding.version }
  })

/**
 * The couple moves their own site to a new address (Pass G,
 * Dec 17, 2026). A typo at checkout used to be permanent — the
 * address was minted from their names and Settings showed it
 * read-only — so the rename lives here, as its own guarded save:
 * it changes the record's key, which no settings payload may do.
 * The old address is kept on the record and keeps working: guests
 * following it are redirected to the new one, and no other wedding
 * can ever claim it. The couple's session cookie is re-issued at
 * the new address, so the rename never signs them out.
 */
export const renameRsvpSite = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    const guard = guardFields(data)
    const wanted = text(data.newSlug, 80)
    const all = await listRsvps()
    const takenSlugs = new Set(
      all.filter((item) => item.slug !== wedding.slug).map((item) => item.slug),
    )
    const takenAliases = new Set(
      all
        .filter((item) => item.slug !== wedding.slug)
        .flatMap((item) => item.previousSlugs),
    )
    const problem = renameSlugProblem(
      wanted,
      wedding.slug,
      takenSlugs,
      takenAliases,
    )
    if (problem) return { ok: false as const, error: problem }
    try {
      const saved = await renameRsvpWedding(wedding.slug, guard, wanted)
      rememberRsvpSlug(saved.wedding.slug)
      return {
        ok: true as const,
        version: saved.wedding.version,
        slug: saved.wedding.slug,
        publicLink: publicUrl(rsvpPath(saved.wedding.slug)),
      }
    } catch (error) {
      if (error instanceof RsvpConflictError) return conflictAnswer()
      if (error instanceof RsvpSlugTakenError) {
        return {
          ok: false as const,
          error: 'That address is already taken — pick another.',
        }
      }
      throw error
    }
  })

/**
 * The current address for a slug a guest arrived with, or null when
 * no wedding answers to it. The guest routes ask on a miss so an old
 * address can redirect instead of dead-ending; the answer reveals
 * nothing the redirect itself would not.
 */
export const rsvpCanonicalSlug = createServerFn({ method: 'GET' })
  .validator((data: { slug?: string }) => ({ slug: text(data.slug, 80) }))
  .handler(async ({ data }) => resolveRsvpSlug(data.slug))

export const saveSongStatus = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      title?: string
      artist?: string
      status?: string
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      title: text(data.title, 120),
      artist: text(data.artist, 120),
      status:
        data.status === 'must' || data.status === 'no' ? data.status : 'queued',
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) return { ok: false as const }
    if (await readOnlyAfterWedding(wedding)) return { ok: false as const }
    const saved = await coupleSave(wedding.slug, data, (fresh) =>
      setSongStatus(fresh, data.title, data.artist, data.status as SongStatus),
    )
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, version: saved.wedding.version }
  })

export const downloadRsvpCsv = createServerFn({ method: 'GET' })
  .validator((data: { kind?: string }) => ({
    kind:
      data.kind === 'caterer' ||
      data.kind === 'songs' ||
      data.kind === 'seating' ||
      data.kind === 'escort' ||
      data.kind === 'timeline'
        ? data.kind
        : 'guests',
  }))
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    if (!wedding) return ''
    if (data.kind === 'seating') {
      const seating = await loadSeating(wedding)
      return seatingChartCsv(seating, wedding)
    }
    if (data.kind === 'escort') {
      const seating = await loadSeating(wedding)
      return escortCardCsv(seating, wedding)
    }
    if (data.kind === 'timeline') {
      return timelineCsv(await readTimeline(wedding.slug), wedding.venue)
    }
    if (data.kind === 'caterer') {
      // Build the file against the previous export time first — its
      // "Changed since last export" column compares against that — then
      // stamp this download as the new last export, through the guard
      // so the stamp can never carry a stale record over a fresh save.
      const body = csvFor(wedding, 'caterer')
      await stampCatererExportAt(wedding.slug)
      return body
    }
    return csvFor(wedding, data.kind as CsvKind)
  })

/**
 * Record "the caterer sheet left the building at this moment" — the
 * stamp the "Changed since last export" column and the Hand-offs count
 * measure from. A system stamp, so it rides the re-apply road
 * (updateRsvpWedding): it re-reads the fresh record and can never carry
 * a stale record over a couple's save. Downloads and prints of the
 * caterer sheet share this one stamp (Pass A, Dec 16, 2026).
 */
async function stampCatererExportAt(slug: string): Promise<string> {
  const stamp = new Date().toISOString()
  await updateRsvpWedding(slug, (fresh) => ({
    ...fresh,
    lastCatererExportAt: stamp,
  }))
  return stamp
}

/**
 * Printing the caterer sheet stamps the same last-export moment the CSV
 * download does (Pass A, Dec 16, 2026): print is the medium caterers
 * actually hold, so a print-only couple gets the change markers too.
 * The client calls this from the print dialog's Print button.
 */
export const stampCatererExport = createServerFn({ method: 'POST' }).handler(
  async () => {
    const wedding = await ownedWedding()
    if (!wedding) return { ok: false as const }
    const stamp = await stampCatererExportAt(wedding.slug)
    return { ok: true as const, stamp }
  },
)

export const sendRsvpReminders = createServerFn({ method: 'POST' })
  .validator((data: { now?: boolean } | undefined) => ({
    now: data?.now === true,
  }))
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return { ok: false as const, sent: 0, detail: 'This RSVP is not open.' }
    }
    if (!data.now) {
      return {
        ok: false as const,
        sent: 0,
        detail: 'That reminder is automatic.',
      }
    }
    if (!manualReminderAllowed(wedding.remindedManualAt)) {
      return {
        ok: false as const,
        sent: 0,
        detail: 'A manual reminder went out in the last 24 hours.',
      }
    }
    // Manual rounds keep working after the deadline (Pass B, Dec 16,
    // 2026): the deadline passing is exactly when a couple most needs
    // one more chase, and refusing here left moving the deadline —
    // which also unlocks a locked count — as the only way to send one.
    // The 24-hour gate above is the only throttle. (The automatic
    // reminder still never runs past the deadline: partiesToRemind
    // returns nobody from the deadline day on.)
    const parties = partiesWaiting(wedding)
    if (parties.length === 0) {
      return {
        ok: true as const,
        sent: 0,
        detail: 'Nobody is waiting on an email.',
      }
    }
    const { mailParties } = await import('./reminders.server.ts')
    const result = await mailParties(wedding, parties)
    if (result.sent > 0) {
      const stamp = new Date().toISOString()
      await updateRsvpWedding(wedding.slug, (fresh) => ({
        ...fresh,
        remindedManualAt: stamp,
      }))
    }
    return {
      ok: result.sent > 0,
      sent: result.sent,
      detail: result.sent > 0 ? `Sent ${result.sent}.` : result.detail,
    }
  })

/** When the daily reminder job last ran, for a line on the desk. */
export const getRsvpDailyStatus = createServerFn({ method: 'GET' }).handler(
  async () => {
    if (!(await isDesk())) return null
    const { lastJobRun } = await import('../job-runs.server.ts')
    return lastJobRun('rsvp:daily').catch(() => null)
  },
)

export const getRsvpDesk = createServerFn({ method: 'GET' }).handler(
  async () => {
    if (!(await isDesk())) return []
    const weddings = await listRsvps()
    const { deliverDueReminders } = await import('./reminders.server.ts')
    for (const wedding of weddings) await deliverDueReminders(wedding)
    const timelines = await listTimelines()
    return weddings.map((wedding) => ({
      timeline: orderedMoments(
        timelines.get(wedding.slug) ?? emptyTimeline(),
      ).map((moment) => ({
        id: moment.id,
        time: timeLabel(moment.time),
        title: moment.title,
        location: moment.location || wedding.venue,
        note: moment.note,
        guests: moment.guests,
      })),
      slug: wedding.slug,
      couple: coupleTitle(wedding),
      eventDate: wedding.eventDate,
      email: wedding.email,
      paid: wedding.paid,
      sample: wedding.sample,
      cents: wedding.priceCents,
      kind: wedding.priceKind,
      parties: countedParties(wedding).length,
      path: rsvpPath(wedding.slug),
    }))
  },
)

export const markRsvpPaid = createServerFn({ method: 'POST' })
  .validator((data: { slug?: string; paid?: boolean }) => ({
    slug: text(data.slug, 80),
    paid: data.paid !== false,
  }))
  .handler(async ({ data }) => {
    if (!(await isDesk())) return { ok: false as const }
    const wedding = await readRsvp(data.slug)
    if (!wedding) return { ok: false as const }
    let wasPaid = wedding.paid
    const saved = await updateRsvpWedding(wedding.slug, (fresh) => {
      wasPaid = fresh.paid
      return { ...fresh, paid: data.paid }
    })
    if (saved.wedding.paid && !wasPaid) await notifyCouplePaid(saved.wedding)
    return { ok: true as const }
  })

const DAY_MS = 24 * 60 * 60 * 1000

function manualReminderAllowed(lastAt: string): boolean {
  const last = Date.parse(lastAt)
  if (Number.isNaN(last)) return true
  return Date.now() - last >= DAY_MS
}

function partyLink(wedding: RsvpWedding, party: { token: string }): string {
  return publicUrl(`${rsvpPath(wedding.slug)}/p/${party.token}`)
}

const TEST_KINDS = [
  'invitation',
  'confirmation',
  'reminder',
  'reply-notice',
  'welcome',
  'deadline-summary',
  'deletion-reminder',
  'sign-in',
] as const

type TestKind = (typeof TEST_KINDS)[number]

function isTestKind(value: unknown): value is TestKind {
  return (
    typeof value === 'string' &&
    (TEST_KINDS as readonly string[]).includes(value)
  )
}

function buildTestEmail(
  kind: TestKind,
  wedding: RsvpWedding,
  party: RsvpWedding['parties'][number] | undefined,
  url: string,
  dashboardUrl: string,
): RsvpEmail | null {
  const stats = overviewStats(wedding, Date.now())
  if (kind === 'welcome') {
    return welcomeEmail(wedding, {
      amountLabel: priceLabel(wedding.priceCents),
      dashboardUrl,
      guestUrl: publicUrl(rsvpPath(wedding.slug)),
    })
  }
  if (kind === 'deadline-summary') {
    return deadlineSummaryEmail(wedding, stats, catererCsv(wedding))
  }
  if (kind === 'deletion-reminder') {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(wedding.eventDate)
      ? wedding.eventDate
      : torontoToday()
    return deletionReminderEmail(wedding, deletionDate(base), dashboardUrl)
  }
  if (kind === 'sign-in') return signInEmail(url)
  if (!party) return null
  if (kind === 'invitation') return invitationEmail(wedding, party, url)
  if (kind === 'confirmation') return confirmationEmail(wedding, party, url)
  if (kind === 'reminder') return reminderEmail(wedding, party, url, torontoToday())
  return replyNoticeEmail(wedding, party, stats, dashboardUrl)
}

/** Emails the invitation card to each party with an address. Never automatic. */
export const emailRsvpInvitations = createServerFn({ method: 'POST' })
  .validator((data: { partyId?: string; all?: boolean } | undefined) => ({
    partyId: text(data?.partyId, 40),
    all: data?.all === true,
  }))
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        sent: 0,
        sentAt: '',
        detail: 'This RSVP is not open.',
      }
    }
    const targets = wedding.parties.filter((party) => {
      // The couple's test party is never emailed an invitation —
      // they open its link from Manage (Pass H).
      if (party.isTest) return false
      if (!party.email.includes('@')) return false
      if (data.all) return true
      return data.partyId !== '' && party.id === data.partyId
    })
    if (targets.length === 0) {
      return {
        ok: false as const,
        sent: 0,
        sentAt: '',
        detail: data.all
          ? 'No party has an email address yet.'
          : 'Add an email for this party first.',
      }
    }
    let sent = 0
    let skipped = 0
    let detail = ''
    for (const party of targets) {
      const result = await sendRsvpEmail({
        slug: wedding.slug,
        kind: 'invitation',
        partyId: party.id,
        guard: sendKey(wedding.slug, 'invitation', party.id),
        to: party.email,
        email: invitationEmail(wedding, party, partyLink(wedding, party)),
      })
      if (result.delivered) sent += 1
      else if (result.duplicate) skipped += 1
      else detail = result.detail
    }
    const sentAt = sent > 0 ? new Date().toISOString() : ''
    if (data.all && sent > 0) {
      // Stamp through the guard, so a guest reply saved during the
      // sends is kept — the stamp lands on the record as it stands.
      await updateRsvpWedding(wedding.slug, (fresh) => ({
        ...fresh,
        invitedAllAt: sentAt,
      }))
    }
    if (sent === 0) {
      return {
        ok: false as const,
        sent,
        sentAt,
        detail:
          skipped > 0 && !detail
            ? 'That invitation went out moments ago, so it was not sent twice.'
            : detail || 'The invitation was not sent.',
      }
    }
    const parts = [`Sent ${sent} invitation${sent === 1 ? '' : 's'}.`]
    if (skipped > 0) {
      parts.push(
        `${skipped} had just gone out and ${skipped === 1 ? 'was' : 'were'} not sent twice.`,
      )
    }
    if (detail) parts.push(`Some did not send: ${detail}`)
    return { ok: true as const, sent, sentAt, detail: parts.join(' ') }
  })

/**
 * Sends any one email type to the couple's own address only. Test sends never
 * count against the daily reminder limit and never mark anything as sent; a
 * short guard per email type stops a double click from sending it twice.
 */
export const sendTestRsvpEmail = createServerFn({ method: 'POST' })
  .validator((data: { kind?: string } | undefined) => ({
    kind: isTestKind(data?.kind) ? data.kind : ('invitation' as TestKind),
  }))
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        detail: 'Open your RSVP from the sign-in link.',
      }
    }
    const to = (wedding.replyEmail || wedding.email).trim()
    if (!to.includes('@')) {
      return { ok: false as const, detail: "Add the couple's email first." }
    }
    const party =
      wedding.parties.find(
        (item) => !item.isTest && item.email.includes('@'),
      ) ??
      wedding.parties.find((item) => item.email.includes('@')) ??
      wedding.parties.at(0)
    const url = party
      ? partyLink(wedding, party)
      : publicUrl(rsvpPath(wedding.slug))
    const built = buildTestEmail(
      data.kind,
      wedding,
      party,
      url,
      publicUrl('/rsvp/manage'),
    )
    if (!built) {
      return {
        ok: false as const,
        detail: 'Add a party with a name before testing that email.',
      }
    }
    let result: Awaited<ReturnType<typeof sendRsvpEmail>>
    try {
      result = await sendRsvpEmail({
        slug: wedding.slug,
        kind: 'test',
        testOf: data.kind,
        guard: sendKey(wedding.slug, 'test', data.kind),
        to,
        email: built,
      })
    } catch (error) {
      return {
        ok: false as const,
        detail:
          error instanceof Error && error.message
            ? `The test did not send: ${error.message.slice(0, 200)}`
            : 'The test did not send.',
      }
    }
    if (result.duplicate) {
      return {
        ok: false as const,
        detail: 'That test went out moments ago, so it was not sent twice.',
      }
    }
    return {
      ok: result.delivered,
      detail: result.delivered
        ? `Test sent to ${to}.`
        : `The test did not send: ${result.detail}`,
    }
  })

export const openRsvpDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug?: string }) => ({ slug: text(data.slug, 80) }))
  .handler(async ({ data }) => {
    if (!(await isDesk())) return { ok: false as const }
    const wedding = await readRsvp(data.slug)
    if (!wedding) return { ok: false as const }
    rememberRsvpSlug(wedding.slug)
    return { ok: true as const }
  })

/**
 * A seven-day sign-in link for a couple, made on the desk so Piper can text it.
 * Works when email is down, and replaces any link sent earlier.
 */
export const makeRsvpSignInLink = createServerFn({ method: 'POST' })
  .validator((data: { slug?: string }) => ({ slug: text(data.slug, 80) }))
  .handler(async ({ data }) => {
    if (!(await isDesk())) return { ok: false as const, url: '' }
    const wedding = await readRsvp(data.slug)
    if (!wedding) return { ok: false as const, url: '' }
    const token = newToken()
    const expires = new Date(Date.now() + 7 * 86_400_000).toISOString()
    await updateRsvpWedding(wedding.slug, (fresh) => ({
      ...fresh,
      signInToken: token,
      signInExpires: expires,
    }))
    return { ok: true as const, url: publicUrl(`/rsvp/open/${token}`) }
  })

export const createSampleRsvp = createServerFn({ method: 'POST' }).handler(
  async () => {
    if (!(await isDesk())) return { ok: false as const, slug: '' }
    const wedding = await ensureSampleRsvp()
    rememberRsvpSlug(wedding.slug)
    return { ok: true as const, slug: wedding.slug }
  },
)

/** Desk-only: create one of the review fixture weddings (demo.ts). */
export const createRsvpFixture = createServerFn({ method: 'POST' })
  .validator((data: { kind?: string }) => ({
    kind:
      data.kind === 'deadline'
        ? ('deadline' as const)
        : data.kind === 'after'
          ? ('after' as const)
          : ('waiting' as const),
  }))
  .handler(async ({ data }) => {
    if (!(await isDesk())) return { ok: false as const, slug: '' }
    const wedding = await ensureFixtureRsvp(data.kind)
    rememberRsvpSlug(wedding.slug)
    return { ok: true as const, slug: wedding.slug }
  })

/**
 * "Lock final count": after the deadline, the couple accepts the counts as
 * they stand — anyone still waiting counts as not coming. Moving the
 * deadline (saveRsvpSetup) clears the lock, so the state reverses cleanly.
 */
export const lockRsvpFinalCount = createServerFn({ method: 'POST' })
  .validator((data: Record<string, unknown> | undefined) =>
    guardFields(data),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (!isPastDeadline(wedding, torontoToday())) {
      return {
        ok: false as const,
        error: 'The count locks once the reply deadline has passed.',
      }
    }
    const stamp = new Date().toISOString()
    const saved = await coupleSave(wedding.slug, data, (fresh) => ({
      ...fresh,
      countsLockedAt: stamp,
    }))
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, version: saved.wedding.version }
  })

/** "Keep mine": put the couple's hand-marked answers back for one party. */
export const restoreRsvpHandMark = createServerFn({ method: 'POST' })
  .validator(
    (data: { partyId?: string; baseVersion?: unknown; saveId?: unknown }) => ({
      partyId: text(data.partyId, 40),
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await ownedWedding()
    const desk = await isDesk()
    if (!wedding || (!wedding.paid && !desk)) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    let failure: { ok: false; error: string } | null = null
    const saved = await coupleSave(wedding.slug, data, (fresh) => {
      const result = restoreHandMark(fresh, data.partyId)
      if (!result.ok) {
        failure = result
        return null
      }
      return result.wedding
    })
    if ('conflict' in saved) return conflictAnswer()
    if (failure) return failure
    return { ok: true as const, version: saved.wedding.version }
  })

export const removeRsvpDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug?: string }) => ({ slug: text(data.slug, 80) }))
  .handler(async ({ data }) => {
    if (!(await isDesk())) return { ok: false as const }
    await deleteRsvp(data.slug)
    return { ok: true as const }
  })

// --- seating chart ---------------------------------------------------------

/** The couple's own RSVP, open to them once paid (and always to the desk). */
async function openWedding(): Promise<RsvpWedding | null> {
  const wedding = await ownedWedding()
  if (!wedding) return null
  if (!wedding.paid && !(await isDesk())) return null
  return wedding
}

/**
 * The stored plan with anyone no longer attending taken off their seat. The
 * change is saved straight away, with a notice the couple sees on the tab.
 * The save travels the plans store's system road: it re-reads and
 * re-prunes against the fresh record inside the store, so a prune can
 * never carry a stale plan over a couple's seating save that landed
 * while this page was loading — nor be eaten by one.
 */
async function loadSeating(wedding: RsvpWedding) {
  const stored = await readSeating(wedding.slug)
  const pruned = pruneSeating(
    stored,
    wedding,
    new Date().toISOString(),
    newToken,
  )
  if (!pruned.changed) return pruned.plan
  try {
    const saved = await updateSeating(wedding.slug, (fresh) => {
      const again = pruneSeating(
        fresh,
        wedding,
        new Date().toISOString(),
        newToken,
      )
      return again.changed ? again.plan : null
    })
    return saved.value
  } catch {
    // Shown pruned either way; the next load saves it.
    return pruned.plan
  }
}

export const getRsvpSeating = createServerFn({ method: 'GET' }).handler(
  async () => {
    const wedding = await openWedding()
    if (!wedding) return null
    const plan = await loadSeating(wedding)
    // The chart's guest list: everyone coming, plus anyone who declined
    // after being seated (their seat is kept and flagged, so they must
    // still render on their table). Declined guests without a seat and
    // guests who have not replied stay off it.
    const seatedIds = new Set(Object.keys(plan.seats))
    const guests = [
      ...seatableGuests(wedding),
      ...declinedGuests(wedding).filter((guest) => seatedIds.has(guest.id)),
    ]
    const floor = await readFloorImage(wedding.slug).catch(() => ({
      data: '',
      version: 0,
    }))
    return {
      plan,
      image: floor.data,
      imageVersion: floor.version,
      guests,
      waiting: unrepliedGuests(wedding),
      couple: coupleTitle(wedding),
      dateLabel: longWeddingDate(wedding.eventDate),
      venue: wedding.venue,
    }
  },
)

export const saveRsvpSeating = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      tables?: unknown
      seats?: unknown
      room?: unknown
      items?: unknown
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      plan: parseSeating({
        tables: data.tables,
        seats: data.seats,
        room: data.room,
        items: Array.isArray(data.items) ? data.items : [],
      }),
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await openWedding()
    if (!wedding) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    // The notices live on the stored record, never in the post: the
    // build lays the posted chart over the fresh record's notices,
    // and validation runs inside the guard, against that record.
    let invalid: string | null = null
    let repaired = 0
    const saved = await planSave(() =>
      saveCoupleSeating(wedding.slug, data, (fresh) => {
        const checked = validateSeating(
          {
            room: data.plan.room,
            tables: data.plan.tables,
            items: data.plan.items,
            seats: data.plan.seats,
            notices: fresh.notices,
            version: fresh.version,
            lastSaveId: fresh.lastSaveId,
          },
          wedding,
        )
        if (!checked.ok) {
          invalid = checked.error
          return null
        }
        repaired = checked.repaired
        return checked.plan
      }),
    )
    if ('conflict' in saved) return conflictAnswer()
    if (invalid !== null) return { ok: false as const, error: invalid }
    return {
      ok: true as const,
      savedAt: saved.savedAt,
      plan: saved.value,
      repaired,
      version: saved.value.version,
    }
  })

/** The couple's venue layout behind the floor plan, or "" to take it away. */
export const saveSeatingImage = createServerFn({ method: 'POST' })
  .validator(
    (data: { image?: unknown; baseVersion?: unknown; saveId?: unknown }) => ({
      image: typeof data.image === 'string' ? data.image : '',
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await openWedding()
    if (!wedding) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (data.image) {
      if (
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image)
      ) {
        return {
          ok: false as const,
          error: 'Upload a JPG, PNG or WebP picture of the floor plan.',
        }
      }
      if (data.image.length > FLOOR_IMAGE_MAX) {
        return {
          ok: false as const,
          error: 'That picture is too large. Try a smaller one.',
        }
      }
    }
    // The picture is the seating screen's third record: its save is
    // stamped and swapped like the chart's, on its own version.
    try {
      const saved = await saveCoupleFloorImage(
        wedding.slug,
        data,
        data.image,
      )
      return { ok: true as const, version: saved.version }
    } catch (error) {
      if (error instanceof PlanConflictError) return conflictAnswer()
      throw error
    }
  })

/** The caterer's printout: meals, dietary notes and who sits where. */
export const getCatererSheet = createServerFn({ method: 'GET' }).handler(
  async () => {
    const wedding = await openWedding()
    if (!wedding) return null
    return catererSheet(wedding, await loadSeating(wedding))
  },
)

export const dismissSeatingNotices = createServerFn({ method: 'POST' })
  .validator(
    (data: { baseVersion?: unknown; saveId?: unknown } | undefined) => ({
      ...guardFields(data as Record<string, unknown> | undefined),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await openWedding()
    if (!wedding) return { ok: false as const }
    const saved = await planSave(() =>
      saveCoupleSeating(wedding.slug, data, (fresh) =>
        fresh.notices.length === 0 ? null : { ...fresh, notices: [] },
      ),
    )
    if ('conflict' in saved) return conflictAnswer()
    return { ok: true as const, version: saved.value.version }
  })

// --- the day's timeline ----------------------------------------------------

export const getRsvpTimeline = createServerFn({ method: 'GET' }).handler(
  async () => {
    const wedding = await openWedding()
    if (!wedding) return null
    return {
      timeline: await readTimeline(wedding.slug),
      venue: wedding.venue,
      couple: coupleTitle(wedding),
      dateLabel: longWeddingDate(wedding.eventDate),
    }
  },
)

export const saveRsvpTimeline = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      moments?: unknown
      manualOrder?: unknown
      baseVersion?: unknown
      saveId?: unknown
    }) => ({
      timeline: parseTimeline({
        moments: data.moments,
        manualOrder: data.manualOrder,
      }),
      sent: Array.isArray(data.moments) ? data.moments.length : 0,
      ...guardFields(data as Record<string, unknown>),
    }),
  )
  .handler(async ({ data }) => {
    const wedding = await openWedding()
    if (!wedding) {
      return {
        ok: false as const,
        error: 'Open your RSVP from the sign-in link.',
      }
    }
    if (await readOnlyAfterWedding(wedding)) {
      return { ok: false as const, error: READ_ONLY_AFTER_WEDDING }
    }
    if (data.timeline.moments.length < Math.min(data.sent, 40)) {
      return {
        ok: false as const,
        error: 'Every moment needs a time and a title before saving.',
      }
    }
    let invalid: string | null = null
    const saved = await planSave(() =>
      saveCoupleTimeline(wedding.slug, data, (fresh) => {
        const checked = validateTimeline({
          ...data.timeline,
          version: fresh.version,
          lastSaveId: fresh.lastSaveId,
        })
        if (!checked.ok) {
          invalid = checked.error
          return null
        }
        return checked.timeline
      }),
    )
    if ('conflict' in saved) return conflictAnswer()
    if (invalid !== null) return { ok: false as const, error: invalid }
    return {
      ok: true as const,
      savedAt: saved.savedAt,
      timeline: saved.value,
      version: saved.value.version,
    }
  })
