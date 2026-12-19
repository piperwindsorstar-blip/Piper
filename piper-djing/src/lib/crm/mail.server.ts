import nodemailer from 'nodemailer'
import { query, usesEdgeBook } from '../db.server.ts'
import { PUBLIC_EMAIL } from './defaults.ts'
import { addressHeader } from './mime-header.ts'
import {
  bookingLetter,
  coupleAddress,
  invoiceLetter,
  paymentLetter,
} from './mail-copy.ts'
import type { Letter, LetterBooking } from './mail-copy.ts'
import { publicUrl } from './safe-origin.ts'
import {
  deskProfile,
  ensureCouplePasscode,
  listBookings,
  paymentsForBooking,
} from './store.server.ts'
import type { BookingView } from './store.server.ts'

export type MailResult = {
  delivered: boolean
  detail: string
  /** Which road carried (or refused) the send. Absent on older results. */
  transport?: 'gmail' | 'ses'
}

export type SentMail = {
  id: number
  bookingId: number | null
  kind: 'booking' | 'invoice'
  to: string
  subject: string
  body: string
  delivered: boolean
  detail: string
  createdAt: string
}

type Smtp = {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
  replyTo: string | null
}

const EMAILS_TABLE = `
CREATE TABLE IF NOT EXISTS emails (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id integer REFERENCES bookings (id),
  kind text NOT NULL CHECK (kind IN ('booking', 'invoice')),
  to_address text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  delivered boolean NOT NULL,
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
`

export function mailStatus(): { ready: boolean; from: string } {
  const smtp = smtpConfig()
  return { ready: smtp !== null, from: smtp?.from ?? defaultFrom() }
}

export async function listEmails(): Promise<SentMail[]> {
  if (process.env.DATABASE_URL) return []
  await ensureLocalTable()
  const rows = await query<{
    id: number
    booking_id: number | null
    kind: string
    to_address: string
    subject: string
    body: string
    delivered: unknown
    detail: string
    created_at: unknown
  }>('SELECT * FROM emails ORDER BY id DESC LIMIT 50')
  return rows.map((row) => ({
    id: row.id,
    bookingId: row.booking_id,
    kind: row.kind === 'invoice' ? 'invoice' : 'booking',
    to: row.to_address,
    subject: row.subject,
    body: row.body,
    delivered:
      row.delivered === true ||
      row.delivered === 't' ||
      row.delivered === 'true' ||
      row.delivered === 1,
    detail: row.detail,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at ?? ''),
  }))
}

export async function emailBooking(bookingId: number): Promise<MailResult> {
  const booking = await requireBooking(bookingId)
  const to = coupleAddresses(booking)
  return deliverAndRemember(
    booking.id,
    'booking',
    to,
    bookingLetter(await withPasscode(toLetter(booking)), publicUrl),
  )
}

export async function emailInvoice(bookingId: number): Promise<MailResult> {
  const booking = await requireBooking(bookingId)
  const to = coupleAddresses(booking)
  return deliverAndRemember(
    booking.id,
    'invoice',
    to,
    invoiceLetter(await withPasscode(toLetter(booking)), publicUrl),
  )
}

/** The receipt for one payment, with the card HST on each card payment. */
export async function emailPayment(
  bookingId: number,
  paymentId: number,
): Promise<MailResult> {
  const booking = await requireBooking(bookingId)
  const to = coupleAddresses(booking)
  const payments = await paymentsForBooking(bookingId)
  return deliverAndRemember(
    booking.id,
    'booking',
    to,
    paymentLetter(await withPasscode(toLetter(booking)), payments, paymentId, publicUrl),
  )
}

async function withPasscode(letter: LetterBooking): Promise<LetterBooking> {
  // Non-wedding events plan by email: no passcode is ever made for them.
  if (letter.sample || letter.nonWedding) return letter
  try {
    return { ...letter, passcode: await ensureCouplePasscode(letter.slug) }
  } catch {
    return letter
  }
}

async function requireBooking(bookingId: number): Promise<BookingView> {
  const booking = (await listBookings()).find((item) => item.id === bookingId)
  if (!booking) throw new Error('That booking is not on the book.')
  return booking
}

function toLetter(booking: BookingView): LetterBooking {
  return {
    partnerOne: booking.partnerOne,
    partnerTwo: booking.partnerTwo,
    nonWedding: booking.nonWedding,
    eventType: booking.eventType,
    depositDueOn: booking.depositDueOn,
    balanceDueOn: booking.balanceDueOn,
    businessName: booking.businessName,
    invoiceNote: booking.invoiceNote,
    eventDate: booking.eventDate,
    stagDate: booking.stagDate,
    packageName: booking.packageName,
    withStag: booking.withStag,
    venueName: booking.venueName,
    venueStreet: booking.venueStreet,
    venueTwoName: booking.venueTwoName,
    venueTwoStreet: booking.venueTwoStreet,
    sample: booking.sample,
    status: booking.status,
    totalCents: booking.totalCents,
    depositCents: booking.depositCents,
    discountCents: booking.discountCents,
    slug: booking.slug,
    holdStartedOn: booking.holdStartedOn,
    holdLastDay: booking.holdLastDay,
    depositDue: booking.depositDue,
    showNumber: booking.showNumber,
    stagReleased: booking.stagReleased,
    invoice: booking.invoice
      ? {
          slug: booking.invoice.slug,
          status: booking.invoice.status,
          totalCents: booking.invoice.totalCents,
          depositCents: booking.invoice.depositCents,
          receivedCents: booking.invoice.receivedCents,
          balanceCents: booking.invoice.balanceCents,
        }
      : null,
  }
}

/** The couple's main email, then their second one when it is set and different. */
export function coupleAddresses(booking: { email: string; emailTwo?: string }): string[] {
  const first = coupleAddress(booking.email)
  const second = (booking.emailTwo ?? '').trim()
  return second.includes('@') && second.toLowerCase() !== first.toLowerCase()
    ? [first, second]
    : [first]
}

/** One letter to each address; delivered when the main address got it. */
export async function deliverToEach(to: string[], letter: Letter): Promise<MailResult> {
  const results = []
  for (const address of to) results.push(await deliver(address, letter))
  const [first, ...rest] = results
  const missed = rest
    .map((result, index) => (result.delivered ? '' : `Not sent to ${to[index + 1]}: ${result.detail}`))
    .filter(Boolean)
  return {
    delivered: first?.delivered ?? false,
    detail: [first?.detail ?? '', ...missed].filter(Boolean).join(' '),
  }
}

async function deliverAndRemember(
  bookingId: number,
  kind: 'booking' | 'invoice',
  to: string[],
  letter: Letter,
): Promise<MailResult> {
  const result = await deliverToEach(to, letter)
  try {
    await remember(bookingId, kind, to.join(', '), letter, result)
  } catch {
    return {
      delivered: result.delivered,
      detail: `${result.detail} The local copy was not saved.`,
    }
  }
  return result
}

export function ownerAddress(saved: string): string {
  const next = saved.trim()
  return next || PUBLIC_EMAIL
}

export async function emailOwner(letter: Letter): Promise<MailResult> {
  const profile = await deskProfile()
  return deliver(ownerAddress(profile.email), letter)
}

/** Sends one letter. RSVP confirmation and reminders use this. */
export async function emailLetter(
  to: string,
  letter: Letter,
): Promise<MailResult> {
  return deliver(to, letter)
}

/**
 * A sign-in link letter (portal or RSVP). Sign-in mail is its own SES
 * stream and the last one that ever flips: while the RSVP_SES_SIGNIN
 * switch is off — or the SES keys are not on the server — this is
 * exactly the Gmail send it has always been. On SES it keeps its
 * display name, comes from the house SES address, and replies still
 * land with Martin.
 */
export async function emailSignInLetter(
  to: string,
  letter: Letter,
): Promise<MailResult> {
  const { sendSesEmail, sesConfigured, sesStreamEnabled } = await import(
    './ses.server.ts'
  )
  if (sesStreamEnabled('SIGNIN') && sesConfigured()) {
    return sendSesEmail({
      to,
      letter,
      fromName: letter.fromName,
      replyTo: [PUBLIC_EMAIL],
    })
  }
  return deliver(to, letter)
}

async function deliver(to: string, letter: Letter): Promise<MailResult> {
  const result = await deliverGmail(to, letter)
  return { ...result, transport: 'gmail' }
}

async function deliverGmail(to: string, letter: Letter): Promise<MailResult> {
  const smtp = smtpConfig()
  if (!smtp) {
    const saved = process.env.DATABASE_URL
      ? 'The message was not sent.'
      : 'The message is saved on the local book and was not sent.'
    return {
      delivered: false,
      detail: `The ${PUBLIC_EMAIL} inbox needs its Gmail app password before it can send. ${saved}`,
    }
  }
  const name = letter.fromName?.trim()
  const address = senderAddress(smtp.from)
  if (usesEdgeBook()) {
    const { sendEdgeMail } = await import('./smtp-edge.ts')
    return sendEdgeMail(
      name ? { ...smtp, from: addressHeader(name, address) } : smtp,
      to,
      letter,
    )
  }
  try {
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    })
    await transport.sendMail({
      // Nodemailer writes the RFC 2047 encoding for a named sender itself.
      from: name ? { name, address } : smtp.from,
      to,
      replyTo: smtp.replyTo ?? undefined,
      subject: letter.subject,
      text: letter.text,
      html: letter.html ?? asHtml(letter.text),
      attachments: letter.attachments?.map((file) => ({
        filename: file.filename,
        content: file.content,
        contentType: file.contentType,
      })),
    })
    return { delivered: true, detail: 'Sent.' }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'The mail server refused the message.'
    return { delivered: false, detail: message.slice(0, 500) }
  }
}

async function remember(
  bookingId: number,
  kind: 'booking' | 'invoice',
  to: string,
  letter: Letter,
  result: MailResult,
): Promise<void> {
  if (process.env.DATABASE_URL) return
  await ensureLocalTable()
  await query(
    `INSERT INTO emails (booking_id, kind, to_address, subject, body, delivered, detail)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      bookingId,
      kind,
      to,
      letter.subject,
      letter.text,
      result.delivered,
      result.detail.slice(0, 500),
    ],
  )
}

let tableReady = false

async function ensureLocalTable(): Promise<void> {
  if (process.env.DATABASE_URL || usesEdgeBook()) return
  if (tableReady) return
  await query(EMAILS_TABLE)
  tableReady = true
}

function smtpConfig(): Smtp | null {
  const pass = process.env.PIPER_SMTP_PASS
  if (!pass) return null
  const host = process.env.PIPER_SMTP_HOST?.trim() || 'smtp.gmail.com'
  const user = process.env.PIPER_SMTP_USER?.trim() || PUBLIC_EMAIL
  const port = Number(process.env.PIPER_SMTP_PORT ?? 587)
  return {
    host,
    port,
    secure: process.env.PIPER_SMTP_SECURE
      ? process.env.PIPER_SMTP_SECURE === 'true'
      : port === 465,
    user,
    pass,
    from: fromAddress(),
    replyTo: process.env.PIPER_MAIL_REPLY_TO?.trim() || PUBLIC_EMAIL,
  }
}

function fromAddress(): string {
  return process.env.PIPER_MAIL_FROM?.trim() || defaultFrom()
}

function defaultFrom(): string {
  return `DJ Piper P <${PUBLIC_EMAIL}>`
}

/** The bare address inside "Name <address>"; the address never changes. */
export function senderAddress(from: string): string {
  const wrapped = from.match(/<([^<>\s]+)>/u)
  return (wrapped?.[1] ?? from).trim() || PUBLIC_EMAIL
}

function asHtml(body: string): string {
  const escaped = body
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
  return `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#1a1816;white-space:pre-wrap">${escaped}</div>`
}
