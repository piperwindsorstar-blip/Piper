import { isReviewDisplay } from './google-reviews.ts'
import type { ReviewDisplay, ReviewPage } from './google-reviews.ts'
import { createHash, randomBytes } from 'node:crypto'
import { query, queryBatch, usesEdgeBook } from '../db.server.ts'
import { weddingForBooking } from '../rsvp/model.ts'
import { listRsvps } from '../rsvp/store.server.ts'
import {
  chunkBase64,
  decodeBase64,
  encodeBase64,
  joinBase64,
} from '../rsvp/photo.ts'
import {
  galleryIncluded,
  galleryLinkOf,
  galleryNotSetUp,
  galleryRedirectDisplay,
  galleryQrMetaOf,
  parseGalleryLink,
} from './gallery-qr.ts'
import {
  cardColourwayOf,
  cardSizeOf,
  cardStyleOf,
} from '../portal/table-cards.ts'
import type {
  CardColourway,
  CardSizeId,
  CardStyleId,
} from '../portal/table-cards.ts'
import type { GalleryQrMeta } from './gallery-qr.ts'

/** A couple's B-Sides table-card picks, as the portal print page reads them. */
export type GalleryCardView = {
  /** The stored gallery QR is on file; the print page can run. */
  hasQr: boolean
  /**
   * A gallery link is stored, so the /g/<slug> redirect has a target
   * and the print page can run (the card's QR is generated from the
   * redirect, not the uploaded image).
   */
  hasLink: boolean
  /**
   * The typed link printed under the QR: the site's own redirect
   * address, never the HitchPics link itself ('' when no gallery
   * link is stored).
   */
  link: string
  style: CardStyleId
  colourway: CardColourway
  size: CardSizeId
}

/** The card picks off a booking row, defaults applied. */
function galleryCardOf(row: BookingRow): GalleryCardView {
  const stored = galleryLinkOf(row)
  return {
    hasQr: galleryQrMetaOf(row) !== null,
    hasLink: stored !== '',
    link: stored !== '' ? galleryRedirectDisplay(row.slug) : '',
    style: cardStyleOf(row.gallery_style),
    colourway: cardColourwayOf(row.gallery_colourway),
    size: cardSizeOf(row.gallery_size).id,
  }
}
import {
  assertBookableDate,
  assertBookableNames,
  cancelBooking,
  countedCents,
  dateIsTaken,
  figuresFor,
  invoiceBalance,
  markInvoiceSent,
  matchCustom,
  recordMoney,
  releaseBooking,
  SAVED_WEDDINGS,
  savedWeddingNote,
  voidInvoice,
} from './booking-rules.ts'
import type { BookingState, InvoiceState } from './booking-rules.ts'
import { longDate } from './dates.ts'
import { asLeadFit, asLeadStage } from './lead-ladder.ts'
import type { LeadFit, LeadStage } from './lead-ladder.ts'
import { isPackageId, PACKAGE_BUTTON_COPY, packageName } from './defaults.ts'
import { asExternalKind } from './external-dates.ts'
import type { ExternalDate } from './external-dates.ts'
import type { SavedVenue } from './venues.ts'
import type { PackageId } from './defaults.ts'
import { DESK_OWNER_EMAIL } from './desk-owner.ts'
import { HOME_BASE } from './home-base.ts'
import type { PackageOffer } from './packages.ts'
import {
  djArrivalTime,
  handshakeFacts,
  handshakeFactsChangedByBooking,
  handshakeFactsDiffer,
  essentialsPlanApplies,
  handshakeStateOf,
  isCeremonyPackage,
  isPlanLockedAt,
  contactToFill,
  mergeCoupleSave,
  openChangeRequests,
  parsePlanning,
  planAnomalies,
  planContentChanged,
  planningFromUnknown,
} from './planning.ts'
import type {
  HandshakeFacts,
  PlanAnomaly,
  Planning,
  PlanningSeed,
} from './planning.ts'
import { addressKey, travelFromKm } from './travel.ts'
import type { TravelProvider, TravelSource, TravelTier } from './travel.ts'
import { drivingKm } from './travel.server.ts'
import {
  findDuplicateReview,
  isReviewSource,
  parseExternalId,
  parseReviewLink,
  parseStars,
} from './reviews.ts'
import type {
  PublicReview,
  ReviewDraft,
  ReviewSource,
  ReviewView,
} from './reviews.ts'
import { masterDrafts, parseMaster } from '../portal/master.ts'
import { rankSuggestions, songsFromPlans } from '../portal/song-suggestions.ts'
import type { SongHit } from '../portal/song-search.ts'
import type { MasterMap } from '../portal/questions.ts'
import type { SongPlan } from '../portal/song-insights.ts'
import { listImportedSongPlans } from '../imported-plans.server.ts'
import { firstUnanswered, overallProgress } from '../portal/progress.ts'
import { forgetPublicSite } from './public-memory.ts'
import {
  holdLastDay,
  depositDueAfterHold,
  isBlockedDate,
  PACKAGE_CENTS,
  torontoToday,
} from '../piper/rules.ts'
import { pairNames } from './names.ts'
import { missingNumbers } from './show-numbers.ts'
import { cleanLineItems, parseLineItems, sameLineItems } from './line-items.ts'
import type { LineItem } from './line-items.ts'

/**
 * Table and column set-up only adds what is missing, so each step runs once per
 * server instance instead of on every request. On the live Worker every query is
 * a round trip to the Book, and repeating these on each desk load made the desk
 * take about ten seconds to open. A step that fails runs again next time.
 *
 * The "ran" mark is a plain flag, never the step's promise: a promise created
 * by one request can never settle in a later one on Cloudflare, so handing a
 * cached promise to the next request can wedge every load that waits on it.
 */
function once(step: () => Promise<void>): () => Promise<void> {
  let ran = false
  return async () => {
    if (ran) return
    await step()
    ran = true
  }
}

export type { ReviewView }

export type BotRole = 'reader' | 'writer' | 'ceo'

export type InvoiceView = {
  id: number
  slug: string
  status: InvoiceState['status']
  totalCents: number
  depositCents: number
  receivedCents: number
  balanceCents: number
}

export type BookingView = {
  id: number
  slug: string
  partnerOne: string
  partnerTwo: string
  email: string
  /** A second address for the couple; empty when there is none. */
  emailTwo: string
  /** A non-wedding event: planning is by email, with no couple's page. */
  nonWedding: boolean
  /** For a non-wedding event, its type (Private, Corporate…); empty otherwise. */
  eventType: string
  /** A non-wedding event's dates the client is told; empty when not set. */
  depositDueOn: string
  balanceDueOn: string
  /**
   * When the deposit is due: what Piper set for a non-wedding event, else 7
   * days after the hold starts. Null before the hold.
   */
  depositDue: string | null
  /** A non-wedding client's business name; empty when none. */
  businessName: string
  /** A non-wedding event's distance fee, set by hand. */
  distanceFeeCents: number
  /** Notes Piper adds to the invoice; the client sees them. */
  invoiceNote: string
  /** The show number, such as 26-01; empty for a test sample. */
  showNumber: string
  /** Custom invoice lines, in the order set. */
  lineItems: LineItem[]
  phone: string
  eventDate: string
  stagDate: string | null
  packageId: PackageId
  packageName: string
  withStag: boolean
  uplights: number
  venueKm: number[]
  venueName: string
  venueStreet: string
  venueTwoName: string
  venueTwoStreet: string
  sample: boolean
  status: BookingState['status']
  totalCents: number
  depositCents: number
  discountCents: number
  customTotalCents: number
  lockedTotal: boolean
  holdStartedOn: string | null
  holdLastDay: string | null
  /** The day the booking was made (YYYY-MM-DD); null when not on file. */
  bookedOn: string | null
  /** The day the booking was cancelled (YYYY-MM-DD); null while not cancelled. */
  cancelledOn: string | null
  stagReleased: boolean
  notes: string
  travel: TravelView
  /**
   * The booking's HitchPics gallery QR image metadata, or null when no
   * QR is stored. The bytes themselves are served from the gallery QR
   * route, never carried in this view.
   */
  galleryQr: GalleryQrMeta | null
  /** The gallery's short typed link ('' when not set). */
  galleryLink: string
  /** The couple's table-card picks for the portal print page. */
  galleryCard: GalleryCardView
  invoice: InvoiceView | null
}

/** Travel on a booking: what the desk shows and the bot API returns. */
export type TravelView = {
  /** One-way km to the main venue, to one decimal, or null. */
  km: number | null
  /** The travel fee in cents, or null when the distance is unknown. */
  feeCents: number | null
  tier: TravelTier | null
  hotel: boolean
  /** auto, manual, failed, or '' when not worked out yet. */
  source: TravelSource
  /** Which service worked an automatic distance out (ors or google); '' otherwise. */
  provider: TravelProvider | ''
  /** Why the last automatic try failed. */
  error: string
  /** The venue address changed since the distance was worked out. */
  stale: boolean
}

export type LeadView = {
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
  /** Piper has answered this inquiry; clears it from the badge and Today list. */
  responded: boolean
  /** Enquiry ladder stage (lead-ladder.ts); 'new' until someone moves it. */
  stage: LeadStage
  /** Fit tag: 'strong' | 'standard' | 'long', or '' when not tagged yet. */
  fit: LeadFit
  /** When the enquiry landed (ISO), for the cadence next-step line. */
  createdAt: string | null
  /** From the event form on /book; empty for older inquiries. */
  venueName?: string
  venueStreet?: string
}

export type PaymentView = {
  id: number
  invoiceId: number
  bookingId: number
  names: string
  cents: number
  note: string
  paidOn: string
  method: string
  /** Card HST collected on top of this payment; never booking money. */
  hstCents: number
  /** The card fee collected on top of this payment; never booking money. */
  feeCents: number
}

type BookingRow = {
  id: number
  slug: string
  partner_one: string
  partner_two: string
  email: string
  email_two?: string | null
  /** 1 for a non-wedding event: email-only planning, no couple's page. */
  non_wedding?: unknown
  event_type?: string | null
  deposit_due?: string | null
  business_name?: string | null
  distance_fee_cents?: unknown
  invoice_note?: string | null
  show_number?: string | null
  line_items?: string | null
  balance_due?: string | null
  phone: string
  event_date: string
  stag_date: string | null
  package_id: string
  with_stag: unknown
  uplights: unknown
  venue_km: unknown
  venue_name: string
  venue_street: string
  venue_two_name: string
  venue_two_street: string
  sample: unknown
  status: string
  total_cents: unknown
  deposit_cents: unknown
  discount_cents?: unknown
  custom_total_cents?: unknown
  locked_total?: unknown
  hold_started_on: string | null
  /** The day the booking was made (YYYY-MM-DD); null when not on file. */
  booked_on?: string | null
  /** The day the booking was cancelled (YYYY-MM-DD); null while not cancelled. */
  cancelled_on?: string | null
  /** HitchPics gallery QR metadata; the bytes live in their own rows. */
  gallery_qr_mime?: string | null
  gallery_qr_version?: string | null
  gallery_qr_bytes?: unknown
  /** The gallery's short typed link, printed under the QR. */
  gallery_link?: string | null
  /** Scans through the /g/<slug> redirect, and the last one's stamp. */
  gallery_scans?: unknown
  gallery_last_scan_at?: string | null
  /** The couple's table-card picks (style / colourway / size ids). */
  gallery_style?: string | null
  gallery_colourway?: string | null
  gallery_size?: string | null
  stag_released: unknown
  notes: string
  travel_km_tenths?: unknown
  travel_fee_cents?: unknown
  travel_hotel?: unknown
  travel_source?: string | null
  travel_provider?: string | null
  travel_address?: string | null
  travel_error?: string | null
}

type InvoiceRow = {
  id: number
  slug: string
  booking_id: number
  status: string
  total_cents: unknown
  deposit_cents: unknown
  received_cents: unknown
}

const STATUSES = new Set(['open', 'hold', 'booked', 'cancelled', 'released'])
const INVOICE_STATUSES = new Set(['draft', 'sent', 'void'])

function text(value: string, max: number, label: string): string {
  const trimmed = value.trim().slice(0, max)
  if (!trimmed) throw new Error(`${label} is required.`)
  return trimmed
}

function optional(value: string, max: number): string {
  return value.trim().slice(0, max)
}

function flag(value: unknown): boolean {
  return value === true || value === 't' || value === 'true' || value === 1
}

function whole(value: unknown, label: string): number {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(number)) throw new Error(`${label} is a whole number.`)
  return number
}

function asPackage(value: string): PackageId {
  if (!isPackageId(value)) throw new Error('Choose a package.')
  return value
}

function leadPackage(value: string): string {
  const label = value.trim()
  if (isPackageId(label)) return label
  if (!label || label.length > 80) throw new Error('Choose a package.')
  return label
}

function asStatus(value: string): BookingState['status'] {
  if (!STATUSES.has(value)) throw new Error('That status is not on the book.')
  return value as BookingState['status']
}

function asInvoiceStatus(value: string): InvoiceState['status'] {
  if (!INVOICE_STATUSES.has(value))
    throw new Error('That invoice status is not on the book.')
  return value as InvoiceState['status']
}

export function parseKm(value: unknown): number[] {
  const parsed =
    typeof value === 'string' ? (JSON.parse(value) as unknown) : value
  if (!Array.isArray(parsed)) throw new Error('Travel is a list of kilometres.')
  if (parsed.length > 2) throw new Error('Two venues maximum.')
  return parsed.map((item) => {
    const km = typeof item === 'number' ? item : Number(item)
    if (!Number.isFinite(km) || km < 0)
      throw new Error('Distance is a number of kilometres.')
    return km
  })
}

function slug(): string {
  return randomBytes(9).toString('base64url')
}

function toState(row: BookingRow): BookingState {
  return {
    partnerOne: row.partner_one,
    partnerTwo: row.partner_two,
    eventDate: row.event_date,
    stagDate: row.stag_date,
    packageId: asPackage(row.package_id),
    withStag: flag(row.with_stag),
    uplights: whole(row.uplights, 'Uplight count'),
    venueKm: parseKm(row.venue_km),
    venueName: row.venue_name,
    venueStreet: row.venue_street,
    sample: flag(row.sample),
    status: asStatus(row.status),
    totalCents: whole(row.total_cents, 'Total'),
    depositCents: whole(row.deposit_cents, 'Deposit'),
    discountCents: whole(row.discount_cents ?? 0, 'Discount'),
    customTotalCents: whole(row.custom_total_cents ?? 0, 'Custom price'),
    lockedTotal: flag(row.locked_total),
    lineItems: parseLineItems(row.line_items),
    holdStartedOn: row.hold_started_on,
    stagReleased: flag(row.stag_released),
    ...travelPricing(row),
  }
}

function travelSourceOf(row: BookingRow): TravelSource {
  const value = row.travel_source ?? ''
  return value === 'auto' || value === 'manual' || value === 'failed'
    ? value
    : ''
}

function travelProviderOf(row: BookingRow): TravelProvider | '' {
  const value = row.travel_provider ?? ''
  return value === 'ors' || value === 'google' ? value : ''
}

function nullableWhole(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(number) : null
}

/**
 * What travel the price uses. Worked-out or hand-set travel prices the main
 * venue; a failed lookup prices no travel yet; a booking never worked out
 * keeps the older typed kilometres.
 */
function travelPricing(row: BookingRow): {
  travel?: { cents: number; hotel: boolean } | null
  secondVenue?: boolean
} {
  const source = travelSourceOf(row)
  if (source === '') return {}
  const fee = nullableWhole(row.travel_fee_cents)
  return {
    travel:
      source === 'failed' || fee == null
        ? null
        : { cents: fee, hotel: flag(row.travel_hotel) },
    secondVenue: Boolean(
      (row.venue_two_name ?? '').trim() || (row.venue_two_street ?? '').trim(),
    ),
  }
}

function travelViewOf(row: BookingRow): TravelView {
  const source = travelSourceOf(row)
  const tenths = nullableWhole(row.travel_km_tenths)
  const km = tenths == null ? null : tenths / 10
  const feeCents = nullableWhole(row.travel_fee_cents)
  const figure = km == null ? null : travelFromKm(km, asPackage(row.package_id))
  return {
    km,
    feeCents,
    tier: figure?.tier ?? null,
    hotel: flag(row.travel_hotel),
    source,
    provider: travelProviderOf(row),
    error: row.travel_error ?? '',
    stale:
      (source === 'auto' || source === 'failed') &&
      (row.travel_address ?? '') !== addressKey(row.venue_street ?? ''),
  }
}

function toInvoice(row: InvoiceRow): InvoiceState {
  return {
    status: asInvoiceStatus(row.status),
    totalCents: whole(row.total_cents, 'Total'),
    depositCents: whole(row.deposit_cents, 'Deposit'),
    receivedCents: whole(row.received_cents, 'Received'),
  }
}

function toInvoiceView(row: InvoiceRow): InvoiceView {
  const invoice = toInvoice(row)
  return {
    id: row.id,
    slug: row.slug,
    status: invoice.status,
    totalCents: invoice.totalCents,
    depositCents: invoice.depositCents,
    receivedCents: invoice.receivedCents,
    balanceCents: invoiceBalance(invoice),
  }
}

function toView(row: BookingRow, invoice: InvoiceRow | null): BookingView {
  const state = toState(row)
  return {
    id: row.id,
    slug: row.slug,
    partnerOne: state.partnerOne,
    partnerTwo: state.partnerTwo,
    email: row.email,
    emailTwo: (row.email_two ?? '').trim(),
    nonWedding: flag(row.non_wedding),
    eventType: (row.event_type ?? '').trim(),
    depositDueOn: (row.deposit_due ?? '').trim(),
    depositDue:
      (flag(row.non_wedding) && (row.deposit_due ?? '').trim()) ||
      (state.holdStartedOn
        ? depositDueAfterHold(state.holdStartedOn, state.eventDate)
        : null),
    balanceDueOn: (row.balance_due ?? '').trim(),
    businessName: (row.business_name ?? '').trim(),
    distanceFeeCents: Math.max(0, Number(row.distance_fee_cents ?? 0) || 0),
    invoiceNote: (row.invoice_note ?? '').trim(),
    showNumber: flag(row.sample) ? '' : (row.show_number ?? '').trim(),
    phone: row.phone,
    eventDate: state.eventDate,
    stagDate: state.stagDate,
    packageId: state.packageId,
    packageName: packageName(state.packageId),
    withStag: state.withStag,
    uplights: state.uplights,
    venueKm: state.venueKm,
    venueName: state.venueName,
    venueStreet: state.venueStreet,
    venueTwoName: row.venue_two_name,
    venueTwoStreet: row.venue_two_street,
    sample: state.sample,
    status: state.status,
    totalCents: state.totalCents,
    depositCents: state.depositCents,
    discountCents: state.discountCents,
    customTotalCents: state.customTotalCents ?? 0,
    lockedTotal: state.lockedTotal ?? false,
    lineItems: state.lineItems ?? [],
    holdStartedOn: state.holdStartedOn,
    holdLastDay: state.holdStartedOn
      ? holdLastDay(state.holdStartedOn, state.eventDate)
      : null,
    bookedOn: (row.booked_on ?? '').trim() || null,
    cancelledOn: (row.cancelled_on ?? '').trim() || null,
    stagReleased: state.stagReleased,
    notes: row.notes,
    travel: travelViewOf(row),
    galleryQr: galleryQrMetaOf(row),
    galleryLink: galleryLinkOf(row),
    galleryCard: galleryCardOf(row),
    invoice: invoice ? toInvoiceView(invoice) : null,
  }
}

const ensurePlanningColumn = once(ensurePlanningColumnStep)
async function ensurePlanningColumnStep(): Promise<void> {
  try {
    await query('SELECT planning FROM bookings LIMIT 0')
  } catch {
    await query(
      `ALTER TABLE bookings ADD COLUMN planning text NOT NULL DEFAULT ''`,
    )
  }
}

const ensureDiscountColumn = once(ensureDiscountColumnStep)
async function ensureDiscountColumnStep(): Promise<void> {
  try {
    await query('SELECT discount_cents FROM bookings LIMIT 0')
  } catch {
    try {
      await query(
        'ALTER TABLE bookings ADD COLUMN discount_cents integer NOT NULL DEFAULT 0',
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!/duplicate column|already exists/i.test(message)) throw error
    }
  }
}

const ensureCustomColumns = once(ensureCustomColumnsStep)
async function ensureCustomColumnsStep(): Promise<void> {
  for (const [name, definition] of [
    ['custom_total_cents', 'integer NOT NULL DEFAULT 0'],
    ['locked_total', 'boolean NOT NULL DEFAULT false'],
    // The couple's second email: booking, invoice, receipt and reminder emails go to both.
    ['email_two', "text NOT NULL DEFAULT ''"],
    // Non-wedding events plan by email: no couple's page, passcode or reminders.
    ['non_wedding', 'integer NOT NULL DEFAULT 0'],
    // A non-wedding event's type: Private, Corporate, Community & Charity, Club night.
    ['event_type', "text NOT NULL DEFAULT ''"],
    // A non-wedding event's deposit and balance due dates (YYYY-MM-DD or '').
    ['deposit_due', "text NOT NULL DEFAULT ''"],
    ['balance_due', "text NOT NULL DEFAULT ''"],
    // A non-wedding client's business name.
    ['business_name', "text NOT NULL DEFAULT ''"],
    // A non-wedding event's distance fee, set by hand.
    ['distance_fee_cents', 'integer NOT NULL DEFAULT 0'],
    // Notes on the invoice, written by Piper and shown to the client.
    ['invoice_note', "text NOT NULL DEFAULT ''"],
    // The show number, such as 26-01: event year and its running count.
    ['show_number', "text NOT NULL DEFAULT ''"],
    // Custom invoice lines as JSON: [{ label, cents }], in the order set.
    ['line_items', "text NOT NULL DEFAULT '[]'"],
    // The day the booking was made (YYYY-MM-DD); null until it is known.
    // The mid-way touch reminder is anchored to it.
    ['booked_on', 'text'],
    // The day the booking was cancelled (YYYY-MM-DD); null while it is
    // not cancelled. The guest-list deletion clock counts from it for a
    // cancelled booking (Dec 19, 2026 ruling).
    ['cancelled_on', 'text'],
    // Retired Dec 20, 2026 with the anniversary-playlist feature: the
    // column stays so answers couples already gave (1 yes, 0 no, null
    // unanswered) remain on file untouched. Nothing reads or writes it.
    ['anniversary_playlist', 'integer'],
  ] as const) {
    try {
      await query(`SELECT ${name} FROM bookings LIMIT 0`)
    } catch {
      try {
        await query(`ALTER TABLE bookings ADD COLUMN ${name} ${definition}`)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!/duplicate column|already exists/i.test(message)) throw error
      }
    }
  }
}

const ensurePaymentColumns = once(ensurePaymentColumnsStep)
async function ensurePaymentColumnsStep(): Promise<void> {
  for (const [name, definition] of [
    ['paid_on', "text NOT NULL DEFAULT ''"],
    ['method', "text NOT NULL DEFAULT ''"],
    ['hst_cents', 'integer NOT NULL DEFAULT 0'],
    ['fee_cents', 'integer NOT NULL DEFAULT 0'],
  ] as const) {
    try {
      await query(`SELECT ${name} FROM payments LIMIT 0`)
    } catch {
      try {
        await query(`ALTER TABLE payments ADD COLUMN ${name} ${definition}`)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!/duplicate column|already exists/i.test(message)) throw error
      }
    }
  }
}

let travelColumnsReady = false

/** The travel columns on bookings, added once per Worker. */
async function ensureTravelColumns(): Promise<void> {
  if (travelColumnsReady) return
  try {
    await query('SELECT travel_source FROM bookings LIMIT 0')
    travelColumnsReady = true
    return
  } catch {
    // Missing: add them below.
  }
  for (const [name, definition] of [
    ['travel_km_tenths', 'integer'],
    ['travel_fee_cents', 'integer'],
    ['travel_hotel', 'integer NOT NULL DEFAULT 0'],
    ['travel_source', "text NOT NULL DEFAULT ''"],
    ['travel_provider', "text NOT NULL DEFAULT ''"],
    ['travel_address', "text NOT NULL DEFAULT ''"],
    ['travel_error', "text NOT NULL DEFAULT ''"],
  ] as const) {
    try {
      await query(`ALTER TABLE bookings ADD COLUMN ${name} ${definition}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!/duplicate column|already exists/i.test(message)) throw error
    }
  }
  travelColumnsReady = true
}

async function bookingRows(): Promise<BookingRow[]> {
  await ensurePlanningColumn()
  await ensureDiscountColumn()
  await ensureCustomColumns()
  await ensureTravelColumns()
  return query<BookingRow>('SELECT * FROM bookings ORDER BY id DESC')
}

async function invoiceFor(bookingId: number): Promise<InvoiceRow | null> {
  const rows = await query<InvoiceRow>(
    'SELECT * FROM invoices WHERE booking_id = $1',
    [bookingId],
  )
  return rows.at(0) ?? null
}

async function bookingRow(id: number): Promise<BookingRow> {
  await ensureDiscountColumn()
  await ensureCustomColumns()
  await ensureTravelColumns()
  const rows = await query<BookingRow>('SELECT * FROM bookings WHERE id = $1', [
    id,
  ])
  const row = rows.at(0)
  if (!row) throw new Error('That booking is not on the book.')
  return row
}

/** A booking and its invoice in one Book call. */
async function bookingAndInvoice(
  id: number,
): Promise<{ row: BookingRow; invoice: InvoiceRow | null }> {
  await ensureDiscountColumn()
  await ensureCustomColumns()
  await ensureTravelColumns()
  const [rows, invoices] = await queryBatch([
    { sql: 'SELECT * FROM bookings WHERE id = $1', params: [id] },
    { sql: 'SELECT * FROM invoices WHERE booking_id = $1', params: [id] },
  ])
  const row = (rows as BookingRow[]).at(0)
  if (!row) throw new Error('That booking is not on the book.')
  return { row, invoice: (invoices as InvoiceRow[]).at(0) ?? null }
}

async function viewOf(id: number): Promise<BookingView> {
  const { row, invoice } = await bookingAndInvoice(id)
  return present(toView(row, invoice))
}

async function states(): Promise<BookingState[]> {
  const rows = await bookingRows()
  return rows.map(toState)
}

const DISMISSED_TABLE = `CREATE TABLE IF NOT EXISTS dismissed_weddings (
  event_date text NOT NULL,
  partner_one text NOT NULL,
  partner_two text NOT NULL,
  PRIMARY KEY (event_date, partner_one, partner_two)
)`

/** Dates Piper blocks off for personal reasons: never open to anyone. */
const BLOCKED_TABLE = `CREATE TABLE IF NOT EXISTS blocked_dates (
  event_date text PRIMARY KEY,
  note text NOT NULL DEFAULT ''
)`

/** True (or 'blocked', for a date Piper blocked off) when the day is not free. */
async function dateTakenByOthers(
  day: string,
  exceptId: number | null,
): Promise<boolean | 'blocked'> {
  const results = await queryBatch([
    { sql: DISMISSED_TABLE },
    {
      sql: `SELECT partner_one, partner_two FROM dismissed_weddings
            WHERE event_date = $1`,
      params: [day],
    },
    {
      sql: 'SELECT id FROM external_dates WHERE event_date = $1 AND released = 0',
      params: [day],
    },
    {
      sql: 'SELECT * FROM bookings WHERE event_date = $1 OR stag_date = $1',
      params: [day],
    },
    { sql: BLOCKED_TABLE },
    {
      sql: 'SELECT event_date FROM blocked_dates WHERE event_date = $1',
      params: [day],
    },
  ])
  const dismissed = results[1] as { partner_one: string; partner_two: string }[]
  const externals = results[2] as { id: number }[]
  const bookings = results[3] as BookingRow[]
  if ((results[5] as unknown[]).length > 0) return 'blocked'
  if (externals.length > 0) return true
  const saved = SAVED_WEDDINGS.find((wedding) => wedding.date === day)
  if (saved) {
    const [one, two] = savedNames(saved.partnerOne, saved.partnerTwo)
    const gone = dismissed.some(
      (row) => row.partner_one === one && row.partner_two === two,
    )
    const ownRow =
      exceptId != null &&
      bookings.some(
        (row) =>
          row.id === exceptId &&
          savedNames(row.partner_one, row.partner_two)[0] === one &&
          savedNames(row.partner_one, row.partner_two)[1] === two,
      )
    if (!gone && !ownRow) return true
  }
  const others = bookings.filter((row) => row.id !== exceptId).map(toState)
  return dateIsTaken(others, day)
}

async function guardIdentity(
  partnerOne: string,
  partnerTwo: string,
  eventDate: string,
  stagDate: string | null,
) {
  assertBookableNames(partnerOne, partnerTwo)
  assertBookableDate(eventDate, stagDate)
  const saved = savedWeddingFor(partnerOne, partnerTwo, eventDate)
  if (!saved) return
  if (await isSavedWeddingDismissed(saved)) return
  throw new Error('That wedding is already on the book.')
}

export type BookingInput = {
  partnerOne: string
  partnerTwo: string
  email: string
  emailTwo?: string
  nonWedding?: boolean
  eventType?: string
  depositDueOn?: string
  balanceDueOn?: string
  businessName?: string
  distanceFeeCents?: number
  /** Custom invoice lines; left out on an update, the saved lines stay. */
  lineItems?: unknown
  phone: string
  eventDate: string
  stagDate: string | null
  packageId: string
  withStag: boolean
  uplights: number
  venueKm: number[]
  venueName: string
  venueStreet: string
  venueTwoName: string
  venueTwoStreet: string
  sample: boolean
  notes: string
  discountCents?: number
  customTotalCents?: number
  customDepositCents?: number
  lockedTotal?: boolean
}

function discountAmount(value: number | undefined): number {
  const amount = value ?? 0
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error('The discount is a whole amount.')
  }
  return amount
}

function wholeOrZero(value: number | undefined): number {
  const amount = value ?? 0
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error('Money is whole cents.')
  }
  return amount
}

function normalize(input: BookingInput) {
  const partnerOne = text(input.partnerOne, 80, 'The first name')
  // A non-wedding event is booked under one contact name.
  const partnerTwo = input.nonWedding
    ? optional(input.partnerTwo, 80)
    : text(input.partnerTwo, 80, 'The second name')
  const packageId = asPackage(input.packageId)
  const withStag = packageId === 'full' && input.withStag
  if (input.withStag && packageId !== 'full') {
    throw new Error('A stag is added to the full wedding day.')
  }
  const stagDate = withStag && input.stagDate ? input.stagDate : null
  if (withStag && !stagDate) throw new Error('A stag needs its own date.')
  const eventDate = input.eventDate
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate))
    throw new Error(
      input.nonWedding ? 'Choose the event date.' : 'Choose a wedding date.',
    )
  if (stagDate && !/^\d{4}-\d{2}-\d{2}$/.test(stagDate))
    throw new Error('Choose a stag date.')
  const venueKm = parseKm(input.venueKm)
  const uplights = input.uplights
  if (!Number.isInteger(uplights) || uplights < 0)
    throw new Error('Uplight count is a whole number.')
  return {
    partnerOne,
    partnerTwo,
    email: optional(input.email, 120),
    phone: optional(input.phone, 40),
    eventDate,
    stagDate,
    packageId,
    withStag,
    uplights,
    venueKm,
    venueName: optional(input.venueName, 160),
    venueStreet: optional(input.venueStreet, 160),
    venueTwoName: optional(input.venueTwoName, 160),
    venueTwoStreet: optional(input.venueTwoStreet, 160),
    sample: input.sample,
    notes: optional(input.notes, 2000),
    discountCents: discountAmount(input.discountCents),
    customTotalCents: wholeOrZero(input.customTotalCents),
    // A non-wedding event with no deposit typed stays unset, so the 30% rule decides.
    customDepositCents:
      input.nonWedding && input.customDepositCents === undefined
        ? undefined
        : wholeOrZero(input.customDepositCents),
    lockedTotal: input.lockedTotal ?? false,
    nonWedding: input.nonWedding ?? false,
    distanceFeeCents: input.nonWedding
      ? wholeOrZero(input.distanceFeeCents)
      : 0,
    lineItems:
      input.lineItems === undefined
        ? undefined
        : cleanLineItems(input.lineItems),
  }
}

async function saveBooking(
  id: number,
  state: BookingState,
  invoice: InvoiceState | null,
) {
  // The day a booking flips to booked is the day it was made, for the
  // mid-way touch: stamp booked_on on the flip itself, and never after —
  // a booking already on the book as booked keeps the date it has (or
  // stays without one, which keeps it out of the mid-way touch).
  // The same flip discipline stamps cancelled_on: the guest-list
  // deletion clock counts from the cancellation day, so the flip into
  // cancelled records it, a booking that stays cancelled keeps it, and
  // leaving cancelled clears it.
  await ensureCustomColumns()
  // The before-row is read only on the two flips that need it: into
  // booked (the booked_on stamp) and into cancelled (keeping or
  // stamping cancelled_on). Every other save writes cancelled_on
  // clear without a read, so an ordinary edit costs no extra call.
  const before =
    state.status === 'booked' || state.status === 'cancelled'
      ? (
          await query<{
            status: string
            booked_on: string | null
            cancelled_on: string | null
          }>(
            'SELECT status, booked_on, cancelled_on FROM bookings WHERE id = $1',
            [id],
          )
        ).at(0)
      : undefined
  let bookedOn: string | null = null
  if (
    state.status === 'booked' &&
    before &&
    before.status !== 'booked' &&
    !(before.booked_on ?? '').trim()
  ) {
    bookedOn = torontoToday()
  }
  let cancelledOn: string | null = null
  if (state.status === 'cancelled' && before) {
    const kept = (before.cancelled_on ?? '').trim()
    cancelledOn =
      kept || (before.status !== 'cancelled' ? torontoToday() : null)
  }
  await query(
    `UPDATE bookings SET
      status = $1, total_cents = $2, deposit_cents = $3, hold_started_on = $4, stag_released = $5,
      booked_on = COALESCE($7, booked_on), cancelled_on = $8
     WHERE id = $6`,
    [
      state.status,
      state.totalCents,
      state.depositCents,
      state.holdStartedOn,
      state.stagReleased,
      id,
      bookedOn,
      cancelledOn,
    ],
  )
  if (!invoice) return
  await query(
    `UPDATE invoices SET status = $1, total_cents = $2, deposit_cents = $3, received_cents = $4
     WHERE booking_id = $5`,
    [
      invoice.status,
      invoice.totalCents,
      invoice.depositCents,
      invoice.receivedCents,
      id,
    ],
  )
}

async function ensureDateFree(
  eventDate: string,
  stagDate: string | null,
  stagReleased: boolean,
  exceptId: number | null,
) {
  const taken = await dateTakenByOthers(eventDate, exceptId)
  if (taken === 'blocked')
    throw new Error('You blocked that date off. Unblock it first.')
  if (taken) throw new Error('That wedding date is already held.')
  if (
    stagDate &&
    !stagReleased &&
    (await dateTakenByOthers(stagDate, exceptId))
  ) {
    throw new Error('That stag date is already held.')
  }
}

const SAVED_DEPOSIT_NOTE = 'Deposit cleared on the previous book.'

async function savedWeddingId(
  wedding: (typeof SAVED_WEDDINGS)[number],
): Promise<number | null> {
  const rows = await query<{ id: number }>(
    `SELECT id FROM bookings
     WHERE event_date = $1
       AND (
         (lower(partner_one) = lower($2) AND lower(partner_two) = lower($3))
         OR (lower(partner_one) = lower($3) AND lower(partner_two) = lower($2))
       )`,
    [wedding.date, wedding.partnerOne, wedding.partnerTwo],
  )
  const id = rows.at(0)?.id
  return id == null ? null : whole(id, 'Booking')
}

async function ensureSavedInvoice(
  bookingId: number,
  wedding: (typeof SAVED_WEDDINGS)[number],
): Promise<void> {
  const existing = await query<{ id: number }>(
    'SELECT id FROM invoices WHERE booking_id = $1',
    [bookingId],
  )
  let invoiceId = existing.at(0)?.id
  if (invoiceId == null) {
    const inserted = await query<{ id: number }>(
      `INSERT INTO invoices (slug, booking_id, status, total_cents, deposit_cents, received_cents)
       SELECT $1, $2, 'sent', $3, $4, $5
       WHERE NOT EXISTS (SELECT 1 FROM invoices WHERE booking_id = $2)
       RETURNING id`,
      [
        slug(),
        bookingId,
        wedding.totalCents,
        wedding.depositClearedCents,
        wedding.depositClearedCents,
      ],
    )
    invoiceId = inserted.at(0)?.id
    if (invoiceId == null) {
      const again = await query<{ id: number }>(
        'SELECT id FROM invoices WHERE booking_id = $1',
        [bookingId],
      )
      invoiceId = again.at(0)?.id
    }
  }
  if (invoiceId == null) return
  await query(
    `INSERT INTO payments (invoice_id, cents, note)
     SELECT $1, $2, $3
     WHERE NOT EXISTS (
       SELECT 1 FROM payments WHERE invoice_id = $1 AND note = $3
     )`,
    [invoiceId, wedding.depositClearedCents, SAVED_DEPOSIT_NOTE],
  )
}

/** Copies the four booked weddings onto this book once. A deleted one stays deleted. */
/**
 * The four saved weddings are checked once per server instance, not on every
 * desk load: each check was several round trips to the Book per wedding.
 * Deleting one marks it dismissed, so it never needs putting back mid-run.
 */
export const ensureSavedWeddings = once(ensureSavedWeddingsStep)
async function ensureSavedWeddingsStep(): Promise<void> {
  for (const wedding of SAVED_WEDDINGS) {
    if (await isSavedWeddingDismissed(wedding)) continue
    let id = await savedWeddingId(wedding)
    if (id == null) {
      await ensureCustomColumns()
      const inserted = await query<{ id: number }>(
        `INSERT INTO bookings (
          slug, partner_one, partner_two, email, phone, event_date, stag_date, package_id, with_stag,
          uplights, venue_km, venue_name, venue_street, venue_two_name, venue_two_street, sample,
          status, total_cents, deposit_cents, hold_started_on, stag_released, notes,
          custom_total_cents, locked_total
        )
        SELECT $1, $2, $3, '', '', $4, NULL, 'custom', $9,
          0, '[]', $5, '', '', '', $10,
          'booked', $6, $7, NULL, $11, $8,
          $6, true
        WHERE NOT EXISTS (
          SELECT 1 FROM bookings
          WHERE event_date = $4
            AND (
              (lower(partner_one) = lower($2) AND lower(partner_two) = lower($3))
              OR (lower(partner_one) = lower($3) AND lower(partner_two) = lower($2))
            )
        )
        RETURNING id`,
        [
          slug(),
          wedding.partnerOne,
          wedding.partnerTwo,
          wedding.date,
          wedding.venueName,
          wedding.totalCents,
          wedding.depositClearedCents,
          savedWeddingNote(wedding),
          false,
          false,
          false,
        ],
      )
      id = inserted.at(0)?.id ?? (await savedWeddingId(wedding))
    }
    if (id == null) continue
    // Bookings 1-4 are Custom and locked: their agreed totals, deposits,
    // payments, and status never move.
    await ensureCustomColumns()
    await query(
      `UPDATE bookings
       SET package_id = 'custom', custom_total_cents = $1, locked_total = true
       WHERE id = $2 AND total_cents = $1`,
      [wedding.totalCents, id],
    )
    await ensureSavedInvoice(id, wedding)
  }
}

/** Gives every booking without a show number (or one from another year) its number. */
async function numberShows(): Promise<void> {
  await ensureCustomColumns()
  const rows = await query<{
    id: number
    event_date: string
    sample: unknown
    show_number: string | null
  }>('SELECT id, event_date, sample, show_number FROM bookings')
  const next = missingNumbers(
    rows.map((row) => ({
      id: row.id,
      eventDate: row.event_date,
      sample: flag(row.sample),
      showNumber: (row.show_number ?? '').trim(),
    })),
  )
  for (const row of next) {
    await query('UPDATE bookings SET show_number = $1 WHERE id = $2', [
      row.showNumber,
      row.id,
    ])
  }
}

const numberShowsOnce = once(numberShows)

export async function listBookings(): Promise<BookingView[]> {
  await ensureSavedWeddings()
  await numberShowsOnce()
  const rows = await bookingRows()
  const invoices = await query<InvoiceRow>('SELECT * FROM invoices')
  const byBooking = new Map(invoices.map((row) => [row.booking_id, row]))
  const offers = await listPackageOffers()
  return rows.map((row) =>
    namedView(toView(row, byBooking.get(row.id) ?? null), offers),
  )
}

const ensureVenues = once(ensureVenuesStep)
async function ensureVenuesStep(): Promise<void> {
  const definition = usesEdgeBook()
    ? `id integer PRIMARY KEY AUTOINCREMENT,
      name text NOT NULL,
      street text NOT NULL DEFAULT ''`
    : `id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name text NOT NULL,
      street text NOT NULL DEFAULT ''`
  await query(`CREATE TABLE IF NOT EXISTS venues (${definition})`)
  await query(
    'CREATE UNIQUE INDEX IF NOT EXISTS venues_name_key ON venues (lower(name))',
  )
  await query(
    `CREATE TABLE IF NOT EXISTS hidden_venues (
      name text PRIMARY KEY
    )`,
  )
}

async function venueRow(name: string): Promise<SavedVenue | null> {
  await ensureVenues()
  const rows = await query<{ id: number; name: string; street: string }>(
    'SELECT id, name, street FROM venues WHERE lower(name) = lower($1)',
    [name.trim()],
  )
  const row = rows.at(0)
  if (!row) return null
  return { id: whole(row.id, 'Venue'), name: row.name, street: row.street }
}

async function showVenue(name: string): Promise<void> {
  await ensureVenues()
  await query('DELETE FROM hidden_venues WHERE name = $1', [
    name.trim().toLowerCase(),
  ])
}

async function rememberVenue(name: string, street: string): Promise<void> {
  const cleanName = optional(name, 160)
  if (!cleanName) return
  const cleanStreet = optional(street, 160)
  await ensureVenues()
  // One Book call: show it again, add it if new, take a newer street.
  await queryBatch([
    {
      sql: 'DELETE FROM hidden_venues WHERE name = $1',
      params: [cleanName.toLowerCase()],
    },
    {
      sql: 'INSERT INTO venues (name, street) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      params: [cleanName, cleanStreet],
    },
    {
      sql: "UPDATE venues SET name = $1, street = $2 WHERE lower(name) = lower($1) AND $2 <> '' AND street <> $2",
      params: [cleanName, cleanStreet],
    },
  ])
}

/**
 * Every venue a booking, an outside date or a saved wedding names is on the
 * venue list. One Book call reads it all; only missing venues are written.
 */
async function seedKnownVenues(): Promise<VenueRowLite[]> {
  await ensureVenues()
  await ensureExternalDates()
  const [bookings, externals, venues, hidden] = (await queryBatch([
    {
      sql: 'SELECT venue_name, venue_street, venue_two_name, venue_two_street FROM bookings',
    },
    {
      sql: 'SELECT venue_name, venue_street, venue_two_name, venue_two_street FROM external_dates',
    },
    { sql: 'SELECT id, name, street FROM venues ORDER BY lower(name), id' },
    { sql: 'SELECT name FROM hidden_venues' },
  ])) as [VenuePair[], VenuePair[], VenueRowLite[], { name: string }[]]
  const hiddenNames = new Set(
    hidden.map((row) => row.name.trim().toLowerCase()),
  )
  const known = new Map(
    venues.map((row) => [row.name.trim().toLowerCase(), { ...row }]),
  )
  const writes: { sql: string; params: unknown[] }[] = []
  const candidates: [string, string][] = [
    ...[...bookings, ...externals].flatMap((row): [string, string][] => [
      [row.venue_name, row.venue_street],
      [row.venue_two_name, row.venue_two_street],
    ]),
    ...SAVED_WEDDINGS.map((wedding): [string, string] => [
      wedding.venueName,
      '',
    ]),
  ]
  for (const [name, street] of candidates) {
    const cleanName = optional(name, 160)
    if (!cleanName) continue
    const key = cleanName.toLowerCase()
    if (hiddenNames.has(key)) continue
    const cleanStreet = optional(street, 160)
    const existing = known.get(key)
    if (!existing) {
      known.set(key, { id: 0, name: cleanName, street: cleanStreet })
      writes.push({
        // Two requests can seed the same venue at once; the second one is a no-op.
        sql: 'INSERT INTO venues (name, street) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        params: [cleanName, cleanStreet],
      })
    } else if (!existing.street && cleanStreet) {
      existing.street = cleanStreet
      writes.push({
        sql: 'UPDATE venues SET street = $1 WHERE lower(name) = lower($2)',
        params: [cleanStreet, existing.name],
      })
    }
  }
  if (writes.length === 0) return venues
  const results = await queryBatch([
    ...writes,
    { sql: 'SELECT id, name, street FROM venues ORDER BY lower(name), id' },
  ])
  return results.at(-1) as VenueRowLite[]
}

type VenuePair = {
  venue_name: string
  venue_street: string
  venue_two_name: string
  venue_two_street: string
}

type VenueRowLite = { id: number; name: string; street: string }

export async function listVenues(): Promise<SavedVenue[]> {
  const rows = await seedKnownVenues()
  return rows.map((row) => ({
    id: whole(row.id, 'Venue'),
    name: row.name,
    street: row.street,
  }))
}

export async function saveVenue(
  name: string,
  street: string,
): Promise<SavedVenue> {
  const cleanName = text(name, 160, 'The venue name')
  const cleanStreet = optional(street, 160)
  await showVenue(cleanName)
  const existing = await venueRow(cleanName)
  if (existing) {
    await query('UPDATE venues SET name = $1, street = $2 WHERE id = $3', [
      cleanName,
      cleanStreet,
      existing.id,
    ])
    return { id: existing.id, name: cleanName, street: cleanStreet }
  }
  const inserted = await query<{ id: number }>(
    'INSERT INTO venues (name, street) VALUES ($1, $2) RETURNING id',
    [cleanName, cleanStreet],
  )
  const id = inserted.at(0)?.id
  if (id == null) throw new Error('That venue was not saved.')
  return { id: whole(id, 'Venue'), name: cleanName, street: cleanStreet }
}

export async function updateVenue(
  id: number,
  name: string,
  street: string,
): Promise<SavedVenue> {
  const venueId = positiveId(id, 'That venue is not saved.')
  const cleanName = text(name, 160, 'The venue name')
  const cleanStreet = optional(street, 160)
  await ensureVenues()
  const current = await query<{ id: number; name: string }>(
    'SELECT id, name FROM venues WHERE id = $1',
    [venueId],
  )
  const row = current.at(0)
  if (!row) throw new Error('That venue is not saved.')
  const other = await venueRow(cleanName)
  if (other && other.id !== venueId) {
    throw new Error('That venue is already saved.')
  }
  await showVenue(cleanName)
  if (row.name.trim().toLowerCase() !== cleanName.toLowerCase()) {
    await query(
      `INSERT INTO hidden_venues (name)
       SELECT $1
       WHERE NOT EXISTS (SELECT 1 FROM hidden_venues WHERE name = $1)`,
      [row.name.trim().toLowerCase()],
    )
  }
  await query('UPDATE venues SET name = $1, street = $2 WHERE id = $3', [
    cleanName,
    cleanStreet,
    venueId,
  ])
  return { id: venueId, name: cleanName, street: cleanStreet }
}

export async function removeVenue(id: number): Promise<void> {
  const venueId = positiveId(id, 'That venue is not saved.')
  await ensureVenues()
  const rows = await query<{ name: string }>(
    'DELETE FROM venues WHERE id = $1 RETURNING name',
    [venueId],
  )
  const name = rows.at(0)?.name
  if (!name) throw new Error('That venue is not saved.')
  await query(
    `INSERT INTO hidden_venues (name)
     SELECT $1
     WHERE NOT EXISTS (SELECT 1 FROM hidden_venues WHERE name = $1)`,
    [name.trim().toLowerCase()],
  )
}

export async function createBooking(input: BookingInput): Promise<BookingView> {
  checkEmailTwo(input.emailTwo)
  await ensureDiscountColumn()
  await ensureCustomColumns()
  const next = normalize(input)
  await guardIdentity(
    next.partnerOne,
    next.partnerTwo,
    next.eventDate,
    next.stagDate,
  )
  await ensureDateFree(next.eventDate, next.stagDate, false, null)
  const prices = await packagePriceMap()
  const figures = figuresFor(
    {
      ...next,
      lineItems: next.lineItems ?? [],
      venueName: next.venueName,
      venueStreet: next.venueStreet,
    },
    prices,
  )
  const bookingSlug = slug()
  const invoiceSlug = slug()
  const inserted = await query<{ id: number }>(
    `INSERT INTO bookings (
      slug, partner_one, partner_two, email, phone, event_date, stag_date, package_id, with_stag,
      uplights, venue_km, venue_name, venue_street, venue_two_name, venue_two_street, sample,
      status, total_cents, deposit_cents, hold_started_on, stag_released, notes, discount_cents,
      custom_total_cents, locked_total, booked_on
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'open',$17,$18,NULL,false,$19,$20,$21,$22,$23
    ) RETURNING id`,
    [
      bookingSlug,
      next.partnerOne,
      next.partnerTwo,
      next.email,
      next.phone,
      next.eventDate,
      next.stagDate,
      next.packageId,
      next.withStag,
      next.uplights,
      JSON.stringify(next.venueKm),
      next.venueName,
      next.venueStreet,
      next.venueTwoName,
      next.venueTwoStreet,
      next.sample,
      figures.totalCents,
      figures.depositCents,
      next.notes,
      figures.discountCents,
      next.customTotalCents,
      next.lockedTotal,
      // A booking is made the day it lands on the book; the mid-way
      // touch counts halfway from here to the wedding.
      torontoToday(),
    ],
  )
  const id = inserted.at(0)?.id
  if (!id) throw new Error('That booking was not saved.')
  await query(
    `INSERT INTO invoices (slug, booking_id, status, total_cents, deposit_cents, received_cents)
     VALUES ($1, $2, 'draft', $3, $4, 0)`,
    [invoiceSlug, id, figures.totalCents, figures.depositCents],
  )
  await rememberVenue(next.venueName, next.venueStreet)
  await rememberVenue(next.venueTwoName, next.venueTwoStreet)
  await saveEmailTwo(id, input.emailTwo)
  if ((next.lineItems ?? []).length > 0)
    await saveLineItems(id, next.lineItems ?? [])
  if (!next.sample) await numberShows()
  // New bookings start as weddings, so only a non-wedding event needs a write.
  if (input.nonWedding) await saveNonWedding(id, true)
  if (input.nonWedding) await saveEventType(id, input.eventType)
  if (input.nonWedding)
    await saveDueDates(id, input.depositDueOn, input.balanceDueOn)
  if (input.nonWedding) await saveBusinessName(id, input.businessName)
  if (input.nonWedding) await saveDistanceFee(id, next.distanceFeeCents)
  try {
    return await refreshTravel(id)
  } catch (error) {
    console.warn('[travel] not worked out:', error)
    return viewOf(id)
  }
}

/** The couple's second email. Undefined leaves it as it is; blank clears it. */
function checkEmailTwo(value: string | undefined): void {
  const clean = (value ?? '').trim()
  if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new Error('The second email does not look like an email address.')
  }
}

async function saveEmailTwo(
  id: number,
  value: string | undefined,
): Promise<void> {
  if (value === undefined) return
  checkEmailTwo(value)
  await ensureCustomColumns()
  const clean = value.trim().slice(0, 120)
  await query('UPDATE bookings SET email_two = $1 WHERE id = $2', [clean, id])
}

/** Marks a booking as a non-wedding event. Undefined leaves it as it is. */
async function saveNonWedding(
  id: number,
  value: boolean | undefined,
): Promise<void> {
  if (value === undefined) return
  await ensureCustomColumns()
  await query('UPDATE bookings SET non_wedding = $1 WHERE id = $2', [
    value ? 1 : 0,
    id,
  ])
}

/** A non-wedding event's type. Undefined leaves it as it is. */
async function saveEventType(
  id: number,
  value: string | undefined,
): Promise<void> {
  if (value === undefined) return
  await ensureCustomColumns()
  await query('UPDATE bookings SET event_type = $1 WHERE id = $2', [
    value.trim().slice(0, 60),
    id,
  ])
}

async function saveLineItems(id: number, items: LineItem[]): Promise<void> {
  await ensureCustomColumns()
  await query('UPDATE bookings SET line_items = $1 WHERE id = $2', [
    JSON.stringify(items),
    id,
  ])
}

async function saveDistanceFee(id: number, cents: number): Promise<void> {
  await ensureCustomColumns()
  await query('UPDATE bookings SET distance_fee_cents = $1 WHERE id = $2', [
    cents,
    id,
  ])
}

/** A non-wedding client's business name. Undefined leaves it as it is. */
async function saveBusinessName(
  id: number,
  value: string | undefined,
): Promise<void> {
  if (value === undefined) return
  await ensureCustomColumns()
  await query('UPDATE bookings SET business_name = $1 WHERE id = $2', [
    value.trim().slice(0, 120),
    id,
  ])
}

function dueDate(value: string | undefined, what: string): string | undefined {
  if (value === undefined) return undefined
  const clean = value.trim()
  if (clean && !/^\d{4}-\d{2}-\d{2}$/.test(clean))
    throw new Error(`Choose the ${what} date.`)
  return clean
}

/** A non-wedding event's due dates. Undefined leaves each as it is; blank clears it. */
async function saveDueDates(
  id: number,
  depositDueOn: string | undefined,
  balanceDueOn: string | undefined,
): Promise<void> {
  const deposit = dueDate(depositDueOn, 'deposit due')
  const balance = dueDate(balanceDueOn, 'balance due')
  if (deposit === undefined && balance === undefined) return
  await ensureCustomColumns()
  if (deposit !== undefined)
    await query('UPDATE bookings SET deposit_due = $1 WHERE id = $2', [
      deposit,
      id,
    ])
  if (balance !== undefined)
    await query('UPDATE bookings SET balance_due = $1 WHERE id = $2', [
      balance,
      id,
    ])
}

// --- travel ------------------------------------------------------------------

/**
 * Works travel out from the driving distance to the main venue.
 * Automatic runs (force false) leave alone: a hand-set distance or fee, an
 * address that has not changed, and any booking whose invoice already has a
 * payment. Recalculate (force true) always asks Google again.
 */
export async function refreshTravel(
  bookingId: number,
  options: { force?: boolean } = {},
): Promise<BookingView> {
  const { row, invoice: invoiceRow } = await bookingAndInvoice(bookingId)
  const source = travelSourceOf(row)
  const street = (row.venue_street ?? '').trim()
  const key = addressKey(street)
  const paid = Boolean(
    invoiceRow && whole(invoiceRow.received_cents, 'Received') > 0,
  )
  const done = () => viewOf(bookingId)
  if (!options.force) {
    if (source === 'manual') return done()
    if (source !== '' && (row.travel_address ?? '') === key) return done()
    if (paid) return done()
  }
  if (!street) {
    if (source === '' && !options.force) return done()
    await writeTravel(bookingId, {
      km: null,
      feeCents: null,
      hotel: false,
      source: '',
      provider: '',
      address: '',
      error: '',
    })
    await repriceBooking(bookingId)
    return done()
  }
  const found = await drivingKm(street)
  // Google down or not set up (no key, billing, permissions): leave travel as
  // it is rather than marking a good address as not found.
  if (!found.ok && (found.reason === 'no-key' || found.reason === 'error')) {
    // Not set up yet: leave travel as it is and say why on the desk.
    if (options.force) {
      await query('UPDATE bookings SET travel_error = $1 WHERE id = $2', [
        found.reason === 'no-key'
          ? 'Add ORS_API_KEY in Cloudflare to work travel out automatically.'
          : `The distance could not be worked out right now (${found.detail}). Enter it by hand or try Recalculate later.`,
        bookingId,
      ])
    }
    return done()
  }
  if (found.ok) {
    const figure = travelFromKm(found.km, asPackage(row.package_id))
    await writeTravel(bookingId, {
      km: found.km,
      feeCents: figure.feeCents,
      hotel: figure.hotel,
      source: 'auto',
      provider: found.provider,
      address: key,
      error: '',
    })
  } else {
    await writeTravel(bookingId, {
      km: null,
      feeCents: null,
      hotel: false,
      source: 'failed',
      provider: '',
      address: key,
      error: found.detail,
    })
  }
  await repriceBooking(bookingId)
  return done()
}

/**
 * The owner's own distance and/or fee. A fee given wins; a distance alone
 * picks its tier. Both left blank goes back to automatic. The Aisle always
 * includes travel.
 */
export async function setTravelManual(
  bookingId: number,
  input: { km: number | null; feeCents: number | null },
): Promise<BookingView> {
  if (input.km == null && input.feeCents == null) {
    await query(
      "UPDATE bookings SET travel_source = '', travel_provider = '' WHERE id = $1",
      [bookingId],
    )
    return refreshTravel(bookingId, { force: true })
  }
  if (
    input.km != null &&
    (!Number.isFinite(input.km) || input.km < 0 || input.km > 5000)
  ) {
    throw new Error('Enter the distance in kilometres.')
  }
  if (
    input.feeCents != null &&
    (!Number.isInteger(input.feeCents) || input.feeCents < 0)
  ) {
    throw new Error('Enter the travel fee in dollars.')
  }
  const row = await bookingRow(bookingId)
  const packageId = asPackage(row.package_id)
  const km = input.km == null ? null : Math.round(input.km * 10) / 10
  const figure = km == null ? null : travelFromKm(km, packageId)
  const feeCents =
    packageId === 'ceremony' ? 0 : (input.feeCents ?? figure?.feeCents ?? 0)
  await writeTravel(bookingId, {
    km,
    feeCents,
    hotel: figure?.hotel ?? false,
    source: 'manual',
    provider: '',
    address: addressKey(row.venue_street ?? ''),
    error: '',
  })
  await repriceBooking(bookingId)
  return present(
    toView(await bookingRow(bookingId), await invoiceFor(bookingId)),
  )
}

async function writeTravel(
  bookingId: number,
  travel: {
    km: number | null
    feeCents: number | null
    hotel: boolean
    source: TravelSource
    provider: TravelProvider | ''
    address: string
    error: string
  },
): Promise<void> {
  await ensureTravelColumns()
  await query(
    `UPDATE bookings SET travel_km_tenths = $1, travel_fee_cents = $2, travel_hotel = $3,
       travel_source = $4, travel_address = $5, travel_error = $6, travel_provider = $7
     WHERE id = $8`,
    [
      travel.km == null ? null : Math.round(travel.km * 10),
      travel.feeCents,
      travel.hotel ? 1 : 0,
      travel.source,
      travel.address,
      travel.error.slice(0, 300),
      travel.provider,
      bookingId,
    ],
  )
}

/**
 * Prices the booking again with its stored travel, and its invoice too.
 * Agreed (locked) totals and Custom prices never move.
 */
async function repriceBooking(bookingId: number): Promise<void> {
  const row = await bookingRow(bookingId)
  const state = toState(row)
  if (state.lockedTotal || state.packageId === 'custom') return
  if (matchCustom(state.partnerOne, state.partnerTwo, state.eventDate)) return
  const prices = await packagePriceMap()
  const figures = figuresFor(
    { ...state, discountCents: state.discountCents },
    prices,
  )
  if (
    figures.totalCents === state.totalCents &&
    figures.depositCents === state.depositCents
  ) {
    return
  }
  await query(
    'UPDATE bookings SET total_cents = $1, deposit_cents = $2 WHERE id = $3',
    [figures.totalCents, figures.depositCents, bookingId],
  )
  const invoiceRow = await invoiceFor(bookingId)
  if (invoiceRow && invoiceRow.status !== 'void') {
    const invoice = toInvoice(invoiceRow)
    const refreshed = toState(await bookingRow(bookingId))
    const transition = recordMoney(
      refreshed,
      {
        ...invoice,
        totalCents: figures.totalCents,
        depositCents: figures.depositCents,
      },
      0,
      prices.ceremony,
    )
    await saveBooking(bookingId, transition.booking, transition.invoice)
  }
}

export type InquiryInput = {
  partnerOne: string
  partnerTwo: string
  email: string
  phone: string
  eventDate: string
  packageId: string
  withStag: boolean
  stagDate: string | null
  message: string
  venueName?: string
  venueStreet?: string
  venueTwoName?: string
  venueTwoStreet?: string
  referral?: string
}

/**
 * A couple who submits twice is usually an anxious couple, not a spammer.
 * If their inquiry — or the booking their first inquiry created — is
 * already on file for the same names and date, the repeat submit is a
 * success ("we already have it"), never an error and never a second lead.
 */
async function inquiryAlreadyOnFile(
  partnerOne: string,
  partnerTwo: string,
  eventDate: string,
): Promise<boolean> {
  const [one, two] = savedNames(partnerOne, partnerTwo)
  const sameNames = (row: { partner_one: string; partner_two: string }) => {
    const [a, b] = savedNames(row.partner_one, row.partner_two)
    return a === one && b === two
  }
  const leadRows = await query<{ partner_one: string; partner_two: string }>(
    'SELECT partner_one, partner_two FROM leads WHERE event_date = $1',
    [eventDate],
  )
  if (leadRows.some(sameNames)) return true
  const bookingRows = await query<BookingRow>(
    'SELECT * FROM bookings WHERE event_date = $1',
    [eventDate],
  )
  return bookingRows.some((row) => {
    const { status } = toState(row)
    return status !== 'cancelled' && status !== 'released' && sameNames(row)
  })
}

export async function createEventInquiry(input: {
  name: string
  email: string
  phone: string
  eventDate: string
  event: string
  venueName?: string
  venueStreet?: string
  referral?: string
  message: string
}): Promise<
  | { ok: true; unavailable: boolean; alreadyHaveIt?: boolean }
  | { ok: false; error: string }
> {
  try {
    const email = text(input.email, 120, 'Email')
    if (!email.includes('@')) throw new Error('Enter an email address.')
    const name = text(input.name, 80, 'Your name')
    const event = text(input.event, 80, 'The event')
    const eventDate = input.eventDate.trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      throw new Error('Choose a date.')
    }
    const message = optional(input.message, 2000)
    const unavailable = Boolean(await dateTakenByOthers(eventDate, null))
    await ensureLeadColumns()
    const repeat = await query<{ id: number }>(
      `SELECT id FROM leads
       WHERE event_date = $1 AND lower(email) = $2
         AND lower(partner_one) = $3 AND partner_two = ''`,
      [eventDate, email.toLowerCase(), name.toLowerCase()],
    )
    if (repeat.length > 0) return { ok: true, unavailable, alreadyHaveIt: true }
    await query(
      `INSERT INTO leads (partner_one, partner_two, email, phone, event_date, package_id, with_stag, stag_date, message,
         venue_name, venue_street, referral)
       VALUES ($1,$2,$3,$4,$5,$6,0,NULL,$7,$8,$9,$10)`,
      [
        name,
        '',
        email,
        optional(input.phone, 40),
        eventDate,
        event,
        message,
        optional(input.venueName ?? '', 120),
        optional(input.venueStreet ?? '', 200),
        optional(input.referral ?? '', 200),
      ],
    )
    return { ok: true, unavailable }
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : 'That inquiry was not saved.',
    }
  }
}

/** The Ladder label for a /for-djs register-interest lead. */
export const DJ_INTEREST_SERVICE = 'Portal for DJs — interest'

/**
 * /for-djs: a DJ registering interest in the planning portal. There is no
 * wedding date, so the lead's event_date stays null (the Desk shows "No
 * date yet") and the package_id carries the service label verbatim, the
 * same trick the Rescue inquiry uses. Business, area and weddings-a-year
 * ride in the message so nothing the form asked is lost.
 */
export async function createDjInterest(input: {
  name: string
  business: string
  area: string
  email: string
  weddingsPerYear: string
}): Promise<
  { ok: true; alreadyHaveIt?: boolean } | { ok: false; error: string }
> {
  try {
    const email = text(input.email, 120, 'Email')
    if (!email.includes('@')) throw new Error('Enter an email address.')
    const name = text(input.name, 80, 'Your name')
    const area = text(input.area, 120, 'The area you cover')
    const message = [
      `Business: ${optional(input.business, 120) || 'not given'}`,
      `Area: ${area}`,
      `Weddings a year: ${optional(input.weddingsPerYear, 40) || 'not given'}`,
    ].join('\n')
    await ensureLeadColumns()
    const repeat = await query<{ id: number }>(
      `SELECT id FROM leads
       WHERE package_id = $1 AND lower(email) = $2
         AND lower(partner_one) = $3 AND partner_two = ''`,
      [DJ_INTEREST_SERVICE, email.toLowerCase(), name.toLowerCase()],
    )
    if (repeat.length > 0) return { ok: true, alreadyHaveIt: true }
    await query(
      `INSERT INTO leads (partner_one, partner_two, email, phone, event_date, package_id, with_stag, stag_date, message,
         venue_name, venue_street, referral)
       VALUES ($1,$2,$3,$4,NULL,$5,0,NULL,$6,$7,$8,$9)`,
      [name, '', email, '', DJ_INTEREST_SERVICE, message, '', '', ''],
    )
    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'That was not saved.',
    }
  }
}

/** The Ladder label for a /guest-list-rescue checklist download. */
export const CHECKLIST_SERVICE = 'RSVP Chase Checklist'

/**
 * The free RSVP Chase Checklist from /guest-list-rescue: the form asks for
 * an email and nothing else, so the lead carries no name and no wedding
 * date (the Desk shows "No date yet") and the package_id carries the
 * service label verbatim, the same trick the DJ-interest lead uses.
 * Repeat downloads from the same email are one lead.
 */
export async function createChecklistRequest(input: {
  email: string
}): Promise<
  { ok: true; alreadyHaveIt?: boolean } | { ok: false; error: string }
> {
  try {
    const email = text(input.email, 120, 'Email')
    if (!email.includes('@')) throw new Error('Enter an email address.')
    await ensureLeadColumns()
    const repeat = await query<{ id: number }>(
      `SELECT id FROM leads
       WHERE package_id = $1 AND lower(email) = $2`,
      [CHECKLIST_SERVICE, email.toLowerCase()],
    )
    if (repeat.length > 0) return { ok: true, alreadyHaveIt: true }
    await query(
      `INSERT INTO leads (partner_one, partner_two, email, phone, event_date, package_id, with_stag, stag_date, message,
         venue_name, venue_street, referral)
       VALUES ($1,$2,$3,$4,NULL,$5,0,NULL,$6,$7,$8,$9)`,
      [
        '',
        '',
        email,
        '',
        CHECKLIST_SERVICE,
        'Asked for the free RSVP Chase Checklist on /guest-list-rescue.',
        '',
        '',
        '',
      ],
    )
    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'That was not saved.',
    }
  }
}

export async function createInquiry(
  input: InquiryInput,
): Promise<
  | { ok: true; unavailable: boolean; alreadyHaveIt?: boolean }
  | { ok: false; error: string }
> {
  try {
    const email = text(input.email, 120, 'Email')
    if (!email.includes('@')) throw new Error('Enter an email address.')
    const partnerOne = text(input.partnerOne, 80, 'The first name')
    const partnerTwo = text(input.partnerTwo, 80, 'The second name')
    try {
      await guardIdentity(
        partnerOne,
        partnerTwo,
        input.eventDate,
        input.withStag ? input.stagDate : null,
      )
    } catch (error) {
      // Their wedding is already on the book (a transferred booking).
      // For the couple that is a success, not an error to scold them with.
      if (
        error instanceof Error &&
        error.message === 'That wedding is already on the book.'
      ) {
        return { ok: true, unavailable: true, alreadyHaveIt: true }
      }
      throw error
    }
    const packageId = asPackage(input.packageId)
    if (input.withStag && packageId !== 'full') {
      throw new Error('A stag is added to the full wedding day.')
    }
    if (input.withStag && !input.stagDate)
      throw new Error('A stag needs its own date.')
    const message = optional(input.message, 2000)
    const stagDate = input.withStag ? input.stagDate : null
    const unavailable = Boolean(
      (await dateTakenByOthers(input.eventDate, null)) ||
      (stagDate != null && (await dateTakenByOthers(stagDate, null))),
    )
    await ensureLeadColumns()
    if (await inquiryAlreadyOnFile(partnerOne, partnerTwo, input.eventDate)) {
      return { ok: true, unavailable, alreadyHaveIt: true }
    }
    const venueName = optional(input.venueName ?? '', 160)
    const venueStreet = optional(input.venueStreet ?? '', 160)
    const venueTwoName = optional(input.venueTwoName ?? '', 160)
    const venueTwoStreet = optional(input.venueTwoStreet ?? '', 160)
    const referral = optional(input.referral ?? '', 160)
    await query(
      `INSERT INTO leads (partner_one, partner_two, email, phone, event_date, package_id, with_stag, stag_date, message,
        venue_name, venue_street, venue_two_name, venue_two_street, referral)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        partnerOne,
        partnerTwo,
        email,
        optional(input.phone, 40),
        input.eventDate,
        packageId,
        input.withStag ? 1 : 0,
        stagDate,
        message,
        venueName,
        venueStreet,
        venueTwoName,
        venueTwoStreet,
        referral,
      ],
    )
    if (!unavailable) {
      try {
        await createBooking({
          partnerOne,
          partnerTwo,
          email,
          phone: input.phone,
          eventDate: input.eventDate,
          stagDate,
          packageId,
          withStag: input.withStag,
          uplights: 0,
          venueKm: [],
          venueName,
          venueStreet,
          venueTwoName,
          venueTwoStreet,
          sample: false,
          notes: message,
        })
      } catch {
        // The lead is already saved. A booking problem must not hide the inquiry.
      }
    }
    return { ok: true, unavailable }
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : 'That inquiry was not saved.',
    }
  }
}

export type BlockedDate = { eventDate: string; note: string }

async function dateBlockedOff(day: string): Promise<boolean> {
  const results = await queryBatch([
    { sql: BLOCKED_TABLE },
    {
      sql: 'SELECT event_date FROM blocked_dates WHERE event_date = $1',
      params: [day],
    },
  ])
  return (results[1] as unknown[]).length > 0
}

export async function listBlockedDates(): Promise<BlockedDate[]> {
  const results = await queryBatch([
    { sql: BLOCKED_TABLE },
    { sql: 'SELECT event_date, note FROM blocked_dates ORDER BY event_date' },
  ])
  return (results[1] as { event_date: string; note: string | null }[]).map(
    (row) => ({
      eventDate: row.event_date,
      note: (row.note ?? '').trim(),
    }),
  )
}

/** Blocks a free date off; a date with a booking or a Pynx date stays as it is. */
export async function blockDate(
  day: string,
  note: string,
): Promise<BlockedDate[]> {
  const eventDate = day.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) throw new Error('Choose a date.')
  if (await dateBlockedOff(eventDate))
    throw new Error('That date is already blocked off.')
  if (!(await dateOpen(eventDate)))
    throw new Error('That date already has a booking or a hold.')
  await query('INSERT INTO blocked_dates (event_date, note) VALUES ($1, $2)', [
    eventDate,
    note.trim().slice(0, 200),
  ])
  return listBlockedDates()
}

export async function unblockDate(day: string): Promise<BlockedDate[]> {
  await queryBatch([
    { sql: BLOCKED_TABLE },
    {
      sql: 'DELETE FROM blocked_dates WHERE event_date = $1',
      params: [day.trim()],
    },
  ])
  return listBlockedDates()
}

export async function dateOpen(day: string): Promise<boolean> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Choose a date.')
  if (isBlockedDate(day, null)) return false
  return !(await dateTakenByOthers(day, null))
}

function savedNames(partnerOne: string, partnerTwo: string): [string, string] {
  const names = [
    partnerOne.trim().toLowerCase(),
    partnerTwo.trim().toLowerCase(),
  ]
  names.sort()
  return [names.at(0) ?? '', names.at(1) ?? '']
}

function savedWeddingFor(
  partnerOne: string,
  partnerTwo: string,
  eventDate: string,
): (typeof SAVED_WEDDINGS)[number] | null {
  if (!matchCustom(partnerOne, partnerTwo, eventDate)) return null
  return SAVED_WEDDINGS.find((wedding) => wedding.date === eventDate) ?? null
}

const ensureDismissedWeddings = once(ensureDismissedWeddingsStep)
async function ensureDismissedWeddingsStep(): Promise<void> {
  await query(
    `CREATE TABLE IF NOT EXISTS dismissed_weddings (
      event_date text NOT NULL,
      partner_one text NOT NULL,
      partner_two text NOT NULL,
      PRIMARY KEY (event_date, partner_one, partner_two)
    )`,
  )
}

async function isSavedWeddingDismissed(
  wedding: (typeof SAVED_WEDDINGS)[number],
): Promise<boolean> {
  await ensureDismissedWeddings()
  const [one, two] = savedNames(wedding.partnerOne, wedding.partnerTwo)
  const rows = await query<{ event_date: string }>(
    `SELECT event_date FROM dismissed_weddings
     WHERE event_date = $1 AND partner_one = $2 AND partner_two = $3`,
    [wedding.date, one, two],
  )
  return rows.length > 0
}

async function dismissSavedWedding(
  wedding: (typeof SAVED_WEDDINGS)[number],
): Promise<void> {
  await ensureDismissedWeddings()
  const [one, two] = savedNames(wedding.partnerOne, wedding.partnerTwo)
  await query(
    `INSERT INTO dismissed_weddings (event_date, partner_one, partner_two)
     SELECT $1, $2, $3
     WHERE NOT EXISTS (
       SELECT 1 FROM dismissed_weddings
       WHERE event_date = $1 AND partner_one = $2 AND partner_two = $3
     )`,
    [wedding.date, one, two],
  )
}

type ExternalRow = {
  id: number
  event_date: string
  kind: string
  company: string
  label: string
  partner_one: string
  partner_two: string
  venue_name: string
  venue_street: string
  venue_two_name: string
  venue_two_street: string
  notes: string
  released: unknown
}

const EXTERNAL_COLUMNS = [
  'partner_one',
  'partner_two',
  'venue_name',
  'venue_street',
  'venue_two_name',
  'venue_two_street',
] as const

async function addExternalColumn(name: string): Promise<void> {
  try {
    await query(
      `ALTER TABLE external_dates ADD COLUMN ${name} text NOT NULL DEFAULT ''`,
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/duplicate column|already exists/i.test(message)) return
    throw error
  }
}

const ensureExternalDates = once(ensureExternalDatesStep)
async function ensureExternalDatesStep(): Promise<void> {
  const definition = usesEdgeBook()
    ? `id integer PRIMARY KEY AUTOINCREMENT,
      event_date text NOT NULL,
      kind text NOT NULL,
      company text NOT NULL,
      label text NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      released integer NOT NULL DEFAULT 0`
    : `id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      event_date text NOT NULL,
      kind text NOT NULL,
      company text NOT NULL,
      label text NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      released integer NOT NULL DEFAULT 0`
  await query(`CREATE TABLE IF NOT EXISTS external_dates (${definition})`)
  for (const name of EXTERNAL_COLUMNS) await addExternalColumn(name)
}

function toExternal(row: ExternalRow): ExternalDate {
  return {
    id: whole(row.id, 'External date'),
    eventDate: row.event_date,
    kind: asExternalKind(row.kind),
    company: row.company,
    label: row.label,
    partnerOne: row.partner_one,
    partnerTwo: row.partner_two,
    venueName: row.venue_name,
    venueStreet: row.venue_street,
    venueTwoName: row.venue_two_name,
    venueTwoStreet: row.venue_two_street,
    notes: row.notes,
    released: flag(row.released),
  }
}

async function externalRow(id: number): Promise<ExternalDate> {
  await ensureExternalDates()
  const rows = await query<ExternalRow>(
    'SELECT * FROM external_dates WHERE id = $1',
    [id],
  )
  const row = rows.at(0)
  if (!row) throw new Error('That date is not on the book.')
  return toExternal(row)
}

export async function listExternalDates(): Promise<ExternalDate[]> {
  await ensureExternalDates()
  const rows = await query<ExternalRow>(
    'SELECT * FROM external_dates ORDER BY event_date, id',
  )
  return rows.map(toExternal)
}

export async function bookExternalDate(input: {
  eventDate: string
  kind: string
  company: string
  label: string
  notes: string
  partnerOne?: string
  partnerTwo?: string
  venueName?: string
  venueStreet?: string
  venueTwoName?: string
  venueTwoStreet?: string
}): Promise<ExternalDate> {
  const eventDate = input.eventDate.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    throw new Error('Choose a date.')
  }
  if (isBlockedDate(eventDate, null)) {
    throw new Error('20 February 2027 is not booked.')
  }
  const kind = asExternalKind(input.kind)
  const company = text(input.company, 80, 'The company')
  const label = optional(input.label, 80)
  const partnerOne = optional(input.partnerOne ?? '', 80)
  const partnerTwo = optional(input.partnerTwo ?? '', 80)
  const venueName = optional(input.venueName ?? '', 160)
  const venueStreet = optional(input.venueStreet ?? '', 160)
  const venueTwoName = optional(input.venueTwoName ?? '', 160)
  const venueTwoStreet = optional(input.venueTwoStreet ?? '', 160)
  const notes = optional(input.notes, 500)
  if (!(await dateOpen(eventDate))) {
    throw new Error('That date is already held.')
  }
  const inserted = await query<{ id: number }>(
    `INSERT INTO external_dates (
      event_date, kind, company, label, partner_one, partner_two,
      venue_name, venue_street, venue_two_name, venue_two_street, notes, released
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 0) RETURNING id`,
    [
      eventDate,
      kind,
      company,
      label,
      partnerOne,
      partnerTwo,
      venueName,
      venueStreet,
      venueTwoName,
      venueTwoStreet,
      notes,
    ],
  )
  const id = inserted.at(0)?.id
  if (id == null) throw new Error('That date was not saved.')
  await rememberVenue(venueName, venueStreet)
  await rememberVenue(venueTwoName, venueTwoStreet)
  return externalRow(whole(id, 'External date'))
}

export async function releaseExternalDate(id: number): Promise<ExternalDate> {
  const current = await externalRow(id)
  if (current.released) return current
  await query('UPDATE external_dates SET released = 1 WHERE id = $1', [
    current.id,
  ])
  return { ...current, released: true }
}

export async function removeExternalDate(id: number): Promise<void> {
  const current = await externalRow(id)
  const removed = await query<{ id: number }>(
    'DELETE FROM external_dates WHERE id = $1 RETURNING id',
    [current.id],
  )
  if (!removed.at(0)) throw new Error('That date is not on the book.')
}

export async function removeBooking(id: number): Promise<void> {
  const row = await bookingRow(id)
  const state = toState(row)
  const saved = savedWeddingFor(
    state.partnerOne,
    state.partnerTwo,
    state.eventDate,
  )
  if (saved) await dismissSavedWedding(saved)
  const invoice = await invoiceFor(row.id)
  if (invoice) {
    await query('DELETE FROM payments WHERE invoice_id = $1', [invoice.id])
    await query('DELETE FROM invoices WHERE id = $1', [invoice.id])
  }
  try {
    await query('DELETE FROM emails WHERE booking_id = $1', [row.id])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!/no such table|does not exist/i.test(message)) throw error
  }
  const removed = await query<{ id: number }>(
    'DELETE FROM bookings WHERE id = $1 RETURNING id',
    [row.id],
  )
  if (!removed.at(0)) throw new Error('That booking is not on the book.')
}

export type BookingPatch = {
  id: number
  partnerOne: string
  partnerTwo: string
  email: string
  emailTwo?: string
  nonWedding?: boolean
  eventType?: string
  depositDueOn?: string
  balanceDueOn?: string
  businessName?: string
  distanceFeeCents?: number
  /** Custom invoice lines; left out on an update, the saved lines stay. */
  lineItems?: unknown
  phone: string
  eventDate: string
  stagDate: string | null
  packageId: string
  withStag: boolean
  uplights: number
  venueKm: number[]
  venueName: string
  venueStreet: string
  venueTwoName: string
  venueTwoStreet: string
  sample: boolean
  notes: string
  discountCents?: number
  customTotalCents?: number
  customDepositCents?: number
  lockedTotal?: boolean
}

export async function updateBooking(patch: BookingPatch): Promise<BookingView> {
  checkEmailTwo(patch.emailTwo)
  const current = await bookingRow(patch.id)
  const state = toState(current)
  const next = normalize({
    ...patch,
    nonWedding: patch.nonWedding ?? flag(current.non_wedding),
    distanceFeeCents:
      patch.distanceFeeCents ??
      Math.max(0, Number(current.distance_fee_cents ?? 0) || 0),
  })
  const savedWedding = matchCustom(
    state.partnerOne,
    state.partnerTwo,
    state.eventDate,
  )
  const locked = Boolean(state.lockedTotal) || Boolean(savedWedding)
  if (savedWedding) {
    assertBookableNames(next.partnerOne, next.partnerTwo)
    assertBookableDate(next.eventDate, next.stagDate)
  } else {
    await guardIdentity(
      next.partnerOne,
      next.partnerTwo,
      next.eventDate,
      next.stagDate,
    )
  }
  await ensureDateFree(
    next.eventDate,
    next.stagDate,
    state.stagReleased,
    current.id,
  )
  const prices = await packagePriceMap()
  // A locked total can't take a new discount. The discount already on it
  // (the form shows it again) is fine, so the rest of the details still save.
  if (
    locked &&
    next.discountCents > 0 &&
    next.discountCents !== state.discountCents
  ) {
    throw new Error('That agreed total stays.')
  }
  // Lines left out keep what is saved; a locked total keeps its lines too.
  const lineItems: LineItem[] = next.lineItems ?? state.lineItems ?? []
  if (locked && !sameLineItems(lineItems, state.lineItems ?? [])) {
    throw new Error('That agreed total stays.')
  }
  const figures = locked
    ? {
        totalCents: state.totalCents,
        depositCents: state.depositCents,
        discountCents: state.discountCents,
      }
    : figuresFor(
        {
          partnerOne: next.partnerOne,
          partnerTwo: next.partnerTwo,
          eventDate: next.eventDate,
          stagDate: next.stagDate,
          packageId: next.packageId,
          withStag: next.withStag,
          nonWedding: next.nonWedding,
          distanceFeeCents: next.distanceFeeCents,
          uplights: next.uplights,
          venueKm: next.venueKm,
          venueName: next.venueName,
          venueStreet: next.venueStreet,
          sample: next.sample,
          discountCents: next.discountCents,
          customTotalCents: next.customTotalCents,
          customDepositCents: next.customDepositCents,
          lineItems,
          ...travelPricing({
            ...current,
            venue_two_name: next.venueTwoName,
            venue_two_street: next.venueTwoStreet,
          }),
        },
        prices,
      )
  await query(
    `UPDATE bookings SET
      partner_one = $1, partner_two = $2, email = $3, phone = $4, event_date = $5, stag_date = $6,
      package_id = $7, with_stag = $8, uplights = $9, venue_km = $10, venue_name = $11,
      venue_street = $12, venue_two_name = $13, venue_two_street = $14, sample = $15, notes = $16,
      total_cents = $17, deposit_cents = $18, discount_cents = $19,
      custom_total_cents = $20, locked_total = $21
     WHERE id = $22`,
    [
      next.partnerOne,
      next.partnerTwo,
      next.email,
      next.phone,
      next.eventDate,
      next.stagDate,
      next.packageId,
      next.withStag,
      next.uplights,
      JSON.stringify(next.venueKm),
      next.venueName,
      next.venueStreet,
      next.venueTwoName,
      next.venueTwoStreet,
      next.sample,
      next.notes,
      figures.totalCents,
      figures.depositCents,
      figures.discountCents,
      locked ? (state.customTotalCents ?? 0) : next.customTotalCents,
      next.lockedTotal,
      current.id,
    ],
  )
  await saveEmailTwo(current.id, patch.emailTwo)
  // Facts on the handshake card can move with a booking edit
  // (see lapseHandshakeForBookingEdit). The comparison runs on
  // EVERY booking update, not behind a list of the fields that
  // feed the card today: that list would be a second copy of
  // the derivation, free to drift from it, and the check itself
  // already writes nothing when no fact moved. The booking is
  // already saved at this point, so a lapse that fails to land
  // is logged, never reported as the edit itself failing — and
  // read-time staleness (handshakeStateOf) shows the couple and
  // the Desk the truth either way.
  try {
    await lapseHandshakeForBookingEdit(current, {
      eventDate: next.eventDate,
      venueName: next.venueName,
      venueStreet: next.venueStreet,
      venueTwoStreet: next.venueTwoStreet,
    })
  } catch (error) {
    console.warn('[handshake] booking-edit lapse not applied:', error)
  }
  // A new event year, or a sample made real, takes its next show number.
  if (
    !next.sample &&
    (flag(current.sample) ||
      next.eventDate.slice(0, 4) !== current.event_date.slice(0, 4) ||
      !(current.show_number ?? '').trim())
  ) {
    await numberShows()
  }
  if (
    patch.nonWedding !== undefined &&
    patch.nonWedding !== flag(current.non_wedding)
  ) {
    await saveNonWedding(current.id, patch.nonWedding)
  }
  if (
    patch.eventType !== undefined &&
    patch.eventType !== (current.event_type ?? '').trim()
  ) {
    await saveEventType(current.id, patch.eventType)
  }
  if (next.nonWedding)
    await saveDueDates(current.id, patch.depositDueOn, patch.balanceDueOn)
  if (!sameLineItems(lineItems, state.lineItems ?? []))
    await saveLineItems(current.id, lineItems)
  if (next.nonWedding) await saveBusinessName(current.id, patch.businessName)
  if (next.nonWedding) await saveDistanceFee(current.id, next.distanceFeeCents)
  const invoiceRow = await invoiceFor(current.id)
  if (invoiceRow && invoiceRow.status !== 'void') {
    const invoice = toInvoice(invoiceRow)
    const updated: InvoiceState = {
      ...invoice,
      totalCents: figures.totalCents,
      depositCents: figures.depositCents,
    }
    const refreshed = toState(await bookingRow(current.id))
    const transition = recordMoney(refreshed, updated, 0, prices.ceremony)
    await saveBooking(current.id, transition.booking, transition.invoice)
  }
  await rememberVenue(next.venueName, next.venueStreet)
  await rememberVenue(next.venueTwoName, next.venueTwoStreet)
  // A new venue address works travel out again, unless set by hand or paid.
  try {
    return await refreshTravel(current.id)
  } catch (error) {
    console.warn('[travel] not refreshed:', error)
    return viewOf(current.id)
  }
}

export async function setBookingStatus(
  id: number,
  action: 'release' | 'cancel' | 'release-stag',
): Promise<BookingView> {
  const row = await bookingRow(id)
  const state = toState(row)
  const invoiceRow = await invoiceFor(id)
  const invoice = invoiceRow ? toInvoice(invoiceRow) : emptyInvoice(state)
  if (action === 'release-stag') {
    await query('UPDATE bookings SET stag_released = true WHERE id = $1', [id])
  } else {
    const transition =
      action === 'release'
        ? releaseBooking(state, invoice)
        : cancelBooking(state, invoice)
    await saveBooking(
      id,
      transition.booking,
      invoiceRow ? transition.invoice : null,
    )
  }
  return present(toView(await bookingRow(id), await invoiceFor(id)))
}

function emptyInvoice(state: BookingState): InvoiceState {
  return {
    status: 'draft',
    totalCents: state.totalCents,
    depositCents: state.depositCents,
    receivedCents: 0,
  }
}

export async function sendInvoice(
  bookingId: number,
): Promise<{ view: BookingView; newlyBooked: boolean }> {
  const row = await bookingRow(bookingId)
  const invoiceRow = await invoiceFor(bookingId)
  if (!invoiceRow) throw new Error('That booking has no invoice.')
  if (invoiceRow.status === 'void')
    throw new Error('A void invoice stays void.')
  const state = toState(row)
  const prices = await packagePriceMap()
  const transition = markInvoiceSent(
    state,
    toInvoice(invoiceRow),
    new Date(),
    prices.ceremony,
  )
  const enteringHold =
    state.status === 'open' && transition.booking.status !== 'open'
  const enteringBooked = transition.newlyBooked
  if (enteringHold || enteringBooked) {
    await ensureDateFree(
      state.eventDate,
      state.stagDate,
      state.stagReleased,
      row.id,
    )
  }
  await saveBooking(bookingId, transition.booking, transition.invoice)
  return {
    view: await present(
      toView(await bookingRow(bookingId), await invoiceFor(bookingId)),
    ),
    newlyBooked: transition.newlyBooked,
  }
}

export async function voidBookingInvoice(
  bookingId: number,
): Promise<BookingView> {
  const row = await bookingRow(bookingId)
  const invoiceRow = await invoiceFor(bookingId)
  if (!invoiceRow) throw new Error('That booking has no invoice.')
  const transition = voidInvoice(toState(row), toInvoice(invoiceRow))
  await saveBooking(bookingId, transition.booking, transition.invoice)
  return present(
    toView(await bookingRow(bookingId), await invoiceFor(bookingId)),
  )
}

export const PAYMENT_METHODS = ['e-transfer', 'cash', 'card'] as const

function paymentMethod(value: string | undefined): string {
  const method = (value ?? '').trim().slice(0, 20)
  if (method === '') return ''
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) {
    throw new Error('Choose e-transfer, cash, or card.')
  }
  return method
}

function paymentDate(value: string | undefined): string {
  const day = (value ?? '').trim()
  if (day === '') return ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
    throw new Error('Choose a payment date.')
  return day
}

export async function addPayment(
  bookingId: number,
  cents: number,
  note: string,
  paidOn = '',
  method = '',
  hstCents = 0,
  feeCents = 0,
): Promise<{
  view: BookingView
  newlyBooked: boolean
  paymentId: number | null
}> {
  if (!Number.isInteger(cents) || cents === 0)
    throw new Error('Enter an amount.')
  if (!Number.isInteger(hstCents) || hstCents < 0)
    throw new Error('HST must be whole cents.')
  if (!Number.isInteger(feeCents) || feeCents < 0)
    throw new Error('The card fee must be whole cents.')
  await ensurePaymentColumns()
  const row = await bookingRow(bookingId)
  const invoiceRow = await invoiceFor(bookingId)
  if (!invoiceRow) throw new Error('That booking has no invoice.')
  if (invoiceRow.status === 'void')
    throw new Error('A void invoice does not take a payment.')
  const before = toInvoice(invoiceRow)
  const prices = await packagePriceMap()
  const transition = recordMoney(toState(row), before, cents, prices.ceremony)
  // A sample booking stays off the calendar, so it never clashes with one.
  if (transition.newlyBooked && !toState(row).sample) {
    const state = toState(row)
    await ensureDateFree(
      state.eventDate,
      state.stagDate,
      state.stagReleased,
      row.id,
    )
  }
  const applied = transition.invoice.receivedCents - before.receivedCents
  let paymentId: number | null = null
  if (applied !== 0) {
    const inserted = await query<{ id: number }>(
      'INSERT INTO payments (invoice_id, cents, note, paid_on, method, hst_cents, fee_cents) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [
        invoiceRow.id,
        applied,
        optional(note, 200),
        paymentDate(paidOn),
        paymentMethod(method),
        applied > 0 ? hstCents : 0,
        applied > 0 ? feeCents : 0,
      ],
    )
    paymentId = inserted.at(0)?.id ?? null
  }
  await saveBooking(bookingId, transition.booking, transition.invoice)
  // A recorded e-transfer settles any "we sent one" claim the couple
  // left on their Payments page: the money is on the invoice now, so
  // the pending note and the hidden card button both clear.
  if ((method ?? '').trim().slice(0, 20) === 'e-transfer') {
    await clearEtransferPending(bookingId).catch(() => undefined)
  }
  return {
    view: await present(
      toView(await bookingRow(bookingId), await invoiceFor(bookingId)),
    ),
    newlyBooked: transition.newlyBooked,
    paymentId,
  }
}

const ensureLeadColumns = once(ensureLeadColumnsStep)
async function ensureLeadColumnsStep(): Promise<void> {
  await addLeadColumn('with_stag', 'integer NOT NULL DEFAULT 0')
  await addLeadColumn('stag_date', 'text')
  await addLeadColumn('venue_name', "text NOT NULL DEFAULT ''")
  await addLeadColumn('venue_street', "text NOT NULL DEFAULT ''")
  await addLeadColumn('venue_two_name', "text NOT NULL DEFAULT ''")
  await addLeadColumn('venue_two_street', "text NOT NULL DEFAULT ''")
  await addLeadColumn('referral', "text NOT NULL DEFAULT ''")
  await addLeadColumn('responded', 'integer NOT NULL DEFAULT 0')
  await addLeadColumn('stage', "text NOT NULL DEFAULT 'new'")
  await addLeadColumn('fit', "text NOT NULL DEFAULT ''")
}

async function addLeadColumn(name: string, definition: string): Promise<void> {
  try {
    await query(`ALTER TABLE leads ADD COLUMN ${name} ${definition}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/duplicate column|already exists/i.test(message)) return
    throw error
  }
}

export async function listLeads(): Promise<LeadView[]> {
  await ensureLeadColumns()
  const offers = await listPackageOffers()
  const rows = await query<{
    id: number
    partner_one: string
    partner_two: string
    email: string
    phone: string
    event_date: string | null
    package_id: string
    with_stag: unknown
    stag_date: string | null
    message: string
    responded?: unknown
    stage?: string | null
    fit?: string | null
    created_at?: unknown
    venue_name?: string | null
    venue_street?: string | null
  }>('SELECT * FROM leads ORDER BY id DESC')
  return rows.map((row) => ({
    id: row.id,
    partnerOne: row.partner_one,
    partnerTwo: row.partner_two,
    email: row.email,
    phone: row.phone,
    eventDate: row.event_date,
    packageId: row.package_id,
    packageName: offerName(offers, row.package_id),
    withStag: flag(row.with_stag),
    stagDate: row.stag_date,
    message: row.message,
    responded: flag(row.responded),
    stage: asLeadStage(row.stage),
    fit: asLeadFit(row.fit),
    createdAt: row.created_at
      ? row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at)
      : null,
    venueName: (row.venue_name ?? '').trim(),
    venueStreet: (row.venue_street ?? '').trim(),
  }))
}

export type LeadPatch = {
  id: number
  partnerOne: string
  partnerTwo: string
  email: string
  phone: string
  eventDate: string
  packageId: string
  withStag: boolean
  stagDate: string | null
  message: string
  /** Ladder fields; only written when the caller supplies them. */
  stage?: string
  fit?: string
}

export async function updateLead(input: LeadPatch): Promise<LeadView> {
  const id = positiveId(input.id, 'That inquiry is not on the desk.')
  await ensureLeadColumns()
  const existing = (await listLeads()).find((lead) => lead.id === id)
  if (!existing) throw new Error('That inquiry is not on the desk.')
  const email = text(input.email, 120, 'Email')
  if (!email.includes('@')) throw new Error('Enter an email address.')
  const partnerOne = text(input.partnerOne, 80, 'The first name')
  const partnerTwo = optional(input.partnerTwo, 80)
  const packageId = leadPackage(input.packageId)
  if (input.withStag && packageId !== 'full') {
    throw new Error('A stag is added to the full wedding day.')
  }
  if (input.withStag && !input.stagDate) {
    throw new Error('A stag needs its own date.')
  }
  const eventDate = input.eventDate.trim()
  if (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    throw new Error('Choose a date.')
  }
  const stagDate = input.withStag ? input.stagDate : null
  await query(
    `UPDATE leads SET
      partner_one = $1, partner_two = $2, email = $3, phone = $4, event_date = $5,
      package_id = $6, with_stag = $7, stag_date = $8, message = $9,
      stage = $11, fit = $12
     WHERE id = $10`,
    [
      partnerOne,
      partnerTwo,
      email,
      optional(input.phone, 40),
      eventDate || null,
      packageId,
      input.withStag ? 1 : 0,
      stagDate,
      optional(input.message, 2000),
      id,
      input.stage === undefined ? existing.stage : asLeadStage(input.stage),
      input.fit === undefined ? existing.fit : asLeadFit(input.fit),
    ],
  )
  const saved = (await listLeads()).find((lead) => lead.id === id)
  if (!saved) throw new Error('That inquiry is not on the desk.')
  return saved
}

export async function removeLead(id: number): Promise<void> {
  const leadId = positiveId(id, 'That inquiry is not on the desk.')
  await ensureLeadColumns()
  const rows = await query<{ id: number }>(
    'DELETE FROM leads WHERE id = $1 RETURNING id',
    [leadId],
  )
  if (!rows.at(0)) throw new Error('That inquiry is not on the desk.')
}

export async function setLeadResponded(
  id: number,
  responded: boolean,
): Promise<void> {
  const leadId = positiveId(id, 'That inquiry is not on the desk.')
  await ensureLeadColumns()
  const rows = await query<{ id: number }>(
    'UPDATE leads SET responded = $1 WHERE id = $2 RETURNING id',
    [responded ? 1 : 0, leadId],
  )
  if (!rows.at(0)) throw new Error('That inquiry is not on the desk.')
}

export async function setLeadStage(id: number, stage: string): Promise<void> {
  const leadId = positiveId(id, 'That inquiry is not on the desk.')
  await ensureLeadColumns()
  const rows = await query<{ id: number }>(
    'UPDATE leads SET stage = $1 WHERE id = $2 RETURNING id',
    [asLeadStage(stage), leadId],
  )
  if (!rows.at(0)) throw new Error('That inquiry is not on the desk.')
}

export async function setLeadFit(id: number, fit: string): Promise<void> {
  const leadId = positiveId(id, 'That inquiry is not on the desk.')
  await ensureLeadColumns()
  const rows = await query<{ id: number }>(
    'UPDATE leads SET fit = $1 WHERE id = $2 RETURNING id',
    [asLeadFit(fit), leadId],
  )
  if (!rows.at(0)) throw new Error('That inquiry is not on the desk.')
}

export async function listPayments(): Promise<PaymentView[]> {
  await ensurePaymentColumns()
  const rows = await query<{
    id: number
    invoice_id: number
    booking_id: number
    partner_one: string
    partner_two: string
    cents: unknown
    note: string
    paid_on: string
    method: string
    hst_cents: unknown
    fee_cents: unknown
  }>(
    `SELECT payments.id, payments.invoice_id, invoices.booking_id, bookings.partner_one, bookings.partner_two,
            payments.cents, payments.note, payments.paid_on, payments.method, payments.hst_cents, payments.fee_cents
     FROM payments
     JOIN invoices ON invoices.id = payments.invoice_id
     JOIN bookings ON bookings.id = invoices.booking_id
     ORDER BY payments.id DESC`,
  )
  return rows.map((row) => ({
    id: row.id,
    invoiceId: row.invoice_id,
    bookingId: row.booking_id,
    names: `${pairNames(row.partner_one, row.partner_two)}`,
    cents: whole(row.cents, 'Payment'),
    note: row.note,
    paidOn: row.paid_on,
    method: row.method,
    hstCents: Math.max(0, Number(row.hst_cents ?? 0) || 0),
    feeCents: Math.max(0, Number(row.fee_cents ?? 0) || 0),
  }))
}

/** One booking's payments, oldest first, for receipts. */
export async function paymentsForBooking(
  bookingId: number,
): Promise<PaymentView[]> {
  return (await listPayments())
    .filter((payment) => payment.bookingId === bookingId)
    .sort((a, b) => a.id - b.id)
}

async function paymentRow(id: number): Promise<{
  id: number
  invoiceId: number
  bookingId: number
  cents: number
  paidOn: string
  method: string
}> {
  const paymentId = positiveId(id, 'That payment is not on the book.')
  const rows = await query<{
    id: number
    invoice_id: number
    booking_id: number
    cents: unknown
    paid_on: string
    method: string
  }>(
    `SELECT payments.id, payments.invoice_id, invoices.booking_id, payments.cents,
            payments.paid_on, payments.method
     FROM payments
     JOIN invoices ON invoices.id = payments.invoice_id
     WHERE payments.id = $1`,
    [paymentId],
  )
  const row = rows.at(0)
  if (!row) throw new Error('That payment is not on the book.')
  return {
    id: whole(row.id, 'Payment'),
    invoiceId: whole(row.invoice_id, 'Invoice'),
    bookingId: whole(row.booking_id, 'Booking'),
    cents: whole(row.cents, 'Payment'),
    paidOn: row.paid_on,
    method: row.method,
  }
}

/** A payment edit can book a date. It never unbooks one. */
async function syncPaymentLedger(bookingId: number): Promise<void> {
  const invoiceRow = await invoiceFor(bookingId)
  if (!invoiceRow) return
  const sums = await query<{ total: unknown }>(
    'SELECT COALESCE(SUM(cents), 0) AS total FROM payments WHERE invoice_id = $1',
    [invoiceRow.id],
  )
  const received = Math.max(0, whole(sums.at(0)?.total ?? 0, 'Payment'))
  const before = toInvoice(invoiceRow)
  const booking = toState(await bookingRow(bookingId))
  if (received >= before.receivedCents) {
    const prices = await packagePriceMap()
    const transition = recordMoney(
      booking,
      before,
      received - before.receivedCents,
      prices.ceremony,
    )
    await saveBooking(bookingId, transition.booking, transition.invoice)
    return
  }
  await query('UPDATE invoices SET received_cents = $1 WHERE id = $2', [
    received,
    invoiceRow.id,
  ])
}

export async function updatePayment(
  id: number,
  cents: number,
  note: string,
  paidOn?: string,
  method?: string,
): Promise<PaymentView> {
  if (!Number.isInteger(cents) || cents === 0)
    throw new Error('Enter an amount.')
  await ensurePaymentColumns()
  const current = await paymentRow(id)
  await query(
    'UPDATE payments SET cents = $1, note = $2, paid_on = $3, method = $4 WHERE id = $5',
    [
      cents,
      optional(note, 200),
      paidOn === undefined ? current.paidOn : paymentDate(paidOn),
      method === undefined ? current.method : paymentMethod(method),
      current.id,
    ],
  )
  await syncPaymentLedger(current.bookingId)
  const saved = (await listPayments()).find(
    (payment) => payment.id === current.id,
  )
  if (!saved) throw new Error('That payment is not on the book.')
  return saved
}

export async function removePayment(id: number): Promise<void> {
  const current = await paymentRow(id)
  await query('DELETE FROM payments WHERE id = $1', [current.id])
  await syncPaymentLedger(current.bookingId)
}

const ensureSite = once(ensureSiteStep)
async function ensureSiteStep(): Promise<void> {
  await query(
    `CREATE TABLE IF NOT EXISTS site (
      id integer PRIMARY KEY CHECK (id = 1),
      kind_words integer NOT NULL DEFAULT 0
    )`,
  )
  await query(
    'INSERT INTO site (id, kind_words) VALUES (1, 0) ON CONFLICT (id) DO NOTHING',
  )
}

/** The wedding page Kind Words section. Missing or unset means off. */
export async function kindWordsOn(): Promise<boolean> {
  await ensureSite()
  const rows = await query<{ kind_words: unknown }>(
    'SELECT kind_words FROM site WHERE id = 1',
  )
  return flag(rows.at(0)?.kind_words)
}

export async function setKindWords(on: boolean): Promise<boolean> {
  await ensureSite()
  await query('UPDATE site SET kind_words = $1 WHERE id = 1', [on ? 1 : 0])
  return kindWordsOn()
}

const ensureProfileColumns = once(ensureProfileColumnsStep)
async function ensureProfileColumnsStep(): Promise<void> {
  await ensureSite()
  await addSiteColumn('owner_email', 'text')
  await addSiteColumn('home_base', 'text')
  await addSiteColumn('duns_number', 'text')
}

async function addSiteColumn(name: string, definition: string): Promise<void> {
  try {
    await query(`ALTER TABLE site ADD COLUMN ${name} ${definition}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/duplicate column|already exists/i.test(message)) return
    throw error
  }
}

export async function deskProfile(): Promise<{
  email: string
  homeBase: string
  dunsNumber: string
}> {
  await ensureProfileColumns()
  const rows = await query<{
    owner_email: string | null
    home_base: string | null
    duns_number: string | null
  }>('SELECT owner_email, home_base, duns_number FROM site WHERE id = 1')
  const row = rows.at(0)
  if (!row) {
    return { email: DESK_OWNER_EMAIL, homeBase: HOME_BASE, dunsNumber: '' }
  }
  return {
    email: (row.owner_email ?? '').trim() || DESK_OWNER_EMAIL,
    homeBase: (row.home_base ?? '').trim() || HOME_BASE,
    dunsNumber: (row.duns_number ?? '').trim(),
  }
}

export async function saveDeskProfile(input: {
  email: string
  homeBase: string
  dunsNumber?: string
}): Promise<{ email: string; homeBase: string; dunsNumber: string }> {
  await ensureProfileColumns()
  const email = text(input.email, 120, 'The desk email')
  if (!email.includes('@')) throw new Error('Enter an email address.')
  const homeBase = text(input.homeBase, 120, 'The home base')
  // The D-U-N-S number is optional: an omitted value keeps what is stored,
  // a provided value (even blank) replaces it.
  const dunsNumber =
    input.dunsNumber === undefined
      ? (await deskProfile()).dunsNumber
      : optional(input.dunsNumber, 32)
  await query(
    'UPDATE site SET owner_email = $1, home_base = $2, duns_number = $3 WHERE id = 1',
    [email, homeBase, dunsNumber],
  )
  return deskProfile()
}

async function addReviewColumn(
  name: string,
  definition: string,
): Promise<void> {
  try {
    await query(`ALTER TABLE reviews ADD COLUMN ${name} ${definition}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/duplicate column|already exists/i.test(message)) return
    throw error
  }
}

const ensureReviews = once(ensureReviewsStep)
async function ensureReviewsStep(): Promise<void> {
  await query(
    `CREATE TABLE IF NOT EXISTS reviews (
      id integer PRIMARY KEY,
      quote text NOT NULL,
      names text NOT NULL DEFAULT '',
      when_label text NOT NULL DEFAULT ''
    )`,
  )
  await addReviewColumn('event_type', `text NOT NULL DEFAULT ''`)
  await addReviewColumn('town', `text NOT NULL DEFAULT ''`)
  await addReviewColumn('reviewed_on', `text NOT NULL DEFAULT ''`)
  await addReviewColumn('source', `text NOT NULL DEFAULT 'other'`)
  await addReviewColumn('show_on_site', `integer NOT NULL DEFAULT 0`)
  await addReviewColumn('stars', `integer NOT NULL DEFAULT 0`)
  await addReviewColumn('link', `text NOT NULL DEFAULT ''`)
  await addReviewColumn('external_id', `text NOT NULL DEFAULT ''`)
}

let reviewsReady = false

/** The reviews table and its newer columns, checked once per Worker. */
async function reviewsOnce(): Promise<void> {
  if (reviewsReady) return
  await ensureReviews()
  reviewsReady = true
}

type ReviewRow = {
  id: number
  quote: string
  names: string
  event_type: string
  town: string
  reviewed_on: string
  source: string
  show_on_site: unknown
  stars: unknown
  link: string | null
  external_id: string | null
}

function toReview(row: ReviewRow): ReviewView {
  const source: ReviewSource = isReviewSource(row.source) ? row.source : 'other'
  return {
    id: whole(row.id, 'Review'),
    quote: row.quote,
    names: row.names,
    eventType: row.event_type,
    town: row.town,
    date: row.reviewed_on,
    source,
    show: flag(row.show_on_site),
    stars: (() => {
      const stars = Number(row.stars ?? 0)
      return Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : null
    })(),
    link: row.link ?? '',
    externalId: row.external_id ?? '',
  }
}

const REVIEW_COLUMNS =
  'id, quote, names, event_type, town, reviewed_on, source, show_on_site, stars, link, external_id'

function reviewId(id: number): number {
  if (!Number.isInteger(id) || id < 1) {
    throw new Error('That review is not on the page.')
  }
  return id
}

function parseReview(
  input: ReviewDraft,
  current?: ReviewView,
): Omit<ReviewView, 'id'> {
  const quote = input.quote.trim()
  const names = input.names.trim()
  const eventType = input.eventType.trim()
  const town = input.town.trim()
  const date = input.date.trim()
  if (!quote) throw new Error('The review is required.')
  if (quote.length > 800) throw new Error('That review is too long.')
  if (names.length > 80) throw new Error('That name is too long.')
  if (eventType.length > 80) throw new Error('That event type is too long.')
  if (town.length > 80) throw new Error('That town is too long.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error('The date is required.')
  const [year, month, day] = date.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error('That date is not valid.')
  }
  if (!isReviewSource(input.source)) {
    throw new Error('Choose where the review came from.')
  }
  return {
    quote,
    names,
    eventType,
    town,
    date,
    source: input.source,
    show: input.show,
    stars:
      input.stars === undefined
        ? (current?.stars ?? null)
        : parseStars(input.stars),
    link:
      input.link === undefined
        ? (current?.link ?? '')
        : parseReviewLink(input.link),
    externalId:
      input.externalId === undefined
        ? (current?.externalId ?? '')
        : parseExternalId(input.externalId),
  }
}

export async function listReviews(): Promise<ReviewView[]> {
  await ensureReviews()
  const rows = await query<ReviewRow>(
    `SELECT ${REVIEW_COLUMNS} FROM reviews ORDER BY reviewed_on DESC, id DESC`,
  )
  return rows.map(toReview)
}

/** Public cards. Only reviews switched on, newest first. */
export async function homepageReviews(): Promise<PublicReview[]> {
  const reviews = await listReviews()
  return reviews
    .filter((review) => review.show)
    .map((review) => ({
      id: review.id,
      quote: review.quote,
      names: review.names,
      eventType: review.eventType,
      town: review.town,
      date: review.date,
      source: review.source,
      stars: review.stars,
      link: review.link,
    }))
}

/**
 * Adds a review unless it repeats one already on the page (same externalId,
 * or same names, source and date); then nothing is inserted.
 */
export async function addReviewOnce(
  input: ReviewDraft,
): Promise<{ duplicate: boolean; review: ReviewView }> {
  await ensureReviews()
  const draft = parseReview(input)
  const existing = findDuplicateReview(await listReviews(), draft)
  if (existing) return { duplicate: true, review: existing }
  return { duplicate: false, review: await addReview(input) }
}

export async function addReview(input: ReviewDraft): Promise<ReviewView> {
  await ensureReviews()
  const review = parseReview(input)
  const ids = await query<{ id: number }>(
    'SELECT COALESCE(MAX(id), 0) + 1 AS id FROM reviews',
  )
  const id = whole(ids.at(0)?.id, 'Review')
  await query(
    `INSERT INTO reviews (id, quote, names, when_label, event_type, town, reviewed_on, source, show_on_site, stars, link, external_id)
     VALUES ($1, $2, $3, '', $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      id,
      review.quote,
      review.names,
      review.eventType,
      review.town,
      review.date,
      review.source,
      review.show ? 1 : 0,
      review.stars ?? 0,
      review.link,
      review.externalId,
    ],
  )
  await forgetPublicSite()
  return { id, ...review }
}

export async function updateReview(
  id: number,
  input: ReviewDraft,
): Promise<ReviewView> {
  const reviewIdValue = reviewId(id)
  await ensureReviews()
  const current = (await listReviews()).find(
    (item) => item.id === reviewIdValue,
  )
  const review = parseReview(input, current)
  const rows = await query<ReviewRow>(
    `UPDATE reviews
     SET quote = $1, names = $2, event_type = $3, town = $4, reviewed_on = $5, source = $6, show_on_site = $7,
         stars = $8, link = $9, external_id = $10
     WHERE id = $11
     RETURNING ${REVIEW_COLUMNS}`,
    [
      review.quote,
      review.names,
      review.eventType,
      review.town,
      review.date,
      review.source,
      review.show ? 1 : 0,
      review.stars ?? 0,
      review.link,
      review.externalId,
      reviewIdValue,
    ],
  )
  const saved = rows.at(0)
  if (!saved) throw new Error('That review is not on the page.')
  await forgetPublicSite()
  return toReview(saved)
}

export async function setReviewShown(
  id: number,
  show: boolean,
): Promise<ReviewView> {
  const reviewIdValue = reviewId(id)
  await ensureReviews()
  const rows = await query<ReviewRow>(
    `UPDATE reviews SET show_on_site = $1 WHERE id = $2 RETURNING ${REVIEW_COLUMNS}`,
    [show ? 1 : 0, reviewIdValue],
  )
  const saved = rows.at(0)
  if (!saved) throw new Error('That review is not on the page.')
  await forgetPublicSite()
  return toReview(saved)
}

export async function removeReview(id: number): Promise<void> {
  const reviewIdValue = reviewId(id)
  await ensureReviews()
  await query('DELETE FROM reviews WHERE id = $1', [reviewIdValue])
  await forgetPublicSite()
}

export async function getTerms(): Promise<string> {
  const rows = await query<{ body: string }>(
    'SELECT body FROM terms WHERE id = 1',
  )
  const body = rows.at(0)?.body
  if (!body) throw new Error('The terms document is missing.')
  return body
}

export async function updateTerms(body: string): Promise<string> {
  if (typeof body !== 'string' || !body.trim()) {
    throw new Error('The terms cannot be empty.')
  }
  const next = text(body, 20000, 'The terms')
  const rows = await query<{ body: string }>(
    'UPDATE terms SET body = $1 WHERE id = 1 RETURNING body',
    [next],
  )
  const saved = rows.at(0)?.body
  if (!saved) throw new Error('The terms document is missing.')
  return saved
}

export async function listQuestions(): Promise<
  { id: number; prompt: string }[]
> {
  return query<{ id: number; prompt: string }>(
    'SELECT id, prompt FROM questions ORDER BY sort, id',
  )
}

export async function addQuestion(prompt: string): Promise<void> {
  const next = text(prompt, 500, 'The question')
  const rows = await query<{ sort: number }>(
    'SELECT COALESCE(MAX(sort), 0) + 1 AS sort FROM questions',
  )
  const sort = whole(rows.at(0)?.sort ?? 1, 'Question')
  await query('INSERT INTO questions (prompt, sort) VALUES ($1, $2)', [
    next,
    sort,
  ])
}

export async function listMedia(): Promise<
  { id: number; title: string; url: string }[]
> {
  return query<{ id: number; title: string; url: string }>(
    'SELECT id, title, url FROM media ORDER BY id DESC',
  )
}

export async function addMedia(title: string, url: string): Promise<void> {
  const nextTitle = text(title, 120, 'A title')
  const nextUrl = text(url, 500, 'A link')
  await query('INSERT INTO media (title, url) VALUES ($1, $2)', [
    nextTitle,
    nextUrl,
  ])
}

export async function updateQuestion(
  id: number,
  prompt: string,
): Promise<{ id: number; prompt: string }> {
  const questionId = positiveId(id, 'That question is not on the desk.')
  const next = text(prompt, 500, 'The question')
  const rows = await query<{ id: number; prompt: string }>(
    'UPDATE questions SET prompt = $1 WHERE id = $2 RETURNING id, prompt',
    [next, questionId],
  )
  const saved = rows.at(0)
  if (!saved) throw new Error('That question is not on the desk.')
  return { id: whole(saved.id, 'Question'), prompt: saved.prompt }
}

export async function removeQuestion(id: number): Promise<void> {
  const questionId = positiveId(id, 'That question is not on the desk.')
  const rows = await query<{ id: number }>(
    'DELETE FROM questions WHERE id = $1 RETURNING id',
    [questionId],
  )
  if (!rows.at(0)) throw new Error('That question is not on the desk.')
}

export async function updateMedia(
  id: number,
  title: string,
  url: string,
): Promise<{ id: number; title: string; url: string }> {
  const mediaId = positiveId(id, 'That link is not on the desk.')
  const nextTitle = text(title, 120, 'A title')
  const nextUrl = text(url, 500, 'A link')
  const rows = await query<{ id: number; title: string; url: string }>(
    'UPDATE media SET title = $1, url = $2 WHERE id = $3 RETURNING id, title, url',
    [nextTitle, nextUrl, mediaId],
  )
  const saved = rows.at(0)
  if (!saved) throw new Error('That link is not on the desk.')
  return { id: whole(saved.id, 'Media'), title: saved.title, url: saved.url }
}

export async function removeMedia(id: number): Promise<void> {
  const mediaId = positiveId(id, 'That link is not on the desk.')
  const rows = await query<{ id: number }>(
    'DELETE FROM media WHERE id = $1 RETURNING id',
    [mediaId],
  )
  if (!rows.at(0)) throw new Error('That link is not on the desk.')
}

const PACKAGE_ORDER: PackageId[] = ['full', 'reception', 'stag', 'ceremony']

const PACKAGE_OFFER_TABLE = `CREATE TABLE IF NOT EXISTS package_offers (
  id text PRIMARY KEY,
  name text NOT NULL,
  detail text NOT NULL,
  cents integer NOT NULL
)`

type OfferRow = {
  id: string
  name: string
  detail: string
  cents: unknown
}

function offersFromRows(rows: OfferRow[]): PackageOffer[] {
  const byId = new Map(rows.map((row) => [row.id, row]))
  return PACKAGE_ORDER.map((id) => {
    const row = byId.get(id)
    const copy = PACKAGE_BUTTON_COPY.find((item) => item.id === id)
    return {
      id,
      name: row?.name || copy?.name || id,
      detail: row?.detail || copy?.detail || '',
      cents: row ? whole(row.cents, 'Price') : PACKAGE_CENTS[id],
    }
  })
}

const ensurePackageOffers = once(ensurePackageOffersStep)
async function ensurePackageOffersStep(): Promise<void> {
  await query(PACKAGE_OFFER_TABLE)
  for (const item of PACKAGE_BUTTON_COPY) {
    await query(
      `INSERT INTO package_offers (id, name, detail, cents)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [item.id, item.name, item.detail, PACKAGE_CENTS[item.id]],
    )
  }
}

export async function listPackageOffers(): Promise<PackageOffer[]> {
  const results = await queryBatch([
    { sql: PACKAGE_OFFER_TABLE },
    { sql: 'SELECT id, name, detail, cents FROM package_offers' },
  ])
  return offersFromRows(results[1] as OfferRow[])
}

/** One Book call: the token and the four packages. Null when the token is not on this book. */
export async function packagesForToken(
  token: string,
): Promise<PackageOffer[] | null> {
  if (!token) return null
  const results = await queryBatch([
    {
      sql: 'SELECT role FROM bots WHERE token = $1',
      params: [token],
    },
    { sql: PACKAGE_OFFER_TABLE },
    { sql: 'SELECT id, name, detail, cents FROM package_offers' },
  ])
  const role = results.at(0)?.at(0)?.role
  if (typeof role !== 'string') return null
  asRole(role)
  return offersFromRows(results[2] as OfferRow[])
}

export async function packagePriceMap(): Promise<Record<PackageId, number>> {
  const offers = await listPackageOffers()
  const price = (id: PackageId) => {
    const offer = offers.find((item) => item.id === id)
    return offer ? offer.cents : PACKAGE_CENTS[id]
  }
  return {
    full: price('full'),
    reception: price('reception'),
    stag: price('stag'),
    ceremony: price('ceremony'),
    custom: price('custom'),
  }
}

export async function updatePackageOffer(input: {
  id: string
  name: string
  detail: string
  cents: number
}): Promise<PackageOffer> {
  if (!isPackageId(input.id)) throw new Error('Choose a package.')
  const name = text(input.name, 80, 'The package name')
  const detail = text(input.detail, 2000, 'The package detail')
  if (
    !Number.isInteger(input.cents) ||
    input.cents <= 0 ||
    input.cents > 10_000_000
  ) {
    throw new Error('Enter a price above $0.')
  }
  await ensurePackageOffers()
  const rows = await query<{ id: string }>(
    `UPDATE package_offers SET name = $1, detail = $2, cents = $3
     WHERE id = $4 RETURNING id`,
    [name, detail, input.cents, input.id],
  )
  if (!rows.at(0)) throw new Error('Choose a package.')
  const saved = (await listPackageOffers()).find((item) => item.id === input.id)
  if (!saved) throw new Error('Choose a package.')
  await forgetPublicSite()
  return saved
}

function offerName(offers: PackageOffer[], id: string): string {
  return (
    offers.find((item) => item.id === id)?.name ??
    (isPackageId(id) ? packageName(id) : id)
  )
}

function namedView(view: BookingView, offers: PackageOffer[]): BookingView {
  return { ...view, packageName: offerName(offers, view.packageId) }
}

async function present(view: BookingView): Promise<BookingView> {
  return namedView(view, await listPackageOffers())
}

function positiveId(id: number, missing: string): number {
  if (!Number.isInteger(id) || id < 1) throw new Error(missing)
  return id
}

export type PublicCatalog = {
  reviews: PublicReview[]
  packages: PackageOffer[]
  /** Which reviews each page shows: Google's, the owner's, or both. */
  reviewDisplay: Record<ReviewPage, ReviewDisplay>
}

const REVIEW_DISPLAY_TABLE = `CREATE TABLE IF NOT EXISTS review_display (
  page text PRIMARY KEY,
  mode text NOT NULL
)`

export function reviewDisplayFrom(
  rows: { page: string; mode: string }[],
): Record<ReviewPage, ReviewDisplay> {
  const display: Record<ReviewPage, ReviewDisplay> = {
    home: 'both',
    weddings: 'both',
  }
  for (const row of rows) {
    if (
      (row.page === 'home' || row.page === 'weddings') &&
      isReviewDisplay(row.mode)
    ) {
      display[row.page] = row.mode
    }
  }
  return display
}

export async function readReviewDisplay(): Promise<
  Record<ReviewPage, ReviewDisplay>
> {
  await query(REVIEW_DISPLAY_TABLE)
  return reviewDisplayFrom(
    await query<{ page: string; mode: string }>(
      'SELECT page, mode FROM review_display',
    ),
  )
}

export async function setReviewDisplay(
  page: ReviewPage,
  mode: ReviewDisplay,
): Promise<Record<ReviewPage, ReviewDisplay>> {
  await query(REVIEW_DISPLAY_TABLE)
  await query(
    `INSERT INTO review_display (page, mode) VALUES ($1, $2)
     ON CONFLICT (page) DO UPDATE SET mode = EXCLUDED.mode`,
    [page, mode],
  )
  return readReviewDisplay()
}

/** Reviews and packages in one Book call. */
export async function loadPublicCatalog(): Promise<PublicCatalog> {
  await reviewsOnce()
  const results = await queryBatch([
    {
      sql: `SELECT ${REVIEW_COLUMNS} FROM reviews
            WHERE show_on_site <> 0
            ORDER BY reviewed_on DESC, id DESC`,
    },
    { sql: PACKAGE_OFFER_TABLE },
    { sql: 'SELECT id, name, detail, cents FROM package_offers' },
    { sql: REVIEW_DISPLAY_TABLE },
    { sql: 'SELECT page, mode FROM review_display' },
  ])
  const reviews = (results[0] as ReviewRow[]).map((row): PublicReview => {
    const review = toReview(row)
    return {
      id: review.id,
      quote: review.quote,
      names: review.names,
      eventType: review.eventType,
      town: review.town,
      date: review.date,
      source: review.source,
      stars: review.stars,
      link: review.link,
    }
  })
  return {
    reviews,
    packages: offersFromRows(results[2] as OfferRow[]),
    reviewDisplay: reviewDisplayFrom(
      (results[4] ?? []) as { page: string; mode: string }[],
    ),
  }
}

/**
 * Bot names are unique, so the desk can tell which one acted. Older
 * duplicates get a number on the later ones ("Reviews 2").
 */
async function uniqueBotNames(): Promise<void> {
  const rows = await query<{ id: number; name: string }>(
    'SELECT id, name FROM bots ORDER BY id',
  )
  const seen = new Set<string>()
  for (const row of rows) {
    const key = row.name.trim().toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      continue
    }
    let n = 2
    while (seen.has(`${key} ${n}`)) n += 1
    const next = `${row.name.trim()} ${n}`
    seen.add(next.toLowerCase())
    await query('UPDATE bots SET name = $1 WHERE id = $2', [next, row.id])
  }
}

async function ensureBotNameFree(name: string, exceptId: number | null) {
  const rows = await query<{ id: number; name: string }>(
    'SELECT id, name FROM bots',
  )
  const clash = rows.find(
    (row) =>
      row.id !== exceptId &&
      row.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )
  if (clash)
    throw new Error(
      `Another bot is already named ${clash.name}. Pick a different name.`,
    )
}

export async function listBots(): Promise<
  { id: number; name: string; role: BotRole }[]
> {
  await uniqueBotNames()
  const rows = await query<{ id: number; name: string; role: string }>(
    'SELECT id, name, role FROM bots ORDER BY id',
  )
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    role: asRole(row.role),
  }))
}

function asRole(value: string): BotRole {
  if (value === 'reader' || value === 'writer' || value === 'ceo') return value
  throw new Error('That role is not on an invite.')
}

export async function updateBot(
  id: number,
  name: string,
  role: string,
): Promise<{ id: number; name: string; role: BotRole }> {
  const botId = positiveId(id, 'That bot is not on the desk.')
  const nextName = text(name, 80, 'A name')
  const nextRole = asRole(role)
  await ensureBotNameFree(nextName, botId)
  const rows = await query<{ id: number }>(
    'UPDATE bots SET name = $1, role = $2 WHERE id = $3 RETURNING id',
    [nextName, nextRole, botId],
  )
  if (!rows.at(0)) throw new Error('That bot is not on the desk.')
  return { id: botId, name: nextName, role: nextRole }
}

export async function removeBot(id: number): Promise<void> {
  const botId = positiveId(id, 'That bot is not on the desk.')
  const rows = await query<{ id: number }>(
    'DELETE FROM bots WHERE id = $1 RETURNING id',
    [botId],
  )
  if (!rows.at(0)) throw new Error('That bot is not on the desk.')
}

export async function inviteBot(
  name: string,
  role: string,
): Promise<{ token: string }> {
  const nextName = text(name, 80, 'A name')
  const nextRole = asRole(role)
  await ensureBotNameFree(nextName, null)
  const token = randomBytes(24).toString('hex')
  await query('INSERT INTO bots (name, token, role) VALUES ($1, $2, $3)', [
    nextName,
    token,
    nextRole,
  ])
  return { token }
}

export async function botFromToken(
  token: string,
): Promise<{ id: number; name: string; role: BotRole } | null> {
  if (!token) return null
  const rows = await query<{ id: number; name: string; role: string }>(
    'SELECT id, name, role FROM bots WHERE token = $1',
    [token],
  )
  const row = rows.at(0)
  if (!row) return null
  return { id: row.id, name: row.name, role: asRole(row.role) }
}

function planningSeed(row: BookingRow): PlanningSeed {
  const ceremony = row.venue_street.trim()
  const receptionStreet = row.venue_two_street.trim()
  return {
    coupleNames: `${pairNames(row.partner_one, row.partner_two)}`,
    email: row.email,
    phone: row.phone,
    weddingDate: longDate(row.event_date),
    venueName: row.venue_name,
    ceremonyAddress: ceremony,
    receptionAddress: receptionStreet || ceremony,
  }
}

const SUGGESTION_SEED: PlanningSeed = {
  coupleNames: '',
  email: '',
  phone: '',
  weddingDate: '',
  venueName: '',
}

export async function suggestionsForCouple(
  slugValue: string,
  presetKey: string,
): Promise<SongHit[]> {
  await ensurePlanningColumn()
  const rows = await query<{
    slug: string
    sample?: unknown
    planning?: string
  }>('SELECT slug, sample, planning FROM bookings')
  const plans = rows.map((row) => ({
    slug: row.slug,
    sample: flag(row.sample),
    timeline: parsePlanning(row.planning, SUGGESTION_SEED).planning.timeline,
  }))
  return rankSuggestions(presetKey, songsFromPlans(plans, slugValue))
}

export async function coupleBySlug(slugValue: string) {
  await ensurePlanningColumn()
  await ensureDiscountColumn()
  const rows = await query<BookingRow & { planning?: string }>(
    'SELECT * FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const row = rows.at(0)
  if (!row) return null
  // The invoice and the package offers are independent reads; fetch
  // them together instead of one after the other (present() folded
  // into its two steps so the offers ride along with the invoice).
  const [invoice, offers] = await Promise.all([
    invoiceFor(row.id),
    listPackageOffers(),
  ])
  const view = namedView(toView(row, invoice), offers)
  const planning = parsePlanning(row.planning, planningSeed(row))
  return {
    partnerOne: view.partnerOne,
    partnerTwo: view.partnerTwo,
    eventDate: view.eventDate,
    stagDate: view.stagDate,
    stagReleased: view.stagReleased,
    packageId: view.packageId,
    packageName: view.packageName,
    withStag: view.withStag,
    status: view.status,
    sample: view.sample,
    venueName: view.venueName,
    venueTwoName: view.venueTwoName,
    holdStartedOn: view.holdStartedOn,
    holdLastDay: view.holdLastDay,
    bookedOn: view.bookedOn,
    totalCents: view.invoice?.totalCents ?? view.totalCents,
    depositCents: view.invoice?.depositCents ?? view.depositCents,
    discountCents: view.discountCents,
    receivedCents: view.invoice?.receivedCents ?? 0,
    balanceCents: view.invoice?.balanceCents ?? view.totalCents,
    invoiceStatus: view.invoice?.status ?? null,
    invoiceSlug: view.invoice?.slug ?? null,
    uplights: view.uplights,
    gallery: view.galleryCard,
    planning: planning.planning,
    planningSaved: planning.saved,
  }
}

/**
 * A couple save whose base version is stale: another phone (or the
 * desk) saved first. A distinct error, not a generic failure, so the
 * portal can stop retrying and show the couple the calm conflict
 * state instead of silently overwriting the newer save.
 */
export class PlanConflictError extends Error {
  readonly code = 'PLAN_CONFLICT'
  constructor() {
    super('This plan was just changed on another phone.')
    this.name = 'PlanConflictError'
  }
}

/**
 * A save refused because the plan is locked. Its own class so callers
 * can tell a lock refusal from a plain failure structurally instead
 * of matching on the message: a lock refusal is never worth retrying.
 */
export class PlanLockedError extends Error {
  readonly code = 'PLAN_LOCKED'
  constructor() {
    super('This plan is locked.')
    this.name = 'PlanLockedError'
  }
}

/**
 * A "Looks right" refused because the facts on the card moved
 * between the couple opening it and tapping: what they were shown
 * no longer matches what the server derives now, so confirming
 * would record agreement with facts they never saw. Nothing is
 * written. The error carries the stored plan and the current
 * facts, so the caller can hand the couple the refreshed card
 * instead of an error message.
 */
export class HandshakeFactsChangedError extends Error {
  readonly code = 'HANDSHAKE_FACTS_CHANGED'
  readonly planning: Planning
  readonly facts: HandshakeFacts
  /**
   * The booking's own date and venue as the server reads them
   * now, attached by confirmCouplePlan on its way out: the
   * portal's header line reads the booking off the page it
   * loaded with, which can lag the same edit that moved the
   * card's facts, and a refusal is exactly the moment the two
   * must not disagree.
   */
  readonly booking?: { eventDate: string; venueName: string }
  constructor(
    planning: Planning,
    facts: HandshakeFacts,
    booking?: { eventDate: string; venueName: string },
  ) {
    super('The facts on the card changed before the tap landed.')
    this.name = 'HandshakeFactsChangedError'
    this.planning = planning
    this.facts = facts
    this.booking = booking
  }
}

/** The stored planning text exactly as read, for the compare-and-swap. */
function storedPlanningText(row: { planning?: string }): string {
  return typeof row.planning === 'string' ? row.planning : ''
}

/**
 * One planning write as a single Book call: a compare-and-swap on the
 * stored text (write only if the plan is still byte-for-byte what was
 * read) plus a read-back of what landed, batched together. The Book
 * runs a batch inside one Durable Object call with no awaits between
 * its statements, so no other save can slip between the swap and the
 * read-back. Separate query calls get no such promise: two saves on
 * separate calls can interleave read-for-read and write-for-write,
 * which is exactly the lost update the overwrite guard exists to stop.
 */
async function casWritePlanning(
  rowId: number,
  oldText: string,
  planning: Planning,
): Promise<boolean> {
  const newText = JSON.stringify(planning)
  const [, after] = await queryBatch<{ planning?: string }>([
    {
      sql: "UPDATE bookings SET planning = $1 WHERE id = $2 AND COALESCE(planning, '') = $3",
      params: [newText, rowId, oldText],
    },
    { sql: 'SELECT planning FROM bookings WHERE id = $1', params: [rowId] },
  ])
  return after?.at(0)?.planning === newText
}

/**
 * The one road every planning write travels: read the stored plan,
 * build the next one, land it through the compare-and-swap above, and
 * bump planVersion. A save that carries the version it loaded
 * (baseVersion) gets exactly one attempt — if the stored plan has
 * moved past it, in the read or in the swap, the save is refused with
 * PlanConflictError. A save without a base version (the store's own
 * field writes) re-reads and re-merges until it lands, so writers who
 * touch different fields never overwrite each other either.
 */
async function writePlanning(
  slugValue: string,
  opts: { baseVersion?: number; refuseLocked?: boolean; saveId?: string },
  build: (existing: Planning, seed: PlanningSeed) => Planning,
): Promise<{
  planning: Planning
  row: BookingRow & { planning?: string }
  adopted: boolean
}> {
  await ensurePlanningColumn()
  const attempts = opts.baseVersion !== undefined ? 1 : 3
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const rows = await query<BookingRow & { planning?: string }>(
      'SELECT * FROM bookings WHERE slug = $1',
      [slugValue],
    )
    const row = rows.at(0)
    if (!row) throw new Error('That page was not found.')
    const seed = planningSeed(row)
    const existing = parsePlanning(row.planning, seed).planning
    if (
      opts.refuseLocked &&
      isPlanLockedAt(existing, row.event_date, torontoToday()) &&
      !essentialsPlanApplies(
        existing,
        row.event_date,
        (row.booked_on ?? '').trim() || null,
        torontoToday(),
      )
    ) {
      throw new PlanLockedError()
    }
    if (
      opts.baseVersion !== undefined &&
      opts.baseVersion !== existing.planVersion
    ) {
      // The version moved — but if the write that moved it was this
      // very save landing earlier (its response never reached the
      // couple, so they retried with the same save id), the retry is
      // not a conflict: adopt the stored plan and let the saver send
      // anything newer against its version. Only the save that wrote
      // the stored id can match it — every other writer clears the
      // id, so another session's stale save still refuses here.
      if (opts.saveId && existing.lastSaveId === opts.saveId) {
        return { planning: existing, row, adopted: true }
      }
      throw new PlanConflictError()
    }
    const planning: Planning = {
      ...build(existing, seed),
      planVersion: existing.planVersion + 1,
      lastSaveId: opts.saveId ?? '',
    }
    if (await casWritePlanning(row.id, storedPlanningText(row), planning)) {
      return { planning, row, adopted: false }
    }
    if (opts.baseVersion !== undefined) {
      // The swap lost a race. If the write that beat it was this same
      // save arriving twice at once, its id is now the stored one:
      // adopt that landing rather than refusing the twin.
      const again = await query<BookingRow & { planning?: string }>(
        'SELECT * FROM bookings WHERE slug = $1',
        [slugValue],
      )
      const againRow = again.at(0)
      if (againRow) {
        const againPlan = parsePlanning(againRow.planning, seed).planning
        if (
          opts.saveId &&
          againPlan.lastSaveId === opts.saveId &&
          againPlan.planVersion !== existing.planVersion
        ) {
          return { planning: againPlan, row: againRow, adopted: true }
        }
      }
      throw new PlanConflictError()
    }
  }
  throw new Error('That did not save — the plan kept changing. Try again.')
}

/**
 * The content clock: a snapshot save stamps planUpdatedAt only when
 * the facts actually changed, so the handshake's "last updated" line
 * is the last real edit — never a marker write, never an echo.
 */
function stampPlanSave(existing: Planning, merged: Planning): Planning {
  if (!planContentChanged(existing, merged)) return merged
  return { ...merged, planUpdatedAt: new Date().toISOString() }
}

export async function saveCouplePlanning(
  slugValue: string,
  value: unknown,
  opts: { baseVersion?: number; saveId?: string } = {},
): Promise<Planning> {
  const { planning } = await saveCouplePlanningResult(slugValue, value, opts)
  return planning
}

/**
 * A couple save, with the adoption told apart from a fresh landing.
 * Adopted means this save (named by its save id) had already landed
 * once — its response was lost on the way back — so the stored plan
 * is returned as the success and the post-save mirrors below do not
 * run a second time.
 */
export async function saveCouplePlanningResult(
  slugValue: string,
  value: unknown,
  opts: { baseVersion?: number; saveId?: string } = {},
): Promise<{ planning: Planning; adopted: boolean }> {
  const { planning, row, adopted } = await writePlanning(
    slugValue,
    { baseVersion: opts.baseVersion, refuseLocked: true, saveId: opts.saveId },
    (existing, seed) =>
      stampPlanSave(
        existing,
        mergeCoupleSave(existing, planningFromUnknown(value, seed), {
          // The seed carries the booking's date (already through
          // longDate) and venue name, so the lapse check derives
          // the handshake card's facts exactly as the card does.
          eventDate: seed.weddingDate,
          venueName: seed.venueName,
        }),
      ),
  )
  if (adopted) return { planning, adopted }
  // A couple who booked without an email or phone fills it in here; copy it
  // onto the booking so Piper can reach them. Never replaces what he has.
  const fill = contactToFill(
    { email: row.email ?? '', phone: row.phone ?? '' },
    planning,
  )
  if (fill.email) {
    await query(
      "UPDATE bookings SET email = $1 WHERE id = $2 AND COALESCE(email, '') = ''",
      [fill.email, row.id],
    )
  }
  if (fill.phone) {
    await query(
      "UPDATE bookings SET phone = $1 WHERE id = $2 AND COALESCE(phone, '') = ''",
      [fill.phone, row.id],
    )
  }
  return { planning, adopted }
}

export async function savePortalDeskFields(
  slugValue: string,
  fields: {
    unlock: boolean
    finalize?: boolean
    reopen?: boolean
    closeChangeRequestAt?: string
  },
): Promise<Planning> {
  const { planning } = await writePlanning(slugValue, {}, (existing) => {
    let next = existing
    // Finalize now: the stored flag, and any reopen is taken back.
    if (fields.finalize) {
      next = { ...next, planLocked: true, planReopened: false }
    }
    // Reopen: the override stands over the flag and the calendar
    // alike; the flag itself is left exactly as it was.
    if (fields.reopen) next = { ...next, planReopened: true }
    if (fields.unlock) next = { ...next, planLocked: false }
    // Done on a change request (Pass 4): closes the one open entry
    // stored at that moment. Reopening a plan never closes one —
    // Martin may reopen precisely to action it.
    if (fields.closeChangeRequestAt) {
      let closed = false
      next = {
        ...next,
        planChangeRequests: next.planChangeRequests.map((request) => {
          if (closed || request.done || request.at !== fields.closeChangeRequestAt)
            return request
          closed = true
          return { ...request, done: true }
        }),
      }
    }
    return next
  })
  return planning
}

const PASSCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const ensurePortalColumns = once(ensurePortalColumnsStep)
async function ensurePortalColumnsStep(): Promise<void> {
  await ensureSite()
  await addSiteColumn('portal_master', 'text')
  await addBookingColumn('portal_passcode', `text NOT NULL DEFAULT ''`)
  await addBookingColumn('portal_share', `text NOT NULL DEFAULT ''`)
  await addBookingColumn('portal_share_on', `integer NOT NULL DEFAULT 0`)
  await addBookingColumn('portal_signin_token', `text NOT NULL DEFAULT ''`)
  await addBookingColumn('portal_signin_expires', `text NOT NULL DEFAULT ''`)
}

async function addBookingColumn(name: string, type: string): Promise<void> {
  try {
    await query(`ALTER TABLE bookings ADD COLUMN ${name} ${type}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!/duplicate column|already exists/i.test(message)) throw error
  }
}

function makePasscode(): string {
  const bytes = randomBytes(6)
  let code = ''
  for (let index = 0; index < 6; index += 1) {
    code += PASSCODE_ALPHABET[bytes[index] % PASSCODE_ALPHABET.length]
  }
  return code
}

function unusedPasscode(taken: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = makePasscode()
    if (!taken.has(code)) return code
  }
  throw new Error('Could not make a passcode.')
}

/** Sign-in links carry a hash of the token, never the token itself. */
function signInTokenHash(token: string): string {
  return createHash('sha256')
    .update(`piper-portal-signin:${token}`)
    .digest('hex')
}

const SIGN_IN_LINK_DAYS = 7

export type BookingEmailMatch = {
  slug: string
  email: string
  eventDate: string
}

/**
 * Every booking filed under an email address, for the portal
 * gate's "email me a sign-in link" form: the couple types the
 * address on their booking and the request core picks which
 * booking (if any) the link belongs to. Matching is
 * case-insensitive; the stored address is what a link is sent to.
 */
export async function bookingsByEmail(
  email: string,
): Promise<BookingEmailMatch[]> {
  await ensurePortalColumns()
  const rows = await query<{
    slug: string
    email: string
    event_date: string
  }>(
    'SELECT slug, email, event_date FROM bookings WHERE lower(email) = lower($1)',
    [email.trim()],
  )
  return rows.map((row) => ({
    slug: row.slug,
    email: row.email,
    eventDate: row.event_date,
  }))
}

/**
 * Mints a one-time portal sign-in link for a booking. Returns the address
 * the link goes to and the raw token, or null when there is no booking or
 * no booking email — the caller answers the same either way, so nothing
 * about a slug leaks. A fresh request replaces any earlier link.
 */
export async function issueCoupleSignInToken(
  slugValue: string,
): Promise<{ email: string; token: string } | null> {
  await ensurePortalColumns()
  const rows = await query<BookingRow>(
    'SELECT * FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const row = rows.at(0)
  const email = (row?.email ?? '').trim()
  if (!row || !email) return null
  const token = randomBytes(24).toString('base64url')
  const expires = new Date(
    Date.now() + SIGN_IN_LINK_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString()
  await query(
    'UPDATE bookings SET portal_signin_token = $1, portal_signin_expires = $2 WHERE id = $3',
    [signInTokenHash(token), expires, row.id],
  )
  return { email, token }
}

/** The booking a sign-in token belongs to, while it is still live. */
async function signInTokenRow(
  clean: string,
): Promise<{ slug: string; portal_signin_expires?: string } | null> {
  await ensurePortalColumns()
  const rows = await query<{
    slug: string
    portal_signin_expires?: string
  }>(
    'SELECT slug, portal_signin_expires FROM bookings WHERE portal_signin_token = $1',
    [signInTokenHash(clean)],
  )
  const row = rows.at(0)
  if (!row) return null
  const expires = Date.parse(row.portal_signin_expires ?? '')
  if (!Number.isFinite(expires) || expires < Date.now()) return null
  return row
}

/**
 * Looks at a sign-in link WITHOUT spending it: the slug when the link
 * is live, null when it is spent, expired, or unknown. Opening the
 * emailed link lands on a page first — mail scanners and link
 * checkers fetch links on their own, and a fetch must never use up
 * the couple's one-time sign-in. The real open (below) happens only
 * when a person taps the button on the page the link lands on.
 */
export async function peekCoupleSignInToken(
  token: string,
): Promise<string | null> {
  const clean = token.trim()
  if (!clean) return null
  const row = await signInTokenRow(clean)
  return row?.slug ?? null
}

/**
 * Opens a sign-in link: the slug it belongs to, once. The token is spent
 * either way, so a link can never be replayed.
 */
export async function openCoupleSignInToken(
  token: string,
): Promise<string | null> {
  const clean = token.trim()
  if (!clean) return null
  await ensurePortalColumns()
  const rows = await query<{
    slug: string
    portal_signin_expires?: string
  }>(
    'SELECT slug, portal_signin_expires FROM bookings WHERE portal_signin_token = $1',
    [signInTokenHash(clean)],
  )
  const row = rows.at(0)
  if (!row) return null
  await query(
    `UPDATE bookings SET portal_signin_token = '', portal_signin_expires = '' WHERE slug = $1`,
    [row.slug],
  )
  const expires = Date.parse(row.portal_signin_expires ?? '')
  if (!Number.isFinite(expires) || expires < Date.now()) return null
  return row.slug
}

export async function readPortalMaster(): Promise<MasterMap> {
  await ensurePortalColumns()
  const rows = await query<{ portal_master: string | null }>(
    'SELECT portal_master FROM site WHERE id = 1',
  )
  return parseMaster(rows.at(0)?.portal_master ?? '')
}

export async function savePortalMaster(value: unknown): Promise<MasterMap> {
  await ensurePortalColumns()
  const master = parseMaster(value)
  await query('UPDATE site SET portal_master = $1 WHERE id = 1', [
    JSON.stringify(master),
  ])
  return master
}

export async function listCouplePortals() {
  await ensurePlanningColumn()
  await ensurePortalColumns()
  await ensureCustomColumns()
  await ensureGalleryQrColumns()
  const master = await readPortalMaster()
  // The RSVP weddings, read once for the panel's linked marks. A
  // failed read leaves every couple unmarked rather than breaking
  // the panel — the mark is a visibility aid, not the data itself.
  const rsvpWeddings = await listRsvps().catch(() => [])
  // The standing handshake-refusal counts, read once for the panel's
  // repeat-refusal flag: a booking whose "Looks right" was refused
  // twice in a row on identical shown facts carries a row with
  // refusals >= 2 (a different-facts refusal restarts the count and
  // a landed confirmation deletes the row, so the count alone is
  // the whole signal). A failed read leaves every couple unflagged
  // rather than breaking the panel.
  await query(HANDSHAKE_REFUSALS).catch(() => {})
  const refusalRows = await query<{ slug: string; refusals: number }>(
    'SELECT slug, refusals FROM handshake_refusals',
  ).catch(() => [])
  const refusalsBySlug = new Map(
    refusalRows.map((row) => [row.slug, Number(row.refusals)]),
  )
  const rows = await query<
    BookingRow & { planning?: string; portal_passcode?: string }
  >('SELECT * FROM bookings ORDER BY event_date, id')
  const taken = new Set(
    rows
      .map((row) => (row.portal_passcode ?? '').trim().toUpperCase())
      .filter(Boolean),
  )
  const portals = []
  for (const row of rows) {
    // The planning portal is weddings only: no page or passcode for events.
    if (flag(row.non_wedding)) continue
    let passcode = (row.portal_passcode ?? '').trim().toUpperCase()
    if (!passcode) {
      passcode = unusedPasscode(taken)
      taken.add(passcode)
      await query('UPDATE bookings SET portal_passcode = $1 WHERE id = $2', [
        passcode,
        row.id,
      ])
    }
    const planning = parsePlanning(row.planning, planningSeed(row)).planning
    const progress = overallProgress(
      planning,
      master,
      isCeremonyPackage(row.package_id),
    )
    portals.push({
      slug: row.slug,
      partnerOne: row.partner_one,
      partnerTwo: row.partner_two,
      eventDate: row.event_date,
      sample: flag(row.sample),
      status: row.status,
      passcode,
      percent: progress.percent,
      answered: progress.answered,
      total: progress.total,
      locked:
        isPlanLockedAt(planning, row.event_date, torontoToday()) &&
        !essentialsPlanApplies(
          planning,
          row.event_date,
          (row.booked_on ?? '').trim() || null,
          torontoToday(),
        ),
      // Open change requests from the finalized window (Pass 4):
      // the count for the panel, the newest one's moment for the
      // glance — the notes themselves live on the plan, read in
      // the couple's Desk panel.
      openChangeRequests: openChangeRequests(planning).length,
      changeRequestLatestAt:
        openChangeRequests(planning).at(-1)?.at ?? '',
      // Whether this booking's portal will find an RSVP site: the
      // explicit bookingSlug link first, the name-and-date match as
      // fallback — the same answer the portal's own line uses, so a
      // silent miss shows here instead of nowhere.
      rsvpLinked:
        weddingForBooking(
          {
            partnerOne: row.partner_one,
            partnerTwo: row.partner_two,
            eventDate: row.event_date,
            sample: flag(row.sample),
            slug: row.slug,
          },
          rsvpWeddings,
        ) !== null,
      // The repeat-refusal flag: this couple's "Looks right" has
      // been refused twice in a row on identical facts — the
      // signature of a formatting bug, not a race. Just the flag;
      // the handshake_refusals row is where to look first.
      refusedTwice: (refusalsBySlug.get(row.slug) ?? 0) >= 2,
      // The booking's HitchPics gallery QR, when one is stored.
      galleryQr: galleryQrMetaOf(row),
      galleryLink: galleryLinkOf(row),
      // Scans through the /g/<slug> redirect: the count and the last
      // scan's stamp, for the panel's set-up proof.
      galleryScans: Number(row.gallery_scans) || 0,
      galleryLastScanAt:
        typeof row.gallery_last_scan_at === 'string'
          ? row.gallery_last_scan_at
          : '',
      // The gallery flag Martin works from: an upcoming booked
      // wedding with no QR stored still needs its two-minute
      // HitchPics setup. (Every row here is a wedding — non-wedding
      // events are skipped above — and Pynx bookings never enter
      // this book at all.)
      galleryNotSetUp: galleryNotSetUp(
        {
          nonWedding: flag(row.non_wedding),
          sample: flag(row.sample),
          status: row.status,
          eventDate: row.event_date,
          hasGallery: galleryLinkOf(row) !== '',
          packageId: row.package_id,
        },
        torontoToday(),
      ),
      // Whether this booking's package includes a B-Sides gallery at
      // all (Main Event + After Party only) — the panel shows the
      // not-included note instead of the setup field when it doesn't.
      galleryIncluded: galleryIncluded(row.package_id),
      // The booking rides along so a confirmation whose facts
      // have moved reads stale here exactly as it does on the
      // couple's card — read-time staleness, not the stored flag.
      handshake: handshakeStateOf(planning, {
        eventDate: row.event_date,
        venueName: row.venue_name,
      }),
    })
  }
  portals.sort(
    (left, right) =>
      Number(left.sample) - Number(right.sample) ||
      left.eventDate.localeCompare(right.eventDate),
  )
  return { portals, drafts: masterDrafts(master), master }
}

export type BookingPlanningExport = {
  bookingId: number
  slug: string
  sample: boolean
  status: string
  eventDate: string
  /** The stored planning JSON, parsed. Null when the couple has none saved. */
  planning: unknown
  /**
   * Drift flags for this booking's plan (the filled-count tripwire).
   * Empty for a healthy plan; a backup that carries a flag is how a
   * repeat of the unexplained count drop would surface.
   */
  anomalies: PlanAnomaly[]
}

/**
 * Every booking's raw portal planning, for the Bots API backup export.
 * The planning column lives only in this book — the desk bookings
 * resource leaves it out — so this read is the one path a backup can
 * take. Nothing here parses or reshapes the plan: what is stored is
 * what comes back, so a restore gets the couple's answers verbatim.
 * A stored value that no longer parses as JSON is returned as the raw
 * string rather than dropped — a backup keeps even a broken plan.
 */
export async function listBookingPlanning(): Promise<
  BookingPlanningExport[]
> {
  await ensurePlanningColumn()
  const rows = await query<
    BookingRow & { planning?: string | null }
  >('SELECT * FROM bookings ORDER BY event_date, id')
  return rows.map((row) => {
    const raw = typeof row.planning === 'string' ? row.planning.trim() : ''
    let planning: unknown = null
    if (raw) {
      try {
        planning = JSON.parse(raw)
      } catch {
        planning = raw
      }
    }
    return {
      bookingId: whole(row.id, 'Booking'),
      slug: row.slug,
      sample: flag(row.sample),
      status: row.status,
      eventDate: row.event_date,
      planning,
      anomalies: raw ? planAnomalies(raw, planningSeed(row)) : [],
    }
  })
}

export type BookingGalleryQrExport = {
  bookingId: number
  slug: string
  sample: boolean
  status: string
  eventDate: string
  /**
   * The stored HitchPics gallery QR: metadata plus the image bytes as
   * base64. Null when the booking has no QR on file. The bytes live in
   * their own rows (booking_gallery_qr_parts); the bookings resource
   * carries the metadata only, so without this export a Desk backup
   * would restore the record and lose the image itself.
   */
  galleryQr: {
    mime: string
    version: string
    bytes: number
    dataBase64: string
  } | null
  /** The gallery's short typed link, so a restore keeps the cards printable. */
  galleryLink: string
}

/**
 * Every booking's gallery QR, bytes included, for the Bots API backup
 * export — the companion to listBookingPlanning. What is stored is
 * what comes back: the reassembled image, base64-encoded for JSON, so
 * a restore can write the exact bytes back. A booking whose metadata
 * says a QR is stored but whose byte rows cannot be reassembled fails
 * loudly rather than exporting a silent gap — a backup that drops an
 * image without saying so is worse than no backup.
 */
export async function listBookingGalleryQrs(): Promise<
  BookingGalleryQrExport[]
> {
  await ensureGalleryQrColumns()
  const rows = await query<BookingRow>(
    'SELECT * FROM bookings ORDER BY event_date, id',
  )
  const out: BookingGalleryQrExport[] = []
  for (const row of rows) {
    const meta = galleryQrMetaOf(row)
    let galleryQr: BookingGalleryQrExport['galleryQr'] = null
    if (meta) {
      const served = await readBookingGalleryQr(row.slug)
      if (!served) {
        throw new Error(
          `The gallery QR stored for booking ${row.slug} could not be read back.`,
        )
      }
      galleryQr = {
        mime: served.mime,
        version: served.version,
        bytes: served.bytes.length,
        dataBase64: encodeBase64(served.bytes),
      }
    }
    out.push({
      bookingId: whole(row.id, 'Booking'),
      galleryLink: galleryLinkOf(row),
      slug: row.slug,
      sample: flag(row.sample),
      status: row.status,
      eventDate: row.event_date,
      galleryQr,
    })
  }
  return out
}

export type PlanProgress = {
  bookingId: number
  slug: string
  percent: number
  answered: number
  total: number
  arrivalTime: string
  locked: boolean
}

/** How far each couple is with their plan, for the desk. Read only. */
/**
 * The desk Songs page: every real couple's plan, soonest wedding first. Test
 * samples, cancelled and released dates are left out.
 */
export async function listSongPlans(): Promise<SongPlan[]> {
  await ensurePlanningColumn()
  const rows = await query<BookingRow & { planning?: string }>(
    'SELECT * FROM bookings ORDER BY event_date, id',
  )
  const own = rows
    .filter(
      (row) =>
        !flag(row.sample) &&
        row.status !== 'cancelled' &&
        row.status !== 'released',
    )
    .map((row) => ({
      bookingId: whole(row.id, 'Booking'),
      couple: [row.partner_one, row.partner_two]
        .map((name) => name.trim())
        .filter(Boolean)
        .join(' & '),
      eventDate: row.event_date,
      planning: parsePlanning(row.planning, planningSeed(row)).planning,
    }))
  // Historical planning-form picks ride along with the portal plans, so
  // the Songs page aggregates the whole book, not just portal couples.
  const imported = await listImportedSongPlans()
  return [...own, ...imported]
}

export async function listPlanProgress(): Promise<PlanProgress[]> {
  await ensurePlanningColumn()
  await ensureCustomColumns()
  const master = await readPortalMaster()
  const rows = await query<BookingRow & { planning?: string }>(
    'SELECT * FROM bookings ORDER BY event_date, id',
  )
  // The planning portal is weddings only: non-wedding events plan by email.
  return rows
    .filter((row) => !flag(row.non_wedding))
    .map((row) => {
      const planning = parsePlanning(row.planning, planningSeed(row)).planning
      const progress = overallProgress(
        planning,
        master,
        isCeremonyPackage(row.package_id),
      )
      return {
        bookingId: row.id,
        slug: row.slug,
        percent: progress.percent,
        answered: progress.answered,
        total: progress.total,
        arrivalTime: djArrivalTime(planning),
        locked:
          isPlanLockedAt(planning, row.event_date, torontoToday()) &&
          !essentialsPlanApplies(
            planning,
            row.event_date,
            (row.booked_on ?? '').trim() || null,
            torontoToday(),
          ),
      }
    })
}

export type PlanContact = {
  bookingId: number
  slug: string
  partnerOne: string
  partnerTwo: string
  eventDate: string
  /** The day the booking was made (YYYY-MM-DD); '' when not on file. */
  bookedOn: string
  status: string
  sample: boolean
  email: string
  emailTwo: string
  phone: string
  venueName: string
  planning: Planning
  percent: number
  answered: number
  total: number
  next: string
}

/** Every couple with their contact details and plan, for reminders and the desk. Read only. */
export async function listPlanContacts(): Promise<PlanContact[]> {
  await ensurePlanningColumn()
  await ensureCustomColumns()
  const master = await readPortalMaster()
  const rows = await query<BookingRow & { planning?: string }>(
    'SELECT * FROM bookings ORDER BY event_date, id',
  )
  // The planning portal is weddings only: non-wedding events plan by email.
  return rows
    .filter((row) => !flag(row.non_wedding))
    .map((row) => {
      const planning = parsePlanning(row.planning, planningSeed(row)).planning
      const ceremonyOnly = isCeremonyPackage(row.package_id)
      const progress = overallProgress(planning, master, ceremonyOnly)
      return {
        bookingId: row.id,
        slug: row.slug,
        partnerOne: row.partner_one,
        partnerTwo: row.partner_two,
        eventDate: row.event_date,
        bookedOn: (row.booked_on ?? '').trim(),
        status: row.status,
        sample: flag(row.sample),
        email: (row.email ?? '').trim(),
        emailTwo: (row.email_two ?? '').trim(),
        phone: (row.phone ?? '').trim(),
        venueName: (row.venue_name ?? '').trim(),
        planning,
        percent: progress.percent,
        answered: progress.answered,
        total: progress.total,
        next: firstUnanswered(planning, master, { ceremonyOnly })?.rail ?? '',
      }
    })
}

const ensureGalleryQrColumns = once(ensureGalleryQrColumnsStep)
async function ensureGalleryQrColumnsStep(): Promise<void> {
  for (const [name, definition] of [
    ['gallery_qr_mime', "text NOT NULL DEFAULT ''"],
    ['gallery_qr_version', "text NOT NULL DEFAULT ''"],
    ['gallery_qr_bytes', 'integer NOT NULL DEFAULT 0'],
    ['gallery_link', "text NOT NULL DEFAULT ''"],
    // Scans through the /g/<slug> redirect: the count and the last
    // scan's stamp, so the Desk can show a gallery as truly set up
    // only once a printed card has actually been scanned.
    ['gallery_scans', 'integer NOT NULL DEFAULT 0'],
    ['gallery_last_scan_at', "text NOT NULL DEFAULT ''"],
    ['gallery_style', "text NOT NULL DEFAULT ''"],
    ['gallery_colourway', "text NOT NULL DEFAULT ''"],
    ['gallery_size', "text NOT NULL DEFAULT ''"],
  ] as const) {
    try {
      await query(`SELECT ${name} FROM bookings LIMIT 0`)
    } catch {
      try {
        await query(`ALTER TABLE bookings ADD COLUMN ${name} ${definition}`)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!/duplicate column|already exists/i.test(message)) throw error
      }
    }
  }
  await query(
    `CREATE TABLE IF NOT EXISTS booking_gallery_qr_parts (
       slug text NOT NULL,
       idx integer NOT NULL,
       data text NOT NULL,
       PRIMARY KEY (slug, idx)
     )`,
  )
}

/**
 * Stores a booking's HitchPics gallery QR image, replacing any QR
 * already on file. The metadata lands on the booking row; the base64
 * is written in rows of its own, so an image never has to fit in one
 * row — the same shape as the RSVP couple photo. Returns the stored
 * metadata.
 */
export async function saveBookingGalleryQr(
  slugValue: string,
  input: { mime: string; bytes: Uint8Array },
): Promise<GalleryQrMeta> {
  await ensureGalleryQrColumns()
  const version = String(Date.now())
  const rows = chunkBase64(encodeBase64(input.bytes))
  const updated = await query<{ id: number }>(
    `UPDATE bookings
        SET gallery_qr_mime = $1, gallery_qr_version = $2, gallery_qr_bytes = $3
      WHERE slug = $4 RETURNING id`,
    [input.mime, version, input.bytes.length, slugValue],
  )
  if (updated.length === 0) throw new Error('That booking is not on the book.')
  await queryBatch([
    {
      sql: 'DELETE FROM booking_gallery_qr_parts WHERE slug = $1',
      params: [slugValue],
    },
    ...rows.map((data, index) => ({
      sql: 'INSERT INTO booking_gallery_qr_parts (slug, idx, data) VALUES ($1, $2, $3)',
      params: [slugValue, index, data],
    })),
  ])
  return { version, mime: input.mime, bytes: input.bytes.length }
}

/** The stored gallery QR for a booking, reassembled from its rows. */
export async function readBookingGalleryQr(
  slugValue: string,
): Promise<{ mime: string; version: string; bytes: Uint8Array } | null> {
  await ensureGalleryQrColumns()
  const rows = await query<BookingRow>(
    'SELECT gallery_qr_mime, gallery_qr_version, gallery_qr_bytes FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const meta = rows.length > 0 ? galleryQrMetaOf(rows[0]) : null
  if (!meta) return null
  const parts = await query<{ data: string }>(
    'SELECT data FROM booking_gallery_qr_parts WHERE slug = $1 ORDER BY idx',
    [slugValue],
  )
  if (parts.length === 0) return null
  const bytes = decodeBase64(joinBase64(parts.map((row) => row.data)))
  if (!bytes || bytes.length === 0) return null
  return { mime: meta.mime, version: meta.version, bytes }
}

/**
 * The /g/<slug> redirect's target: the booking's stored HitchPics
 * link as a full URL, or null when no gallery is set up for the
 * booking (or the booking doesn't exist).
 */
export async function readGalleryRedirectTarget(
  slugValue: string,
): Promise<string | null> {
  await ensureGalleryQrColumns()
  const rows = await query<{ gallery_link?: string }>(
    'SELECT gallery_link FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const link = rows.length > 0 ? galleryLinkOf(rows[0]) : ''
  return link ? `https://${link}` : null
}

/** Counts one scan through the redirect on the booking. */
export async function recordGalleryScan(slugValue: string): Promise<void> {
  await ensureGalleryQrColumns()
  await query(
    `UPDATE bookings
        SET gallery_scans = COALESCE(gallery_scans, 0) + 1,
            gallery_last_scan_at = $2
      WHERE slug = $1`,
    [slugValue, new Date().toISOString()],
  )
}

/** Clears a booking's gallery QR: metadata and byte rows together. */
export async function clearBookingGalleryQr(slugValue: string): Promise<void> {
  await ensureGalleryQrColumns()
  const updated = await query<{ id: number }>(
    `UPDATE bookings
        SET gallery_qr_mime = '', gallery_qr_version = '', gallery_qr_bytes = 0
      WHERE slug = $1 RETURNING id`,
    [slugValue],
  )
  if (updated.length === 0) throw new Error('That booking is not on the book.')
  await query('DELETE FROM booking_gallery_qr_parts WHERE slug = $1', [
    slugValue,
  ])
}

/**
 * Sets a booking's gallery short link (the typed fallback printed
 * under the QR). Blank clears it. The link is validated for print:
 * a bare host and path, no scheme, short enough to type.
 */
export async function saveBookingGalleryLink(
  slugValue: string,
  value: unknown,
): Promise<string> {
  await ensureGalleryQrColumns()
  const parsed = parseGalleryLink(value)
  if (!parsed.ok) throw new Error(parsed.error)
  const updated = await query<{ id: number }>(
    'UPDATE bookings SET gallery_link = $1 WHERE slug = $2 RETURNING id',
    [parsed.link, slugValue],
  )
  if (updated.length === 0) throw new Error('That booking is not on the book.')
  return parsed.link
}

/**
 * Saves a couple's table-card picks from their portal: style,
 * colourway and print size. Unknown values fall back to the defaults
 * rather than failing — a pick is a preference, not a fact.
 */
export async function saveBookingGalleryCardPicks(
  slugValue: string,
  picks: { style?: unknown; colourway?: unknown; size?: unknown },
): Promise<GalleryCardView> {
  await ensureGalleryQrColumns()
  const style = cardStyleOf(picks.style)
  const colourway = cardColourwayOf(picks.colourway)
  const size = cardSizeOf(picks.size).id
  const updated = await query<BookingRow>(
    `UPDATE bookings
        SET gallery_style = $1, gallery_colourway = $2, gallery_size = $3
      WHERE slug = $4 RETURNING *`,
    [style, colourway, size, slugValue],
  )
  if (updated.length === 0) throw new Error('That booking is not on the book.')
  return galleryCardOf(updated[0])
}

/** The couple's email on their booking, from the desk. Blank clears it. */
export async function setCoupleEmail(
  slugValue: string,
  email: string,
): Promise<string> {
  const clean = email.trim().slice(0, 200)
  if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new Error('That does not look like an email address.')
  }
  const rows = await query<{ id: number }>(
    'UPDATE bookings SET email = $1 WHERE slug = $2 RETURNING id',
    [clean, slugValue],
  )
  if (rows.length === 0) throw new Error('That booking is not on the book.')
  return clean
}

/** Notes on the invoice: the client sees them on the invoice page and emails. */
export async function setInvoiceNote(id: number, note: string): Promise<void> {
  if (!Number.isInteger(id)) throw new Error('Choose a booking.')
  await ensureCustomColumns()
  const rows = await query<{ id: number }>(
    'UPDATE bookings SET invoice_note = $1 WHERE id = $2 RETURNING id',
    [note.trim().slice(0, 2000), id],
  )
  if (rows.length === 0) throw new Error('That booking is not on the book.')
}

/**
 * The day a booking was made, set by hand — the backfill for bookings that
 * predate the booked_on column. Blank clears it, which keeps the booking
 * out of the mid-way touch.
 */
export async function setBookedOn(id: number, date: string): Promise<void> {
  if (!Number.isInteger(id)) throw new Error('Choose a booking.')
  const clean = date.trim()
  if (clean && !/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error('Choose the date the booking was made.')
  }
  await ensureCustomColumns()
  const rows = await query<{ id: number }>(
    'UPDATE bookings SET booked_on = $1 WHERE id = $2 RETURNING id',
    [clean || null, id],
  )
  if (rows.length === 0) throw new Error('That booking is not on the book.')
}

/** Piper's private notes on a booking, saved on their own. */
export async function setBookingNotes(
  id: number,
  notes: string,
): Promise<void> {
  if (!Number.isInteger(id)) throw new Error('Choose a booking.')
  const text = notes.slice(0, 2000)
  const rows = await query<{ id: number }>(
    'UPDATE bookings SET notes = $1 WHERE id = $2 RETURNING id',
    [text, id],
  )
  if (rows.length === 0) throw new Error('That booking is not on the book.')
}

export async function saveCouplePasscode(
  slugValue: string,
  code: string,
): Promise<string> {
  await ensurePortalColumns()
  const passcode = cleanPasscode(code)
  if (!/^[A-Z0-9]{4,12}$/.test(passcode)) {
    throw new Error('Use 4 to 12 letters or numbers.')
  }
  const rows = await query<{ id: number }>(
    'SELECT id FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const row = rows.at(0)
  if (!row) throw new Error('That page was not found.')
  const clash = await query<{ id: number }>(
    'SELECT id FROM bookings WHERE upper(portal_passcode) = $1 AND id <> $2',
    [passcode, row.id],
  )
  if (clash.length > 0) throw new Error('That passcode is already in use.')
  await query('UPDATE bookings SET portal_passcode = $1 WHERE id = $2', [
    passcode,
    row.id,
  ])
  return passcode
}

/**
 * A passcode as typed or pasted: case, spaces, dashes and stray punctuation
 * do not matter, and a pasted "Passcode: AB12CD" line still works.
 */
export function cleanPasscode(code: string): string {
  const letters = code.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return letters.startsWith('PASSCODE') && letters.length > 8
    ? letters.slice(8)
    : letters
}

export async function coupleByPasscode(code: string): Promise<string | null> {
  await ensurePortalColumns()
  const passcode = cleanPasscode(code)
  if (!/^[A-Z0-9]{4,12}$/.test(passcode)) return null
  const rows = await query<{ slug: string }>(
    'SELECT slug FROM bookings WHERE upper(portal_passcode) = $1',
    [passcode],
  )
  return rows.at(0)?.slug ?? null
}

function shareEnabled(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

export async function readCoupleShare(
  slugValue: string,
): Promise<{ token: string; on: boolean }> {
  await ensurePortalColumns()
  const rows = await query<{
    portal_share?: string
    portal_share_on?: unknown
  }>('SELECT portal_share, portal_share_on FROM bookings WHERE slug = $1', [
    slugValue,
  ])
  const row = rows.at(0)
  if (!row) return { token: '', on: false }
  return {
    token: (row.portal_share ?? '').trim(),
    on: shareEnabled(row.portal_share_on),
  }
}

export async function enableCoupleShare(slugValue: string): Promise<string> {
  await ensurePortalColumns()
  const rows = await query<{ id: number; portal_share?: string }>(
    'SELECT id, portal_share FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const row = rows.at(0)
  if (!row) throw new Error('That page was not found.')
  let token = (row.portal_share ?? '').trim()
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(token)) {
    token = randomBytes(24).toString('base64url')
  }
  await query(
    'UPDATE bookings SET portal_share = $1, portal_share_on = 1 WHERE id = $2',
    [token, row.id],
  )
  return token
}

export async function disableCoupleShare(slugValue: string): Promise<void> {
  await ensurePortalColumns()
  await query('UPDATE bookings SET portal_share_on = 0 WHERE slug = $1', [
    slugValue,
  ])
}

export async function planByShareToken(token: string) {
  const clean = token.trim()
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(clean)) return null
  await ensurePortalColumns()
  const rows = await query<
    BookingRow & { planning?: string; portal_share_on?: unknown }
  >('SELECT * FROM bookings WHERE portal_share = $1', [clean])
  const row = rows.at(0)
  if (!row || !shareEnabled(row.portal_share_on)) return null
  const view = await present(toView(row, await invoiceFor(row.id)))
  const planning = parsePlanning(row.planning, planningSeed(row))
  return {
    partnerOne: view.partnerOne,
    partnerTwo: view.partnerTwo,
    eventDate: view.eventDate,
    packageId: view.packageId,
    packageName: view.packageName,
    venueName: view.venueName,
    planning: planning.planning,
    today: torontoToday(),
    master: await readPortalMaster(),
  }
}

/**
 * The couple's passcode, made now if the booking has none yet.
 *
 * The mint is insert-if-missing, landed as ONE Book call: the write
 * only lands while this booking's column is still empty AND no other
 * booking already holds the candidate, and the read-back in the same
 * batch returns whatever passcode won. Two ensures racing on one
 * booking — a double-tapped sign-in button, a prefetched link — read
 * and write on separate calls, so a plain read-then-write could mint
 * twice and hand the two callers different codes (the second write
 * silently replacing the first, and with it the session seal the
 * first caller is about to use). Batched, the loser's write matches
 * nothing and its read-back returns the winner's code: both callers
 * come back with the SAME passcode, and an existing one never moves.
 */
export async function ensureCouplePasscode(slugValue: string): Promise<string> {
  await ensurePortalColumns()
  const rows = await query<{ portal_passcode?: string }>(
    'SELECT portal_passcode FROM bookings WHERE slug = $1',
    [slugValue],
  )
  if (rows.length === 0) return ''
  const current = (rows.at(0)?.portal_passcode ?? '').trim().toUpperCase()
  if (current) return current
  const taken = new Set(
    (
      await query<{ portal_passcode?: string }>(
        'SELECT portal_passcode FROM bookings',
      )
    ).map((row) => (row.portal_passcode ?? '').trim().toUpperCase()),
  )
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const passcode = unusedPasscode(taken)
    taken.add(passcode)
    const [, after] = await queryBatch<{ portal_passcode?: string }>([
      {
        sql: `UPDATE bookings SET portal_passcode = $1 WHERE slug = $2
          AND COALESCE(portal_passcode, '') = ''
          AND NOT EXISTS (SELECT 1 FROM bookings WHERE portal_passcode = $1)`,
        params: [passcode, slugValue],
      },
      {
        sql: 'SELECT portal_passcode FROM bookings WHERE slug = $1',
        params: [slugValue],
      },
    ])
    const landed = (after?.at(0)?.portal_passcode ?? '').trim().toUpperCase()
    if (landed) return landed
    // Nothing landed and the column is still empty: the candidate
    // was taken by another booking between the snapshot and the
    // write. Try a fresh candidate.
  }
  throw new Error('Could not make a passcode.')
}

export async function couplePortalForDesk(slugValue: string) {
  const page = await coupleBySlug(slugValue)
  if (!page) return null
  await ensurePortalColumns()
  const rows = await query<{ portal_passcode?: string }>(
    'SELECT portal_passcode FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const master = await readPortalMaster()
  const today = torontoToday()
  return {
    ...page,
    slug: slugValue,
    passcode: (rows.at(0)?.portal_passcode ?? '').trim().toUpperCase(),
    master,
    today,
    locked:
      isPlanLockedAt(page.planning, page.eventDate, today) &&
      !essentialsPlanApplies(page.planning, page.eventDate, page.bookedOn, today),
  }
}

export async function saveDeskPlanning(
  slugValue: string,
  value: unknown,
  opts: { baseVersion?: number } = {},
): Promise<Planning> {
  // The Desk editor's snapshot is a whole-plan overwrite of the
  // couple's fields (mergeCoupleSave keeps only the DJ's own fields
  // from the stored plan), so it carries the version it loaded just
  // like a couple save: a stale Desk tab is refused, never silently
  // wins. The Desk's server function turns that refusal into the
  // Desk's own plain wording and a reload, mirroring the couple side.
  const { planning } = await writePlanning(
    slugValue,
    { baseVersion: opts.baseVersion },
    (existing, seed) =>
      stampPlanSave(
        existing,
        mergeCoupleSave(existing, planningFromUnknown(value, seed), {
          // The seed carries the booking's date (already through
          // longDate) and venue name, so the lapse check derives
          // the handshake card's facts exactly as the card does.
          eventDate: seed.weddingDate,
          venueName: seed.venueName,
        }),
      ),
  )
  return planning
}

export async function lockCouplePlan(slugValue: string): Promise<Planning> {
  const { planning } = await writePlanning(slugValue, {}, (existing) => ({
    ...existing,
    planLocked: true,
    // Finalizing takes back a reopen: the override never survives it.
    planReopened: false,
  }))
  return planning
}

/**
 * The handshake writes. All three ride the one planning road
 * (writePlanning: read, build, compare-and-swap, version bump), so
 * a confirm or a flag can never overwrite a save that landed first,
 * and a save can never silently swallow one of these. They are
 * markers, not content: they do not move planUpdatedAt, and they
 * are allowed on a locked plan — a couple whose plan is sent can
 * still say "looks right", and can still flag that something
 * changed (the card then sends them to Martin directly).
 */
const HANDSHAKE_REFUSALS = `CREATE TABLE IF NOT EXISTS handshake_refusals (
  slug text PRIMARY KEY,
  facts_hash text NOT NULL DEFAULT '',
  refusals integer NOT NULL DEFAULT 0,
  at text NOT NULL DEFAULT ''
)`

/** A stable fingerprint of one shown-facts set, for the count below. */
function shownFactsHash(facts: HandshakeFacts): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        facts.dateLabel,
        facts.ceremonyTime,
        facts.ceremonyPlace,
        facts.receptionTime,
        facts.receptionPlace,
        facts.firstDance,
      ]),
    )
    .digest('hex')
}

/**
 * A refused "Looks right" is usually a race — the facts moved
 * between the card opening and the tap, and the refreshed card
 * settles it. The same booking refused TWICE IN A ROW on the
 * IDENTICAL shown facts is something else: the card's strings
 * and the server's derivation disagree deterministically, so
 * every tap that couple ever makes will bounce. That is a
 * formatting bug, and it must not sit invisible — the count
 * lives in the book (one row per booking: the last shown set's
 * fingerprint and how many refusals in a row it has taken) and
 * the repeat is warned about in the log, where a stuck couple
 * would otherwise just look like a quiet one. A refusal on
 * different facts restarts the count; a landed confirmation
 * clears the row. The noting itself can never break the
 * refusal it rides on: a failure here is a warning, nothing
 * more.
 */
async function noteHandshakeRefusal(
  slugValue: string,
  shownFacts: HandshakeFacts,
): Promise<void> {
  try {
    await query(HANDSHAKE_REFUSALS)
    const hash = shownFactsHash(shownFacts)
    const rows = await query<{ facts_hash: string; refusals: number }>(
      'SELECT facts_hash, refusals FROM handshake_refusals WHERE slug = $1',
      [slugValue],
    )
    const row = rows.at(0)
    const refusals =
      row && row.facts_hash === hash ? Number(row.refusals) + 1 : 1
    await query(
      `INSERT INTO handshake_refusals (slug, facts_hash, refusals, at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO UPDATE SET facts_hash = EXCLUDED.facts_hash, refusals = EXCLUDED.refusals, at = EXCLUDED.at`,
      [slugValue, hash, refusals, new Date().toISOString()],
    )
    if (refusals >= 2) {
      console.warn(
        '[handshake] a confirm was refused again on identical shown facts — that pattern is a formatting bug, not a race:',
        slugValue,
      )
    }
  } catch (error) {
    console.warn('[handshake] refusal note failed:', error)
  }
}

/** The booking's standing refusal note, if any — the repeat count above. */
export async function handshakeRefusalNote(
  slugValue: string,
): Promise<{ refusals: number; factsHash: string } | null> {
  await query(HANDSHAKE_REFUSALS)
  const rows = await query<{ facts_hash: string; refusals: number }>(
    'SELECT facts_hash, refusals FROM handshake_refusals WHERE slug = $1',
    [slugValue],
  )
  const row = rows.at(0)
  if (!row) return null
  return { refusals: Number(row.refusals), factsHash: row.facts_hash }
}

/** A landed confirmation ends any run of refusals for the booking. */
async function clearHandshakeRefusals(slugValue: string): Promise<void> {
  try {
    await query(HANDSHAKE_REFUSALS)
    await query('DELETE FROM handshake_refusals WHERE slug = $1', [slugValue])
  } catch {
    // Nothing to clear if the book cannot be reached.
  }
}

export async function confirmCouplePlan(
  slugValue: string,
  shownFacts?: HandshakeFacts,
): Promise<Planning> {
  // The booking as the server reads it now, read once up front:
  // a refusal hands it back with the refreshed facts, so the
  // portal's header line can re-read the same date and venue the
  // card just refreshed to (the page's own copy can lag the Desk
  // edit that moved the facts).
  const bookingRows = await query<{ event_date: string; venue_name: string }>(
    'SELECT event_date, venue_name FROM bookings WHERE slug = $1',
    [slugValue],
  )
  const bookingRow = bookingRows.at(0)
  let planning: Planning
  try {
    const written = await writePlanning(
      slugValue,
      {},
      (existing, seed) => {
        // The facts as the server derives them now, from the stored
        // plan and the booking on the row — the seed carries the
        // booking's date (already through longDate) and venue name,
        // so this is the card's own derivation on the server's own
        // data. A tap that carries the facts the couple was shown
        // lands only when the two still agree: if a fact moved
        // between the card opening and the tap (a save on another
        // phone, a booking edit in the Desk), the tap is refused
        // with the refreshed facts and NOTHING is recorded — the
        // couple confirms what they see, or they don't confirm.
        const current = handshakeFacts(
          existing,
          seed.weddingDate,
          seed.venueName,
        )
        if (shownFacts && handshakeFactsDiffer(shownFacts, current)) {
          throw new HandshakeFactsChangedError(existing, current)
        }
        return {
          ...existing,
          planConfirmedAt: new Date().toISOString(),
          planConfirmStale: false,
          planChangeFlaggedAt: '',
          // The snapshot is the server's derivation, never the
          // client's echo: read-time staleness (handshakeStateOf)
          // holds this copy against the facts as they move.
          planConfirmedFacts: current,
        }
      },
    )
    planning = written.planning
  } catch (error) {
    if (error instanceof HandshakeFactsChangedError && shownFacts) {
      // A refusal is counted before it is handed back: a second
      // one in a row on the identical shown facts is the
      // formatting-bug pattern the count exists to surface. The
      // refusal itself then goes out with the booking attached,
      // so the portal's header can agree with the refreshed card.
      await noteHandshakeRefusal(slugValue, shownFacts)
      throw new HandshakeFactsChangedError(
        error.planning,
        error.facts,
        bookingRow
          ? { eventDate: bookingRow.event_date, venueName: bookingRow.venue_name }
          : undefined,
      )
    }
    throw error
  }
  await clearHandshakeRefusals(slugValue)
  return planning
}

/** "Something's changed": the flag Martin sees in the Desk. */
export async function flagCouplePlanChange(
  slugValue: string,
): Promise<Planning> {
  const { planning } = await writePlanning(slugValue, {}, (existing) => ({
    ...existing,
    planChangeFlaggedAt: new Date().toISOString(),
    planConfirmedAt: '',
    planConfirmedFacts: null,
    planConfirmStale: false,
  }))
  return planning
}

/**
 * The send's marker write. sendPortalPlan calls this only after the
 * plan letter has actually delivered, so the stamp always means
 * "Martin has this plan" — a refused or undelivered send leaves the
 * record untouched. Like the handshake writes it rides writePlanning,
 * and like them it is a marker, not content: it does not move
 * planUpdatedAt. It is allowed on any plan the send itself is
 * allowed on; the send's own finalized check is the gate.
 */
export async function markCouplePlanSent(
  slugValue: string,
): Promise<Planning> {
  const { planning } = await writePlanning(slugValue, {}, (existing) => ({
    ...existing,
    planSentAt: new Date().toISOString(),
  }))
  return planning
}

/**
 * A change request from the finalized window (Pass 4), stored on
 * the plan. The request endpoint calls this BEFORE it emails: the
 * request counts as submitted when it lands here, and the email is
 * the best-effort alert beside the record, so a mail outage can no
 * longer lose a request. Like the marker writes it rides
 * writePlanning and does not move planUpdatedAt — a request is
 * bookkeeping about the plan, not an edit to it.
 */
export async function addCoupleChangeRequest(
  slugValue: string,
  note: string,
): Promise<Planning> {
  const { planning } = await writePlanning(slugValue, {}, (existing) => ({
    ...existing,
    planChangeRequests: [
      ...existing.planChangeRequests,
      { note, at: new Date().toISOString(), done: false },
    ],
  }))
  return planning
}

/** Martin clears the flag in the Desk once he has handled it. */
export async function clearCouplePlanChangeFlag(
  slugValue: string,
): Promise<Planning> {
  const { planning } = await writePlanning(slugValue, {}, (existing) => ({
    ...existing,
    planChangeFlaggedAt: '',
  }))
  return planning
}

/**
 * The booking-edit side of the handshake lapse. Facts on the
 * card are read off the booking — the date always, the places
 * while the plan's venue and address answers still read "from
 * your inquiry" — so a Desk edit to the booking's date or venue
 * moves the card without any plan save running mergeCoupleSave's
 * check. The decision is made HERE, from the stored plan parsed
 * against the booking as it stood before the edit and as it
 * stands after: the write below re-reads the plan against the
 * new booking, where those same answers already read as the new
 * values, so a comparison inside the write could never see the
 * move. The write itself rides the one planning road and lapses
 * only the very confirmation this check read — a fresher "Looks
 * right" the couple tapped in between stands — and, like every
 * marker write, it does not move planUpdatedAt. No confirmation
 * standing, or no card fact moved (the plan carries its own
 * ceremony place, so a venue rename never reaches the card):
 * nothing is written at all.
 */
async function lapseHandshakeForBookingEdit(
  row: BookingRow & { planning?: string },
  next: {
    eventDate: string
    venueName: string
    venueStreet: string
    venueTwoStreet: string
  },
): Promise<void> {
  const beforeSeed = planningSeed(row)
  const before = parsePlanning(row.planning, beforeSeed).planning
  if (before.planConfirmedAt === '') return
  const afterSeed = planningSeed({
    ...row,
    event_date: next.eventDate,
    venue_name: next.venueName,
    venue_street: next.venueStreet,
    venue_two_street: next.venueTwoStreet,
  })
  const after = parsePlanning(row.planning, afterSeed).planning
  const changed = handshakeFactsChangedByBooking(
    before,
    after,
    { eventDate: beforeSeed.weddingDate, venueName: beforeSeed.venueName },
    { eventDate: afterSeed.weddingDate, venueName: afterSeed.venueName },
  )
  if (!changed) return
  const confirmedAt = before.planConfirmedAt
  await writePlanning(row.slug, {}, (plan) =>
    plan.planConfirmedAt === confirmedAt
      ? {
          ...plan,
          planConfirmedAt: '',
          planConfirmedFacts: null,
          planConfirmStale: true,
        }
      : plan,
  )
}

export async function invoiceBySlug(slugValue: string) {
  const invoices = await query<InvoiceRow>(
    'SELECT * FROM invoices WHERE slug = $1',
    [slugValue],
  )
  const invoice = invoices.at(0)
  if (!invoice) return null
  const row = await bookingRow(invoice.booking_id)
  const view = toView(row, invoice)
  await ensurePaymentColumns()
  const hst = await query<{ total: unknown; fees: unknown }>(
    'SELECT COALESCE(SUM(hst_cents), 0) AS total, COALESCE(SUM(fee_cents), 0) AS fees FROM payments WHERE invoice_id = $1 AND cents > 0',
    [invoice.id],
  )
  return {
    cardHstCents: Math.max(0, Number(hst.at(0)?.total ?? 0) || 0),
    cardFeeCents: Math.max(0, Number(hst.at(0)?.fees ?? 0) || 0),
    nonWedding: view.nonWedding,
    eventType: view.eventType,
    balanceDue: view.nonWedding ? view.balanceDueOn : '',
    businessName: view.nonWedding ? view.businessName : '',
    distanceFeeCents: view.nonWedding ? view.distanceFeeCents : 0,
    invoiceNote: view.invoiceNote,
    showNumber: view.showNumber,
    lineItems: view.lineItems,
    packageId: view.packageId,
    withStag: view.withStag,
    lockedTotal: view.lockedTotal,
    travelFeeCents: view.nonWedding
      ? 0
      : Math.max(0, view.travel?.feeCents ?? 0),
    partnerOne: view.partnerOne,
    partnerTwo: view.partnerTwo,
    eventDate: view.eventDate,
    bookingSlug: view.slug,
    sample: view.sample,
    packageName: view.packageName,
    venueName: view.venueName,
    venueTwoName: view.venueTwoName,
    uplights: view.uplights,
    depositDue: view.depositDue,
    status: view.invoice?.status ?? 'draft',
    totalCents: view.invoice?.totalCents ?? 0,
    depositCents: view.invoice?.depositCents ?? 0,
    discountCents: view.discountCents,
    receivedCents: view.invoice?.receivedCents ?? 0,
    balanceCents: view.invoice?.balanceCents ?? 0,
  }
}

export async function countedTotal(): Promise<number> {
  return countedCents(await states())
}

// --- card payments (Stripe) -------------------------------------------------

/** What a card payment needs to know about an invoice, by its link. */
export async function cardContextBySlug(slugValue: string) {
  const invoices = await query<InvoiceRow>(
    'SELECT * FROM invoices WHERE slug = $1',
    [slugValue],
  )
  const invoice = invoices.at(0)
  if (!invoice) return null
  const view = toView(await bookingRow(invoice.booking_id), invoice)
  return {
    bookingId: view.id,
    invoiceSlug: invoice.slug,
    packageId: view.packageId,
    packageName: view.packageName,
    email: view.email,
    couple: `${pairNames(view.partnerOne, view.partnerTwo)}`,
    sample: view.sample,
    eventDate: view.eventDate,
    balanceDueOn: view.balanceDueOn,
    invoice: {
      status: view.invoice?.status ?? 'draft',
      totalCents: view.invoice?.totalCents ?? 0,
      depositCents: view.invoice?.depositCents ?? 0,
      receivedCents: view.invoice?.receivedCents ?? 0,
      balanceCents: view.invoice?.balanceCents ?? 0,
    },
  }
}

const SITE_SETTINGS = `CREATE TABLE IF NOT EXISTS site_settings (
  key text PRIMARY KEY,
  value text NOT NULL
)`

export async function readSiteSetting(key: string): Promise<string> {
  await query(SITE_SETTINGS)
  const rows = await query<{ value: string }>(
    'SELECT value FROM site_settings WHERE key = $1',
    [key],
  )
  return rows.at(0)?.value ?? ''
}

export async function writeSiteSetting(key: string, value: string) {
  await query(SITE_SETTINGS)
  await query(
    `INSERT INTO site_settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, value],
  )
}

const STRIPE_PAYMENTS = `CREATE TABLE IF NOT EXISTS stripe_payments (
  session_id text PRIMARY KEY,
  booking_id integer NOT NULL,
  payment_id text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT '',
  base_cents integer NOT NULL DEFAULT 0,
  hst_cents integer NOT NULL DEFAULT 0,
  live integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'recording',
  detail text NOT NULL DEFAULT '',
  recorded_at text NOT NULL DEFAULT ''
)`

/**
 * Takes the one slot for this Checkout session. False when the session was
 * already recorded (or is being recorded), so a payment never lands twice.
 */
export async function claimStripeSession(input: {
  sessionId: string
  bookingId: number
  paymentId: string
  kind: string
  baseCents: number
  hstCents: number
  live: boolean
}): Promise<boolean> {
  await query(STRIPE_PAYMENTS)
  const rows = await query<{ session_id: string }>(
    `INSERT INTO stripe_payments
       (session_id, booking_id, payment_id, kind, base_cents, hst_cents, live, status, recorded_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'recording', $8)
     ON CONFLICT (session_id) DO NOTHING
     RETURNING session_id`,
    [
      input.sessionId,
      input.bookingId,
      input.paymentId,
      input.kind,
      input.baseCents,
      input.hstCents,
      input.live ? 1 : 0,
      new Date().toISOString(),
    ],
  )
  return rows.length > 0
}

export async function finishStripeSession(
  sessionId: string,
  status: 'recorded' | 'needs-attention',
  detail = '',
) {
  await query(
    'UPDATE stripe_payments SET status = $1, detail = $2 WHERE session_id = $3',
    [status, detail.slice(0, 500), sessionId],
  )
  // The session is settled either way: it is no longer "on its way".
  await clearOpenCheckoutSession(sessionId).catch(() => undefined)
}

/** Lets Stripe's retry record a session whose first attempt failed. */
export async function releaseStripeSession(sessionId: string) {
  await query('DELETE FROM stripe_payments WHERE session_id = $1', [sessionId])
}

// --- portal payments ----------------------------------------------------------

const CHECKOUT_OPENS = `CREATE TABLE IF NOT EXISTS checkout_opens (
  booking_id integer PRIMARY KEY,
  session_id text NOT NULL DEFAULT '',
  created_at text NOT NULL DEFAULT ''
)`

/**
 * Remembers the one open Checkout session for a booking, returning the
 * session it replaced (or null). The portal's checkout expires the
 * replaced session at Stripe, so two open doors can never both take
 * the same balance; the registry row is also the Payments page's
 * "a payment is on its way" signal until the webhook settles it.
 */
export async function noteOpenCheckoutSession(
  bookingId: number,
  sessionId: string,
): Promise<string | null> {
  await query(CHECKOUT_OPENS)
  const rows = await query<{ session_id: string }>(
    'SELECT session_id FROM checkout_opens WHERE booking_id = $1',
    [bookingId],
  )
  const previous = rows.at(0)?.session_id || null
  await query(
    `INSERT INTO checkout_opens (booking_id, session_id, created_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (booking_id) DO UPDATE SET session_id = EXCLUDED.session_id, created_at = EXCLUDED.created_at`,
    [bookingId, sessionId, new Date().toISOString()],
  )
  return previous === sessionId ? null : previous
}

/** The booking's open Checkout session, if one is registered. */
export async function openCheckoutSession(
  bookingId: number,
): Promise<{ sessionId: string; createdAt: string } | null> {
  await query(CHECKOUT_OPENS)
  const rows = await query<{ session_id: string; created_at: string }>(
    'SELECT session_id, created_at FROM checkout_opens WHERE booking_id = $1',
    [bookingId],
  )
  const row = rows.at(0)
  if (!row?.session_id) return null
  return { sessionId: row.session_id, createdAt: row.created_at }
}

export async function clearOpenCheckoutSession(sessionId: string) {
  await query(CHECKOUT_OPENS)
  await query('DELETE FROM checkout_opens WHERE session_id = $1', [sessionId])
}

const ensureInvoiceMoneyColumns = once(ensureInvoiceMoneyColumnsStep)
async function ensureInvoiceMoneyColumnsStep(): Promise<void> {
  for (const [name, definition] of [
    ['pay_lock', 'integer NOT NULL DEFAULT 0'],
    ['etransfer_pending_cents', 'integer NOT NULL DEFAULT 0'],
    ['etransfer_pending_at', "text NOT NULL DEFAULT ''"],
  ] as const) {
    try {
      await query(`SELECT ${name} FROM invoices LIMIT 0`)
    } catch {
      try {
        await query(`ALTER TABLE invoices ADD COLUMN ${name} ${definition}`)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!/duplicate column|already exists/i.test(message)) throw error
      }
    }
  }
}

export type InvoiceMoneyFlags = {
  payLock: boolean
  etransferPendingCents: number
  etransferPendingAt: string
}

/** The portal-payments state on one booking's invoice. */
export async function invoiceMoneyFlags(
  bookingId: number,
): Promise<InvoiceMoneyFlags> {
  await ensureInvoiceMoneyColumns()
  const rows = await query<{
    pay_lock: unknown
    etransfer_pending_cents: unknown
    etransfer_pending_at: string
  }>(
    'SELECT pay_lock, etransfer_pending_cents, etransfer_pending_at FROM invoices WHERE booking_id = $1',
    [bookingId],
  )
  const row = rows.at(0)
  return {
    payLock: Number(row?.pay_lock ?? 0) === 1,
    etransferPendingCents: Math.max(
      0,
      Number(row?.etransfer_pending_cents ?? 0) || 0,
    ),
    etransferPendingAt: row?.etransfer_pending_at ?? '',
  }
}

/** The couple says an e-transfer is on its way: hold the amount as pending. */
export async function setEtransferPending(
  bookingId: number,
  cents: number,
): Promise<void> {
  await ensureInvoiceMoneyColumns()
  await query(
    'UPDATE invoices SET etransfer_pending_cents = $1, etransfer_pending_at = $2 WHERE booking_id = $3',
    [Math.max(0, Math.round(cents)), new Date().toISOString(), bookingId],
  )
}

export async function clearEtransferPending(bookingId: number): Promise<void> {
  await ensureInvoiceMoneyColumns()
  await query(
    "UPDATE invoices SET etransfer_pending_cents = 0, etransfer_pending_at = '' WHERE booking_id = $1",
    [bookingId],
  )
}

/** Martin's "invoice being updated" switch for the portal Payments page. */
export async function setInvoicePayLock(
  bookingId: number,
  on: boolean,
): Promise<void> {
  await ensureInvoiceMoneyColumns()
  await query('UPDATE invoices SET pay_lock = $1 WHERE booking_id = $2', [
    on ? 1 : 0,
    bookingId,
  ])
}

export type BookingMoneyFlags = InvoiceMoneyFlags & {
  bookingId: number
  /** Stripe rows Martin should look at (needs-attention, or a noted detail). */
  stripeFlags: string[]
}

/** Every booking's portal-payments state, for the Desk bookings page. */
export async function listBookingMoneyFlags(): Promise<BookingMoneyFlags[]> {
  await ensureInvoiceMoneyColumns()
  await query(STRIPE_PAYMENTS)
  const invoiceRows = await query<{
    booking_id: number
    pay_lock: unknown
    etransfer_pending_cents: unknown
    etransfer_pending_at: string
  }>(
    'SELECT booking_id, pay_lock, etransfer_pending_cents, etransfer_pending_at FROM invoices',
  )
  const stripeRows = await query<{
    booking_id: number
    status: string
    detail: string
  }>(
    `SELECT booking_id, status, detail FROM stripe_payments
     WHERE booking_id > 0 AND (status = 'needs-attention' OR detail <> '')
     ORDER BY recorded_at DESC`,
  )
  const byBooking = new Map<number, BookingMoneyFlags>()
  for (const row of invoiceRows) {
    byBooking.set(row.booking_id, {
      bookingId: row.booking_id,
      payLock: Number(row.pay_lock ?? 0) === 1,
      etransferPendingCents: Math.max(
        0,
        Number(row.etransfer_pending_cents ?? 0) || 0,
      ),
      etransferPendingAt: row.etransfer_pending_at ?? '',
      stripeFlags: [],
    })
  }
  for (const row of stripeRows) {
    const entry = byBooking.get(row.booking_id) ?? {
      bookingId: row.booking_id,
      payLock: false,
      etransferPendingCents: 0,
      etransferPendingAt: '',
      stripeFlags: [],
    }
    entry.stripeFlags.push(
      row.detail ||
        (row.status === 'needs-attention'
          ? 'A card payment needs a look.'
          : row.status),
    )
    byBooking.set(row.booking_id, entry)
  }
  return [...byBooking.values()]
}

/** The booking a Stripe payment intent belongs to, for refund sync. */
export async function bookingForStripePayment(
  paymentIntentId: string,
): Promise<number | null> {
  await query(STRIPE_PAYMENTS)
  const rows = await query<{ booking_id: number }>(
    'SELECT booking_id FROM stripe_payments WHERE payment_id = $1 AND booking_id > 0 ORDER BY recorded_at DESC',
    [paymentIntentId],
  )
  const id = Number(rows.at(0)?.booking_id ?? 0)
  return Number.isInteger(id) && id > 0 ? id : null
}
