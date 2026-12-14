import { invoiceShownStatus } from './booking-rules.ts'
import { fullDate, longDate } from './dates.ts'
import { PUBLIC_EMAIL } from './defaults.ts'
import { cad } from './money.ts'

export type LetterInvoice = {
  slug: string
  status: string
  totalCents: number
  depositCents: number
  receivedCents: number
  balanceCents: number
}

/** Fields the letter may read. Venue streets are accepted and never printed. */
export type LetterBooking = {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  stagDate: string | null
  packageName: string
  withStag: boolean
  venueName: string
  venueStreet: string
  venueTwoName: string
  venueTwoStreet: string
  sample: boolean
  status: string
  totalCents: number
  depositCents: number
  discountCents?: number
  slug: string
  /** The portal passcode the couple types to open their page. */
  passcode?: string
  /** A non-wedding event: no couple's page, passcode or planning form. */
  nonWedding?: boolean
  /** The show number, such as 26-01. */
  showNumber?: string
  /** A non-wedding event's type, such as Corporate. */
  eventType?: string
  /** A non-wedding event's due dates; empty when not set. */
  depositDueOn?: string
  balanceDueOn?: string
  /** A non-wedding client's business name. */
  businessName?: string
  /** Notes Piper put on the invoice. */
  invoiceNote?: string
  holdStartedOn: string | null
  holdLastDay: string | null
  /** When the deposit is due (set for an event, else 7 days after the hold starts). */
  depositDue?: string | null
  stagReleased: boolean
  invoice: LetterInvoice | null
}

export type LetterAttachment = {
  filename: string
  /** Raw file contents. Base64 for binary, plain text for CSV and the like. */
  content: string
  contentType: string
}

export type Letter = {
  subject: string
  text: string
  /** Optional rich card. Falls back to the plain text when absent. */
  html?: string
  attachments?: LetterAttachment[]
  /**
   * The From name for this letter. The address never changes. Left out, the
   * letter goes as the site's usual sender.
   */
  fromName?: string
}

const STATUS_LABEL: Record<string, string> = {
  open: 'Open',
  hold: 'On hold',
  booked: 'Booked',
  cancelled: 'Cancelled',
  released: 'Released',
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
  void: 'Void',
}

export function hasCoupleAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export function coupleAddress(email: string): string {
  const trimmed = email.trim()
  if (!hasCoupleAddress(trimmed)) {
    throw new Error('This booking has no email address.')
  }
  return trimmed
}

export function bookingLetter(
  booking: LetterBooking,
  url: (path: string) => string,
): Letter {
  const received = booking.invoice?.receivedCents ?? 0
  const balance = booking.invoice?.balanceCents ?? booking.totalCents
  const lines = [
    greeting(booking),
    '',
    sampleLine(booking),
    booking.nonWedding
      ? eventOrPackage(booking)
      : `Package: ${booking.packageName}${booking.withStag ? ', with a stag and doe' : ''}`,
    booking.showNumber ? `Show: ${booking.showNumber}` : '',
    `Date: ${longDate(booking.eventDate)}`,
    stagLine(booking),
    `Status: ${label(booking.status)}`,
    holdLine(booking),
    venueLine('Venue', booking.venueName),
    venueLine('Second venue', booking.venueTwoName),
    '',
    moneyBlock(
      booking.invoice?.totalCents ?? booking.totalCents,
      booking.invoice?.depositCents ?? booking.depositCents,
      received,
      balance,
      booking.discountCents ?? 0,
    ),
    dueLines(booking),
    '',
    booking.nonWedding ? '' : `Your page: ${url(`/c/${booking.slug}`)}`,
    !booking.nonWedding && booking.passcode ? `Passcode: ${booking.passcode}` : '',
    booking.nonWedding ? '' : 'Your planning form is on that page.',
    booking.invoice ? `Invoice: ${url(`/p/${booking.invoice.slug}`)}` : '',
    '',
    signOff(),
  ]
  return {
    subject: subject('Your date with DJ Piper P', booking.sample),
    text: compact(lines),
  }
}

export function invoiceLetter(
  booking: LetterBooking,
  url: (path: string) => string,
): Letter {
  const invoice = booking.invoice
  if (!invoice) throw new Error('This booking has no invoice.')
  const lines = [
    greeting(booking),
    '',
    sampleLine(booking),
    `Your invoice is ${label(invoiceShownStatus(invoice)).toLowerCase()}.`,
    invoice.status === 'void'
      ? 'This invoice is void. The balance is zero.'
      : '',
    booking.showNumber ? `Show: ${booking.showNumber}` : '',
    `Date: ${longDate(booking.eventDate)}`,
    eventOrPackage(booking),
    '',
    moneyBlock(
      invoice.totalCents,
      invoice.depositCents,
      invoice.receivedCents,
      invoice.balanceCents,
      booking.discountCents ?? 0,
    ),
    dueLines(booking),
    '',
    booking.invoiceNote ? `Notes: ${booking.invoiceNote}` : '',
    `Invoice: ${url(`/p/${invoice.slug}`)}`,
    booking.nonWedding ? '' : `Your page: ${url(`/c/${booking.slug}`)}`,
    !booking.nonWedding && booking.passcode ? `Passcode: ${booking.passcode}` : '',
    '',
    signOff(),
  ]
  return {
    subject: subject('Your invoice from DJ Piper P', booking.sample),
    text: compact(lines),
  }
}

export type InquiryConfirmation = {
  /** Greeting names, first names only ("Casey and Drew", or one name). */
  names: string
  eventDate: string
  /** True when the date is already held by someone else. */
  unavailable: boolean
}

/**
 * The automatic confirmation a couple gets the moment their inquiry lands:
 * proof it arrived, whether the date is open, and when Piper writes back.
 */
export function inquiryConfirmationLetter(input: InquiryConfirmation): Letter {
  const lines = [
    `Hi ${input.names},`,
    '',
    'Thanks for reaching out — your inquiry just landed with me.',
    '',
    input.unavailable
      ? "Heads up: that date is already booked on my calendar. There's a page on my site with what to do next, including a DJ I trust — piperpweddingdj.services/date-taken"
      : "Good news: your date is currently open. I hold dates in the order inquiries come in, so you're first in line for it.",
    '',
    "I'll write back personally within one business day. If you don't see a reply by then, check your spam folder — or reply to this email and it'll find me.",
    '',
    'Martin',
    'DJ Piper P — Piper P Wedding DJ',
    'Instagram: @dj_piperp',
  ]
  return {
    subject: `Got it — your inquiry for ${fullDate(input.eventDate)}`,
    text: lines.join('\n'),
  }
}

/**
 * The email that delivers the free RSVP Chase Checklist from
 * /guest-list-rescue. The mail system carries text attachments only, so
 * the one-pager goes out as a download link to the PDF on the site.
 */
export function checklistLetter(): Letter {
  const lines = [
    'Hi there,',
    '',
    "Here's the RSVP Chase Checklist — the ten things that actually get replies back, on one page:",
    '',
    'https://piperpweddingdj.services/rsvp-chase-checklist.pdf',
    '',
    "It's the same steps I work through when a couple hands me their list. The short version: one list, one deadline everywhere, one friendly reminder — then hand the stragglers to a person.",
    '',
    "I'll send two more emails over the next few weeks — a helpful one, then one about Guest-List Rescue, where I do the chasing for you. No spam, ever.",
    '',
    'Good luck with the replies,',
    '',
    'Martin',
    'DJ Piper P — Piper P Wedding DJ',
    'Instagram: @dj_piperp',
  ]
  return {
    subject: 'Your RSVP Chase Checklist',
    text: lines.join('\n'),
  }
}

export type LetterPayment = {
  id: number
  cents: number
  /** Card HST paid on top of this payment; 0 for e-transfer and cash. */
  hstCents: number
  /** The card fee paid on top of this payment; 0 for e-transfer and cash. */
  feeCents?: number
  paidOn: string
  method: string
}

const METHOD_LABEL: Record<string, string> = {
  card: 'card',
  cash: 'cash',
  'e-transfer': 'e-transfer',
}

function paymentLine(payment: LetterPayment): string {
  const when = payment.paidOn ? `${longDate(payment.paidOn)}: ` : ''
  const how = METHOD_LABEL[payment.method] ? ` by ${METHOD_LABEL[payment.method]}` : ''
  if (payment.cents < 0) return `${when}${cad(-payment.cents)} refunded`
  const fee = payment.feeCents ?? 0
  if (payment.hstCents > 0 || fee > 0) {
    const extras = [
      payment.hstCents > 0 ? ` + ${cad(payment.hstCents)} HST (13% on this card payment)` : '',
      fee > 0 ? ` + ${cad(fee)} card fee` : '',
    ].join('')
    return `${when}${cad(payment.cents)}${how}${extras} = ${cad(payment.cents + payment.hstCents + fee)} charged`
  }
  return `${when}${cad(payment.cents)}${how}`
}

/**
 * The receipt for one payment: what was paid, the card HST on it (HST is on
 * top and never counts toward the balance), every payment so far, and what
 * is left.
 */
export function paymentLetter(
  booking: LetterBooking,
  payments: LetterPayment[],
  paymentId: number,
  url: (path: string) => string,
): Letter {
  const invoice = booking.invoice
  if (!invoice) throw new Error('This booking has no invoice.')
  const paid = payments.find((payment) => payment.id === paymentId)
  if (!paid) throw new Error('That payment is not on the book.')
  const hstTotal = payments.reduce(
    (sum, payment) => sum + (payment.cents > 0 ? payment.hstCents : 0),
    0,
  )
  const feeTotal = payments.reduce(
    (sum, payment) => sum + (payment.cents > 0 ? (payment.feeCents ?? 0) : 0),
    0,
  )
  const paidFee = paid.feeCents ?? 0
  const lines = [
    greeting(booking),
    '',
    sampleLine(booking),
    'Thank you. Your payment is in.',
    '',
    `This payment: ${paymentLine(paid)}`,
    paid.hstCents > 0 && paidFee > 0
      ? 'The HST and card fee are on top of your payment and do not count toward your balance.'
      : paid.hstCents > 0
        ? 'The HST is on top of your payment and does not count toward your balance.'
        : paidFee > 0
          ? 'The card fee is on top of your payment and does not count toward your balance.'
          : '',
    booking.showNumber ? `Show: ${booking.showNumber}` : '',
    booking.status === 'booked' ? `Your date is booked: ${longDate(booking.eventDate)}` : `Date: ${longDate(booking.eventDate)}`,
    eventOrPackage(booking),
    '',
    'Payments so far:',
    ...payments.map((payment) => `- ${paymentLine(payment)}`),
    '',
    `Total: ${cad(invoice.totalCents)}`,
    `Paid so far: ${cad(invoice.receivedCents)}`,
    hstTotal > 0 ? `Card HST paid (on top): ${cad(hstTotal)}` : '',
    feeTotal > 0 ? `Card fees paid (on top): ${cad(feeTotal)}` : '',
    `Remaining: ${cad(invoice.balanceCents)}`,
    '',
    `Invoice: ${url(`/p/${invoice.slug}`)}`,
    booking.nonWedding ? '' : `Your page: ${url(`/c/${booking.slug}`)}`,
    !booking.nonWedding && booking.passcode ? `Passcode: ${booking.passcode}` : '',
    '',
    signOff(),
  ]
  return {
    subject: subject('Payment received · DJ Piper P', booking.sample),
    text: compact(lines),
  }
}

/** A non-wedding event's deposit and balance due dates, when set. */
function dueLines(booking: LetterBooking): string {
  const deposit = booking.depositDue || (booking.nonWedding ? booking.depositDueOn || booking.holdLastDay || '' : '')
  const invoice = booking.invoice
  return [
    deposit && invoice && invoice.receivedCents < invoice.depositCents
      ? `Deposit due: ${longDate(deposit)}`
      : '',
    booking.nonWedding && booking.balanceDueOn && invoice && invoice.balanceCents > 0
      ? `Balance due: ${longDate(booking.balanceDueOn)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function eventOrPackage(booking: LetterBooking): string {
  return booking.nonWedding
    ? [
        booking.businessName ? `Business: ${booking.businessName}` : '',
        `Event: ${booking.eventType || booking.packageName}`,
      ]
        .filter(Boolean)
        .join('\n')
    : `Package: ${booking.packageName}`
}

function greeting(booking: LetterBooking): string {
  return `Hello ${[booking.partnerOne, booking.nonWedding ? '' : booking.partnerTwo].map((name) => name.trim()).filter(Boolean).join(' and ')},`
}

function sampleLine(booking: LetterBooking): string {
  return booking.sample ? 'This is a TEST booking. It is not a real date.' : ''
}

function stagLine(booking: LetterBooking): string {
  if (!booking.withStag) return ''
  if (booking.stagReleased) return 'The stag date is released.'
  if (!booking.stagDate) return 'Stag and doe: date still to set.'
  return `Stag and doe: ${longDate(booking.stagDate)}`
}

function holdLine(booking: LetterBooking): string {
  if (
    booking.status !== 'hold' ||
    !booking.holdStartedOn ||
    !booking.holdLastDay
  )
    return ''
  return `Hold: ${longDate(booking.holdStartedOn)} through ${longDate(booking.holdLastDay)}`
}

function venueLine(labelText: string, name: string): string {
  const trimmed = name.trim()
  return trimmed ? `${labelText}: ${trimmed}` : ''
}

function moneyBlock(
  total: number,
  deposit: number,
  received: number,
  balance: number,
  discount = 0,
): string {
  return [
    ...(discount > 0 ? [`Discount: ${cad(discount)}`] : []),
    `Total: ${cad(total)}`,
    `Deposit: ${cad(deposit)}`,
    `Received: ${cad(received)}`,
    `Balance: ${cad(balance)}`,
  ].join('\n')
}

function label(status: string): string {
  return STATUS_LABEL[status] ?? status
}

function subject(title: string, sample: boolean): string {
  return sample ? `TEST · ${title}` : title
}

function signOff(): string {
  return `DJ Piper P\n${PUBLIC_EMAIL}`
}

function compact(lines: string[]): string {
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
