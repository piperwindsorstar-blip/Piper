import { torontoToday } from '../piper/rules.ts'
import { CARD_FEE_PERCENT, cardPayment, cardQuote, checkoutForm } from './card-pay.ts'
import type { CardQuote, CardRules } from './card-pay.ts'
import { processStripeWebhook } from './stripe-webhook.ts'
import {
  matchesPaidBooking,
  parsePurchase,
  rsvpCheckoutForm,
  rsvpQuote,
} from '../rsvp/purchase.ts'
import type { RsvpQuote } from '../rsvp/purchase.ts'
import { fulfilRsvpPurchase, priceBookings } from '../rsvp/purchase.server.ts'
import { emailOwner, emailPayment } from './mail.server.ts'
import { publicUrl } from './safe-origin.ts'
import {
  addPayment,
  bookingForStripePayment,
  cardContextBySlug,
  claimStripeSession,
  coupleBySlug,
  finishStripeSession,
  invoiceMoneyFlags,
  noteOpenCheckoutSession,
  readSiteSetting,
  releaseStripeSession,
  writeSiteSetting,
} from './store.server.ts'

/**
 * Card payments through Stripe Checkout. The secret key and webhook secret
 * live only in the Worker (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET); the
 * browser only ever gets Stripe's hosted checkout link.
 */

const SETTING = 'card_payments'

function secrets(): { key: string; webhook: string } | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? ''
  const webhook = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? ''
  if (!key || !webhook) return null
  return { key, webhook }
}

export type CardStatus = {
  configured: boolean
  enabled: boolean
  live: boolean
}

/** Off by default; only ever on once both secrets are set. */
export async function cardStatus(): Promise<CardStatus> {
  const keys = secrets()
  let wanted = false
  try {
    wanted = (await readSiteSetting(SETTING)) === 'on'
  } catch {
    wanted = false
  }
  return {
    configured: keys !== null,
    enabled: keys !== null && wanted,
    live: keys?.key.startsWith('sk_live_') ?? false,
  }
}

export async function setCardPayments(on: boolean): Promise<CardStatus> {
  await writeSiteSetting(SETTING, on ? 'on' : 'off')
  return cardStatus()
}

const HST_SETTING = 'invoice_hst'

/** HST on invoice card payments: off unless switched on in Desk → Settings. */
export async function invoiceHstOn(): Promise<boolean> {
  try {
    return (await readSiteSetting(HST_SETTING)) === 'on'
  } catch {
    return false
  }
}

export async function setInvoiceHst(on: boolean): Promise<boolean> {
  await writeSiteSetting(HST_SETTING, on ? 'on' : 'off')
  return invoiceHstOn()
}

/** The rules every invoice card payment is priced with right now. */
export async function invoiceCardRules(): Promise<CardRules> {
  return { hst: await invoiceHstOn(), feePercent: CARD_FEE_PERCENT }
}

/** The card amounts the invoice page shows, or null to hide the button. */
export async function cardQuoteForInvoice(
  slug: string,
): Promise<CardQuote | null> {
  try {
    const status = await cardStatus()
    if (!status.enabled) return null
    const context = await cardContextBySlug(slug)
    if (!context) return null
    return cardQuote(context.invoice, context, await invoiceCardRules())
  } catch {
    return null
  }
}

/**
 * Creates a Stripe Checkout session for exactly what is due now, worked out
 * here on the server from the invoice, never from anything the browser sent.
 */
export async function startCheckout(
  slug: string,
  amountCents?: number,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const status = await cardStatus()
  const keys = secrets()
  if (!status.enabled || !keys) {
    return { ok: false, error: 'Card payment is not available right now.' }
  }
  const context = await cardContextBySlug(slug)
  if (!context) return { ok: false, error: 'That invoice was not found.' }
  const due = cardQuote(context.invoice, context, await invoiceCardRules())
  if (!due) return { ok: false, error: 'Nothing is due on this invoice.' }
  const chosen = cardPayment(due, amountCents)
  if (!chosen.ok) return chosen
  const quote = chosen.quote
  const form = checkoutForm({
    quote,
    bookingId: context.bookingId,
    invoiceSlug: context.invoiceSlug,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(context.email.trim())
      ? context.email.trim()
      : '',
    successUrl: `${publicUrl(`/p/${context.invoiceSlug}`)}?paid=1`,
    cancelUrl: publicUrl(`/p/${context.invoiceSlug}`),
    couple: context.couple,
  })
  const created = await createSessionFull(keys.key, form)
  if (!created.ok) return created
  // Registered so a portal checkout opened later can expire this
  // one; the invoice page's own behaviour is unchanged.
  await noteOpenCheckoutSession(context.bookingId, created.id).catch(
    () => null,
  )
  return { ok: true, url: created.url }
}

/**
 * The portal Payments page's checkout: the amount due NOW, worked
 * out here from the live invoice at click time (the deposit while
 * one is outstanding, else the whole remaining balance — the couple
 * never types an amount; partial payments are e-transfer's job).
 * The session carries the shortest life Stripe allows (30 minutes)
 * and replaces any other open session for the same invoice, which
 * is expired at Stripe so the balance can never be taken twice.
 * Return URLs carry only the session id — never a portal token.
 */
export async function startPortalCheckout(
  bookingSlug: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const status = await cardStatus()
  const keys = secrets()
  if (!status.enabled || !keys) {
    return { ok: false, error: 'Card payment is not available right now.' }
  }
  const page = await coupleBySlug(bookingSlug)
  if (!page?.invoiceSlug) {
    return { ok: false, error: 'That invoice was not found.' }
  }
  const context = await cardContextBySlug(page.invoiceSlug)
  if (!context) return { ok: false, error: 'That invoice was not found.' }
  const flags = await invoiceMoneyFlags(context.bookingId)
  if (flags.payLock) {
    return {
      ok: false,
      error: 'Your balance is being updated — check back shortly.',
    }
  }
  if (flags.etransferPendingCents > 0) {
    return {
      ok: false,
      error:
        'An e-transfer is already on its way. It will show here once Piper confirms it.',
    }
  }
  const due = cardQuote(context.invoice, context, await invoiceCardRules())
  if (!due) return { ok: false, error: 'Nothing is due on this invoice.' }
  const form = checkoutForm({
    quote: due,
    bookingId: context.bookingId,
    invoiceSlug: context.invoiceSlug,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(context.email.trim())
      ? context.email.trim()
      : '',
    successUrl: `${publicUrl('/pay/return')}?session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: publicUrl('/portal/payments'),
    couple: context.couple,
  })
  form.set('expires_at', String(Math.floor(Date.now() / 1000) + 30 * 60))
  const created = await createSessionFull(keys.key, form)
  if (!created.ok) return created
  const previous = await noteOpenCheckoutSession(
    context.bookingId,
    created.id,
  ).catch(() => null)
  if (previous) await expireSession(keys.key, previous)
  return { ok: true, url: created.url }
}

/** Expires an open Checkout session at Stripe. Best effort. */
async function expireSession(key: string, sessionId: string): Promise<void> {
  try {
    await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${key}` },
      },
    )
  } catch {
    // The webhook's live-amount check and claim still guard the book.
  }
}

/** POSTs a Checkout Session; the browser only ever gets Stripe's link. */
async function createSession(
  key: string,
  form: URLSearchParams,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const created = await createSessionFull(key, form)
  if (!created.ok) return created
  return { ok: true, url: created.url }
}

/** createSession, also handing back the session's own id. */
async function createSessionFull(
  key: string,
  form: URLSearchParams,
): Promise<
  | { ok: true; url: string; id: string }
  | { ok: false; error: string }
> {
  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    })
    const body = (await response.json().catch(() => null)) as {
      id?: string
      url?: string
      error?: { message?: string }
    } | null
    if (!response.ok || !body?.url) {
      console.warn('[stripe] checkout refused:', body?.error?.message)
      return {
        ok: false,
        error: 'Card payment could not start. Please try again, or pay by e-transfer.',
      }
    }
    return { ok: true, url: body.url, id: body.id ?? '' }
  } catch {
    return {
      ok: false,
      error: 'Card payment could not start. Please try again, or pay by e-transfer.',
    }
  }
}

/**
 * POST /api/stripe/webhook, wired to the real book and mail. The rules live
 * in stripe-webhook.ts so they can be tested without a database.
 */
export async function handleStripeWebhook(request: Request): Promise<Response> {
  const keys = secrets()
  if (!keys) return new Response('Not configured', { status: 503 })
  return processStripeWebhook(request, {
    webhookSecret: keys.webhook,
    today: torontoToday,
    claim: claimStripeSession,
    finish: finishStripeSession,
    release: releaseStripeSession,
    record: async (input) => {
      const result = await addPayment(
        input.bookingId,
        input.cents,
        input.note,
        input.paidOn,
        'card',
        input.hstCents,
        input.feeCents,
      )
      return {
        paymentId: result.paymentId,
        receivedCents: result.view.invoice?.receivedCents ?? 0,
        totalCents: result.view.invoice?.totalCents ?? 0,
      }
    },
    emailOwner: async (letter) => {
      await emailOwner(letter)
    },
    emailReceipt: async (bookingId, paymentId) => {
      await emailPayment(bookingId, paymentId)
    },
    refundTarget: async (paymentIntentId) =>
      bookingForStripePayment(paymentIntentId),
    recordRefund: async (input) => {
      const result = await addPayment(
        input.bookingId,
        -input.cents,
        input.note,
        input.paidOn,
        'card',
      )
      return { paymentId: result.paymentId }
    },
    rsvpPurchase: fulfilRsvpPurchase,
  })
}

// --- RSVP pages bought by card ----------------------------------------------

/**
 * The RSVP page price for what the couple typed, worked out here only:
 * free with a Piper booking whose deposit is in, else $79, with no card fee on top.
 * Null when card payments are off (the page shows "Contact us").
 */
export async function quoteRsvpPurchase(
  input: Record<string, unknown>,
): Promise<
  | { ok: true; quote: RsvpQuote }
  | { ok: false; error: string; off?: boolean }
> {
  const status = await cardStatus()
  if (!status.enabled) {
    return { ok: false, off: true, error: 'Card payment is not available right now.' }
  }
  const parsed = parsePurchase(input)
  if (!parsed.ok) return parsed
  const matched = matchesPaidBooking(parsed.purchase, await priceBookings())
  return { ok: true, quote: rsvpQuote(matched) }
}

export async function startRsvpCheckout(
  input: Record<string, unknown>,
): Promise<
  { ok: true; url: string } | { ok: true; free: true } | { ok: false; error: string }
> {
  const keys = secrets()
  const status = await cardStatus()
  if (!keys || !status.enabled) {
    return { ok: false, error: 'Card payment is not available right now.' }
  }
  const parsed = parsePurchase(input)
  if (!parsed.ok) return parsed
  const matched = matchesPaidBooking(parsed.purchase, await priceBookings())
  if (matched) {
    // Free with a Piper booking: no checkout. The sign-in link goes by email,
    // so typing a booked couple's details never opens a page for anyone else.
    await fulfilRsvpPurchase({
      sessionId: `free-${parsed.purchase.email}`,
      paymentId: '',
      live: true,
      purchase: parsed.purchase,
      priceKind: 'piper',
      baseCents: 0,
      hstCents: 0,
    })
    return { ok: true, free: true }
  }
  const form = rsvpCheckoutForm({
    quote: rsvpQuote(matched),
    purchase: parsed.purchase,
    // Stripe fills in the session id, which signs them straight in.
    successUrl: `${publicUrl('/rsvp')}?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: publicUrl('/rsvp'),
  })
  return createSession(keys.key, form)
}
