import { Link, useRouter, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useEffect, useState } from 'react'
import { DateCalendarDialog } from '../../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../../components/weddings/date-draft.tsx'
import { Header } from '../../components/weddings/header.tsx'
import { SiteFooter } from '../../components/weddings/site-footer.tsx'
import { PUBLIC_EMAIL } from '../../lib/crm/defaults.ts'
import { cad } from '../../lib/crm/money.ts'
import { PIPER_RSVP_CENTS, STANDALONE_RSVP_CENTS, priceLabel } from '../../lib/rsvp/model.ts'
import { rsvpHead } from '../../lib/rsvp/head.ts'
import { rsvpHstLabel } from '../../lib/rsvp/purchase.ts'
import type { RsvpQuote } from '../../lib/rsvp/purchase.ts'
import {
  getRsvpSale,
  openRsvpPurchase,
  quoteRsvpCard,
  startRsvpCard,
} from '../../lib/rsvp/rsvp.functions.ts'
import {
  Field,
  rsvpButton,
  rsvpField,
  rsvpGhost,
} from '../../components/rsvp/shell.tsx'

export const Route = createFileRoute('/rsvp/')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => {
    const head = rsvpHead('Wedding RSVP · DJ Piper P', true)
    return {
      ...head,
    }
  },
  validateSearch: (search: Record<string, unknown>): { session?: string } =>
    typeof search.session === 'string' && /^cs_[A-Za-z0-9_]+$/.test(search.session)
      ? { session: search.session }
      : {},
  loader: () => getRsvpSale(),
  component: RsvpProduct,
})

/* Mockup C, "Stop chasing RSVPs" — Martin's pick, Nov 26, 2026. Light site
   style like /promos; the buy form keeps its own portal light theme inside
   its card, so its logic and field styling are untouched. */
function RsvpProduct() {
  const sale = Route.useLoaderData()
  const { session } = Route.useSearch()
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              Wedding RSVP · DJ Piper P
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance uppercase md:text-6xl">
              Stop chasing RSVPs.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              You know how it goes: reply cards lost, cousins who never
              answer, a spreadsheet that's wrong by Friday. This replaces all
              of it — guests reply on their own link, and you watch the list
              fill itself in.
            </p>
            <p className="mt-7">
              <a
                href="#get-rsvp"
                className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
              >
                Get your RSVP page
              </a>
            </p>
            <p className="mt-5 text-[15px]">
              Already started your list somewhere else and it's gotten messy?{' '}
              <Link
                to="/guest-list-rescue"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                Guest-List Rescue →
              </Link>
            </p>

            <section aria-labelledby="how-it-works" className="mt-14">
              <h2
                id="how-it-works"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                How it works
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    1 · Add your guests
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Drop in your guest list. Each party gets its own private
                    reply link — no accounts, no apps for guests to install.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    2 · Guests reply
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Coming or not, meal choice, plus-ones, even a song
                    request. Stragglers get an automatic reminder, not an
                    awkward text from you.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    3 · You export
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Final headcount, meals and the seating chart — one clean
                    export for your caterer, venue and DJ.
                  </p>
                </section>
              </div>
              <p className="mt-6 text-[15px]">
                <Link
                  to="/rsvp/tutorial"
                  className="font-bold text-[#ff007f] underline underline-offset-4"
                >
                  See it in action — the nine-lesson tutorial →
                </Link>
              </p>
            </section>

            <section
              aria-label="Why couples use it"
              className="mt-12 flex flex-wrap gap-8 bg-[#1a1816] px-7 py-7 text-[#f4f1ec]"
            >
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  128
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  parties RSVPed through one real Brantford-area wedding
                </p>
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  {priceLabel(STANDALONE_RSVP_CENTS)}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  flat, on its own — {priceLabel(PIPER_RSVP_CENTS).toLowerCase()}{' '}
                  with a DJ Piper P booking (deposit paid)
                </p>
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  5 min
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  from paying to your page being live, most couples
                </p>
              </div>
            </section>

            <section aria-labelledby="seating" className="mt-14">
              <div className="grid items-start gap-8 md:grid-cols-2">
                <div>
                  <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
                    Included
                  </p>
                  <h2
                    id="seating"
                    className="mt-2 font-display text-3xl font-extrabold tracking-tight uppercase"
                  >
                    The seating chart creator
                  </h2>
                  <p className="mt-3 leading-relaxed text-[#2e2926]">
                    The part couples love most. Lay your tables over your
                    venue's floor plan, seat guests by dragging them in, and
                    hand your caterer a chart where every seat already knows
                    its meal.
                  </p>
                  <ul className="mt-4 grid gap-2.5">
                    {[
                      'Round, rectangle and head tables',
                      'Trace any floor plan your venue gives you',
                      "Kids' meals and allergies flagged per seat",
                    ].map((item) => (
                      <li key={item} className="flex gap-3">
                        <span aria-hidden className="font-bold text-[#ff007f]">
                          —
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <FloorPlan />
              </div>
            </section>

            <section
              aria-labelledby="rsvp-credit"
              className="mt-14 rounded-[4px] border border-[#e3ddd4] bg-white p-6 md:p-8"
            >
              <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
                Haven&rsquo;t booked your DJ yet?
              </p>
              <h2
                id="rsvp-credit"
                className="mt-2 font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                The $79 comes off.
              </h2>
              <p className="mt-3 max-w-2xl leading-relaxed text-[#2e2926]">
                Get your RSVP page now, before you&rsquo;ve picked a DJ. If
                you book DJ Piper P for the wedding later, the full $79 comes
                off your package — you&rsquo;ll see it as its own line on
                your invoice.
              </p>
              <p className="mt-3 text-sm text-[#6f6a64]">
                One credit per couple. The page has to be bought before the
                booking, and the booking made within two years of buying it.
                Booked with me first? Your page is already free.
              </p>
            </section>

            <section aria-labelledby="get-rsvp-heading" className="mt-14">
              <h2
                id="get-rsvp-heading"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Get your RSVP page
              </h2>
              <div
                id="get-rsvp"
                className="portal light mt-6 scroll-mt-24 rounded-[4px] border border-[#e3ddd4] p-6 md:p-8"
                style={{ minHeight: 'auto' }}
              >
                {session ? (
                  <Welcome session={session} />
                ) : sale.card ? (
                  <BuyForm />
                ) : (
                  <ContactUs />
                )}
              </div>
              <p className="mt-3 text-sm text-[#6f6a64]">
                Prices in CAD. Paying by card adds a 3% card fee.
              </p>
            </section>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}

/** A drawn floor plan, echoing the seating chart couples build. */
function FloorPlan() {
  const table =
    'absolute flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-2 bg-white'
  return (
    <div
      aria-hidden
      className="relative h-[260px] rounded-[4px] border-2 border-dashed border-[#b9b0a2] bg-[#faf7f2]"
    >
      <span className="absolute left-1/2 top-5 -translate-x-1/2 bg-[#1a1816] px-8 py-2 text-[11px] font-bold tracking-[0.15em] text-white uppercase">
        Head table · 8
      </span>
      <span className={`${table} border-[#1a1816] left-[9%] top-[38%]`}>
        <span className="font-display text-lg leading-none font-extrabold">1</span>
        <span className="mt-0.5 text-[10px] text-[#6f6a63]">8 seats</span>
      </span>
      <span className={`${table} border-[#ff007f] left-[41%] top-[38%]`}>
        <span className="font-display text-lg leading-none font-extrabold">2</span>
        <span className="mt-0.5 text-[10px] text-[#6f6a63]">8 seats</span>
      </span>
      <span className={`${table} border-[#1a1816] right-[9%] top-[38%]`}>
        <span className="font-display text-lg leading-none font-extrabold">3</span>
        <span className="mt-0.5 text-[10px] text-[#6f6a63]">10 seats</span>
      </span>
      <span className="absolute bottom-5 left-1/2 -translate-x-1/2 border-2 border-[#ff007f] px-6 py-2 text-xs font-bold tracking-[0.15em] text-[#ff007f] uppercase">
        Dance floor
      </span>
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
            RSVP dashboard. It works once.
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
        <p className="text-[var(--text-muted)]">{`Your RSVP page comes free with your Piper booking. We sent the sign-in link to ${form.email ?? ''}.`}</p>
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
          <div className="flex justify-between gap-3">
            <dt className="text-[var(--text-muted)]">{rsvpHstLabel(price.baseCents)}</dt>
            <dd className="tabular-nums">{cad(price.hstCents)}</dd>
          </div>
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
