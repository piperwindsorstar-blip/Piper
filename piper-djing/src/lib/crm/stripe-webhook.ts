import { dollars, stripeNote, verifyStripeSignature } from './card-pay.ts'
import type { CardKind } from './card-pay.ts'
import { purchaseFromMetadata } from '../rsvp/purchase.ts'
import type { RsvpPurchase } from '../rsvp/purchase.ts'

/** What became of a paid RSVP page purchase. */
export type RsvpOutcome = {
  slug: string
  /**
   * created: a new site. attached: the couple's existing site (same email)
   * was paid. needs-check: a site with that name belongs to another email,
   * so nothing was opened and the owner is asked to look.
   */
  outcome: 'created' | 'attached' | 'needs-check'
}

/**
 * What the webhook needs from the book and the mail. stripe.server.ts wires
 * the real ones; tests pass a fake book.
 */
export type WebhookDeps = {
  webhookSecret: string
  today: () => string
  /** Takes the one slot for a Checkout session; false if already taken. */
  claim: (input: {
    sessionId: string
    bookingId: number
    paymentId: string
    kind: string
    baseCents: number
    hstCents: number
    live: boolean
  }) => Promise<boolean>
  finish: (
    sessionId: string,
    status: 'recorded' | 'needs-attention',
    detail?: string,
  ) => Promise<void>
  release: (sessionId: string) => Promise<void>
  /** Records the payment exactly as the desk does (and books a covered date). */
  record: (input: {
    bookingId: number
    cents: number
    hstCents: number
    /** The card fee paid on top; 0 for sessions made before the fee. */
    feeCents: number
    note: string
    paidOn: string
  }) => Promise<{
    paymentId: number | null
    receivedCents: number
    totalCents: number
  }>
  emailOwner: (letter: { subject: string; text: string }) => Promise<void>
  emailReceipt: (bookingId: number, paymentId: number) => Promise<void>
  /** The booking a Stripe payment intent belongs to (refund sync). */
  refundTarget?: (paymentIntentId: string) => Promise<number | null>
  /** Records a refund as a negative payment, exactly as the desk does. */
  recordRefund?: (input: {
    bookingId: number
    /** The refunded amount, positive cents; recorded negative. */
    cents: number
    note: string
    paidOn: string
  }) => Promise<{ paymentId: number | null }>
  /** Builds (or finds) the couple's RSVP site for a paid purchase. */
  rsvpPurchase?: (input: {
    sessionId: string
    paymentId: string
    live: boolean
    purchase: RsvpPurchase
    priceKind: 'piper' | 'standalone'
    baseCents: number
    hstCents: number
  }) => Promise<RsvpOutcome>
  now?: number
}

type CheckoutSession = {
  id?: string
  payment_status?: string
  amount_total?: number
  currency?: string
  livemode?: boolean
  payment_intent?: string | { id?: string } | null
  metadata?: Record<string, string>
}

type ChargeObject = {
  id?: string
  payment_intent?: string | { id?: string } | null
  currency?: string
  livemode?: boolean
  refunds?: {
    data?: { id?: string; amount?: number; status?: string }[]
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** Errors that will not fix themselves on a retry: tell the owner instead. */
const FINAL = /taken|held|booked|void|not on the book|no invoice/i

/**
 * Checks Stripe's signature, then records a paid Checkout session on the
 * desk once: the booking money as a card payment dated today in Toronto,
 * its HST in its own field. A paid deposit books the date exactly like a
 * deposit recorded by hand (clause 4.5); nothing here ever unbooks one.
 */
export async function processStripeWebhook(
  request: Request,
  deps: WebhookDeps,
): Promise<Response> {
  const payload = await request.text()
  const signed = await verifyStripeSignature(
    payload,
    request.headers.get('stripe-signature') ?? '',
    deps.webhookSecret,
    deps.now,
  )
  if (!signed) return new Response('Bad signature', { status: 400 })

  let event: { type?: string; data?: { object?: CheckoutSession & ChargeObject } }
  try {
    event = JSON.parse(payload) as typeof event
  } catch {
    return new Response('Bad body', { status: 400 })
  }
  if (event.type === 'charge.refunded') {
    return refundCharge(event.data?.object ?? {}, deps)
  }
  if (
    event.type !== 'checkout.session.completed' &&
    event.type !== 'checkout.session.async_payment_succeeded'
  ) {
    return Response.json({ received: true, ignored: event.type ?? '' })
  }
  const session = event.data?.object ?? {}
  if (session.payment_status !== 'paid') {
    return Response.json({ received: true, waiting: session.payment_status ?? '' })
  }
  const meta = session.metadata ?? {}
  if (meta.purpose === 'rsvp') return rsvpSession(session, deps)
  const sessionId = text(session.id)
  const bookingId = Number(meta.bookingId)
  const baseCents = Number(meta.baseCents)
  const hst = Number(meta.hstCents)
  // Sessions started before the card fee carry no feeCents.
  const fee = meta.feeCents === undefined ? 0 : Number(meta.feeCents)
  const kind = (['deposit', 'balance', 'full'].includes(text(meta.kind))
    ? meta.kind
    : 'balance') as CardKind
  if (
    !sessionId ||
    !Number.isInteger(bookingId) ||
    !Number.isInteger(baseCents) ||
    !Number.isInteger(hst) ||
    !Number.isInteger(fee) ||
    fee < 0 ||
    baseCents <= 0
  ) {
    return Response.json({ received: true, ignored: 'not a Piper invoice' })
  }
  const paymentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : text(session.payment_intent?.id) || sessionId
  const live = session.livemode === true

  const claimed = await deps.claim({
    sessionId,
    bookingId,
    paymentId,
    kind,
    baseCents,
    hstCents: hst,
    live,
  })
  if (!claimed) return Response.json({ received: true, duplicate: true })

  const note = stripeNote({ paymentId, live, kind })
  const charged = Number(session.amount_total)
  const currency = text(session.currency).toLowerCase()
  if (
    (Number.isFinite(charged) && charged !== baseCents + hst + fee) ||
    (currency && currency !== 'cad')
  ) {
    await deps.finish(
      sessionId,
      'needs-attention',
      `Charged ${charged} ${currency}, expected ${baseCents + hst + fee} cad.`,
    )
    await deps
      .emailOwner({
        subject: 'Card payment needs a look',
        text: `Stripe session ${sessionId} charged ${charged} ${currency || '?'} (cents) for booking ${bookingId}, but ${baseCents + hst + fee} cad was expected. Nothing was recorded. Check the payment in Stripe and record it by hand.`,
      })
      .catch(() => undefined)
    return Response.json({ received: true, attention: true })
  }

  let recorded: Awaited<ReturnType<WebhookDeps['record']>>
  try {
    recorded = await deps.record({
      bookingId,
      cents: baseCents,
      hstCents: hst,
      feeCents: fee,
      note,
      paidOn: deps.today(),
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown error'
    if (FINAL.test(reason)) {
      // The money is in Stripe: stop Stripe retrying and tell the owner.
      await deps.finish(sessionId, 'needs-attention', reason)
      await deps
        .emailOwner({
          subject: 'Card payment needs a look',
          text: `A card payment came in for booking ${bookingId} (${note}), but it could not be recorded: ${reason} Record it by hand once sorted.`,
        })
        .catch(() => undefined)
      return Response.json({ received: true, attention: true })
    }
    // Anything else (a database hiccup): let Stripe retry.
    await deps.release(sessionId)
    return new Response('Try again', { status: 500 })
  }
  const over = Math.max(0, recorded.receivedCents - recorded.totalCents)
  // An overage is written on the session row as well as emailed, so
  // the Desk surfaces it on the booking — an email alone is easy
  // to miss. The payment itself is recorded in full either way.
  await deps.finish(
    sessionId,
    'recorded',
    over > 0
      ? `Paid ${dollars(over)} over the balance — recorded in full. Refund the extra in Stripe if it is owed back.`
      : '',
  )
  if (over > 0) {
    await deps
      .emailOwner({
        subject: 'Card payment went over the balance',
        text: `A card payment for booking ${bookingId} (${note}) took the total paid ${dollars(over)} over the invoice. Refund the extra in Stripe if it is owed back.`,
      })
      .catch(() => undefined)
  }
  try {
    if (recorded.paymentId != null) {
      await deps.emailReceipt(bookingId, recorded.paymentId)
    }
  } catch {
    // The payment stands even if the receipt cannot go.
  }
  return Response.json({ received: true, recorded: true })
}

/** A paid RSVP page: one site per Checkout session, CAD only. */
async function rsvpSession(
  session: CheckoutSession,
  deps: WebhookDeps,
): Promise<Response> {
  const sessionId = text(session.id)
  const read = purchaseFromMetadata(session.metadata ?? {})
  if (!sessionId || !read || !deps.rsvpPurchase) {
    return Response.json({ received: true, ignored: 'not a Piper RSVP purchase' })
  }
  const paymentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : text(session.payment_intent?.id) || sessionId
  const live = session.livemode === true
  const claimed = await deps.claim({
    sessionId,
    bookingId: 0,
    paymentId,
    kind: 'rsvp',
    baseCents: read.baseCents,
    hstCents: read.hstCents,
    live,
  })
  if (!claimed) return Response.json({ received: true, duplicate: true })

  const charged = Number(session.amount_total)
  const currency = text(session.currency).toLowerCase()
  const expected = read.baseCents + read.hstCents
  if ((Number.isFinite(charged) && charged !== expected) || currency !== 'cad') {
    await deps.finish(
      sessionId,
      'needs-attention',
      `Charged ${charged} ${currency}, expected ${expected} cad.`,
    )
    await deps
      .emailOwner({
        subject: 'RSVP purchase needs a look',
        text: `Stripe session ${sessionId} charged ${charged} ${currency || '?'} (cents) for an RSVP page for ${read.purchase.partnerOne} & ${read.purchase.partnerTwo} (${read.purchase.email}), but ${expected} cad was expected. No site was opened. Check the payment in Stripe.`,
      })
      .catch(() => undefined)
    return Response.json({ received: true, attention: true })
  }
  let result: RsvpOutcome
  try {
    result = await deps.rsvpPurchase({
      sessionId,
      paymentId,
      live,
      purchase: read.purchase,
      priceKind: read.kind,
      baseCents: read.baseCents,
      hstCents: read.hstCents,
    })
  } catch {
    // A database hiccup: let Stripe retry this session.
    await deps.release(sessionId)
    return new Response('Try again', { status: 500 })
  }
  await deps.finish(
    sessionId,
    result.outcome === 'needs-check' ? 'needs-attention' : 'recorded',
    `rsvp ${result.outcome} ${result.slug}`,
  )
  return Response.json({ received: true, rsvp: result })
}

/**
 * A refund made in Stripe (dashboard or API) syncs back as a
 * negative payment on the booking that took the original payment,
 * so the couple's history and the invoice both show it. Each refund
 * carries its own Stripe id, and that id is the claim key: the same
 * charge.refunded event delivered twice (or a second event for a
 * second refund on the same charge) records each refund once.
 * Refunds on payments this book never recorded are ignored — there
 * is nothing here for them to attach to.
 */
async function refundCharge(
  charge: ChargeObject,
  deps: WebhookDeps,
): Promise<Response> {
  if (!deps.refundTarget || !deps.recordRefund) {
    return Response.json({ received: true, ignored: 'refunds not wired' })
  }
  const paymentIntent =
    typeof charge.payment_intent === 'string'
      ? charge.payment_intent
      : text(charge.payment_intent?.id)
  const refunds = (charge.refunds?.data ?? []).filter(
    (refund) =>
      refund.id &&
      Number.isInteger(refund.amount) &&
      (refund.amount ?? 0) > 0 &&
      (refund.status === undefined || refund.status === 'succeeded'),
  )
  if (!paymentIntent || refunds.length === 0) {
    return Response.json({ received: true, ignored: 'no refunds to record' })
  }
  const bookingId = await deps.refundTarget(paymentIntent)
  if (bookingId === null) {
    return Response.json({ received: true, ignored: 'not a Piper payment' })
  }
  const live = charge.livemode === true
  let recordedCount = 0
  for (const refund of refunds) {
    const claimKey = `refund:${refund.id}`
    const claimed = await deps.claim({
      sessionId: claimKey,
      bookingId,
      paymentId: paymentIntent,
      kind: 'refund',
      baseCents: -(refund.amount ?? 0),
      hstCents: 0,
      live,
    })
    if (!claimed) continue
    try {
      await deps.recordRefund({
        bookingId,
        cents: refund.amount ?? 0,
        note: `Stripe ${paymentIntent}${live ? '' : ' (test)'} · refund`,
        paidOn: deps.today(),
      })
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown error'
      if (FINAL.test(reason)) {
        await deps.finish(claimKey, 'needs-attention', reason)
        await deps
          .emailOwner({
            subject: 'Card refund needs a look',
            text: `A Stripe refund of ${dollars(refund.amount ?? 0)} on payment ${paymentIntent} (booking ${bookingId}) could not be recorded: ${reason} Record it by hand once sorted.`,
          })
          .catch(() => undefined)
        continue
      }
      await deps.release(claimKey)
      return new Response('Try again', { status: 500 })
    }
    await deps.finish(claimKey, 'recorded')
    recordedCount += 1
  }
  return Response.json({ received: true, refunds: recordedCount })
}
