import { Link, createFileRoute } from '@tanstack/react-router'
import { SiteFooter, SiteHeader } from '../../components/site-frame.tsx'
import { privateHead } from '../../lib/seo.ts'

/**
 * Where Stripe sends a couple back after a portal card payment.
 * It works signed out on purpose: the return can land in a
 * different browser than the one that started the plan session
 * (an emailed link opened in an app, checkout finished in Chrome),
 * and the one thing it must never do is strand a couple who just
 * paid behind a sign-in gate. It shows no amounts and no plan —
 * the payment itself is recorded by Stripe's webhook, never by
 * this page loading — and it carries only the session id Stripe
 * put in the return URL.
 */
export const Route = createFileRoute('/pay/return')({
  head: () => privateHead('Payment received · DJ Piper P'),
  validateSearch: (search: Record<string, unknown>): { session_id?: string } =>
    typeof search.session_id === 'string' && search.session_id
      ? { session_id: search.session_id.slice(0, 120) }
      : {},
  component: PayReturnPage,
})

function PayReturnPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl px-5 py-16">
        <img
          src="/photos/logo-inverted.png"
          alt="DJ Piper P"
          className="h-20 w-auto"
        />
        <h1 className="mt-8 font-display text-4xl tracking-tight">
          Payment received, thank you.
        </h1>
        <p className="mt-4 leading-relaxed text-ink-soft">
          It will show on your Payments page shortly, and a confirmation email
          is on its way.
        </p>
        <p className="mt-8">
          <Link
            to="/portal/payments"
            className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4"
          >
            Back to your payments
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
