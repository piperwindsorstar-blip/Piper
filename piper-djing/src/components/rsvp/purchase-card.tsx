import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useEffect, useState } from 'react'
import { PUBLIC_EMAIL } from '../../lib/crm/defaults.ts'
import { cad } from '../../lib/crm/money.ts'
import { rsvpHstLabel } from '../../lib/rsvp/purchase.ts'
import type { RsvpQuote } from '../../lib/rsvp/purchase.ts'
import {
  openRsvpPurchase,
  quoteRsvpCard,
  startRsvpCard,
} from '../../lib/rsvp/rsvp.functions.ts'
import { Field, rsvpButton, rsvpField, rsvpGhost } from './shell.tsx'

/**
 * The RSVP purchase card: the buy form, the contact fallback when card
 * sales are off, and the welcome state a buyer lands in back from Stripe.
 * It lives on /rsvp/buy; /rsvp keeps rendering it for the Stripe return
 * (the checkout success URL points at /rsvp?session=…), so a completed
 * purchase resolves exactly as it always has.
 */
export function RsvpPurchaseCard({
  session,
  card,
}: {
  session?: string
  card: boolean
}) {
  return (
    <div
      className="portal light rounded-[4px] border border-[#e3ddd4] p-6 md:p-8"
      style={{ minHeight: 'auto' }}
    >
      {session ? (
        <Welcome session={session} />
      ) : card ? (
        <BuyForm />
      ) : (
        <ContactUs />
      )}
    </div>
  )
}

/** Back from Stripe: wait for the site, then straight into the dashboard. */
function Welcome({ session }: { session: string }) {
  const open = useServerFn(openRsvpPurchase)
  const router = useRouter()
  const [state, setState] = useState<'waiting' | 'email'>('waiting')
  useEffect(() => {
    let tries = 0
    let stopped = false
    const check = async () => {
      if (stopped) return
      tries += 1
      const result = await open({ data: { session } }).catch(() => ({
        state: 'waiting' as const,
      }))
      if (stopped) return
      if (result.state === 'ready') {
        await router.navigate({ to: '/rsvp/manage' })
        return
      }
      if (result.state === 'email' || tries >= 15) {
        setState('email')
        return
      }
      window.setTimeout(() => void check(), 2000)
    }
    void check()
    return () => {
      stopped = true
    }
  }, [open, router, session])
  return (
    <div className="grid w-full max-w-xl gap-4" role="status">
      <h2 className="portal-display text-3xl">Thank you!</h2>
      {state === 'waiting' ? (
        <p className="text-[var(--text-muted)]">
          Your payment went through. Setting up your RSVP page…
        </p>
      ) : (
        <>
          <p className="text-[var(--text-muted)]">
            Your payment went through. We emailed you a sign-in link to your
            RSVP dashboard. It works once. If it&apos;s not in your inbox,
            check spam or Promotions — it comes from RSVP by DJ Piper P.
          </p>
          <Link to="/rsvp/sign-in" className={rsvpGhost}>
            Send a new sign-in link
          </Link>
        </>
      )}
    </div>
  )
}

function ContactUs() {
  return (
    <div className="grid w-full max-w-xl gap-4">
      <h2 className="portal-display text-3xl">Get your RSVP page</h2>
      <p className="text-[var(--text-muted)]">
        Contact us and we will set up your RSVP page for you.
      </p>
      <a
        id="rsvp-contact"
        className={rsvpButton}
        href={`mailto:${PUBLIC_EMAIL}?subject=${encodeURIComponent('RSVP page')}`}
      >
        Contact us
      </a>
      <Link
        to="/rsvp/sign-in"
        className="min-h-11 text-sm text-[var(--pink-soft)]"
      >
        Already have one? Sign in
      </Link>
    </div>
  )
}

function BuyForm() {
  const quote = useServerFn(quoteRsvpCard)
  const pay = useServerFn(startRsvpCard)
  const [form, setForm] = useState({
    partnerOne: '',
    partnerTwo: '',
    email: '',
    eventDate: '',
    bookingRef: '',
  })
  const [price, setPrice] = useState<RsvpQuote | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [off, setOff] = useState(false)
  const [sent, setSent] = useState(false)
  if (off) return <ContactUs />
  if (sent) {
    return (
      <div className="grid w-full max-w-xl gap-4" aria-live="polite">
        <h2 className="portal-display text-3xl">Check your email</h2>
        <p className="text-[var(--text-muted)]">{`Your RSVP page comes free with your Piper booking. We sent the sign-in link to ${form.email ?? ''}. If it's not in your inbox, check spam or Promotions — it comes from RSVP by DJ Piper P.`}</p>
      </div>
    )
  }
  const free = price !== null && price.chargeCents === 0
  const update = (key: keyof typeof form) => (event: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [key]: event.target.value }))
    // Any change asks for a fresh price.
    setPrice(null)
  }
  return (
    <form
      className="grid w-full max-w-xl gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setBusy(true)
        setError('')
        if (!price) {
          void quote({ data: form }).then((result) => {
            setBusy(false)
            if (!result.ok) {
              if ('off' in result && result.off) setOff(true)
              setError(result.error)
              return
            }
            setPrice(result.quote)
          })
          return
        }
        void pay({ data: form }).then((result) => {
          if (!result.ok) {
            setBusy(false)
            setError(result.error)
            return
          }
          if ('free' in result) {
            setBusy(false)
            setSent(true)
            return
          }
          window.location.assign(result.url)
        })
      }}
    >
      <h2 className="portal-display text-3xl">Get your RSVP page</h2>
      <p className="text-sm text-[var(--text-muted)]">
        Pay by card and your page is ready right away. We email you a sign-in
        link to your dashboard.
      </p>
      <Field id="one" label="First partner">
        <input id="one" required className={rsvpField} value={form.partnerOne} onChange={update('partnerOne')} />
      </Field>
      <Field id="two" label="Second partner">
        <input id="two" required className={rsvpField} value={form.partnerTwo} onChange={update('partnerTwo')} />
      </Field>
      <Field id="email" label="Your email">
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          className={rsvpField}
          value={form.email}
          onChange={update('email')}
        />
      </Field>
      <Field id="date" label="Wedding date">
        <input id="date" type="date" required className={rsvpField} value={form.eventDate} onChange={update('eventDate')} />
      </Field>
      <Field id="ref" label="Booked with DJ Piper P? Booking email or invoice code (optional)">
        <input
          id="ref"
          className={rsvpField}
          placeholder="you@example.com or the code from your invoice link"
          value={form.bookingRef}
          onChange={update('bookingRef')}
        />
      </Field>
      {price && free ? (
        <p className="rounded-2xl border border-[var(--pink)] p-4 text-sm" aria-live="polite">
          Free with your Piper booking. No payment needed.
        </p>
      ) : price ? (
        <dl className="grid gap-1 rounded-2xl border border-[var(--border)] p-4 text-sm" aria-live="polite">
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--text-muted)]">{price.label}</dt>
            <dd className="tabular-nums">{cad(price.baseCents)}</dd>
          </div>
          {price.hstCents > 0 ? (
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-muted)]">{rsvpHstLabel(price.baseCents)}</dt>
              <dd className="tabular-nums">{cad(price.hstCents)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 border-t border-[var(--border)] pt-2 font-semibold">
            <dt>Total (CAD)</dt>
            <dd className="tabular-nums">{cad(price.chargeCents)}</dd>
          </div>
        </dl>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-[var(--pink-soft)]">
          {error}
        </p>
      ) : null}
      <button className={rsvpButton} type="submit" disabled={busy}>
        {busy
          ? price
            ? free
              ? 'Making your page…'
              : 'Opening secure checkout…'
            : 'Working out your price…'
          : price
            ? free
              ? 'Get my free page'
              : `Pay ${cad(price.chargeCents)} by card`
            : 'See my price'}
      </button>
      {price && !free ? (
        <p className="text-xs text-[var(--text-faint)]">
          You pay on Stripe's secure page, in Canadian dollars.
        </p>
      ) : null}
      <Link to="/rsvp/sign-in" className="min-h-11 text-sm text-[var(--pink-soft)]">
        Already have one? Sign in
      </Link>
      <Link to="/book" className="text-sm text-[var(--text-muted)]">
        New couple? Check a date →
      </Link>
    </form>
  )
}
