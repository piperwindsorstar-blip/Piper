import { Link, createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../../components/weddings/date-draft.tsx'
import { Header } from '../../components/weddings/header.tsx'
import { SiteFooter } from '../../components/weddings/site-footer.tsx'
import { RsvpPurchaseCard } from '../../components/rsvp/purchase-card.tsx'
import { STANDALONE_RSVP_CENTS, priceLabel } from '../../lib/rsvp/model.ts'
import { getRsvpSale } from '../../lib/rsvp/rsvp.functions.ts'
import { rsvpHead } from '../../lib/rsvp/head.ts'

export const Route = createFileRoute('/rsvp/buy')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => rsvpHead('Get the RSVP page · DJ Piper P', true, '/rsvp/buy'),
  validateSearch: (search: Record<string, unknown>): { session?: string } =>
    typeof search.session === 'string' && /^cs_[A-Za-z0-9_]+$/.test(search.session)
      ? { session: search.session }
      : {},
  loader: () => getRsvpSale(),
  component: RsvpBuy,
})

/* The $79 standalone purchase, on its own page (Martin's ruling, Dec 20,
   2026): the main /rsvp page leads with the outcome and the
   free-with-a-booking perk; the purchase lives here, out of the main
   couple path. The form itself is the same purchase card the /rsvp page
   carried — logic untouched. */
function RsvpBuy() {
  const sale = Route.useLoaderData()
  const { session } = Route.useSearch()
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-[#eceae6] text-[#1d1a16]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-bold tracking-[0.22em] text-[#8a8175] uppercase">
              Wedding RSVP · On its own
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance md:text-6xl">
              {priceLabel(STANDALONE_RSVP_CENTS)}.{' '}
              <em className="font-serif font-normal text-[#ff007f] italic">
                Once.
              </em>
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#57503f]">
              The RSVP page without a DJ booking — for couples whose DJ is
              already booked.
            </p>

            <div id="get-rsvp" className="mt-10 scroll-mt-24">
              <RsvpPurchaseCard session={session} card={sale.card} />
            </div>
            <p className="mt-3 text-sm text-[#8a8175]">
              Prices in CAD. Paying by card adds no fee. Most couples go
              from paying to a live page in about five minutes.
            </p>
            <p className="mt-2 text-sm text-[#8a8175]">
              Your guest list is deleted 90 days after your wedding, and
              backup copies are erased within 30 days after that.
            </p>
            <p className="mt-2 text-sm text-[#8a8175]">
              Free with a Piper P booking — book your DJ with Piper P
              instead and the RSVP page is included.{' '}
              <Link
                to="/book"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                Check your date →
              </Link>
            </p>
            <p className="mt-2 text-sm text-[#8a8175]">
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
