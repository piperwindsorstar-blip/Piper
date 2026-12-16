import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { longDate } from '../../lib/crm/dates.ts'
import { PUBLIC_EMAIL } from '../../lib/crm/defaults.ts'
import { cad } from '../../lib/crm/money.ts'
import type { PortalPaymentsView } from '../../lib/portal/payments.ts'
import {
  claimPortalEtransfer,
  requestPortalSignInLink,
  startPortalCardPayment,
  verifyPortalPaymentsPasscode,
} from '../../lib/portal/portal.functions.ts'
import {
  PORTAL_SIGN_IN_LINK_NOTE,
  PORTAL_SIGN_IN_LINK_OFFER,
  PORTAL_SIGN_IN_LINK_SENT_LABEL,
} from '../../lib/portal/signin-copy.ts'

/**
 * The portal's Payments page — the only place money appears in the
 * portal. Quiet by design: the invoice's own lines, what has been
 * paid, what is left and when it is due, and the two ways to pay.
 * No banners anywhere else, nothing on the plan sheet, and the
 * reminder emails never mention any of this.
 */
export function PaymentsScreen({
  data,
}: {
  data:
    { verified: false } | { verified: true; view: PortalPaymentsView | null }
}) {
  if (!data.verified) return <PaymentsStepUp />
  if (!data.view) {
    return (
      <main className="px-6 py-10 min-[1024px]:px-14">
        <div className="max-w-[760px]">
          <p className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
            Payments
          </p>
          <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-5xl">
            Nothing to show yet.
          </h1>
          <p className="mt-4 text-lg text-[var(--text-muted)]">
            Your invoice is not ready. It will appear here once Piper sends it.
          </p>
        </div>
      </main>
    )
  }
  return <PaymentsPage view={data.view} />
}

/**
 * The step-up: the plan session is not enough for the money page.
 * Plan links get forwarded and plans stay open on family tablets,
 * so this page asks for the passcode once more (or a fresh emailed
 * link, which lands back here verified). Nothing money-shaped is
 * rendered — or even loaded — until it is answered.
 */
function PaymentsStepUp() {
  const verify = useServerFn(verifyPortalPaymentsPasscode)
  const requestLink = useServerFn(requestPortalSignInLink)
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [linkError, setLinkError] = useState('')
  const [linkState, setLinkState] = useState<'idle' | 'sending' | 'sent'>(
    'idle',
  )
  return (
    <main className="px-6 py-10 min-[1024px]:px-14">
      <div className="max-w-[760px]">
        <p className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
          Payments
        </p>
        <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-5xl">
          This page asks once more.
        </h1>
        <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
          Plan links get shared — with parents, planners, whoever is helping.
          Your money stays between you and Piper, so enter your passcode once
          more to see it.
        </p>
        <form
          className="mt-8 max-w-md"
          onSubmit={(event) => {
            event.preventDefault()
            setBusy(true)
            setError('')
            void verify({ data: { passcode: code } }).then(async (result) => {
              if (!result.ok) {
                setError(result.error)
                setBusy(false)
                return
              }
              await router.invalidate()
            })
          }}
        >
          <label className="grid gap-2 text-sm text-[var(--text-muted)]">
            The passcode from your email from Piper
            <input
              className="portal-input"
              value={code}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <button
            type="submit"
            className="mt-4 min-h-[54px] w-full rounded-full bg-[var(--pink)] text-base font-bold text-[#0d0d0d]"
            disabled={busy || code.trim() === ''}
          >
            Show payments
          </button>
          {error ? (
            <p className="mt-3 text-sm text-[var(--pink-soft)]">{error}</p>
          ) : null}
        </form>
        <div className="mt-10 max-w-md border-t border-[var(--line)] pt-6">
          <p className="text-sm font-bold">No passcode handy?</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {PORTAL_SIGN_IN_LINK_OFFER}
          </p>
          <form
            className="mt-3"
            onSubmit={(event) => {
              event.preventDefault()
              setLinkState('sending')
              setLinkError('')
              void requestLink({ data: { email } }).then((result) => {
                if (!result.ok) {
                  setLinkError(result.error)
                  setLinkState('idle')
                  return
                }
                setLinkState('sent')
              })
            }}
          >
            <label className="grid gap-2 text-sm text-[var(--text-muted)]">
              The email on your booking
              <input
                className="portal-input"
                type="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="mt-3 min-h-[48px] w-full rounded-full border border-[var(--line)] text-sm font-bold disabled:opacity-60"
              disabled={linkState !== 'idle' || email.trim() === ''}
            >
              {linkState === 'sent'
                ? PORTAL_SIGN_IN_LINK_SENT_LABEL
                : linkState === 'sending'
                  ? 'Sending…'
                  : 'Email me a sign-in link'}
            </button>
            {linkError ? (
              <p className="mt-3 text-sm text-[var(--pink-soft)]">
                {linkError}
              </p>
            ) : null}
            {linkState === 'sent' ? (
              <p
                className="mt-3 text-sm text-[var(--text-muted)]"
                role="status"
              >
                {PORTAL_SIGN_IN_LINK_NOTE}
              </p>
            ) : null}
          </form>
        </div>
      </div>
    </main>
  )
}

function PaymentsPage({ view }: { view: PortalPaymentsView }) {
  const startCard = useServerFn(startPortalCardPayment)
  const claim = useServerFn(claimPortalEtransfer)
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const pending = view.etransferPendingCents > 0
  const showCard =
    !view.paidInFull &&
    !view.voided &&
    view.cardDueCents !== null &&
    !view.payLock &&
    !pending
  return (
    <main className="px-6 py-10 min-[1024px]:px-14">
      <div className="max-w-[760px]">
        <p className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
          Payments
        </p>
        <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-5xl">
          Your invoice, in one place.
        </h1>

        <section className="mt-10" aria-labelledby="payments-lines">
          <h2 id="payments-lines" className="text-lg font-bold">
            What this covers
          </h2>
          <dl className="mt-4 grid gap-2 text-sm">
            {view.lines.map((line) => (
              <Row
                key={line.label}
                label={line.label}
                value={cad(line.cents)}
              />
            ))}
            {view.discountCents > 0 ? (
              <Row label="Discount" value={cad(view.discountCents)} />
            ) : null}
            <div className="flex justify-between gap-4 border-t border-[var(--line)] py-2 font-bold">
              <dt>Total</dt>
              <dd className="tabular-nums">{cad(view.totalCents)}</dd>
            </div>
          </dl>
        </section>

        {view.voided ? (
          <p className="mt-8 text-sm">
            This invoice is void. The balance is zero.
          </p>
        ) : view.paidInFull ? (
          <p
            role="status"
            className="mt-8 rounded-[18px] border border-[var(--line)] px-5 py-4 text-sm leading-relaxed"
          >
            Paid in full, thank you.
          </p>
        ) : (
          <>
            <dl className="mt-8 grid gap-2 text-sm">
              <Row label="Paid so far" value={cad(view.receivedCents)} />
              <Row label="Remaining" value={cad(view.balanceCents)} />
              <Row label="Due" value={longDate(view.dueDate) ?? view.dueDate} />
            </dl>

            {view.processing ? (
              <p
                role="status"
                className="mt-6 rounded-[18px] border border-[var(--line)] px-5 py-4 text-sm leading-relaxed"
              >
                A card payment is on its way — it will show here shortly.
              </p>
            ) : null}

            {view.payLock ? (
              <p
                role="status"
                className="mt-6 rounded-[18px] border border-[var(--line)] px-5 py-4 text-sm leading-relaxed"
              >
                Your balance is being updated — check back shortly.
              </p>
            ) : null}

            {pending ? (
              <p
                role="status"
                className="mt-6 rounded-[18px] border border-[var(--line)] px-5 py-4 text-sm leading-relaxed"
              >
                {`You've told us an e-transfer of ${cad(view.etransferPendingCents)} is on its way. It will show here once Piper confirms it.`}
              </p>
            ) : null}

            <section className="mt-10" aria-labelledby="payments-how">
              <h2 id="payments-how" className="text-lg font-bold">
                How to pay
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
                {`You can pay by e-transfer to ${PUBLIC_EMAIL}, or by cash. E-transfer and cash add nothing.`}
              </p>
              {!pending ? (
                <button
                  type="button"
                  className="mt-4 min-h-[48px] rounded-full border border-[var(--line)] px-6 text-sm font-bold disabled:opacity-60"
                  disabled={claiming}
                  onClick={() => {
                    setClaiming(true)
                    setError('')
                    void claim().then(async (result) => {
                      if (!result.ok) {
                        setError(result.error)
                        setClaiming(false)
                        return
                      }
                      await router.invalidate()
                    })
                  }}
                >
                  {claiming ? 'One moment…' : "I've sent an e-transfer"}
                </button>
              ) : null}
              {showCard ? (
                <div className="mt-6 rounded-[18px] border border-[var(--line)] px-5 py-5">
                  <h3 className="text-base font-bold">Pay by card</h3>
                  <dl className="mt-3 grid gap-1 text-sm">
                    <Row
                      label={view.cardDueLabel}
                      value={cad(view.cardDueCents ?? 0)}
                    />
                    {view.cardHstCents > 0 ? (
                      <Row label="Card HST" value={cad(view.cardHstCents)} />
                    ) : null}
                    {view.cardFeeCents > 0 ? (
                      <Row label="Card fee" value={cad(view.cardFeeCents)} />
                    ) : null}
                    {(view.cardChargeCents ?? 0) !==
                    (view.cardDueCents ?? 0) ? (
                      <div className="flex justify-between gap-4 border-t border-[var(--line)] py-2 font-bold">
                        <dt>Card total</dt>
                        <dd className="tabular-nums">
                          {cad(view.cardChargeCents ?? 0)}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  <button
                    type="button"
                    className="mt-4 min-h-[54px] w-full rounded-full bg-[var(--pink)] text-base font-bold text-[#0d0d0d] disabled:opacity-60"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true)
                      setError('')
                      void startCard().then((result) => {
                        if (!result.ok) {
                          setError(result.error)
                          setBusy(false)
                          return
                        }
                        window.location.assign(result.url)
                      })
                    }}
                  >
                    {busy
                      ? 'Opening secure checkout…'
                      : `Pay ${cad(view.cardChargeCents ?? 0)} by card`}
                  </button>
                  <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
                    You pay on Stripe&rsquo;s secure page, in Canadian dollars.
                    Your card details never touch this site.
                  </p>
                </div>
              ) : null}
              {error ? (
                <p
                  className="mt-3 text-sm text-[var(--pink-soft)]"
                  role="alert"
                >
                  {error}
                </p>
              ) : null}
            </section>
          </>
        )}

        {view.history.length > 0 ? (
          <section className="mt-10" aria-labelledby="payments-history">
            <h2 id="payments-history" className="text-lg font-bold">
              Payments so far
            </h2>
            <dl className="mt-4 grid gap-2 text-sm">
              {view.history.map((row) => (
                <Row
                  key={row.id}
                  label={[row.label, row.date ? longDate(row.date) : '']
                    .filter(Boolean)
                    .join(' · ')}
                  value={cad(row.cents)}
                />
              ))}
            </dl>
          </section>
        ) : null}
      </div>
    </main>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-t border-[var(--line)] py-2">
      <dt className="text-[var(--text-muted)]">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}
