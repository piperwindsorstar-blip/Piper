import type { PackageId } from './defaults.ts'
import {
  applyDiscount,
  depositForTotal,
  CEREMONY_DEPOSIT_CENTS,
  deposit30,
  FULL_PLUS_STAG_DEPOSIT_CENTS,
  STAG_DEPOSIT_CENTS,
  holdCovers,
  isBlockedDate,
  isRejectedName,
  nameWords,
  quote,
  requiredDeposit,
  torontoToday,
} from '../piper/rules.ts'
import { lineItemsCents } from './line-items.ts'
import type { LineItem } from './line-items.ts'

export type BookingStatus =
  'open' | 'hold' | 'booked' | 'cancelled' | 'released'

export type InvoiceStatus = 'draft' | 'sent' | 'void'

export type WeddingInput = {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  stagDate: string | null
  packageId: PackageId
  withStag: boolean
  uplights: number
  venueKm: number[]
  venueName: string
  venueStreet: string
  sample: boolean
  discountCents?: number
  /** A Custom booking carries the owner's agreed total and deposit. */
  customTotalCents?: number
  customDepositCents?: number
  /** A non-wedding event: deposited like a Custom booking (30%, or a set figure). */
  nonWedding?: boolean
  /** A non-wedding event's distance fee, set by hand and added to the price. */
  distanceFeeCents?: number
  /** Custom invoice lines (label and amount, negative for a credit), added before the Discount. */
  lineItems?: LineItem[]
  /** A locked booking keeps its agreed total and is never repriced. */
  lockedTotal?: boolean
  /** Automatic or manual travel; null = distance unknown; undefined = typed km. */
  travel?: { cents: number; hotel: boolean } | null
  /** A separate ceremony venue (the $75 fee). */
  secondVenue?: boolean
}

export type BookingState = Omit<WeddingInput, 'discountCents'> & {
  discountCents: number
  status: BookingStatus
  totalCents: number
  depositCents: number
  holdStartedOn: string | null
  stagReleased: boolean
}

export type InvoiceState = {
  status: InvoiceStatus
  totalCents: number
  depositCents: number
  receivedCents: number
}

export type CustomWedding = {
  names: [string, string]
  date: string
  totalCents: number
  depositClearedCents: number
}

export type SavedWedding = CustomWedding & {
  partnerOne: string
  partnerTwo: string
  venueName: string
  city: string
}

/**
 * These four weddings keep the totals already cleared. Same names on another date are ordinary.
 * Venue names come from the previous desk. Streets, emails, and phone numbers were not on that record.
 */
export const SAVED_WEDDINGS: SavedWedding[] = [
  {
    names: ['cj', 'laura'],
    partnerOne: 'CJ',
    partnerTwo: 'Laura',
    date: '2027-03-12',
    venueName: 'Rivers Edge',
    city: 'Paris',
    totalCents: 100000,
    depositClearedCents: 30000,
  },
  {
    names: ['kevin', 'jasmine'],
    partnerOne: 'Kevin',
    partnerTwo: 'Jasmine',
    date: '2027-06-05',
    venueName: 'Oakwood Resort',
    city: 'Grand Bend',
    totalCents: 170000,
    depositClearedCents: 50000,
  },
  {
    names: ['lance', 'diana'],
    partnerOne: 'Lance',
    partnerTwo: 'Diana',
    date: '2027-06-20',
    venueName: 'Rivers Edge',
    city: 'Paris',
    totalCents: 130000,
    depositClearedCents: 30000,
  },
  {
    names: ['cobi', 'cameron'],
    partnerOne: 'Cobi',
    partnerTwo: 'Cameron',
    date: '2027-07-17',
    venueName: 'The Lavender Farm',
    city: '',
    totalCents: 140000,
    depositClearedCents: 40000,
  },
]

export const CUSTOM_WEDDINGS: CustomWedding[] = SAVED_WEDDINGS

export function savedWeddingNote(wedding: SavedWedding): string {
  const place = [wedding.venueName, wedding.city].filter(Boolean).join(', ')
  return `Transferred from the previous book. ${place}. The agreed total stays.`
}

export function matchCustom(
  partnerOne: string,
  partnerTwo: string,
  eventDate: string,
): CustomWedding | null {
  const words = nameWords(`${partnerOne} ${partnerTwo}`)
  return (
    CUSTOM_WEDDINGS.find(
      (wedding) =>
        wedding.date === eventDate &&
        wedding.names.every((name) => words.includes(name)),
    ) ?? null
  )
}

export function figuresFor(
  input: WeddingInput,
  prices?: Record<PackageId, number>,
): {
  totalCents: number
  depositCents: number
  discountCents: number
} {
  const discountCents = input.discountCents ?? 0
  if (input.packageId === 'custom') {
    const priceCents = input.customTotalCents ?? 0
    if (!Number.isInteger(priceCents) || priceCents <= 0) {
      throw new Error('A Custom booking needs a price.')
    }
    const distanceCents = input.nonWedding ? Math.max(0, input.distanceFeeCents ?? 0) : 0
    const totalCents = priceCents + distanceCents + lineItemsCents(input.lineItems)
    if (totalCents < 0) throw new Error('The line items take the total below zero.')
    if (discountCents > totalCents) {
      throw new Error('That discount is larger than the total.')
    }
    // A non-wedding event follows the Custom rule: 30% of the price when
    // Piper has not set a deposit. His set figure never exceeds the price.
    const depositCents = input.nonWedding
      ? Math.min(
          input.customDepositCents != null ? Math.max(0, input.customDepositCents) : deposit30(totalCents),
          totalCents - discountCents,
        )
      : input.customDepositCents != null
        ? Math.max(0, input.customDepositCents)
        : deposit30(totalCents)
    return {
      totalCents: totalCents - discountCents,
      depositCents,
      discountCents,
    }
  }
  const custom = matchCustom(
    input.partnerOne,
    input.partnerTwo,
    input.eventDate,
  )
  if (custom) {
    if (discountCents > 0 || lineItemsCents(input.lineItems) !== 0) throw new Error('That agreed total stays.')
    return {
      totalCents: custom.totalCents,
      depositCents: custom.depositClearedCents,
      discountCents: 0,
    }
  }
  const shape = { packageId: input.packageId, withStag: input.withStag }
  const quoted = quote(input, prices)
  // Custom lines join the quote first; the deposit follows the new total.
  const lines = lineItemsCents(input.lineItems)
  const withLines =
    lines === 0
      ? quoted
      : (() => {
          const totalCents = quoted.totalCents + lines
          if (totalCents < 0) throw new Error('The line items take the total below zero.')
          return { ...quoted, totalCents, depositCents: depositForTotal(totalCents, shape) }
        })()
  return applyDiscount(withLines, discountCents, shape)
}

export function assertBookableNames(
  partnerOne: string,
  partnerTwo: string,
): void {
  if (isRejectedName(partnerOne, partnerTwo)) {
    throw new Error('Those names are not booked.')
  }
}

export function assertBookableDate(
  eventDate: string,
  stagDate: string | null,
): void {
  if (isBlockedDate(eventDate, stagDate)) {
    throw new Error('20 February 2027 is not booked.')
  }
}

/**
 * The status to show for an invoice: "paid" once everything is received
 * (worked out from the money, so a refund takes it back to "sent"), else the
 * stored status.
 */
export function invoiceShownStatus(invoice: {
  status: string
  totalCents: number
  receivedCents: number
}): InvoiceStatus | 'paid' {
  if (invoice.status === 'void') return 'void'
  if (invoice.totalCents > 0 && invoice.receivedCents >= invoice.totalCents) return 'paid'
  return invoice.status === 'draft' ? 'draft' : 'sent'
}

export function invoiceBalance(invoice: InvoiceState): number {
  if (invoice.status === 'void') return 0
  return Math.max(0, invoice.totalCents - invoice.receivedCents)
}

export type Transition = {
  booking: BookingState
  invoice: InvoiceState
  newlyBooked: boolean
}

/**
 * A deposit is covered when what arrived meets what was asked. A booking
 * that asks for no deposit at all is covered with nothing received: no
 * deposit due means no deposit owing.
 */
export function depositCovered(
  requiredCents: number,
  receivedCents: number,
): boolean {
  return receivedCents >= requiredCents
}

function bookIfCovered(
  booking: BookingState,
  invoice: InvoiceState,
  ceremonyCents = CEREMONY_DEPOSIT_CENTS,
): Transition {
  const required = depositToBook(booking, invoice, ceremonyCents)
  const covered = depositCovered(required, invoice.receivedCents)
  // A deposit received on a draft invoice means the couple has it: it is
  // sent, and never shows DRAFT after payment. Money must actually have
  // arrived, so a booking that asks for no deposit does not send its own
  // invoice just by being saved.
  if (
    invoice.status === 'draft' &&
    invoice.totalCents > 0 &&
    invoice.receivedCents > 0 &&
    covered &&
    (booking.status === 'open' || booking.status === 'hold' || booking.status === 'booked')
  ) {
    invoice = { ...invoice, status: 'sent' }
  }
  if (booking.status === 'booked') {
    return { booking, invoice, newlyBooked: false }
  }
  // Clause 4.5: the deposit received is agreement, so it books an open or
  // held date alike. A booking that asks for no deposit is agreed with
  // nothing received. A void invoice never does. Cancelled and released
  // dates are never revived.
  const books =
    invoice.status !== 'void' &&
    invoice.totalCents > 0 &&
    covered &&
    (booking.status === 'hold' || booking.status === 'open')
  if (!books) {
    return { booking, invoice, newlyBooked: false }
  }
  return {
    booking: { ...booking, status: 'booked' },
    invoice,
    newlyBooked: true,
  }
}

/** The money that books this date: the deposit, by package. */
function depositToBook(
  booking: BookingState,
  invoice: InvoiceState,
  ceremonyCents: number,
): number {
  const discount = booking.discountCents
  return booking.packageId === 'ceremony'
      ? discount > 0
        ? invoice.depositCents
        : Math.max(ceremonyCents, invoice.depositCents)
      : booking.packageId === 'stag'
        ? discount > 0
          ? Math.min(STAG_DEPOSIT_CENTS, invoice.depositCents)
          : STAG_DEPOSIT_CENTS
        : booking.packageId === 'full' && booking.withStag
          ? discount > 0
            ? Math.min(FULL_PLUS_STAG_DEPOSIT_CENTS, invoice.depositCents)
            : FULL_PLUS_STAG_DEPOSIT_CENTS
          : requiredDeposit({
              packageId: booking.packageId,
              withStag: booking.withStag,
              invoiceDepositCents: invoice.depositCents,
            })
}

/**
 * A hold starts only when a live invoice is marked sent and the booking has
 * a venue name and a street. The hold date is that Toronto day.
 */
export function markInvoiceSent(
  booking: BookingState,
  invoice: InvoiceState,
  now = new Date(),
  ceremonyCents = CEREMONY_DEPOSIT_CENTS,
): Transition {
  if (invoice.status === 'void') {
    return { booking, invoice, newlyBooked: false }
  }
  const today = torontoToday(now)
  const sent: InvoiceState = { ...invoice, status: 'sent' }
  let next = booking
  if (
    booking.status === 'open' &&
    booking.venueName.trim() &&
    booking.venueStreet.trim()
  ) {
    next = { ...booking, status: 'hold', holdStartedOn: today }
  }
  return bookIfCovered(next, sent, ceremonyCents)
}

export function invoiceControls(status: string | null): {
  send: boolean
  canVoid: boolean
  blocked: string | null
} {
  if (status == null) {
    return {
      send: false,
      canVoid: false,
      blocked: 'That booking has no invoice.',
    }
  }
  if (status === 'void') {
    return {
      send: false,
      canVoid: false,
      blocked: 'A void invoice stays void.',
    }
  }
  return { send: true, canVoid: true, blocked: null }
}

export function voidInvoice(
  booking: BookingState,
  invoice: InvoiceState,
): Transition {
  return {
    booking,
    invoice: { ...invoice, status: 'void' },
    newlyBooked: false,
  }
}

/** Payments and refunds never unbook a date. */
export function recordMoney(
  booking: BookingState,
  invoice: InvoiceState,
  cents: number,
  ceremonyCents = CEREMONY_DEPOSIT_CENTS,
): Transition {
  const receivedCents = Math.max(0, invoice.receivedCents + cents)
  return bookIfCovered(booking, { ...invoice, receivedCents }, ceremonyCents)
}

export function releaseBooking(
  booking: BookingState,
  invoice: InvoiceState,
): Transition {
  return {
    booking: { ...booking, status: 'released' },
    invoice,
    newlyBooked: false,
  }
}

export function cancelBooking(
  booking: BookingState,
  invoice: InvoiceState,
): Transition {
  return {
    booking: { ...booking, status: 'cancelled' },
    invoice,
    newlyBooked: false,
  }
}

export function dateIsTaken(
  rows: BookingState[],
  day: string,
  today = torontoToday(),
): boolean {
  return rows.some((row) => {
    if (row.sample) return false
    if (row.status !== 'hold' && row.status !== 'booked') return false
    const active =
      row.status === 'booked' ||
      (row.holdStartedOn != null && holdCovers(row.holdStartedOn, today, row.eventDate))
    if (!active) return false
    if (row.eventDate === day) return true
    if (row.stagDate === day && !row.stagReleased) return true
    return false
  })
}

export function countedCents(rows: BookingState[]): number {
  return rows
    .filter(
      (row) =>
        !row.sample && row.status !== 'cancelled' && row.status !== 'released',
    )
    .reduce((sum, row) => sum + row.totalCents, 0)
}
