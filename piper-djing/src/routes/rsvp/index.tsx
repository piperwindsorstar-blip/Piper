import { Link, createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../../components/weddings/date-draft.tsx'
import { Header } from '../../components/weddings/header.tsx'
import { SiteFooter } from '../../components/weddings/site-footer.tsx'
import { RsvpPurchaseCard } from '../../components/rsvp/purchase-card.tsx'
import { getRsvpSale } from '../../lib/rsvp/rsvp.functions.ts'
import { rsvpHead } from '../../lib/rsvp/head.ts'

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

/* Outcome-first rebuild (Martin's ruling, Dec 20, 2026, mockup set v3
   approved): the outcome headline leads, the free-with-a-Piper-P-booking
   perk comes first, the full feature list sits below the first screen,
   and the $79 standalone purchase lives on its own page (/rsvp/buy), out
   of the main couple path. This page still renders the purchase card for
   the Stripe return — the checkout success URL points at
   /rsvp?session=… — so a completed purchase resolves exactly as before. */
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
            {session ? (
              <div className="mb-14">
                <RsvpPurchaseCard session={session} card={sale.card} />
              </div>
            ) : null}
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              Wedding RSVP · DJ Piper P
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance uppercase md:text-6xl">
              Your guests reply. You&apos;re done.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              One link for every guest. Replies, meals and song requests
              land in one tidy list. No reply cards to chase, no
              spreadsheet to fix.
            </p>

            <section
              aria-label="Free with a Piper P booking"
              className="mt-10 rounded-[4px] border border-[#e3ddd4] bg-white p-6 md:p-8"
            >
              <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
                Free with a Piper P booking
              </p>
              <p className="mt-3 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
                Book DJ Piper P for your wedding and your RSVP page is{' '}
                <strong>included</strong>. No charge, and no code to enter.
              </p>
              <p className="mt-6">
                <Link
                  to="/book"
                  className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
                >
                  Check your date
                </Link>
              </p>
            </section>
            <p className="mt-6 text-[15px] text-[#2e2926]">
              Booked with a different DJ? You can still get the RSVP page{' '}
              <Link
                to="/rsvp/buy"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                on its own →
              </Link>
            </p>

            <section aria-labelledby="features" className="mt-14">
              <h2
                id="features"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Everything it handles
              </h2>
              <ul className="mt-4">
                {[
                  [
                    'Your guest list, one link each',
                    'Every party gets a private reply link. No accounts, nothing to install.',
                  ],
                  [
                    'Meals, plus-ones, allergies',
                    'Choices and flags come back on every reply, per guest.',
                  ],
                  [
                    'Song requests',
                    'Guests can ask for a song as they reply.',
                  ],
                  [
                    'Stragglers get nudged',
                    'Automatic reminders. Not an awkward text from you.',
                  ],
                  [
                    'The seating chart creator',
                    "Lay tables over your venue's floor plan and drag guests into their seats.",
                  ],
                  [
                    'One clean export',
                    'Headcount, meals and seating, ready for your caterer, venue and DJ.',
                  ],
                ].map(([head, line], index) => (
                  <li
                    key={head}
                    className="flex gap-4 border-b border-[#e3ddd4] py-4"
                  >
                    <span
                      aria-hidden
                      className="font-display text-lg font-extrabold text-[#ff007f]"
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span>
                      <strong className="font-display text-lg font-extrabold tracking-tight">
                        {head}
                      </strong>
                      <span className="mt-0.5 block text-[15px] leading-relaxed text-[#2e2926]">
                        {line}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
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
                  See it in action — the tutorial →
                </Link>
              </p>
            </section>

            <p className="mt-14 text-sm text-[#6f6a64]">
              Questions come straight to Martin, the DJ who runs this — not
              a help desk.
            </p>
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
