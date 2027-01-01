import { dollars } from '../crm/card-pay.ts'
import { longDate } from '../crm/dates.ts'
import { purchaseFromMetadata } from './purchase.ts'

/**
 * The webhook-miss safety net for RSVP page purchases, as pure rules.
 * Stripe retries a failed webhook for days, but if the notice for a
 * paid RSVP page never lands at all, the couple has paid and has no
 * site, and nobody is told — there is no other reconciliation. These
 * rules say which of Stripe's recent Checkout sessions are orphans:
 * paid, an RSVP purchase the webhook would have built from, and the
 * session id in neither the purchase ledger nor the webhook's claim
 * table. A claimed session was seen — recorded, or the owner already
 * emailed about it — so it is never an orphan. The server half
 * (reconcile.server.ts) feeds the rules the real sessions and the
 * desk's records, and emails the owner once per orphan.
 */

export type StripeSessionLike = {
  id?: string
  payment_status?: string
  amount_total?: number
  currency?: string
  livemode?: boolean
  created?: number
  metadata?: Record<string, string>
}

export type OrphanPurchase = {
  sessionId: string
  couple: string
  email: string
  eventDate: string
  amountCents: number
  currency: string
  live: boolean
  /** The day the payment landed, Toronto time ("30 June 2026"). */
  paidDay: string
}

const torontoDay = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Toronto',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** "30 June 2026" for a Stripe epoch-seconds timestamp, in Toronto. */
export function sessionDay(createdSeconds: number): string {
  return torontoDay.format(new Date(createdSeconds * 1000))
}

/** A stored date ("2027-06-19") said the same long way. */
export function weddingDay(eventDate: string): string {
  return longDate(eventDate)
}

/** The paid RSVP sessions nobody on the desk knows about. */
export function orphanPurchases(
  sessions: StripeSessionLike[],
  recordedIds: ReadonlySet<string>,
): OrphanPurchase[] {
  const orphans: OrphanPurchase[] = []
  for (const session of sessions) {
    const sessionId = typeof session.id === 'string' ? session.id : ''
    if (!sessionId || recordedIds.has(sessionId)) continue
    if (session.payment_status !== 'paid') continue
    const read = purchaseFromMetadata(session.metadata ?? {})
    if (!read) continue
    orphans.push({
      sessionId,
      couple: `${read.purchase.partnerOne} & ${read.purchase.partnerTwo}`,
      email: read.purchase.email,
      eventDate: read.purchase.eventDate,
      amountCents:
        typeof session.amount_total === 'number'
          ? session.amount_total
          : read.baseCents + read.hstCents,
      currency: (session.currency ?? 'cad').toLowerCase(),
      live: session.livemode === true,
      paidDay: sessionDay(session.created ?? 0),
    })
  }
  return orphans
}

/** The owner's email for one orphan, in the webhook letters' own style. */
export function orphanAlertLetter(orphan: OrphanPurchase): {
  subject: string
  text: string
} {
  return {
    subject: 'RSVP purchase needs a look',
    text: [
      `Stripe shows a paid RSVP page purchase that never reached the desk: ${orphan.couple} (${orphan.email}) paid ${dollars(orphan.amountCents)} on ${orphan.paidDay} for a wedding on ${weddingDay(orphan.eventDate)}. No RSVP site was opened for them and no purchase is recorded — the payment notice from Stripe seems never to have arrived.`,
      '',
      `Check the payment in Stripe (checkout session ${orphan.sessionId}${orphan.live ? '' : ', a test-mode session'}), then make them a site by hand from the desk and send them a sign-in link.`,
      '',
      'This check runs every morning and will not email about this session again.',
    ].join('\n'),
  }
}
