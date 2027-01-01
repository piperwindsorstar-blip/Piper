import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { invoiceShownStatus } from '../../lib/crm/booking-rules.ts'
import { useServerFn } from '@tanstack/react-start'
import { ActionButton } from '../../components/action-button.tsx'
import type { RunResult } from '../../components/action-button.tsx'
import { useState } from 'react'
import {
  HST_RATE_PERCENT,
  cardPayment,
  feeLabel,
  hstLabel,
  parseAmount,
} from '../../lib/crm/card-pay.ts'
import type { CardQuote } from '../../lib/crm/card-pay.ts'
import { SiteFooter, SiteHeader } from '../../components/site-frame.tsx'
import { longDate } from '../../lib/crm/dates.ts'
import {
  getInvoicePage,
  startCardPayment,
} from '../../lib/crm/desk.functions.ts'
import { cad } from '../../lib/crm/money.ts'
import { invoiceLines } from '../../lib/crm/invoice-lines.ts'
import { PUBLIC_EMAIL } from '../../lib/crm/defaults.ts'
import { privateHead } from '../../lib/seo.ts'

export const Route = createFileRoute('/p/$slug')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => privateHead('Invoice · DJ Piper P'),
  validateSearch: (search: Record<string, unknown>): { paid?: 1 } =>
    search.paid === 1 || search.paid === '1' ? { paid: 1 } : {},
  loader: async ({ params }) => {
    const invoice = await getInvoicePage({ data: { slug: params.slug } })
    if (!invoice) throw notFound()
    return invoice
  },
  component: InvoicePage,
})

function InvoicePage() {
  const invoice = Route.useLoaderData()
  const { paid } = Route.useSearch()
  const { slug } = Route.useParams()
  const voided = invoice.status === 'void'
  const shown = invoiceShownStatus(invoice)
  const paidInFull = shown === 'paid'
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl px-5 py-16">
        <img
          src="/photos/logo-inverted.png"
          alt="DJ Piper P"
          className="h-20 w-auto"
        />
        <p className="mt-6 text-sm tracking-wide text-muted uppercase">
          {[invoice.sample ? 'TEST invoice' : 'Invoice', invoice.showNumber, shown].filter(Boolean).join(' · ')}
        </p>
        <h1 className="mt-3 font-display text-4xl tracking-tight">
          {invoice.nonWedding || !invoice.partnerTwo?.trim()
            ? invoice.partnerOne
            : `${invoice.partnerOne ?? ''} and ${invoice.partnerTwo ?? ''}`}
        </h1>
        {invoice.businessName ? (
          <p className="mt-2 text-lg">{invoice.businessName}</p>
        ) : null}
        <p className="mt-4 text-ink-soft">{longDate(invoice.eventDate)}</p>
        {voided ? (
          <p className="mt-6 text-sm">
            This invoice is void. The balance is zero.
          </p>
        ) : null}

        <section className="mt-8" aria-labelledby="line-items">
          <h2 id="line-items" className="font-display text-2xl tracking-tight">
            What this covers
          </h2>
          <dl className="mt-4 grid gap-2 text-sm">
            {invoiceLines({
              packageId: invoice.packageId,
              packageName: invoice.packageName,
              nonWedding: Boolean(invoice.nonWedding),
              eventType: invoice.eventType ?? '',
              lockedTotal: Boolean(invoice.lockedTotal),
              withStag: Boolean(invoice.withStag),
              totalCents: invoice.totalCents,
              discountCents: invoice.discountCents,
              uplights: invoice.uplights,
              venueTwoName: invoice.nonWedding ? '' : (invoice.venueTwoName ?? ''),
              travelFeeCents: invoice.travelFeeCents ?? 0,
              distanceFeeCents: invoice.distanceFeeCents ?? 0,
              lineItems: invoice.lineItems ?? [],
            }).map(([label, cents]) => (
              <Row key={label} label={label} value={cad(cents)} />
            ))}
            {invoice.venueName ? (
              <Row label={`Venue · ${invoice.venueName}`} value="" />
            ) : null}
            {invoice.venueTwoName && !invoice.nonWedding ? (
              <Row label={`Second venue · ${invoice.venueTwoName}`} value="" />
            ) : null}
          </dl>
        </section>

        {invoice.invoiceNote ? (
          <section className="mt-8" aria-labelledby="invoice-notes">
            <h2 id="invoice-notes" className="font-display text-2xl tracking-tight">
              Notes
            </h2>
            <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">{invoice.invoiceNote}</p>
          </section>
        ) : null}

        <dl className="mt-8 grid gap-2 text-sm">
          {invoice.discountCents > 0 ? (
            <Row label="Discount" value={cad(invoice.discountCents)} />
          ) : null}
          <Row label="Total" value={cad(invoice.totalCents)} />
          <Row label="Deposit" value={cad(invoice.depositCents)} />
          {invoice.depositDue ? (
            <Row
              label="Deposit due"
              value={longDate(invoice.depositDue)}
            />
          ) : null}
          {invoice.balanceCents > 0 && invoice.status !== 'void' ? (
            <Row
              label="Balance due"
              value={invoice.balanceDue ? longDate(invoice.balanceDue) : `Before ${longDate(invoice.eventDate)}`}
            />
          ) : null}
          <Row label="Paid so far" value={cad(invoice.receivedCents)} />
          <Row label="Remaining" value={cad(invoice.balanceCents)} />
          {invoice.cardHstCents > 0 ? (
            <Row
              label="Card HST paid (on top, not part of the total)"
              value={cad(invoice.cardHstCents)}
            />
          ) : null}
          {invoice.cardFeeCents > 0 ? (
            <Row
              label="Card fees paid (on top, not part of the total)"
              value={cad(invoice.cardFeeCents)}
            />
          ) : null}
        </dl>

        {paidInFull && !paid ? (
          <p
            role="status"
            className="mt-8 rounded-2xl border border-line px-5 py-4 text-sm leading-relaxed"
          >
            Paid in full. Thank you.
          </p>
        ) : null}

        {paid ? (
          <p
            role="status"
            className="mt-8 rounded-2xl border border-line px-5 py-4 text-sm leading-relaxed"
          >
            Thank you. Your card payment went through. It shows on this invoice
            within a minute or two, and a confirmation email is on its way.
          </p>
        ) : null}

        {paidInFull ? null : (
        <section className="mt-8" aria-labelledby="how-to-pay">
          <h2 id="how-to-pay" className="font-display text-2xl tracking-tight">
            How to pay
          </h2>
          <p className="mt-3 text-sm leading-relaxed">
            {"You can pay by e-transfer to "}
            <a
              href={`mailto:${PUBLIC_EMAIL}`}
              className="text-ink underline underline-offset-4"
            >
              {PUBLIC_EMAIL}
            </a>
            , or by cash. E-transfer and cash add nothing.
            {invoice.card && !paid ? ` ${cardTerms(invoice.card)}` : ''}
          </p>
          {invoice.card && !paid ? (
            <PayByCard slug={slug} quote={invoice.card} />
          ) : null}
        </section>
        )}

        {invoice.depositCents > 0 ? (
        <section
          className="mt-10 rounded-2xl border border-line px-5 py-6"
          aria-labelledby="agree"
        >
          <h2 id="agree" className="font-display text-2xl tracking-tight">
            I agree
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">
            {invoice.nonWedding
              ? 'Sending the deposit is agreement to the terms. A signature is extra proof and does not hold'
              : 'Sending the deposit, or paying a Ceremony only invoice in full, is agreement to the terms. A signature is extra proof and does not hold'}
            {" the date by itself. Read the "}
            <Link to="/terms" className="text-ink underline underline-offset-4">
              full terms
            </Link>
            .
          </p>
          <div className="mt-6 grid gap-6 text-sm text-muted">
            <span className="border-b border-line pb-1">Signature</span>
            <span className="border-b border-line pb-1">Printed name</span>
            <span className="border-b border-line pb-1">Date</span>
          </div>
        </section>
        ) : null}

        {invoice.nonWedding ? null : (
        <p className="mt-8 text-sm">
          <Link
            to="/c/$slug"
            params={{ slug: invoice.bookingSlug }}
            className="inline-flex min-h-11 items-center text-ink"
          >
            Your page
          </Link>
        </p>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}

/** What paying by card adds, in the invoice's own rules. */
function cardTerms(quote: CardQuote): string {
  const adds: string[] = []
  if (quote.rules.feePercent > 0) adds.push(`a ${quote.rules.feePercent}% card fee`)
  if (quote.rules.hst) adds.push(`${HST_RATE_PERCENT}% HST on the amount past the deposit`)
  if (adds.length === 0) return ''
  return `Card adds ${adds.join(' and ')}.`
}

function PayByCard({ slug, quote }: { slug: string; quote: CardQuote }) {
  const start = useServerFn(startCardPayment)
  const [typed, setTyped] = useState((quote.baseCents / 100).toFixed(2))
  const amount = quote.adjustable ? parseAmount(typed) : quote.baseCents
  const chosen = Number.isNaN(amount)
    ? ({ ok: false, error: 'Enter dollars and cents, such as 500.00.' } as const)
    : cardPayment(quote, amount)
  const shown = chosen.ok ? chosen.quote : null
  return (
    <div className="mt-5 rounded-2xl border border-line px-5 py-5">
      <h3 className="font-display text-xl tracking-tight">Pay by card</h3>
      {quote.adjustable ? (
        <label className="mt-3 grid gap-1 text-sm">
          <span>Amount to pay</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true">$</span>
            <input
              inputMode="decimal"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-describedby="amount-range"
              aria-invalid={!chosen.ok}
              className="min-h-11 w-40 rounded-lg border border-line bg-transparent px-3 tabular-nums"
            />
            {amount !== quote.maxCents ? (
              <button
                type="button"
                onClick={() => setTyped((quote.maxCents / 100).toFixed(2))}
                className="min-h-11 rounded-full border border-line px-4 text-sm"
              >
                Pay in full
              </button>
            ) : null}
          </span>
          <span id="amount-range" className="text-xs text-muted">{`From ${cad(quote.minCents) ?? ''} up to the ${cad(quote.maxCents) ?? ''} remaining. Pay the rest later by card, e-transfer or cash.`}</span>
          {!chosen.ok ? (
            <span role="alert" className="text-xs text-red-700">
              {chosen.error}
            </span>
          ) : null}
        </label>
      ) : null}
      {shown ? (
        <dl className="mt-3 grid gap-1 text-sm">
          <Row label={shown.label} value={cad(shown.baseCents)} />
          {shown.hstCents > 0 ? (
            <Row label={hstLabel(shown.baseCents)} value={cad(shown.hstCents)} />
          ) : shown.rules.hst ? (
            <Row label="HST" value="None on the deposit" />
          ) : null}
          {shown.feeCents > 0 ? (
            <Row
              label={feeLabel(shown.baseCents, shown.rules.feePercent)}
              value={cad(shown.feeCents)}
            />
          ) : null}
          {shown.chargeCents !== shown.baseCents ? (
            <div className="flex justify-between gap-4 border-t border-ink py-2 font-semibold">
              <dt>Card total</dt>
              <dd className="tabular-nums">{cad(shown.chargeCents)}</dd>
            </div>
          ) : null}
          {quote.adjustable ? (
            <Row
              label="Remaining after this payment"
              value={cad(quote.maxCents - shown.baseCents)}
            />
          ) : null}
        </dl>
      ) : null}
      <ActionButton
        className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-violet px-6 py-3 font-semibold text-white hover:brightness-110 disabled:opacity-50"
        busy="Opening secure checkout…"
        done="Opening"
        surface="light"
        disabled={!shown}
        onRun={async (): Promise<RunResult> => {
          if (!shown) return { ok: false, message: 'Check the amount.' }
          const result = await start({
            data: { slug, amountCents: shown.baseCents },
          })
          if (!result.ok) return { ok: false, message: result.error }
          window.location.assign(result.url)
          return { ok: true }
        }}
      >
        {shown ? `Pay ${cad(shown.chargeCents)} by card` : 'Pay by card'}
      </ActionButton>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        You pay on Stripe's secure page, in Canadian dollars. Your card details
        never touch this site.
      </p>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-t border-line py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}
