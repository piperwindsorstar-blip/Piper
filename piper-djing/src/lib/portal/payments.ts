import { invoiceLines } from '../crm/invoice-lines.ts'
import type { InvoiceLineInput } from '../crm/invoice-lines.ts'

/**
 * The couple portal's Payments page, as data. Everything money-shaped
 * on the page comes through here, and nothing here works anything
 * out: the lines are the Desk invoice's own lines (invoiceLines, the
 * same function the invoice page renders), the totals are the
 * invoice's stored totals, and the amount the card button pays is
 * the card quote the server worked out from the live invoice. This
 * module only arranges and labels — so the portal and the invoice
 * email can never disagree, because neither does its own maths.
 */

export type PortalPaymentsInvoice = InvoiceLineInput & {
  status: string
  totalCents: number
  depositCents: number
  receivedCents: number
  balanceCents: number
  discountCents: number
  /** The booking's balance-due date when one is set (YYYY-MM-DD). */
  balanceDueOn: string
  /** The wedding day (YYYY-MM-DD): the due date when none is set. */
  eventDate: string
}

export type PortalPaymentsPayment = {
  id: number
  cents: number
  note: string
  paidOn: string
  method: string
}

export type PortalPaymentsFlags = {
  /** Martin is mid-edit on this invoice in the Desk. */
  payLock: boolean
  /** An e-transfer the couple says they sent, not yet recorded. */
  etransferPendingCents: number
  /** A card payment is on its way back from Stripe. */
  processing: boolean
  /** The card quote for what is due now, or null when card is off. */
  cardDueCents: number | null
  cardDueLabel: string
  /** What the card is actually charged: the amount due plus any card HST. No card fee. */
  cardChargeCents: number | null
  cardHstCents: number
  cardFeeCents: number
}

export type PortalPaymentsView = {
  /** [label, cents] exactly as the invoice presents them. */
  lines: { label: string; cents: number }[]
  discountCents: number
  totalCents: number
  depositCents: number
  receivedCents: number
  balanceCents: number
  /** YYYY-MM-DD the balance is due: the set date, else the day itself. */
  dueDate: string
  paidInFull: boolean
  voided: boolean
  history: {
    id: number
    date: string
    cents: number
    kind: 'payment' | 'refund'
    label: string
  }[]
  payLock: boolean
  etransferPendingCents: number
  processing: boolean
  cardDueCents: number | null
  cardDueLabel: string
  cardChargeCents: number | null
  cardHstCents: number
  cardFeeCents: number
}

const METHOD_LABEL: Record<string, string> = {
  card: 'Card',
  'e-transfer': 'E-transfer',
  cash: 'Cash',
}

export function buildPaymentsView(input: {
  invoice: PortalPaymentsInvoice
  payments: PortalPaymentsPayment[]
  flags: PortalPaymentsFlags
}): PortalPaymentsView {
  const { invoice, flags } = input
  const lines = invoiceLines(invoice).map(([label, cents]) => ({
    label,
    cents,
  }))
  const voided = invoice.status === 'void'
  const balanceCents = voided ? 0 : Math.max(0, invoice.balanceCents)
  return {
    lines,
    discountCents: Math.max(0, invoice.discountCents),
    totalCents: invoice.totalCents,
    depositCents: invoice.depositCents,
    receivedCents: invoice.receivedCents,
    balanceCents,
    dueDate: invoice.balanceDueOn.trim() || invoice.eventDate,
    paidInFull: !voided && invoice.totalCents > 0 && balanceCents <= 0,
    voided,
    history: input.payments.map((payment) => ({
      id: payment.id,
      date: payment.paidOn,
      cents: payment.cents,
      kind: payment.cents < 0 ? ('refund' as const) : ('payment' as const),
      label:
        payment.cents < 0
          ? 'Refund'
          : (METHOD_LABEL[payment.method] ?? 'Payment'),
    })),
    payLock: flags.payLock,
    etransferPendingCents: Math.max(0, flags.etransferPendingCents),
    processing: flags.processing,
    cardDueCents: flags.cardDueCents,
    cardDueLabel: flags.cardDueLabel,
    cardChargeCents: flags.cardChargeCents,
    cardHstCents: Math.max(0, flags.cardHstCents),
    cardFeeCents: Math.max(0, flags.cardFeeCents),
  }
}
