/** Pure RSVP rules. Guest links are /rsvp/:slug. Free for paid Piper couples; everyone else is $79. */

import {
  DEFAULT_TEMPLATE,
  parsePhoto,
  parseTemplateId,
  parseTint,
} from './templates.ts'
import { DEFAULT_WORDING, parseWording } from './invite-words.ts'
import type { InviteWording } from './invite-words.ts'
import {
  DEFAULT_EMAIL_BORDER,
  DEFAULT_EMAIL_THEME,
  parseEmailBorder,
  parseEmailTheme,
} from './email-design.ts'
import type { EmailBorderId, EmailThemeId } from './email-design.ts'
import { startTime } from './invite.ts'
import type { RsvpPhoto, RsvpTemplateId } from './templates.ts'

export const PIPER_RSVP_CENTS = 0
export const STANDALONE_RSVP_CENTS = 7900
export const LOOKUP_LIMIT = 8
export const LOOKUP_WINDOW_MS = 10 * 60 * 1000

const RESERVED_SLUGS = new Set([
  'sign-in',
  'manage',
  'open',
  'start',
  'rsvp',
  'by',
  'tutorial',
])

/** The shape every site address takes: coupleSlug's alphabet. */
export const SLUG_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
/** A couple-chosen address is at least this long, and never longer
 * than the addresses coupleSlug mints (it slices to 48). */
export const SLUG_MIN_LENGTH = 3
export const SLUG_MAX_LENGTH = 48
/**
 * How many old addresses a record keeps. Renames never drop one —
 * a printed card must work for the life of the site — so the cap is
 * only a guard against a corrupt record, set far past any real
 * couple's lifetime of renames.
 */
export const PREVIOUS_SLUG_CAP = 50

export type RsvpStatus = 'pending' | 'attending' | 'declined'
export type AccessMode = 'code' | 'checkin' | 'public'
export type PriceKind = 'piper' | 'standalone'
export type SongStatus = 'queued' | 'must' | 'no'
export type QuestionType = 'yesno' | 'choice' | 'pills' | 'song' | 'text'
/**
 * What a dietary pill IS: a dietary preference, or an allergy. The
 * kind is a property of the couple's pill configuration — never a
 * guess from the pill's name (checkpoint-2 fix, Dec 17, 2026).
 */
export type PillKind = 'preference' | 'allergy'
export type QuestionAudience =
  'everyone' | 'attending' | 'adults' | 'out-of-town'

export type RsvpGuest = {
  id: string
  firstName: string
  lastName: string
  altNames: string[]
  isChild: boolean
  isPlusOne: boolean
  /** The couple allows this guest to bring one plus-one. */
  plusOneAllowed: boolean
  /** Guest id this plus-one belongs to. Empty for everyone else. */
  plusOneOf: string
  replies: Record<string, RsvpStatus>
  meal: string
  /** Dietary-preference pills the guest picked from the couple's set. */
  dietary: string[]
  /**
   * The guest's allergy text, from the reply form's Allergies field.
   * (Records written before the form split dietary into two fields
   * hold whatever the guest typed in the old combined note box; it
   * reads as allergy text now — see allergyParts.)
   */
  dietaryNote: string
  songTitle: string
  songArtist: string
}

/** The fixed answers to "How are you getting home?" — anything else is no answer. */
export const GETTING_HOME_OPTIONS = [
  'Driving',
  'Taxi or rideshare',
  'Shuttle',
  'Staying nearby',
  'Not sure yet',
] as const

export function parseGettingHome(value: unknown): string {
  return typeof value === 'string' &&
    (GETTING_HOME_OPTIONS as readonly string[]).includes(value)
    ? value
    : ''
}

/** One guest's hand-marked answers, kept so "Keep mine" can restore them. */
export type HandMarkSnapshot = {
  /** The party's lastRepliedAt while the hand-mark stood. */
  at: string
  guests: { id: string; replies: Record<string, RsvpStatus>; meal: string }[]
}

export type RsvpParty = {
  id: string
  name: string
  email: string
  note: string
  /** Optional free text from "Anything about seating?" — '' when unanswered. */
  seatingNote: string
  /** One of GETTING_HOME_OPTIONS, or '' when unanswered. */
  gettingHome: string
  token: string
  lastRepliedAt: string
  phoneReply: boolean
  /**
   * The couple's throwaway test party (Pass H, Dec 17, 2026): a party
   * they add to try the guest reply flow on themselves. It lives on
   * the record like any other — its link works and its reply saves —
   * but it NEVER counts: every tally, export, seating list and chase
   * list reads through countedParties and never sees it. Records
   * written before the flag existed read as false.
   */
  isTest: boolean
  /**
   * ISO time a guest's own online reply replaced a reply the couple had
   * marked by hand (phoneReply). '' when that never happened, or once the
   * couple marks the party by hand again.
   */
  replyOverwroteHandMarkAt: string
  /**
   * The hand-marked answers as they stood just before a guest's own reply
   * replaced them, so the couple can put theirs back with one tap
   * ("Keep mine"). Null when there is nothing to restore.
   */
  handMarkSnapshot: HandMarkSnapshot | null
  /** ISO time of a final reply that arrived after the RSVP deadline. */
  lateReplyAt: string
  /**
   * The reply revision: it moves every time the reply on file is
   * replaced — a guest's final send, a couple hand-mark that leaves
   * a reply on file, putting a hand-mark back. The guest form names
   * the revision it was loaded at when it sends; a send that names
   * an older one is refused with the reply now on file, never
   * silently written over it. Records written before the counter
   * existed read as 0.
   */
  replyRevision: number
  /** The guest's unsent draft answers, or null when there are none. */
  draftReply: HouseholdDraft | null
  plusOneAllowed: boolean
  eventIds: string[]
  guests: RsvpGuest[]
}

export type RsvpEvent = {
  id: string
  name: string
  dateLabel: string
  time: string
  location: string
  note: string
  enabled: boolean
  asksMeal: boolean
  hidden: boolean
}

export type ScheduleItem = {
  name: string
  time: string
  place: string
  note: string
}

export type RsvpQuestion = {
  id: string
  eventId: string
  label: string
  type: QuestionType
  audience: QuestionAudience
  required: boolean
  options: string[]
  /**
   * Pills questions only: the kind of each option, keyed by its
   * label. Written by the couple's dietary editor (a pill is added
   * under Dietary preference or under Allergies, so its kind is
   * chosen, never inferred) and filled in by parseQuestions for
   * records written before kinds existed, using the pinned default
   * mapping (see defaultPillKind). Read through pillKind.
   */
  optionKinds?: Record<string, PillKind>
}

export type RsvpWedding = {
  slug: string
  /**
   * Every address this site has had before the current one, oldest
   * first. A printed card carries the address of its day forever, so
   * an old address still resolves to this wedding and lands the
   * guest on the current one — and an alias can never be claimed by
   * another wedding. Written only by a rename (Pass G, Dec 17, 2026);
   * every other save carries the list through untouched.
   */
  previousSlugs: string[]
  partnerOne: string
  partnerTwo: string
  email: string
  /**
   * The other partner's email, added by the couple in Settings.
   * Sign-in requests match either address; everything else — the
   * welcome, reply notices — still goes to `email` (and replyEmail).
   * Empty until the couple adds one.
   */
  partnerEmail: string
  eventDate: string
  venue: string
  address: string
  deadline: string
  catererDeadline: string
  accessMode: AccessMode
  inviteCode: string
  showContact: boolean
  contactPhone: string
  autoRemind: boolean
  priceCents: number
  priceKind: PriceKind
  paid: boolean
  /** The couple's chosen RSVP theme. Guests see the same one. */
  theme: 'dark' | 'light'
  /** The invitation template the couple picked. Classic Ivory by default. */
  template: RsvpTemplateId
  /** The couple's photo, or null when the template runs without one. */
  photo: RsvpPhoto | null
  /** Which of the style's three colourways: 0, 1 or 2. */
  tint: number
  /**
   * The couple's email-card theme (Ivory, Sage, Blush, Slate,
   * Terracotta) — the colours of the RSVP emails only; the web
   * invitation keeps the template above. Added with the email-card
   * redesign (Dec 18, 2026); records written before it have no field
   * stored and read as the default, Ivory.
   */
  emailTheme: EmailThemeId
  /**
   * The couple's email-card border (one of the five borders, or
   * 'none'). A chosen border retires the theme's corner motif in the
   * emails. Same vintage as emailTheme; missing reads as 'none'.
   */
  emailBorder: EmailBorderId
  /** The words on the invitation card. */
  wording: InviteWording
  /** Show the couple's initials as a monogram on the card and the seal. */
  monogram: boolean
  /** Guests open the invitation from an envelope the first time. */
  envelope: boolean
  bookingSlug: string
  /**
   * The couple's guest photo album link (HitchPics), pasted in by the couple
   * or Martin once the album exists. Empty until then. Only meaningful for a
   * Piper booking — guest photos are a booking perk, never part of a
   * standalone RSVP (see guestPhotosIncluded).
   */
  photoAlbumUrl: string
  /**
   * The couple's gift registry link, pasted in RSVP Manage (Settings).
   * Guests find it on the RSVP page. Empty until they paste one. It
   * lives here, on the wedding's own record — the planning portal's
   * copy of the link is only a fallback for couples who set it there
   * before the move (Dec 16, 2026).
   */
  registryUrl: string
  /** Where a confirmed guest reply is emailed. The sign-in address stays on `email`. */
  replyEmail: string
  sample: boolean
  /**
   * A Guest-List Rescue job (Dec 30, 2026): the couple is not a DJ
   * booking; Martin is cleaning and chasing an existing list. Guest
   * mail for a rescue job rides its own SES configuration set, so a
   * spam complaint on a rescue list can never touch the main streams.
   */
  rescue: boolean
  notes: string[]
  schedule: ScheduleItem[]
  events: RsvpEvent[]
  parties: RsvpParty[]
  questions: RsvpQuestion[]
  songStatus: Record<string, SongStatus>
  signInToken: string
  signInExpires: string
  /** Date the last automatic reminder run covered this wedding. */
  remindedOn: string
  /** Party ids that already had the automatic 7-day reminder. */
  remindedIds: string[]
  /** ISO time of the last manual "email parties still waiting" send. */
  remindedManualAt: string
  /** Date the deadline summary went to the couple. */
  deadlineSummaryOn: string
  /**
   * Date the guest list was deleted under the 90-day rule (Dec 18–19,
   * 2026), or '' while the list is still held. The parties, the seating
   * chart and the send log go with it; only nameless totals survive,
   * in their own table. Written only by the deletion job.
   */
  guestListDeletedOn: string
  /**
   * Date the day-80 deletion reminder was sent to the couple (Dec 30,
   * 2026), or '' while it has not gone out. Stamped by the deletion
   * job before the send, so the reminder can never go twice.
   */
  guestListReminderOn: string
  /** ISO time "Email all invitations" last sent at least one invitation. */
  invitedAllAt: string
  /** ISO time the caterer CSV was last downloaded. '' when never. */
  lastCatererExportAt: string
  /**
   * ISO time the couple tapped "Lock final count" after the deadline.
   * '' while the count is still open. Moving the deadline clears it.
   */
  countsLockedAt: string
  /**
   * The overwrite guard's counter, the planning portal's planVersion
   * in RSVP dress. Every guarded write bumps it, and a couple save
   * must name the version it was edited from or be refused. Records
   * written before the guard existed carry 0; a newly made site
   * starts at 1 (blankWedding). The store owns this field — builders
   * of the next record never set it themselves.
   */
  version: number
  /**
   * The save id of the couple save that wrote the current version,
   * '' for every other write. A couple save whose response never
   * arrived is retried by the couple's browser under the same id;
   * when the stored id is the retry's own, the store adopts the
   * retry instead of refusing it as a conflict. Any other writer
   * clears it, so another session's stale save can never adopt.
   */
  lastSaveId: string
}

export type PaidCouple = {
  email: string
  sample: boolean
  status: string
  receivedCents: number
}

export type CoupleBooking = {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  email: string
  sample: boolean
  /** The booking's slug; '' on rows read before it was carried. */
  slug: string
}

/** Address that hears about a confirmed reply. Never the sign-in address. */
export function coupleReplyAddress(
  wedding: Pick<
    RsvpWedding,
    'partnerOne' | 'partnerTwo' | 'eventDate' | 'replyEmail'
  >,
  bookings: CoupleBooking[],
): string {
  const written = wedding.replyEmail.trim()
  if (written.includes('@')) return written.slice(0, 120)
  const one = foldName(wedding.partnerOne)
  const two = foldName(wedding.partnerTwo)
  if (!one || !two) return ''
  for (const booking of bookings) {
    if (booking.sample) continue
    if (booking.eventDate !== wedding.eventDate) continue
    if (!booking.email.includes('@')) continue
    const left = foldName(booking.partnerOne)
    const right = foldName(booking.partnerTwo)
    const same = left === one && right === two
    const swapped = left === two && right === one
    if (same || swapped) return booking.email.trim().slice(0, 120)
  }
  return ''
}

export type BookingForWedding = {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  sample: boolean
  /** The booking's own slug, when the caller has it: the explicit link. */
  slug?: string
}

/** A CRM booking row carrying its stored plan, for wedding matching. */
export type PlanBooking = BookingForWedding & {
  slug: string
  /** The bookings.planning JSON text, '' while the couple has no plan. */
  planning: string
}

/**
 * The CRM booking that belongs to an RSVP wedding, when there is one.
 *
 * The reverse of weddingForBooking, under the same rule the codebase
 * already trusts (coupleReplyAddress above): no explicit link exists,
 * so the match is the same wedding date and the same two partner
 * names, folded, in either order. Sample bookings never match — this
 * feeds a public guest page, so a test booking must stay invisible
 * there, exactly as it stays silent for reply email. When more than
 * one booking matches, the lowest slug wins, so the pick never
 * depends on read order.
 */
export function bookingForWedding(
  wedding: Pick<RsvpWedding, 'partnerOne' | 'partnerTwo' | 'eventDate'>,
  bookings: PlanBooking[],
): PlanBooking | null {
  const one = foldName(wedding.partnerOne)
  const two = foldName(wedding.partnerTwo)
  if (!one || !two) return null
  const matches = bookings.filter((booking) => {
    if (booking.sample) return false
    if (booking.eventDate !== wedding.eventDate) return false
    const left = foldName(booking.partnerOne)
    const right = foldName(booking.partnerTwo)
    return (left === one && right === two) || (left === two && right === one)
  })
  matches.sort((a, b) => a.slug.localeCompare(b.slug))
  return matches.at(0) ?? null
}

/**
 * The couple's pasted registry link as a link the guest page may use,
 * or '' when it is unset or not a web address at all — the page then
 * shows no registry link. Same rule as photoAlbumHref: http/https
 * only, no whitespace, checked again at render time no matter what
 * was stored.
 */
export function registryHref(value: string): string {
  const url = value.trim()
  return /^https?:\/\/\S+$/i.test(url) ? url : ''
}

/**
 * The RSVP wedding that belongs to a CRM booking, when there is one.
 *
 * The explicit link comes first: since Dec 18, 2026 the Desk's
 * make-by-hand path writes the booking's slug into the wedding's
 * bookingSlug, and a wedding carrying this booking's slug is the
 * match whatever its names or date say. The fallback is the same
 * match the codebase already trusts to route a couple's reply emails
 * (coupleReplyAddress above): the same wedding date and the same two
 * partner names, folded, in either order. Only live weddings count —
 * not samples, and not a checkout that was started but never paid
 * (that couple has no working RSVP to open). When more than one
 * wedding matches by name and date, the booking's own free RSVP
 * (priceKind 'piper') wins, then the lowest slug, so the pick never
 * depends on read order.
 *
 * The BOOKING's sample flag deliberately does not gate this match,
 * unlike coupleReplyAddress: that function sends real email, so a
 * test booking must stay silent, but this one only shapes a
 * read-only line on the booking's own portal home — a page only
 * Martin ever opens for a sample booking. Gating it there made the
 * line untestable with the Desk's own test bookings and silently
 * absent in exactly the setup used to verify it (Dec 15, 2026).
 * The safety lives on the wedding side: a sample wedding or an
 * unpaid checkout can never be picked, whichever booking asks.
 */
export function weddingForBooking(
  booking: BookingForWedding,
  weddings: RsvpWedding[],
): RsvpWedding | null {
  // The explicit link wins: a wedding whose bookingSlug names this
  // booking is that booking's RSVP, whatever its names or date say.
  // The same wedding-side safety applies — a sample wedding or an
  // unpaid checkout is never picked, even by its own link.
  if (booking.slug) {
    const linked = weddings
      .filter(
        (wedding) =>
          wedding.bookingSlug === booking.slug &&
          !wedding.sample &&
          wedding.paid,
      )
      .sort((a, b) => a.slug.localeCompare(b.slug))
    if (linked.length > 0) return linked[0]
  }
  const one = foldName(booking.partnerOne)
  const two = foldName(booking.partnerTwo)
  if (!one || !two) return null
  const matches = weddings.filter((wedding) => {
    if (wedding.sample || !wedding.paid) return false
    if (wedding.eventDate !== booking.eventDate) return false
    const left = foldName(wedding.partnerOne)
    const right = foldName(wedding.partnerTwo)
    return (left === one && right === two) || (left === two && right === one)
  })
  matches.sort(
    (a, b) =>
      Number(b.priceKind === 'piper') - Number(a.priceKind === 'piper') ||
      a.slug.localeCompare(b.slug),
  )
  return matches.at(0) ?? null
}

/**
 * The bookings a wedding belongs to, by the fallback match: the same
 * wedding date and the same two partner names, folded, in either
 * order. The make-by-hand path and the one-time backfill write a
 * wedding's bookingSlug only when this returns exactly one booking —
 * zero or two-plus matches are both left unwritten, so a link is
 * never guessed.
 */
export function bookingMatchesForWedding(
  wedding: Pick<RsvpWedding, 'partnerOne' | 'partnerTwo' | 'eventDate'>,
  bookings: readonly {
    slug: string
    partnerOne: string
    partnerTwo: string
    eventDate: string
  }[],
): string[] {
  const one = foldName(wedding.partnerOne)
  const two = foldName(wedding.partnerTwo)
  if (!one || !two) return []
  return bookings
    .filter((booking) => {
      if (booking.eventDate !== wedding.eventDate) return false
      const left = foldName(booking.partnerOne)
      const right = foldName(booking.partnerTwo)
      return (left === one && right === two) || (left === two && right === one)
    })
    .map((booking) => booking.slug)
}

/**
 * The planning portal a couple's RSVP points back to — the slug their
 * Manage home's "Your wedding plan" link opens. The explicit link
 * wins, but only while it names a booking still on the book;
 * otherwise the same exact-one name-and-date match the Desk writes
 * links by. Zero matches, or two or more, answer empty: a link is
 * never guessed, and a couple with no booking sees nothing extra.
 */
export function portalSlugForWedding(
  wedding: Pick<
    RsvpWedding,
    'partnerOne' | 'partnerTwo' | 'eventDate' | 'bookingSlug'
  >,
  bookings: readonly {
    slug: string
    partnerOne: string
    partnerTwo: string
    eventDate: string
  }[],
): string {
  if (
    wedding.bookingSlug &&
    bookings.some((booking) => booking.slug === wedding.bookingSlug)
  ) {
    return wedding.bookingSlug
  }
  const matches = bookingMatchesForWedding(wedding, bookings)
  return matches.length === 1 ? (matches[0] ?? '') : ''
}

export type PriceQuote = {
  cents: number
  kind: PriceKind
}

export function quoteRsvp(email: string, bookings: PaidCouple[]): PriceQuote {
  const needle = email.trim().toLowerCase()
  const matched =
    needle.includes('@') &&
    bookings.some(
      (booking) =>
        !booking.sample &&
        booking.email.trim().toLowerCase() === needle &&
        (booking.status === 'booked' || booking.status === 'hold') &&
        booking.receivedCents > 0,
    )
  if (matched) return { cents: PIPER_RSVP_CENTS, kind: 'piper' }
  return { cents: STANDALONE_RSVP_CENTS, kind: 'standalone' }
}

export function priceLabel(cents: number): string {
  if (cents === 0) return 'Free'
  if (cents % 100 === 0) return `$${cents / 100}`
  return `$${(cents / 100).toFixed(2)}`
}

export function rsvpPath(slug: string): string {
  return `/rsvp/${slug}`
}

export function coupleTitle(wedding: {
  partnerOne: string
  partnerTwo: string
}): string {
  const one = wedding.partnerOne.trim()
  const two = wedding.partnerTwo.trim()
  if (one && two) return `${one} & ${two}`
  return one || two || 'Your wedding'
}

export function foldName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export function coupleSlug(partnerOne: string, partnerTwo: string): string {
  const base = foldName(`${partnerOne} and ${partnerTwo}`)
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  if (!base || RESERVED_SLUGS.has(base)) return 'wedding'
  return base
}

/**
 * Why a couple-chosen site address cannot be used, or null when it
 * can. The wording is the couple's — plain, and it never names whose
 * address a taken one is. `wanted` is judged exactly as typed (after
 * the caller's trim): capitals and spaces are refused, not folded,
 * because the minted grammar is lowercase-only and the couple should
 * see the address they will actually get.
 */
export function renameSlugProblem(
  wanted: string,
  current: string,
  takenSlugs: ReadonlySet<string>,
  takenAliases: ReadonlySet<string>,
): string | null {
  if (
    wanted.length < SLUG_MIN_LENGTH ||
    wanted.length > SLUG_MAX_LENGTH ||
    !SLUG_SHAPE.test(wanted)
  ) {
    return 'Use 3 to 48 lowercase letters, numbers or hyphens — no spaces, and no hyphen at the start or end.'
  }
  if (wanted === current) return "That's already your address."
  if (RESERVED_SLUGS.has(wanted)) {
    return 'That address belongs to the RSVP pages themselves — pick another.'
  }
  if (takenSlugs.has(wanted) || takenAliases.has(wanted)) {
    return 'That address is already taken — pick another.'
  }
  return null
}

export function codesMatch(given: string, expected: string): boolean {
  const left = foldName(given).replace(/ /g, '')
  const right = foldName(expected).replace(/ /g, '')
  if (!left || left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return diff === 0
}

export function noteLookup(
  stamps: number[],
  now: number,
): { ok: boolean; stamps: number[] } {
  const recent = stamps.filter((stamp) => now - stamp < LOOKUP_WINDOW_MS)
  if (recent.length >= LOOKUP_LIMIT) return { ok: false, stamps: recent }
  return { ok: true, stamps: [...recent, now] }
}

export type LookupResult =
  { ok: true; party: RsvpParty } | { ok: false; reason: 'short' | 'none' }

export function findParty(
  wedding: RsvpWedding,
  first: string,
  last: string,
): LookupResult {
  const foldedFirst = foldName(first)
  const foldedLast = foldName(last)
  if (foldedFirst.length < 2 || foldedLast.length < 2) {
    return { ok: false, reason: 'short' }
  }
  const hits = wedding.parties.filter((party) =>
    party.guests.some((guest) => guestMatches(guest, foldedFirst, foldedLast)),
  )
  if (hits.length !== 1) return { ok: false, reason: 'none' }
  return { ok: true, party: hits[0] }
}

/**
 * A name for matching: the letters exactly, ignoring capitals, accents,
 * punctuation and the spaces punctuation leaves behind. "O'Brien" and
 * "OBrien" match, as do "Smith-Jones" and "Smith Jones". A wrong or missing
 * letter never matches.
 */
export function nameKey(value: string): string {
  return foldName(value).replace(/ /g, '')
}

function guestMatches(guest: RsvpGuest, first: string, last: string): boolean {
  const typedFirst = nameKey(first)
  const typedLast = nameKey(last)
  const full = typedFirst + typedLast
  if (guest.altNames.some((alt) => nameKey(alt) === full)) return true
  const firstNames = [nameKey(guest.firstName), ...guest.altNames.map(nameKey)]
  const lastNames = [nameKey(guest.lastName), ...guest.altNames.map(nameKey)]
  return firstNames.includes(typedFirst) && lastNames.includes(typedLast)
}

export function partyByToken(
  wedding: RsvpWedding,
  token: string,
): RsvpParty | null {
  const clean = token.trim()
  if (!clean) return null
  return wedding.parties.find((party) => party.token === clean) ?? null
}

/**
 * The parties that count — every party except the couple's throwaway
 * test party. This is the one door every count, tally, export,
 * seating list and chase list walks through (Pass H, Dec 17, 2026):
 * a test reply must never reach the caterer, the seating chart, a
 * reminder round or the couple's numbers. Lookups and saves (the
 * guest flow itself, the party editor) read wedding.parties as they
 * stand — the test party's link has to work like any other.
 */
export function countedParties(
  wedding: Pick<RsvpWedding, 'parties'>,
): RsvpParty[] {
  return wedding.parties.filter((party) => !party.isTest)
}

/** The couple's test party, when they have added one. */
export function testPartyOf(wedding: RsvpWedding): RsvpParty | null {
  return wedding.parties.find((party) => party.isTest) ?? null
}

/**
 * Adds the couple's throwaway test party (Pass H, Dec 17, 2026). The
 * guests are the couple themselves, under the names on the wedding,
 * invited to every event that's on, with a plus-one allowed — the
 * fullest guest experience to try. No email: nothing about a test
 * party is ever sent anywhere. Adding a second one is a no-op that
 * hands back the party already there.
 */
export function addTestParty(
  wedding: RsvpWedding,
  fresh: () => string,
): { wedding: RsvpWedding; party: RsvpParty } {
  const existing = testPartyOf(wedding)
  if (existing) return { wedding, party: existing }
  const next = structuredClone(wedding)
  const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? ''
  const names = [
    { first: firstNameOf(wedding.partnerOne), last: '' },
    { first: firstNameOf(wedding.partnerTwo), last: '' },
  ].filter((person) => person.first)
  const people = names.length > 0 ? names : [{ first: 'Test', last: 'Guest' }]
  const party: RsvpParty = {
    id: fresh(),
    name: 'Test party',
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: fresh(),
    lastRepliedAt: '',
    phoneReply: false,
    isTest: true,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    lateReplyAt: '',
    replyRevision: 0,
    draftReply: null,
    plusOneAllowed: true,
    eventIds: next.events
      .filter((event) => event.enabled)
      .map((event) => event.id),
    guests: people.map((person) =>
      emptyGuest(fresh(), person.first, person.last, false),
    ),
  }
  next.parties.push(party)
  return { wedding: next, party }
}

export function partyLine(party: RsvpParty): string {
  const named = party.guests.filter((guest) => !guest.isPlusOne)
  const plus = party.guests.filter((guest) => guest.isPlusOne).length
  const names = named
    .map((guest) => `${guest.firstName} ${guest.lastName}`.trim())
    .filter((name) => name.length > 0)
  const extra =
    plus === 0 ? '' : plus === 1 ? ' + 1 guest' : ` + ${plus} guests`
  return `${names.join(', ')}${extra}`
}

export function replyFor(guest: RsvpGuest, eventId: string): RsvpStatus {
  if (!Object.hasOwn(guest.replies, eventId)) return 'pending'
  const value = guest.replies[eventId]
  if (value === 'attending' || value === 'declined') return value
  return 'pending'
}

/**
 * How many guest replies an event holds — what removing the event would
 * take with it. Only parties invited to the event count, and only
 * guests who actually answered it (attending or declined, not pending).
 * The couple's test party never counts, like everywhere else (Pass H).
 */
export function eventReplyCount(
  parties: Array<RsvpParty>,
  eventId: string,
): number {
  let count = 0
  for (const party of parties) {
    if (party.isTest) continue
    if (!party.eventIds.includes(eventId)) continue
    for (const guest of party.guests) {
      if (replyFor(guest, eventId) !== 'pending') count += 1
    }
  }
  return count
}

export function invitedEvents(
  wedding: RsvpWedding,
  party: RsvpParty,
): RsvpEvent[] {
  return wedding.events.filter(
    (event) => event.enabled && party.eventIds.includes(event.id),
  )
}

/** Options with repeats dropped (first spelling wins), so a doubled entry in
 * the couple's question settings never shows as two identical choices. */
function uniqueOptions(options: string[]): string[] {
  const seen = new Set<string>()
  return options.filter((option) => {
    const key = option.trim().toLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function mealOptions(wedding: RsvpWedding): string[] {
  const question = wedding.questions.find((item) => item.type === 'choice')
  return question ? uniqueOptions(question.options) : []
}

/** The one name every kids'-meal surface uses, however the couple spelled their option. */
export const KIDS_MEAL_LABEL = "Kids' meal"

/**
 * A meal option that IS the kids' meal ("Kids", "Kids' meal", …). The
 * couple names their own options, so the name is the only signal — and
 * a guest who picks it gets the same plate as a child, whose kids' meal
 * is automatic. Every caterer surface counts the two together, as one
 * kids' count, so the caterer never sees two kids categories.
 */
export function isKidsMeal(meal: string): boolean {
  const name = meal
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
  return name === 'kids' || name === 'kids meal' || name === "kids' meal"
}

/**
 * The meal choices an adult may pick from: the couple's list with the
 * kids' meal taken off. The kids' meal is for children only — a child
 * gets it automatically and never sees a picker — so no adult picker
 * (a named guest's, or a plus-one's) offers it. Stored answers are
 * untouched: an adult who already picked it keeps the pick, and the
 * caterer surfaces still count it once, under the one kids' name.
 */
export function adultMealOptions(meals: string[]): string[] {
  return meals.filter((meal) => !isKidsMeal(meal))
}

/** What the caterer reads for this guest's plate: the kids' meal under its one name. */
export function catererMealLabel(
  guest: Pick<RsvpGuest, 'meal' | 'isChild'>,
): string {
  if (isKidsMeal(guest.meal)) return KIDS_MEAL_LABEL
  if (!guest.meal.trim() && guest.isChild) return KIDS_MEAL_LABEL
  return guest.meal
}

export function dietaryOptions(wedding: RsvpWedding): string[] {
  const question = wedding.questions.find((item) => item.type === 'pills')
  return question ? uniqueOptions(question.options) : []
}

/**
 * Notes that say there is nothing to say. A guest who types "none"
 * in the dietary box has answered — they have no dietary need — so
 * the note must not flag them, tally them, or print on the caterer
 * sheet as "⚠ none". The match is exact (after trimming, folding
 * case, and dropping trailing punctuation): "no nuts" is a real
 * answer and counts, "none of the above, but…" counts too. Read-time
 * only — the stored note is never rewritten.
 */
const DIETARY_NOTE_NON_ANSWERS = new Set([
  'none',
  'n/a',
  'na',
  'no',
  'no allergies',
  'no dietary requirements',
  'nil',
  '-',
])

export function dietaryNoteCounts(note: string): boolean {
  const text = note
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, '')
    .trim()
  if (!text) return false
  return !DIETARY_NOTE_NON_ANSWERS.has(text)
}

/** The note as it prints: the guest's own words, or '' when the note is a non-answer. */
export function countingDietaryNote(note: string): string {
  return dietaryNoteCounts(note) ? note.trim() : ''
}

/**
 * The two-field split (Martin's ruling, Dec 17, 2026): the reply form
 * asks dietary preference and allergies as separate fields, and every
 * allergy is treated as serious — there is no severity flag. The
 * stored record still holds the combined model (a pill list plus a
 * free-text note), so the split is drawn at read time:
 *
 * - a pill is an ALLERGY when the couple's pill configuration says
 *   so. Its kind is stored on the pills question (optionKinds),
 *   chosen when the pill is added — under Dietary preference or
 *   under Allergies in the couple's dietary editor. The pill's NAME
 *   is never the classifier: "Celiac" does not contain "allerg",
 *   and the name test that shipped with the split filed such pills
 *   as mere preferences (checkpoint-2 fix, Dec 17, 2026);
 * - every other configured pill is a dietary preference;
 * - the free-text note is the allergy field's text: it was collected
 *   inside the dietary section as "anything else the caterer should
 *   know", and new replies write it from the Allergies field itself.
 *
 * Two fallbacks keep older data honest, and both are pinned by
 * tests. A stored configuration written before kinds existed is
 * classified by the default mapping (defaultPillKind): the shipped
 * defaults as classified below, plus allergy-named labels as
 * allergies — which is exactly how those records rendered before
 * kinds existed, so no existing answer ever renders weaker than it
 * did. And a guest answer naming a pill that is no longer in the
 * couple's set resolves by that same default mapping.
 *
 * Nothing is rewritten in storage by the split itself and nothing is
 * dropped: a guest's answer renders in full, with the allergy parts
 * marked serious.
 */

/**
 * The shipped default dietary pill vocabulary — the full set every
 * new wedding starts with — each pill classified on what it names:
 * "Nut allergy" names an allergy and is one. The other three name
 * dietary preferences as they are commonly offered; a guest whose
 * gluten or dairy trouble is medical has the Allergies field, which
 * is always treated as serious.
 */
export const DEFAULT_DIETARY_PILLS: readonly {
  label: string
  kind: PillKind
}[] = [
  { label: 'Gluten-free', kind: 'preference' },
  { label: 'Vegetarian', kind: 'preference' },
  { label: 'Nut allergy', kind: 'allergy' },
  { label: 'Dairy-free', kind: 'preference' },
]

/** The old name test, kept as the fallback rule for unconfigured labels. */
export function isAllergyPill(label: string): boolean {
  return /allerg/i.test(label.trim())
}

/**
 * The pinned default mapping for a pill with no configured kind:
 * the classified shipped defaults first, then the allergy-name
 * rule, then preference. This is the classification every record
 * written before kinds existed rendered with, so applying it to
 * those records changes nothing on any surface.
 */
export function defaultPillKind(label: string): PillKind {
  const name = label.trim()
  const shipped = DEFAULT_DIETARY_PILLS.find((pill) => pill.label === name)
  if (shipped) return shipped.kind
  return isAllergyPill(name) ? 'allergy' : 'preference'
}

/**
 * A pill's kind: the couple's configured kind when the pill is in
 * their set, the default mapping otherwise (a pill removed from the
 * set after a guest picked it, or a record built before kinds).
 */
export function pillKind(
  wedding: Pick<RsvpWedding, 'questions'> | undefined,
  label: string,
): PillKind {
  const name = label.trim()
  if (!name) return 'preference'
  const question = wedding?.questions.find((item) => item.type === 'pills')
  if (question && question.options.some((option) => option.trim() === name)) {
    const stored = question.optionKinds?.[name]
    if (stored === 'allergy' || stored === 'preference') return stored
  }
  return defaultPillKind(name)
}

/** The guest's dietary-preference pills — render as they always have. */
export function preferencePills(
  guest: Pick<RsvpGuest, 'dietary'>,
  wedding?: Pick<RsvpWedding, 'questions'>,
): string[] {
  return guest.dietary.filter(
    (pill) => pillKind(wedding, pill) === 'preference',
  )
}

/**
 * The guest's allergy answer: their allergy pills plus their
 * allergy text when it says something. Every surface that renders
 * dietary information marks these parts serious and lists them
 * first — an allergy is never one more preference.
 */
export function allergyParts(
  guest: Pick<RsvpGuest, 'dietary' | 'dietaryNote'>,
  wedding?: Pick<RsvpWedding, 'questions'>,
): string[] {
  return [
    ...guest.dietary.filter((pill) => pillKind(wedding, pill) === 'allergy'),
    countingDietaryNote(guest.dietaryNote),
  ].filter(Boolean)
}

/**
 * A guest's dietary answer as one line for the surfaces that carry a
 * single dietary string (the emails, the bots' guest records):
 * preferences first, then the allergies under their own label —
 * "Gluten-free; ALLERGIES: Nut allergy; no nuts" — so the two fields
 * stay distinguishable even in one line. A guest with preferences
 * only renders exactly as they always did.
 */
export function dietaryLine(
  guest: Pick<RsvpGuest, 'dietary' | 'dietaryNote'>,
  wedding?: Pick<RsvpWedding, 'questions'>,
  joiner = '; ',
): string {
  const segments: string[] = []
  const prefs = preferencePills(guest, wedding)
  if (prefs.length > 0) segments.push(prefs.join(joiner))
  const allergies = allergyParts(guest, wedding)
  if (allergies.length > 0) {
    segments.push(`ALLERGIES: ${allergies.join(joiner)}`)
  }
  return segments.join(joiner)
}

/** The couple's pill set, split by configured kind — the two fields every dietary surface draws from. */
export function dietaryOptionsByKind(wedding: RsvpWedding): {
  preferences: string[]
  allergies: string[]
} {
  const preferences: string[] = []
  const allergies: string[] = []
  for (const option of dietaryOptions(wedding)) {
    if (pillKind(wedding, option) === 'allergy') allergies.push(option)
    else preferences.push(option)
  }
  return { preferences, allergies }
}

export function asksSong(wedding: RsvpWedding): boolean {
  return wedding.questions.some((item) => item.type === 'song')
}

/**
 * Where the wedding sits against its own dates: 'open' while replies can
 * still come in, 'final' once the RSVP deadline has passed (the counts are
 * the caterer's counts now), and 'after' once the wedding day itself is
 * behind us. A missing or unreadable deadline keeps the wedding 'open'.
 */
export type RsvpPhase = 'open' | 'final' | 'after'

export function rsvpPhase(
  wedding: Pick<RsvpWedding, 'deadline' | 'eventDate'>,
  today: string,
): RsvpPhase {
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(wedding.eventDate) &&
    today > wedding.eventDate
  ) {
    return 'after'
  }
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(wedding.deadline) &&
    today > wedding.deadline
  ) {
    return 'final'
  }
  return 'open'
}

/**
 * How the Auto-reminder switch renders in Events & questions. Once
 * the reply deadline has passed, no reminder can go out — the server
 * already refuses to send — so a ticked, tappable switch would be a
 * lie about a setting that can no longer act. Past the deadline the
 * switch shows unticked and disabled; moving the deadline back into
 * the future (the form's own edits are what is passed in) revives it
 * exactly as it was. The stored setting itself is untouched: this is
 * display honesty only.
 */
export function autoRemindToggle(
  wedding: Pick<RsvpWedding, 'deadline' | 'eventDate' | 'autoRemind'>,
  today: string,
): { checked: boolean; disabled: boolean } {
  if (rsvpPhase(wedding, today) !== 'open') {
    return { checked: false, disabled: true }
  }
  return { checked: wedding.autoRemind, disabled: false }
}

/**
 * Whether this wedding's guests get the photo album. Guest photos
 * (HitchPics) are a perk of a Piper booking and are never sold on their
 * own, so the RSVP's own record of "part of a booking" — priceKind
 * 'piper' — is the flag. The CRM booking carries no guest-photos field
 * of its own, and bookingSlug is often empty even for booked couples,
 * so neither of those can answer this. A standalone RSVP never includes
 * the album.
 */
export function guestPhotosIncluded(
  wedding: Pick<RsvpWedding, 'priceKind'>,
): boolean {
  return wedding.priceKind === 'piper'
}

/**
 * The stored album link as a link the guest page may use, or '' when it
 * is unset or not a web address at all — the page then falls back to
 * pointing guests at the couple's printed QR code instead.
 */
export function photoAlbumHref(
  wedding: Pick<RsvpWedding, 'photoAlbumUrl'>,
): string {
  const url = wedding.photoAlbumUrl.trim()
  return /^https?:\/\/\S+$/i.test(url) ? url : ''
}

/** True once the RSVP deadline has passed. */
export function isPastDeadline(
  wedding: Pick<RsvpWedding, 'deadline' | 'eventDate'>,
  today: string,
): boolean {
  return rsvpPhase(wedding, today) !== 'open'
}

/**
 * Whether the counts may be called final: the wedding is over, or the
 * deadline has passed and either nobody is still waiting or the couple
 * locked the count themselves. While parties are still waiting after the
 * deadline the counts are only ever "so far" — never "final".
 */
export function countsAreFinal(
  wedding: Pick<RsvpWedding, 'deadline' | 'eventDate' | 'countsLockedAt'>,
  stats: Pick<OverviewStats, 'waitingParties'>,
  today: string,
): boolean {
  const phase = rsvpPhase(wedding, today)
  if (phase === 'after') return true
  if (phase !== 'final') return false
  return stats.waitingParties === 0 || wedding.countsLockedAt !== ''
}

export function shiftDate(iso: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [year, month, day] = iso.split('-').map((part) => Number(part))
  if (!year || !month || !day) return ''
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function daysUntil(iso: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) {
    return null
  }
  const start = Date.parse(`${today}T00:00:00Z`)
  const end = Date.parse(`${iso}T00:00:00Z`)
  if (Number.isNaN(start) || Number.isNaN(end)) return null
  return Math.round((end - start) / 86_400_000)
}

export function longWeddingDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [year, month, day] = iso.split('-').map((part) => Number(part))
  if (!year || !month || !day) return ''
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function shortMonthDay(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [year, month, day] = iso.split('-').map((part) => Number(part))
  if (!year || !month || !day) return ''
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * The Replies page's deadline line, built from the one stored
 * deadline — the same field the guest page's label and countdown,
 * the home phases, the final-count lock and both reminder paths
 * read, so the date and the day count can never point at different
 * days. Replies are never refused for being late, so the line says
 * "due", never "close": before the date it carries the countdown,
 * after it the standing promise that late replies still come in.
 * '' when the deadline is unreadable (the page then shows no line).
 */
export function repliesDueLine(
  wedding: Pick<RsvpWedding, 'deadline' | 'eventDate'>,
  today: string,
): string {
  const label = shortMonthDay(wedding.deadline)
  if (!label) return ''
  const phase = rsvpPhase(wedding, today)
  if (phase === 'after') {
    return `Deadline was ${label} — the wedding has happened.`
  }
  if (phase === 'final') {
    return `Deadline was ${label} — late replies still come in.`
  }
  const days = daysUntil(wedding.deadline, today)
  if (days === null) return `Replies due ${label} · Late replies still come in.`
  const left =
    days === 0 ? 'today' : days === 1 ? '1 day left' : `${days} days left`
  return `Replies due ${label} · ${left} · Late replies still come in.`
}

export function greeting(name: string, hour: number): string {
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  const who = name.trim() || 'there'
  return `Good ${part}, ${who}`
}

export function splitSong(line: string): { title: string; artist: string } {
  const parts = line.trim().split(/\s+[–—-]\s+/)
  const title = (parts[0] ?? '').trim().slice(0, 120)
  const artist = parts.slice(1).join(' - ').trim().slice(0, 120)
  return { title, artist }
}

export function songKey(title: string, artist: string): string {
  return `${foldName(title)}|${foldName(artist)}`
}

function splitPerson(full: string): { first: string; last: string } {
  const parts = full
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
  return {
    first: (parts[0] ?? '').slice(0, 40),
    last: parts.slice(1).join(' ').slice(0, 40),
  }
}

export function emptyGuest(
  id: string,
  firstName: string,
  lastName: string,
  isPlusOne: boolean,
): RsvpGuest {
  return {
    id,
    firstName,
    lastName,
    altNames: [],
    isChild: false,
    isPlusOne,
    plusOneAllowed: false,
    plusOneOf: '',
    replies: {},
    meal: '',
    dietary: [],
    dietaryNote: '',
    songTitle: '',
    songArtist: '',
  }
}

export type HouseholdGuestPatch = {
  id: string
  replies: Record<string, RsvpStatus>
  meal: string
  dietary: string[]
  dietaryNote: string
  song: string
  plusOneName: string
}

export type PlusOneDraft = {
  id: string
  hostId: string
  name: string
  meal: string
  /**
   * The plus-one's dietary answers — the same one list every guest
   * carries (preference and allergy pills together; the fields stay
   * separate at render). Left undefined by older clients: no answers
   * are kept for them.
   */
  dietary?: string[]
  dietaryNote: string
}

export type HouseholdPatch = {
  email: string
  note: string
  /** Left undefined by older clients: the saved answers are kept. */
  seatingNote?: string
  gettingHome?: string
  final: boolean
  /**
   * True when this patch is a draft autosave, not a reply at all:
   * the answers are kept on the party as a draft and nothing else
   * moves — no status, no counts, no stamps, no revision.
   */
  draft?: boolean
  /**
   * The reply revision the form was loaded at, named on a final
   * send. Left undefined by older clients: their sends land
   * unchecked, the way they always did.
   */
  baseRevision?: number
  today: string
  now: string
  guests: HouseholdGuestPatch[]
  removePlusOneIds: string[]
  addPlusOne: { id: string; name: string } | null
  plusOnes?: PlusOneDraft[] | null
}

/**
 * A guest's half-finished reply, kept on the party while they fill
 * the form in. NOT a reply: it changes no status, no counts, no
 * seating, and stamps nothing — it only pre-fills the form when the
 * guest comes back. A final send clears it, and so does a couple
 * hand-mark (the reply is on file then, so the draft is moot).
 */
export type HouseholdDraft = {
  email: string
  note: string
  seatingNote: string
  gettingHome: string
  guests: HouseholdGuestPatch[]
  plusOnes: PlusOneDraft[]
}

function hostMayBring(party: RsvpParty, hostId: string): boolean {
  const host = party.guests.find(
    (guest) => guest.id === hostId && !guest.isPlusOne,
  )
  if (!host) return false
  if (host.plusOneAllowed) return true
  if (!party.plusOneAllowed) return false
  if (party.guests.some((guest) => !guest.isPlusOne && guest.plusOneAllowed)) {
    return false
  }
  const first = party.guests.find((guest) => !guest.isPlusOne)
  return first?.id === hostId
}

function syncPlusOnes(
  wedding: RsvpWedding,
  party: RsvpParty,
  extras: PlusOneDraft[],
  final: boolean,
): { ok: true } | { ok: false; error: string } {
  const meals = new Set(mealOptions(wedding))
  const diets = new Set(dietaryOptions(wedding))
  const wanted = extras.filter((extra) => hostMayBring(party, extra.hostId))
  const hosts = new Set(wanted.map((extra) => extra.hostId))
  const previous = party.guests.filter((guest) => guest.isPlusOne)
  party.guests = party.guests.filter((guest) => !guest.isPlusOne)
  for (const extra of wanted) {
    const host = party.guests.find(
      (guest) => guest.id === extra.hostId && !guest.isPlusOne,
    )
    if (!host) continue
    const name = splitPerson(extra.name)
    if (!name.first) {
      if (final) return { ok: false, error: "Enter the plus-one's name." }
      continue
    }
    const earlier =
      previous.find((guest) => guest.plusOneOf === host.id) ??
      previous.find((guest) => guest.id === extra.id)
    const plus = earlier
      ? structuredClone(earlier)
      : emptyGuest(extra.id, name.first, name.last, true)
    plus.firstName = name.first
    plus.lastName = name.last
    plus.isPlusOne = true
    plus.plusOneOf = host.id
    plus.replies = { ...host.replies }
    // The plus-one's dietary answers land exactly as a named
    // guest's do: only pills the couple offers, capped the same way.
    plus.dietary = (extra.dietary ?? [])
      .filter((item) => diets.has(item))
      .slice(0, 8)
    plus.dietaryNote = extra.dietaryNote.trim().slice(0, 240)
    const coming = party.eventIds.some(
      (id) => replyFor(plus, id) === 'attending',
    )
    const meal = extra.meal.trim().slice(0, 80)
    if (!coming || meals.size === 0) plus.meal = ''
    else if (meals.has(meal)) plus.meal = meal
    else plus.meal = ''
    if (final && coming && meals.size > 0 && !plus.meal) {
      return {
        ok: false,
        error: `Choose a meal for ${plus.firstName}.`,
      }
    }
    if (!hosts.has(host.id)) continue
    party.guests.push(plus)
  }
  return { ok: true }
}

/** The draft a guest's form state becomes: the patch's own answers, kept as answers-in-progress. */
function draftFromPatch(patch: HouseholdPatch): HouseholdDraft {
  return {
    email: patch.email.trim().slice(0, 120),
    note: patch.note.trim().slice(0, 400),
    seatingNote: (patch.seatingNote ?? '').trim().slice(0, 400),
    gettingHome: parseGettingHome(patch.gettingHome ?? ''),
    guests: patch.guests.map((guest) => ({
      id: guest.id,
      replies: { ...guest.replies },
      meal: guest.meal.trim().slice(0, 80),
      dietary: [...guest.dietary],
      dietaryNote: guest.dietaryNote.trim().slice(0, 240),
      song: guest.song.trim().slice(0, 180),
      plusOneName: '',
    })),
    plusOnes: (patch.plusOnes ?? []).map((extra) => ({
      id: extra.id,
      hostId: extra.hostId,
      name: extra.name.trim().slice(0, 80),
      meal: extra.meal.trim().slice(0, 80),
      dietary: [...(extra.dietary ?? [])],
      dietaryNote: extra.dietaryNote.trim().slice(0, 240),
    })),
  }
}

/**
 * One line per guest describing the reply on file — "Attending ·
 * Prime rib", "Can't make it", "No reply yet" — for the guest who
 * just tried to send over it, so they can see what they would be
 * replacing before they choose.
 */
export function replyOnFileLines(
  party: RsvpParty,
): { name: string; detail: string }[] {
  return party.guests.map((guest) => {
    const name = `${guest.firstName} ${guest.lastName}`.trim() || 'Guest'
    const coming = party.eventIds.some(
      (id) => replyFor(guest, id) === 'attending',
    )
    const declined = party.eventIds.some(
      (id) => replyFor(guest, id) === 'declined',
    )
    const detail = coming
      ? guest.meal
        ? `Attending · ${guest.meal}`
        : 'Attending'
      : declined
        ? "Can't make it"
        : 'No reply yet'
    return { name, detail }
  })
}

export function applyHousehold(
  wedding: RsvpWedding,
  token: string,
  patch: HouseholdPatch,
):
  | { ok: true; wedding: RsvpWedding; party: RsvpParty }
  | { ok: false; error: string }
  | { ok: false; conflict: true; error: string; party: RsvpParty } {
  // Replies are never refused for being late: a reply after the deadline is
  // accepted and flagged to the couple instead (see lateReplyAt below).
  const next = structuredClone(wedding)
  const party = next.parties.find((item) => item.token === token)
  if (!party)
    return { ok: false, error: 'That invitation link does not match.' }
  // A draft autosave is not a reply: the answers are kept on the
  // party as a draft and NOTHING else moves — the stored guests,
  // the party's own email and notes, every stamp and the revision
  // are exactly as they were. The guest just gets their half-filled
  // form back when they return.
  if (patch.draft) {
    // A draft written against a reply that has since been replaced
    // is stale, not an edit: it was autosaved by a form filled in
    // against an older revision and landed late — in flight or
    // queued behind the debounce while its own Send (or the
    // couple's hand-mark) was still travelling. Letting it land
    // would resurrect the pre-send answers as a draft over the
    // reply that now stands, and the form would reopen on them
    // forever (Batch E2, Dec 17, 2026 — the guard Batch E took out
    // with the first-reply-only rule, restored in revision terms).
    // A draft naming the revision now on file is a genuine edit
    // and lands; one naming no revision is an older client and
    // lands the way it always did.
    if (
      party.lastRepliedAt !== '' &&
      patch.baseRevision !== undefined &&
      patch.baseRevision !== party.replyRevision
    ) {
      return {
        ok: false,
        error: 'That draft was written against a reply that has moved on.',
      }
    }
    // The draft rides on top of whatever is on file: ahead of the
    // party's first reply, and over a reply already sent (Batch E,
    // Dec 17, 2026 — Martin's ruling: edits stay drafts until Send,
    // same as a new reply). It pre-fills only the guest's own form;
    // the confirmed reply is what every couple-facing surface
    // reads, and a draft never touches it — the guests, the stamps
    // and the revision above stay exactly as they were until a
    // final send promotes the edit.
    party.draftReply = draftFromPatch(patch)
    return { ok: true, wedding: next, party }
  }
  // A final send names the reply revision the form was filled in
  // against. If the reply on file has moved since — someone else in
  // the household sent first, or the couple marked the party by
  // hand — this send must not silently replace it: refuse, and hand
  // back the party as it stands so the guest can see the reply on
  // file and choose. The post-wedding refusal lives in the handler
  // and runs before this, so it still wins over the conflict.
  //
  // The refusal protects a reply that is ON FILE. When nothing is on
  // file — the couple marked the party and then cleared it back to
  // waiting, which moves the revision without leaving a reply — a
  // stale send is just a fresh reply landing, and it writes normally
  // (checkpoint-2 fix, Dec 17, 2026: the guest was told "a reply is
  // already in" when there was none).
  if (
    patch.final &&
    patch.baseRevision !== undefined &&
    patch.baseRevision !== party.replyRevision &&
    party.lastRepliedAt !== ''
  ) {
    return {
      ok: false,
      conflict: true,
      error: 'A reply for your party is already in.',
      party,
    }
  }
  // If the couple marked this party by hand, keep their answers untouched
  // until the guest's own final reply actually replaces them.
  const handMark: HandMarkSnapshot | null = party.phoneReply
    ? {
        at: party.lastRepliedAt,
        guests: party.guests.map((guest) => ({
          id: guest.id,
          replies: { ...guest.replies },
          meal: guest.meal,
        })),
      }
    : null
  const remove = new Set(patch.removePlusOneIds)
  party.guests = party.guests.filter(
    (guest) => !(guest.isPlusOne && remove.has(guest.id)),
  )
  if (
    !patch.plusOnes &&
    patch.addPlusOne &&
    party.plusOneAllowed &&
    !party.guests.some((guest) => guest.isPlusOne)
  ) {
    const name = splitPerson(patch.addPlusOne.name)
    if (name.first) {
      party.guests.push(
        emptyGuest(patch.addPlusOne.id, name.first, name.last, true),
      )
    }
  }
  const meals = new Set(mealOptions(next))
  const diets = new Set(dietaryOptions(next))
  for (const incoming of patch.guests) {
    const guest = party.guests.find((item) => item.id === incoming.id)
    if (!guest) continue
    const replies: Record<string, RsvpStatus> = {}
    for (const eventId of party.eventIds) {
      const value = incoming.replies[eventId]
      replies[eventId] =
        value === 'attending' || value === 'declined' ? value : 'pending'
    }
    guest.replies = replies
    if (guest.isPlusOne && incoming.plusOneName.trim()) {
      const name = splitPerson(incoming.plusOneName)
      guest.firstName = name.first
      guest.lastName = name.last
    }
    const coming = party.eventIds.some((id) => replies[id] === 'attending')
    const mealEvent = party.eventIds.some((id) => {
      const event = next.events.find((item) => item.id === id)
      return Boolean(event?.asksMeal) && replies[id] === 'attending'
    })
    guest.dietary = incoming.dietary
      .filter((item) => diets.has(item))
      .slice(0, 8)
    guest.dietaryNote = incoming.dietaryNote.trim().slice(0, 240)
    if (!coming) {
      guest.meal = ''
      guest.songTitle = ''
      guest.songArtist = ''
      continue
    }
    const song = splitSong(incoming.song)
    guest.songTitle = song.title
    guest.songArtist = song.artist
    if (guest.isChild || !mealEvent) guest.meal = ''
    else if (meals.size === 0 || meals.has(incoming.meal)) {
      guest.meal = incoming.meal.trim().slice(0, 80)
    }
  }
  if (patch.plusOnes) {
    const synced = syncPlusOnes(next, party, patch.plusOnes, patch.final)
    if (!synced.ok) return synced
  }
  if (patch.final) {
    for (const guest of party.guests) {
      const pending = party.eventIds.every(
        (id) => replyFor(guest, id) === 'pending',
      )
      if (pending) {
        return {
          ok: false,
          error: `Let us know if ${guest.firstName || 'your guest'} can make it.`,
        }
      }
      const mealEvent = party.eventIds.some((id) => {
        const event = next.events.find((item) => item.id === id)
        return Boolean(event?.asksMeal) && replyFor(guest, id) === 'attending'
      })
      if (mealEvent && !guest.isChild && meals.size > 0 && !guest.meal) {
        return {
          ok: false,
          error: `Choose a meal for ${guest.firstName || 'your guest'}.`,
        }
      }
    }
    // The guest's own reply replaces one the couple marked by hand. When it
    // does, keep a record of it — and the couple's answers — so the couple
    // can be told what changed and can put theirs back if they want.
    if (handMark) {
      party.replyOverwroteHandMarkAt = patch.now
      party.handMarkSnapshot = handMark
    }
    if (isPastDeadline(next, patch.today)) party.lateReplyAt = patch.now
    party.lastRepliedAt = patch.now
    party.phoneReply = false
    // The reply on file is now this one: the revision moves (so a
    // form still open on another phone in the household sends
    // against it knowingly, or not at all) and the draft is spent.
    party.replyRevision += 1
    party.draftReply = null
  }
  party.email = patch.email.trim().slice(0, 120)
  party.note = patch.note.trim().slice(0, 400)
  if (patch.seatingNote !== undefined) {
    party.seatingNote = patch.seatingNote.trim().slice(0, 400)
  }
  if (patch.gettingHome !== undefined) {
    party.gettingHome = parseGettingHome(patch.gettingHome)
  }
  return { ok: true, wedding: next, party }
}

export type CoupleReplyGuest = {
  id: string
  /** By event id; anything else counts as no reply yet. */
  replies: Record<string, unknown>
  meal: string
  /**
   * The guest's dietary answers as the couple's editor sends them —
   * the preference pills and the allergy text, edited as the two
   * separate fields the guest form asks. Left undefined by older
   * clients: the saved answers are kept.
   */
  dietary?: string[]
  dietaryNote?: string
}

/**
 * The couple marks a party's reply themselves (a phone call or a paper
 * card). No confirmation email and no deadline: it is their own list. Meals
 * are kept only for adults coming to an event that asks for one, and must be
 * one of the wedding's meal options when it has any. The dietary answers
 * ride along when the editor sends them, as the guest form's two fields.
 */
export function applyCoupleReply(
  wedding: RsvpWedding,
  partyId: string,
  guests: CoupleReplyGuest[],
  now: string,
):
  | { ok: true; wedding: RsvpWedding; party: RsvpParty }
  | { ok: false; error: string } {
  const next = structuredClone(wedding)
  const party = next.parties.find((item) => item.id === partyId)
  if (!party) return { ok: false, error: 'That party is not on your list.' }
  const meals = new Set(mealOptions(next))
  const diets = new Set(dietaryOptions(next))
  for (const incoming of guests) {
    const guest = party.guests.find((item) => item.id === incoming.id)
    if (!guest) continue
    const replies: Record<string, RsvpStatus> = {}
    for (const eventId of party.eventIds) {
      const value = incoming.replies[eventId]
      replies[eventId] =
        value === 'attending' || value === 'declined' ? value : 'pending'
    }
    guest.replies = replies
    if (incoming.dietary !== undefined) {
      guest.dietary = incoming.dietary
        .filter((item) => diets.has(item))
        .slice(0, 8)
    }
    if (incoming.dietaryNote !== undefined) {
      guest.dietaryNote = incoming.dietaryNote.trim().slice(0, 240)
    }
    const mealEvent = party.eventIds.some((id) => {
      const event = next.events.find((item) => item.id === id)
      return Boolean(event?.asksMeal) && replies[id] === 'attending'
    })
    const meal = incoming.meal.trim().slice(0, 80)
    if (!mealEvent || guest.isChild) {
      guest.meal = ''
    } else if (meal && meals.size > 0 && !meals.has(meal)) {
      return {
        ok: false,
        error: `Choose one of the dinners for ${guest.firstName || 'that guest'}.`,
      }
    } else {
      guest.meal = meal
    }
    if (!party.eventIds.some((id) => replies[id] === 'attending')) {
      guest.songTitle = ''
      guest.songArtist = ''
    }
  }
  const answered = party.guests.some((guest) =>
    party.eventIds.some((id) => replyFor(guest, id) !== 'pending'),
  )
  party.lastRepliedAt = answered ? now : ''
  party.phoneReply = answered
  // A hand-mark that leaves a reply on file replaces whatever a
  // guest had there, so the reply revision moves with it — a guest
  // form still open from before the mark must not silently write
  // over the couple's answers. Clearing the party back to waiting
  // leaves nothing on file to protect, so the revision stays: a
  // guest send after a clear is just a fresh reply landing. A mark
  // also spends any guest draft — the reply is on file now.
  if (answered) {
    party.replyRevision += 1
    party.draftReply = null
  }
  // The couple has taken the reply back into their own hands, so an older
  // "the guest replaced your mark" notice no longer applies.
  party.replyOverwroteHandMarkAt = ''
  party.handMarkSnapshot = null
  party.lateReplyAt = ''
  return { ok: true, wedding: next, party }
}

/**
 * "Keep mine": the couple puts their hand-marked answers back after a
 * guest's own reply replaced them. The guest's answers are dropped, the
 * hand-mark stands again with its original time, and the overwrite record
 * is cleared.
 */
export function restoreHandMark(
  wedding: RsvpWedding,
  partyId: string,
): { ok: true; wedding: RsvpWedding } | { ok: false; error: string } {
  const next = structuredClone(wedding)
  const party = next.parties.find((item) => item.id === partyId)
  if (!party) return { ok: false, error: 'That party is not on your list.' }
  const snapshot = party.handMarkSnapshot
  if (!snapshot) {
    return {
      ok: false,
      error: 'There is no earlier answer of yours to put back.',
    }
  }
  for (const saved of snapshot.guests) {
    const guest = party.guests.find((item) => item.id === saved.id)
    if (!guest) continue
    guest.replies = { ...saved.replies }
    guest.meal = saved.meal
    if (!party.eventIds.some((id) => guest.replies[id] === 'attending')) {
      guest.songTitle = ''
      guest.songArtist = ''
    }
  }
  party.lastRepliedAt = snapshot.at
  party.phoneReply = true
  party.replyOverwroteHandMarkAt = ''
  party.handMarkSnapshot = null
  party.lateReplyAt = ''
  // The answers on file changed back: the reply revision moves, so
  // a guest form open from before the restore sends knowingly.
  party.replyRevision += 1
  return { ok: true, wedding: next }
}

export type PartyDraft = {
  id: string
  name: string
  email: string
  plusOneAllowed: boolean
  eventIds: string[]
  guests: {
    id: string
    firstName: string
    lastName: string
    altNames: string[]
    isChild: boolean
    isPlusOne: boolean
    plusOneAllowed?: boolean
  }[]
}

export function applyPartyDraft(
  wedding: RsvpWedding,
  draft: PartyDraft,
  token: string,
): { ok: true; wedding: RsvpWedding } | { ok: false; error: string } {
  const name = draft.name.trim().slice(0, 80)
  if (!name) return { ok: false, error: 'Give the party a name.' }
  const guests = draft.guests
    .map((guest) => ({
      ...guest,
      firstName: guest.firstName.trim().slice(0, 40),
      lastName: guest.lastName.trim().slice(0, 40),
      altNames: guest.altNames
        .map((alt) => alt.trim().slice(0, 40))
        .filter((alt) => alt.length > 0)
        .slice(0, 8),
    }))
    .filter((guest) => guest.firstName.length > 0)
  if (guests.length === 0) {
    return { ok: false, error: 'Add at least one guest.' }
  }
  const known = new Set(wedding.events.map((event) => event.id))
  const eventIds = draft.eventIds.filter((id) => known.has(id))
  const next = structuredClone(wedding)
  const existing = next.parties.find((party) => party.id === draft.id)
  if (!existing) {
    next.parties.push({
      id: draft.id,
      name,
      email: draft.email.trim().slice(0, 120),
      note: '',
      seatingNote: '',
      gettingHome: '',
      token,
      lastRepliedAt: '',
      phoneReply: false,
      isTest: false,
      replyOverwroteHandMarkAt: '',
      handMarkSnapshot: null,
      lateReplyAt: '',
      replyRevision: 0,
      draftReply: null,
      plusOneAllowed: draft.plusOneAllowed,
      eventIds,
      guests: guests.map((guest) => ({
        ...emptyGuest(
          guest.id,
          guest.firstName,
          guest.lastName,
          guest.isPlusOne,
        ),
        altNames: guest.altNames,
        isChild: guest.isChild,
        plusOneAllowed: guest.plusOneAllowed === true,
      })),
    })
    return { ok: true, wedding: next }
  }
  existing.name = name
  existing.email = draft.email.trim().slice(0, 120)
  existing.plusOneAllowed = draft.plusOneAllowed
  existing.eventIds = eventIds
  existing.guests = guests.map((guest) => {
    const previous = existing.guests.find((item) => item.id === guest.id)
    const base =
      previous ??
      emptyGuest(guest.id, guest.firstName, guest.lastName, guest.isPlusOne)
    return {
      ...base,
      firstName: guest.firstName,
      lastName: guest.lastName,
      altNames: guest.altNames,
      isChild: guest.isChild,
      isPlusOne: guest.isPlusOne,
      plusOneAllowed: guest.plusOneAllowed === true,
    }
  })
  return { ok: true, wedding: next }
}

export function deleteParty(
  wedding: RsvpWedding,
  partyId: string,
): RsvpWedding {
  const next = structuredClone(wedding)
  next.parties = next.parties.filter((party) => party.id !== partyId)
  return next
}

export type GuestOutcome = 'attending' | 'declined' | 'waiting'

export function guestOutcome(guest: RsvpGuest, party: RsvpParty): GuestOutcome {
  if (!party.lastRepliedAt) return 'waiting'
  let coming = false
  let declined = false
  for (const id of party.eventIds) {
    const reply = replyFor(guest, id)
    if (reply === 'attending') coming = true
    if (reply === 'declined') declined = true
  }
  if (coming) return 'attending'
  if (declined) return 'declined'
  return 'waiting'
}

export function draftTally(party: RsvpParty): {
  attending: number
  declined: number
} {
  let attending = 0
  let declined = 0
  for (const guest of party.guests) {
    const coming = party.eventIds.some(
      (id) => replyFor(guest, id) === 'attending',
    )
    const no = party.eventIds.some((id) => replyFor(guest, id) === 'declined')
    if (coming) attending += 1
    else if (no) declined += 1
  }
  return { attending, declined }
}

export type OverviewStats = {
  guests: number
  parties: number
  attending: number
  declined: number
  waitingGuests: number
  waitingParties: number
  /** Waiting parties a reminder round can reach: an email is on file. */
  waitingEmailParties: number
  /** Waiting parties with no email — a round cannot reach them. */
  waitingNoEmailParties: number
  repliedGuests: number
  byEvent: { id: string; name: string; attending: number }[]
  meals: { label: string; count: number }[]
  /** Parties that replied, counted by their "getting home" answer. */
  gettingHome: { label: string; count: number }[]
  latest: {
    partyId: string
    name: string
    label: string
    tone: 'ok' | 'no'
    ago: string
    /**
     * Everyone in the party by name — plus-ones included and marked,
     * so a reply row never hides a person behind the lead guest.
     */
    people: { name: string; plusOne: boolean; child: boolean }[]
    /** Every allergy in the party, "Name: text" — the row shows these with ⚠. */
    allergies: string[]
    /** The full reply, for the row's expanded view. */
    detail: {
      /** "Dec 17 · 5:41 p.m." (Toronto) — when this reply landed. */
      repliedAt: string
      people: {
        name: string
        plusOne: boolean
        child: boolean
        status: string
        meal: string
        dietary: string
        allergy: string
      }[]
      songs: { label: string; by: string }[]
      note: string
      seatingNote: string
      gettingHome: string
    }
  }[]
}

export function overviewStats(
  wedding: RsvpWedding,
  now: number,
): OverviewStats {
  // The couple's test party never counts (Pass H) — every loop below
  // reads the counted list, so no tally on any screen can see it.
  const parties = countedParties(wedding)
  let attending = 0
  let declined = 0
  let waitingGuests = 0
  let waitingParties = 0
  let waitingEmailParties = 0
  let repliedGuests = 0
  let guests = 0
  for (const party of parties) {
    if (!party.lastRepliedAt) {
      waitingParties += 1
      if (party.email.includes('@')) waitingEmailParties += 1
    }
    for (const guest of party.guests) {
      guests += 1
      const outcome = guestOutcome(guest, party)
      if (outcome === 'attending') attending += 1
      else if (outcome === 'declined') declined += 1
      else waitingGuests += 1
      if (party.lastRepliedAt) repliedGuests += 1
    }
  }
  const byEvent = wedding.events
    .filter((event) => event.enabled)
    .map((event) => ({
      id: event.id,
      name: event.name,
      attending: parties.reduce((sum, party) => {
        if (!party.eventIds.includes(event.id)) return sum
        return (
          sum +
          party.guests.filter(
            (guest) => replyFor(guest, event.id) === 'attending',
          ).length
        )
      }, 0),
    }))
  const mealCounts = new Map<string, number>()
  for (const party of parties) {
    for (const guest of party.guests) {
      if (!guest.meal) continue
      if (guestOutcome(guest, party) !== 'attending') continue
      mealCounts.set(guest.meal, (mealCounts.get(guest.meal) ?? 0) + 1)
    }
  }
  const meals = [...mealCounts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  const homeCounts = new Map<string, number>()
  for (const party of parties) {
    if (!party.lastRepliedAt || !party.gettingHome) continue
    homeCounts.set(
      party.gettingHome,
      (homeCounts.get(party.gettingHome) ?? 0) + 1,
    )
  }
  const gettingHome = [...homeCounts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  const latest = parties
    .filter((party) => party.lastRepliedAt)
    .slice()
    .sort((a, b) => b.lastRepliedAt.localeCompare(a.lastRepliedAt))
    .slice(0, 6)
    .map((party) => {
      const summary = partySummary(party)
      const people = party.guests.map((guest) => {
        const outcome = guestOutcome(guest, party)
        return {
          name: `${guest.firstName} ${guest.lastName}`.trim() || 'Guest',
          plusOne: guest.isPlusOne,
          child: guest.isChild,
          outcome,
          dietary: preferencePills(guest, wedding).join('; '),
          allergy: allergyParts(guest, wedding).join('; '),
          meal: guest.meal,
          song:
            outcome === 'attending' && guest.songTitle.trim()
              ? guest.songArtist.trim()
                ? `${guest.songTitle.trim()} – ${guest.songArtist.trim()}`
                : guest.songTitle.trim()
              : '',
        }
      })
      return {
        partyId: party.id,
        name: party.name,
        label: summary.label,
        tone: summary.tone,
        ago: ago(party.lastRepliedAt, now),
        people: people.map((person) => ({
          name: person.name,
          plusOne: person.plusOne,
          child: person.child,
        })),
        allergies: people
          .filter((person) => person.allergy)
          .map((person) => `${person.name}: ${person.allergy}`),
        detail: {
          repliedAt: replyTimeLabel(party.lastRepliedAt),
          people: people.map((person) => ({
            name: person.name,
            plusOne: person.plusOne,
            child: person.child,
            status:
              person.outcome === 'attending'
                ? 'Attending'
                : person.outcome === 'declined'
                  ? "Can't make it"
                  : 'No reply yet',
            meal:
              person.outcome === 'attending'
                ? catererMealLabel({
                    meal: person.meal,
                    isChild: person.child,
                  }) || 'Not chosen yet'
                : '',
            dietary: person.dietary,
            allergy: person.allergy,
          })),
          songs: people
            .filter((person) => person.song)
            .map((person) => ({ label: person.song, by: person.name })),
          note: party.note.trim(),
          seatingNote: party.seatingNote.trim(),
          gettingHome: party.gettingHome,
        },
      }
    })
  return {
    guests,
    parties: parties.length,
    attending,
    declined,
    waitingGuests,
    waitingParties,
    waitingEmailParties,
    waitingNoEmailParties: waitingParties - waitingEmailParties,
    repliedGuests,
    byEvent,
    meals,
    gettingHome,
    latest,
  }
}

/**
 * Martin's note at the top of the couple's Overview, from the live counts.
 * Plain words for every state the counts can be in: nothing yet, one reply,
 * everyone in, mostly declines, the deadline gone, and the day itself over.
 * No cheerful wording when most replies are "can't make it".
 */
export function overviewNote(
  stats: OverviewStats,
  phase: RsvpPhase,
  countsFinal = false,
): string {
  const replied = stats.attending + stats.declined
  if (stats.guests === 0) {
    return "Hey, it's Martin. Start with your guest list below — each party gets one link to reply, and the answers land here as they come in."
  }
  if (phase === 'after') {
    return `Hey, it's Martin. The day's behind you — the counts below are final: ${stats.attending} came, ${stats.declined} couldn't make it. The caterer report stays here whenever you need it.`
  }
  if (phase === 'final') {
    if (!countsFinal) {
      return `Hey, it's Martin. The reply deadline has passed, and ${stats.waitingParties} ${stats.waitingParties === 1 ? "party hasn't" : "parties haven't"} replied yet. Mark their replies on their cards, or leave them out — the counts lock once nobody's waiting, or when you lock the final count below.`
    }
    const waiting =
      stats.waitingParties > 0
        ? ` ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'} never replied — they're counted as not coming.`
        : ''
    return `Hey, it's Martin. The reply deadline has passed, so these counts are final: ${stats.attending} coming, ${stats.declined} can't make it.${waiting} The caterer report below has the numbers ready to send.`
  }
  const tail =
    'The caterer numbers build themselves from here, and every song request lands in your wedding plan with me.'
  if (replied === 0) {
    return `Hey, it's Martin. No replies in yet — share your guest link and the answers land here as they come in. ${tail}`
  }
  if (stats.waitingParties === 0) {
    return `Hey, it's Martin. Every party's in — ${replied} of your ${stats.guests} guests replied. ${tail}`
  }
  if (stats.declined > stats.attending) {
    return `Hey, it's Martin. ${replied} of your ${stats.guests} guests are in — ${stats.declined} can't make it, and ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party is' : 'parties are'} still to reply. A smaller room is normal; the counts here are the ones that matter.`
  }
  if (replied === 1) {
    return `Hey, it's Martin. The first reply is in — 1 of your ${stats.guests} guests so far, with ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'} left to chase. ${tail}`
  }
  return `Hey, it's Martin. ${replied} of your ${stats.guests} guests are in — ${stats.waitingParties} ${stats.waitingParties === 1 ? 'party' : 'parties'} left to chase. ${tail}`
}

/**
 * The line on a party card saying the couple marked this reply themselves.
 * Older hand-marks may have no recorded day; the line still has to read
 * sensibly — never a blank or a dangling "on .".
 */
export function handMarkAttribution(
  party: Pick<RsvpParty, 'name' | 'phoneReply' | 'lastRepliedAt'>,
): string {
  if (!party.phoneReply) return ''
  const day = shortMonthDay(party.lastRepliedAt.slice(0, 10))
  if (!day) {
    return `You marked ${party.name}'s reply by hand — the day it came in wasn't recorded. If they reply online themselves, theirs replaces this.`
  }
  return `You marked ${party.name}'s reply — it came in by phone or a paper card on ${day}. If they reply online themselves, theirs replaces this.`
}

/**
 * The notice for a party whose own online reply replaced the reply the
 * couple had marked by hand. '' when that never happened (or was undone
 * by the couple marking the party by hand again).
 */
export function handMarkOverwriteNotice(
  party: Pick<RsvpParty, 'name' | 'replyOverwroteHandMarkAt'>,
): string {
  if (!party.replyOverwroteHandMarkAt) return ''
  const day = shortMonthDay(party.replyOverwroteHandMarkAt.slice(0, 10))
  const when = day ? ` on ${day}` : ''
  return `Changed by guest after you marked them — ${party.name} replied online${when}, and their answer counts now. Tap "Keep mine" to put your answer back instead.`
}

function partySummary(party: RsvpParty): { label: string; tone: 'ok' | 'no' } {
  const outcomes = party.guests.map((guest) => guestOutcome(guest, party))
  const attending = outcomes.filter((item) => item === 'attending').length
  const declined = outcomes.filter((item) => item === 'declined').length
  if (party.phoneReply && attending > 0) {
    return { label: 'Attending · added by the couple', tone: 'ok' }
  }
  if (attending === 0 && declined > 0)
    return { label: "Can't make it", tone: 'no' }
  if (attending === party.guests.length && party.guests.length === 2) {
    return { label: 'Both attending', tone: 'ok' }
  }
  return {
    label: `${attending} of ${party.guests.length} attending`,
    tone: 'ok',
  }
}

export function ago(iso: string, now: number): string {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return ''
  const minutes = Math.max(0, Math.round((now - then) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

const replyDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  month: 'short',
  day: 'numeric',
})

const replyTimeFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

/** "Dec 17 · 5:41 p.m." — when a reply landed, Toronto time, for the Replies detail. */
export function replyTimeLabel(iso: string): string {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  return `${replyDateFormat.format(then)} · ${replyTimeFormat.format(then)}`
}

export type SongRow = {
  title: string
  artist: string
  count: number
  who: string
  status: SongStatus
}

export function songRows(wedding: RsvpWedding): SongRow[] {
  const groups = new Map<
    string,
    { title: string; artist: string; who: string[] }
  >()
  for (const party of countedParties(wedding)) {
    if (!party.lastRepliedAt) continue
    for (const guest of party.guests) {
      if (guestOutcome(guest, party) !== 'attending') continue
      const title = guest.songTitle.trim()
      if (!title) continue
      const artist = guest.songArtist.trim()
      const key = songKey(title, artist)
      const name = `${guest.firstName} ${guest.lastName}`.trim()
      const current = groups.get(key)
      if (!current) groups.set(key, { title, artist, who: [name] })
      else current.who.push(name)
    }
  }
  const rows: SongRow[] = []
  for (const [key, group] of groups) {
    rows.push({
      title: group.title,
      artist: group.artist,
      count: group.who.length,
      who: whoLine(group.who),
      status: statusFor(wedding, key),
    })
  }
  rows.sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
  return rows
}

function whoLine(names: string[]): string {
  if (names.length <= 2) return names.join(', ')
  const extra = names.length - 2
  return `${names[0]}, ${names[1]} +${extra}`
}

function statusFor(wedding: RsvpWedding, key: string): SongStatus {
  if (!Object.hasOwn(wedding.songStatus, key)) return 'queued'
  const value = wedding.songStatus[key]
  if (value === 'must' || value === 'no') return value
  return 'queued'
}

export function setSongStatus(
  wedding: RsvpWedding,
  title: string,
  artist: string,
  status: SongStatus,
): RsvpWedding {
  const next = structuredClone(wedding)
  next.songStatus[songKey(title, artist)] = status
  return next
}

function unansweredParties(wedding: RsvpWedding): RsvpParty[] {
  return countedParties(wedding).filter(
    (party) => party.email.includes('@') && !party.lastRepliedAt,
  )
}

export function partiesToRemind(
  wedding: RsvpWedding,
  today: string,
): RsvpParty[] {
  if (!wedding.autoRemind || !wedding.paid) return []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(wedding.deadline)) return []
  // Due from seven days out until the day before the deadline, so a day the
  // check did not run is caught up on the next. Each party is still reminded
  // only once (the caller skips parties already in remindedIds).
  if (today < shiftDate(wedding.deadline, -7) || today >= wedding.deadline)
    return []
  return unansweredParties(wedding)
}

/** Parties a manual reminder can reach. The 7-day rule does not apply. */
export function partiesWaiting(wedding: RsvpWedding): RsvpParty[] {
  if (!wedding.paid) return []
  return unansweredParties(wedding)
}

/**
 * Whether an email already signs in to a DIFFERENT wedding — as that
 * wedding's main email or its partner email. The sign-in matcher
 * (signin-request.server.ts) collects every wedding the email
 * matches and issues the link for just one of them, so an address
 * shared across sites is a real confusion, worth naming at the
 * moment a couple saves it as a partner email (checkpoint fix,
 * Dec 16, 2026). The wedding's own addresses never count.
 */
export function emailSignsIntoAnotherWedding(
  weddings: Pick<RsvpWedding, 'slug' | 'email' | 'partnerEmail'>[],
  ownSlug: string,
  email: string,
): boolean {
  const wanted = email.trim().toLowerCase()
  if (!wanted) return false
  return weddings.some(
    (item) =>
      item.slug !== ownSlug &&
      (item.email.trim().toLowerCase() === wanted ||
        item.partnerEmail.trim().toLowerCase() === wanted),
  )
}

export function csvCell(value: string): string {
  let cell = value.replaceAll('\r\n', '\n').replaceAll('\r', '\n')
  if (/^[=+\-@]/.test(cell)) cell = `'${cell}`
  if (/[",\n]/.test(cell)) return `"${cell.replaceAll('"', '""')}"`
  return cell
}

export function toCsv(rows: string[][]): string {
  const body = rows
    .map((row) => row.map((cell) => csvCell(cell)).join(','))
    .join('\r\n')
  return `\uFEFF${body}`
}

/**
 * True when a party's latest reply landed after the caterer CSV was last
 * downloaded, so the caterer can spot what moved since the copy they hold.
 * A couple's dietary edit rides the hand-mark save, which stamps the
 * reply time too — so an allergy corrected after an export counts as
 * changed here exactly like a fresh reply does. With no earlier export
 * there is nothing to compare against: no marker.
 */
export function partyChangedSinceExport(
  wedding: Pick<RsvpWedding, 'lastCatererExportAt'>,
  party: Pick<RsvpParty, 'lastRepliedAt'>,
): boolean {
  if (!wedding.lastCatererExportAt || !party.lastRepliedAt) return false
  return party.lastRepliedAt > wedding.lastCatererExportAt
}

/**
 * How many parties the next caterer sheet would flag "Changed since last
 * export: Yes" — the Hand-offs screen's count of the same derivation
 * (Pass A, Dec 16, 2026). One rule, two surfaces: this counts with
 * partyChangedSinceExport, never a second comparison.
 */
export function partiesChangedSinceExport(
  wedding: Pick<RsvpWedding, 'lastCatererExportAt' | 'parties'>,
): number {
  return countedParties(wedding).filter((party) =>
    partyChangedSinceExport(wedding, party),
  ).length
}

export function catererCsv(wedding: RsvpWedding): string {
  const rows = [
    [
      'Name',
      'Party',
      'Event',
      'Meal',
      'Dietary',
      'Allergies',
      'Child',
      'Changed since last export',
    ],
  ]
  for (const party of countedParties(wedding)) {
    const changed = partyChangedSinceExport(wedding, party) ? 'Yes' : ''
    for (const guest of party.guests) {
      if (guestOutcome(guest, party) !== 'attending') continue
      for (const event of invitedEvents(wedding, party)) {
        if (replyFor(guest, event.id) !== 'attending') continue
        rows.push([
          `${guest.firstName} ${guest.lastName}`.trim(),
          party.name,
          event.name,
          // The kids' meal reads under its one name here too, so a
          // count down this column matches the caterer sheet exactly:
          // children (automatic) and "Kids" pickers are the same plate.
          catererMealLabel(guest),
          // The two fields stay in their own columns, so the caterer
          // can tell a preference from an allergy at a glance.
          preferencePills(guest, wedding).join('; '),
          allergyParts(guest, wedding).join('; '),
          guest.isChild ? 'yes' : '',
          changed,
        ])
      }
    }
  }
  return toCsv(rows)
}

export function songCsv(wedding: RsvpWedding): string {
  const rows = [['Song', 'Artist', 'Requests', 'Requested by', 'Status']]
  for (const song of songRows(wedding)) {
    rows.push([
      song.title,
      song.artist,
      String(song.count),
      song.who,
      song.status,
    ])
  }
  return toCsv(rows)
}

export function guestCsv(wedding: RsvpWedding): string {
  const rows = [['Name', 'Party', 'Event', 'Status', 'Email', 'Child']]
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      const events = invitedEvents(wedding, party)
      const listed = events.length > 0 ? events : [null]
      for (const event of listed) {
        rows.push([
          `${guest.firstName} ${guest.lastName}`.trim(),
          party.name,
          event ? event.name : '',
          event ? replyFor(guest, event.id) : guestOutcome(guest, party),
          party.email,
          guest.isChild ? 'yes' : '',
        ])
      }
    }
  }
  return toCsv(rows)
}

export function seatingCsv(wedding: RsvpWedding): string {
  const rows = [['Party', 'Guest', 'Child', 'Event']]
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      if (guestOutcome(guest, party) !== 'attending') continue
      for (const event of invitedEvents(wedding, party)) {
        if (replyFor(guest, event.id) !== 'attending') continue
        rows.push([
          party.name,
          `${guest.firstName} ${guest.lastName}`.trim(),
          guest.isChild ? 'yes' : '',
          event.name,
        ])
      }
    }
  }
  return toCsv(rows)
}

export type CsvKind = 'caterer' | 'songs' | 'guests' | 'seating'

export function csvFor(wedding: RsvpWedding, kind: CsvKind): string {
  if (kind === 'caterer') return catererCsv(wedding)
  if (kind === 'songs') return songCsv(wedding)
  if (kind === 'seating') return seatingCsv(wedding)
  return guestCsv(wedding)
}

/**
 * Minutes after midnight for a stored time in the invitation's own
 * format ("4:00 PM", "4 pm"), or a plain 24-hour "16:30". Anything the
 * invitation itself cannot read ("TBD", "after dinner") is null, so
 * the calendar never invents a time the couple did not state.
 */
function clockMinutes(raw: string): number | null {
  const text = raw.trim()
  const twelve = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?$/i.exec(text)
  if (twelve) {
    const hour = Number(twelve[1])
    const minute = Number(twelve[2] ?? '0')
    if (hour < 1 || hour > 12 || minute > 59) return null
    return (
      ((hour % 12) + (twelve[3].toLowerCase() === 'p' ? 12 : 0)) * 60 + minute
    )
  }
  const plain = /^(\d{1,2}):(\d{2})$/.exec(text)
  if (plain) {
    const hour = Number(plain[1])
    const minute = Number(plain[2])
    if (hour > 23 || minute > 59) return null
    return hour * 60 + minute
  }
  return null
}

/**
 * The last moment of the day, in minutes after midnight: the latest
 * stored time across the enabled events and the day's schedule, with a
 * range ("6:30 PM – 1:00 AM") counting by its end. An end in the small
 * hours (up to 4 AM) belongs to the wedding night, so it rolls past
 * midnight; a morning item (hair at 9 AM) never stretches the day.
 * Null when nothing stored ends after the start.
 */
function dayEndMinutes(
  wedding: Pick<RsvpWedding, 'events' | 'schedule'>,
  start: number,
): number | null {
  let end: number | null = null
  const consider = (raw: string) => {
    const parts = raw.split(/\s[–-]\s/)
    const parsed = clockMinutes(parts[parts.length - 1] ?? '')
    if (parsed === null) return
    const rolled =
      parsed <= start && parsed <= 4 * 60 ? parsed + 24 * 60 : parsed
    if (rolled > start && (end === null || rolled > end)) end = rolled
  }
  for (const event of wedding.events) {
    if (event.enabled) consider(event.time)
  }
  for (const item of wedding.schedule) consider(item.time)
  return end
}

const TORONTO_ZONE = 'America/Toronto'

/** A Toronto wall-clock moment (a date plus minutes into it) as a UTC instant. */
function torontoToUtc(dateIso: string, minutes: number): Date {
  const [year, month, day] = dateIso.split('-').map(Number)
  const wall = Date.UTC(year, month - 1, day) + minutes * 60_000
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: TORONTO_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  let utc = wall
  for (let i = 0; i < 3; i += 1) {
    const parts = format.formatToParts(new Date(utc))
    const part = (type: string) =>
      Number(parts.find((entry) => entry.type === type)?.value ?? '0')
    const wallAtUtc = Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
      part('second'),
    )
    const next = wall - (wallAtUtc - utc)
    if (next === utc) break
    utc = next
  }
  return new Date(utc)
}

/** "20270619T200000Z" — the basic UTC stamp .ics files use. */
function utcStamp(instant: Date): string {
  return instant
    .toISOString()
    .replaceAll('-', '')
    .replaceAll(':', '')
    .replace(/\.\d{3}/, '')
}

/**
 * The guest's "Add to calendar" file. When the couple stored a start
 * time, the entry runs from that time (the same first time the
 * invitation shows) to the last timed moment of the day, in Toronto
 * time; with no readable time it stays an all-day entry on the date,
 * rather than guessing an hour.
 */
export function calendarIcs(wedding: RsvpWedding): string {
  const summary = icsText(coupleTitle(wedding))
  const location = icsText(
    [wedding.venue, wedding.address].filter(Boolean).join(', '),
  )
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DJ Piper P//RSVP//EN',
    'BEGIN:VEVENT',
    `UID:${wedding.slug}@piperpweddingdj.services`,
    `DTSTAMP:${utcStamp(new Date())}`,
  ]
  const start = clockMinutes(startTime(wedding))
  if (start === null) {
    lines.push(`DTSTART;VALUE=DATE:${wedding.eventDate.replaceAll('-', '')}`)
  } else {
    // No later moment stored: a five-hour block from the start covers
    // a ceremony and reception without pretending to know more.
    const end = dayEndMinutes(wedding, start) ?? start + 5 * 60
    lines.push(`DTSTART:${utcStamp(torontoToUtc(wedding.eventDate, start))}`)
    lines.push(`DTEND:${utcStamp(torontoToUtc(wedding.eventDate, end))}`)
  }
  lines.push(
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  )
  return lines.join('\r\n')
}

function icsText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
}

export type GuestEntry = 'missing' | 'unpaid' | 'code' | 'find' | 'home'

export function guestEntry(
  wedding: { paid: boolean; accessMode: AccessMode } | null,
  unlocked: boolean,
): GuestEntry {
  if (!wedding) return 'missing'
  if (!wedding.paid) return 'unpaid'
  if (wedding.accessMode === 'public') return 'home'
  if (wedding.accessMode === 'checkin') return unlocked ? 'home' : 'find'
  return unlocked ? 'home' : 'code'
}

export function blankWedding(input: {
  slug: string
  partnerOne: string
  partnerTwo: string
  email: string
  eventDate: string
  venue: string
  priceCents: number
  priceKind: PriceKind
  inviteCode: string
}): RsvpWedding {
  const deadline = shiftDate(input.eventDate, -21)
  return {
    slug: input.slug,
    previousSlugs: [],
    partnerOne: input.partnerOne.trim().slice(0, 40),
    partnerTwo: input.partnerTwo.trim().slice(0, 40),
    email: input.email.trim().slice(0, 120),
    partnerEmail: '',
    eventDate: input.eventDate,
    venue: input.venue.trim().slice(0, 120),
    address: '',
    deadline,
    catererDeadline: shiftDate(input.eventDate, -14),
    accessMode: 'code',
    inviteCode: input.inviteCode,
    showContact: false,
    contactPhone: '',
    autoRemind: true,
    priceCents: input.priceCents,
    priceKind: input.priceKind,
    paid: false,
    theme: 'dark',
    template: DEFAULT_TEMPLATE,
    photo: null,
    tint: 0,
    emailTheme: DEFAULT_EMAIL_THEME,
    emailBorder: DEFAULT_EMAIL_BORDER,
    wording: { ...DEFAULT_WORDING },
    monogram: true,
    envelope: true,
    bookingSlug: '',
    photoAlbumUrl: '',
    registryUrl: '',
    replyEmail: '',
    sample: false,
    rescue: false,
    notes: [],
    schedule: [
      {
        name: 'Ceremony',
        time: '4:00 PM',
        place: input.venue.trim().slice(0, 80),
        note: '',
      },
      {
        name: 'Reception & dancing',
        time: '6:00 PM',
        place: input.venue.trim().slice(0, 80),
        note: '',
      },
    ],
    events: [
      {
        id: 'ceremony',
        name: 'Ceremony & reception',
        dateLabel: longWeddingDate(input.eventDate),
        time: '4:00 PM',
        location: input.venue.trim().slice(0, 80),
        note: '',
        enabled: true,
        asksMeal: true,
        hidden: false,
      },
    ],
    parties: [],
    questions: defaultQuestions(),
    songStatus: {},
    signInToken: '',
    signInExpires: '',
    remindedOn: '',
    remindedIds: [],
    remindedManualAt: '',
    deadlineSummaryOn: '',
    guestListDeletedOn: '',
    guestListReminderOn: '',
    invitedAllAt: '',
    lastCatererExportAt: '',
    countsLockedAt: '',
    // A site is born at version 1. parseWedding overrides this with
    // the stored counter (0 for records written before the guard).
    version: 1,
    lastSaveId: '',
  }
}

export function defaultQuestions(): RsvpQuestion[] {
  return [
    {
      id: 'dinner',
      eventId: 'ceremony',
      label: 'Dinner',
      type: 'choice',
      audience: 'adults',
      required: true,
      options: ['Prime rib', 'Wild salmon', 'Vegetarian risotto'],
    },
    {
      id: 'dietary',
      eventId: 'ceremony',
      label: 'Dietary needs',
      type: 'pills',
      audience: 'attending',
      required: false,
      options: DEFAULT_DIETARY_PILLS.map((pill) => pill.label),
      optionKinds: Object.fromEntries(
        DEFAULT_DIETARY_PILLS.map((pill) => [pill.label, pill.kind]),
      ),
    },
    {
      id: 'song',
      eventId: 'ceremony',
      label: 'What song gets you on the dance floor?',
      type: 'song',
      audience: 'attending',
      required: false,
      options: [],
    },
  ]
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function asFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true'
}

export function parseWedding(raw: unknown, slug: string): RsvpWedding | null {
  const record = asRecord(raw)
  if (!record) return null
  const base = blankWedding({
    slug,
    partnerOne: asText(record.partnerOne, 40),
    partnerTwo: asText(record.partnerTwo, 40),
    email: asText(record.email, 120),
    eventDate: asText(record.eventDate, 10),
    venue: asText(record.venue, 120),
    // A site keeps the price it was made at.
    priceCents:
      typeof record.priceCents === 'number' &&
      Number.isInteger(record.priceCents) &&
      record.priceCents >= 0 &&
      record.priceCents <= 100_000
        ? record.priceCents
        : STANDALONE_RSVP_CENTS,
    priceKind: record.priceKind === 'piper' ? 'piper' : 'standalone',
    inviteCode: asText(record.inviteCode, 12) || 'RSVP',
  })
  base.address = asText(record.address, 160)
  base.deadline = asText(record.deadline, 10)
  base.catererDeadline = asText(record.catererDeadline, 10)
  base.accessMode =
    record.accessMode === 'checkin' || record.accessMode === 'public'
      ? record.accessMode
      : 'code'
  base.showContact = asFlag(record.showContact)
  base.contactPhone = asText(record.contactPhone, 40)
  base.autoRemind = record.autoRemind === false ? false : true
  base.paid = asFlag(record.paid)
  base.theme = record.theme === 'light' ? 'light' : 'dark'
  base.template = parseTemplateId(record.template)
  base.photo = parsePhoto(record.photo)
  base.tint = parseTint(record.tint)
  base.emailTheme = parseEmailTheme(record.emailTheme)
  base.emailBorder = parseEmailBorder(record.emailBorder)
  base.wording = parseWording(record.wording)
  base.monogram = record.monogram === false ? false : true
  base.envelope = record.envelope === false ? false : true
  base.bookingSlug = asText(record.bookingSlug, 80)
  base.photoAlbumUrl = asText(record.photoAlbumUrl, 300)
  base.registryUrl = asText(record.registryUrl, 300)
  base.replyEmail = asText(record.replyEmail, 120)
  base.partnerEmail = asText(record.partnerEmail, 120)
  base.sample = asFlag(record.sample)
  base.rescue = asFlag(record.rescue)
  base.notes = Array.isArray(record.notes)
    ? record.notes.map((item) => asText(item, 160)).filter((item) => item)
    : []
  base.schedule = parseSchedule(record.schedule, base.schedule)
  base.events = parseEvents(record.events, base.events)
  base.parties = parseParties(record.parties)
  base.questions = parseQuestions(record.questions, base.questions)
  base.songStatus = parseSongStatus(record.songStatus)
  base.signInToken = asText(record.signInToken, 80)
  base.signInExpires = asText(record.signInExpires, 40)
  base.remindedOn = asText(record.remindedOn, 10)
  base.remindedIds = Array.isArray(record.remindedIds)
    ? record.remindedIds
        .map((item) => asText(item, 40))
        .filter((item) => item !== '')
    : []
  base.remindedManualAt = asText(record.remindedManualAt, 40)
  base.deadlineSummaryOn = asText(record.deadlineSummaryOn, 10)
  base.guestListDeletedOn = asText(record.guestListDeletedOn, 10)
  base.guestListReminderOn = asText(record.guestListReminderOn, 10)
  base.invitedAllAt = asText(record.invitedAllAt, 40)
  base.lastCatererExportAt = asText(record.lastCatererExportAt, 40)
  base.countsLockedAt = asText(record.countsLockedAt, 40)
  // The guard's counter. A record written before the guard existed
  // has no counter stored: it reads as the base version 0, and its
  // first guarded write lands as version 1 — no migration, nothing
  // rewritten until someone actually saves.
  base.version =
    typeof record.version === 'number' &&
    Number.isInteger(record.version) &&
    record.version >= 0
      ? record.version
      : 0
  base.lastSaveId = asText(record.lastSaveId, 80)
  // Old addresses, kept exactly as the rename left them: address-
  // shaped, deduplicated, never the current one, capped only as a
  // guard against a corrupt record.
  base.previousSlugs = Array.isArray(record.previousSlugs)
    ? [
        ...new Set(
          record.previousSlugs
            .map((item) => asText(item, 80).toLowerCase())
            .filter((item) => SLUG_SHAPE.test(item) && item !== slug),
        ),
      ].slice(0, PREVIOUS_SLUG_CAP)
    : []
  base.slug = slug
  return base
}

function parseSchedule(
  value: unknown,
  fallback: ScheduleItem[],
): ScheduleItem[] {
  if (!Array.isArray(value)) return fallback
  const items = value.flatMap((item) => {
    const record = asRecord(item)
    if (!record) return []
    const name = asText(record.name, 80)
    if (!name) return []
    return [
      {
        name,
        time: asText(record.time, 40),
        place: asText(record.place, 80),
        note: asText(record.note, 40),
      },
    ]
  })
  return items.length > 0 ? items : fallback
}

function parseEvents(value: unknown, fallback: RsvpEvent[]): RsvpEvent[] {
  if (!Array.isArray(value)) return fallback
  const items = value.flatMap((item) => {
    const record = asRecord(item)
    if (!record) return []
    const id = asText(record.id, 40)
    const name = asText(record.name, 80)
    if (!id || !name) return []
    return [
      {
        id,
        name,
        dateLabel: asText(record.dateLabel, 80),
        time: asText(record.time, 40),
        location: asText(record.location, 80),
        note: asText(record.note, 40),
        enabled: record.enabled === false ? false : true,
        asksMeal: asFlag(record.asksMeal),
        hidden: asFlag(record.hidden),
      },
    ]
  })
  return items.length > 0 ? items : fallback
}

function parseParties(value: unknown): RsvpParty[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    const record = asRecord(item)
    if (!record) return []
    const id = asText(record.id, 40)
    const token = asText(record.token, 80)
    const name = asText(record.name, 80)
    if (!id || !token || !name) return []
    const guests = parseGuests(record.guests)
    if (guests.length === 0) return []
    return [
      {
        id,
        name,
        email: asText(record.email, 120),
        note: asText(record.note, 400),
        seatingNote: asText(record.seatingNote, 400),
        gettingHome: parseGettingHome(record.gettingHome),
        token,
        lastRepliedAt: asText(record.lastRepliedAt, 40),
        phoneReply: asFlag(record.phoneReply),
        isTest: asFlag(record.isTest),
        replyOverwroteHandMarkAt: asText(record.replyOverwroteHandMarkAt, 40),
        handMarkSnapshot: parseHandMarkSnapshot(record.handMarkSnapshot),
        lateReplyAt: asText(record.lateReplyAt, 40),
        // Records written before the counter existed read as 0.
        replyRevision:
          typeof record.replyRevision === 'number' &&
          Number.isInteger(record.replyRevision) &&
          record.replyRevision >= 0
            ? record.replyRevision
            : 0,
        draftReply: parseHouseholdDraft(record.draftReply),
        plusOneAllowed: asFlag(record.plusOneAllowed),
        eventIds: Array.isArray(record.eventIds)
          ? record.eventIds
              .map((eventId) => asText(eventId, 40))
              .filter(Boolean)
          : [],
        guests,
      },
    ]
  })
}

function parseHandMarkSnapshot(value: unknown): HandMarkSnapshot | null {
  const record = asRecord(value)
  if (!record || !Array.isArray(record.guests)) return null
  const guests = record.guests.flatMap((item) => {
    const guest = asRecord(item)
    if (!guest) return []
    const id = asText(guest.id, 40)
    if (!id) return []
    return [
      {
        id,
        replies: parseReplies(guest.replies),
        meal: asText(guest.meal, 80),
      },
    ]
  })
  if (guests.length === 0) return null
  return { at: asText(record.at, 40), guests }
}

function parseHouseholdDraft(value: unknown): HouseholdDraft | null {
  const record = asRecord(value)
  if (!record || !Array.isArray(record.guests)) return null
  const guests = record.guests.flatMap((item) => {
    const guest = asRecord(item)
    if (!guest) return []
    const id = asText(guest.id, 40)
    if (!id) return []
    return [
      {
        id,
        replies: parseReplies(guest.replies),
        meal: asText(guest.meal, 80),
        dietary: Array.isArray(guest.dietary)
          ? guest.dietary.map((diet) => asText(diet, 40)).filter(Boolean)
          : [],
        dietaryNote: asText(guest.dietaryNote, 240),
        song: asText(guest.song, 180),
        plusOneName: '',
      },
    ]
  })
  const plusOnes = Array.isArray(record.plusOnes)
    ? record.plusOnes.flatMap((item) => {
        const extra = asRecord(item)
        if (!extra) return []
        const hostId = asText(extra.hostId, 40)
        if (!hostId) return []
        return [
          {
            id: asText(extra.id, 40),
            hostId,
            name: asText(extra.name, 80),
            meal: asText(extra.meal, 80),
            dietary: Array.isArray(extra.dietary)
              ? extra.dietary.map((diet) => asText(diet, 40)).filter(Boolean)
              : [],
            dietaryNote: asText(extra.dietaryNote, 240),
          },
        ]
      })
    : []
  return {
    email: asText(record.email, 120),
    note: asText(record.note, 400),
    seatingNote: asText(record.seatingNote, 400),
    gettingHome: parseGettingHome(record.gettingHome),
    guests,
    plusOnes,
  }
}

function parseGuests(value: unknown): RsvpGuest[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    const record = asRecord(item)
    if (!record) return []
    const id = asText(record.id, 40)
    const firstName = asText(record.firstName, 40)
    if (!id || !firstName) return []
    return [
      {
        id,
        firstName,
        lastName: asText(record.lastName, 40),
        altNames: Array.isArray(record.altNames)
          ? record.altNames.map((alt) => asText(alt, 40)).filter(Boolean)
          : [],
        isChild: asFlag(record.isChild),
        isPlusOne: asFlag(record.isPlusOne),
        plusOneAllowed: asFlag(record.plusOneAllowed),
        plusOneOf: asText(record.plusOneOf, 40),
        replies: parseReplies(record.replies),
        meal: asText(record.meal, 80),
        dietary: Array.isArray(record.dietary)
          ? record.dietary.map((diet) => asText(diet, 40)).filter(Boolean)
          : [],
        dietaryNote: asText(record.dietaryNote, 240),
        songTitle: asText(record.songTitle, 120),
        songArtist: asText(record.songArtist, 120),
      },
    ]
  })
}

function parseReplies(value: unknown): Record<string, RsvpStatus> {
  const record = asRecord(value)
  if (!record) return {}
  const replies: Record<string, RsvpStatus> = {}
  for (const [key, reply] of Object.entries(record)) {
    if (reply === 'attending' || reply === 'declined' || reply === 'pending') {
      replies[key.slice(0, 40)] = reply
    }
  }
  return replies
}

function parseQuestions(
  value: unknown,
  fallback: RsvpQuestion[],
): RsvpQuestion[] {
  if (!Array.isArray(value)) return fallback
  const items = value.flatMap((item) => {
    const record = asRecord(item)
    if (!record) return []
    const id = asText(record.id, 40)
    const label = asText(record.label, 120)
    if (!id || !label) return []
    const type: QuestionType =
      record.type === 'yesno' ||
      record.type === 'choice' ||
      record.type === 'pills' ||
      record.type === 'song' ||
      record.type === 'text'
        ? record.type
        : 'text'
    const audience: QuestionAudience =
      record.audience === 'attending' ||
      record.audience === 'adults' ||
      record.audience === 'out-of-town'
        ? record.audience
        : 'everyone'
    const options = Array.isArray(record.options)
      ? record.options.map((option) => asText(option, 40)).filter(Boolean)
      : []
    // A pills question carries each option's kind. Records written
    // before kinds existed have none stored: fill them from the
    // pinned default mapping, which reproduces exactly the
    // classification those records always rendered with — the
    // migration can strengthen nothing and weaken nothing. A kind
    // the couple's editor stored always wins over the mapping.
    let optionKinds: Record<string, PillKind> | undefined
    if (type === 'pills') {
      const stored = asRecord(record.optionKinds)
      optionKinds = {}
      for (const option of options) {
        const kind = stored?.[option]
        optionKinds[option] =
          kind === 'allergy' || kind === 'preference'
            ? kind
            : defaultPillKind(option)
      }
    }
    return [
      {
        id,
        eventId: asText(record.eventId, 40),
        label,
        type,
        audience,
        required: asFlag(record.required),
        options,
        ...(optionKinds ? { optionKinds } : {}),
      },
    ]
  })
  return items.length > 0 ? items : fallback
}

function parseSongStatus(value: unknown): Record<string, SongStatus> {
  const record = asRecord(value)
  if (!record) return {}
  const status: Record<string, SongStatus> = {}
  for (const [key, item] of Object.entries(record)) {
    if (item === 'queued' || item === 'must' || item === 'no') {
      status[key.slice(0, 160)] = item
    }
  }
  return status
}
