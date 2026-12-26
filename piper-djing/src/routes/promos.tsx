import { Link, createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'
import { PUBLIC_EMAIL } from '../lib/crm/defaults.ts'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/promos')({
  head: () =>
    publicHead({
      path: '/promos',
      title: 'Promos & Offers | Piper P Wedding DJ',
      description:
        'Current offers from DJ Piper P: $250 off The Main Event full-day wedding package when you book by December 31, 2026, a free 30-day date hold, uplighting at $15 a light, and preferred partner pricing in Brantford and nearby.',
    }),
  component: PromosPage,
})

/* Styled to the main page's rendered look: white sections, flat cards with
   thin borders, heavy uppercase headings, sharp-cornered hot-pink buttons. */
const card =
  'flex-1 rounded-[4px] border border-[#e3ddd4] bg-white p-6 basis-60'
const cardTitle =
  'font-display text-xl font-extrabold tracking-tight text-[#1a1816] uppercase'
const cardText = 'mt-2 text-[15px] leading-relaxed text-[#2e2926]'
const pageLink =
  'font-semibold text-[#ff007f] underline underline-offset-2 hover:text-[#1a1816]'

function PromosPage() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-balance uppercase md:text-5xl">
              Promos &amp; Offers
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              Every current offer, all in one place. When you are ready,{' '}
              <Link to="/weddings" hash="check-dates" className={pageLink}>
                check your date
              </Link>{' '}
              or email{' '}
              <a href={`mailto:${PUBLIC_EMAIL}`} className={pageLink}>
                {PUBLIC_EMAIL}
              </a>
              .
            </p>

            {/* The golden ticket */}
            <div className="relative mt-10 flex flex-col overflow-hidden rounded-[4px] border border-[#e3ddd4] bg-gradient-to-br from-[#fdf6dd] to-[#f7e7ae] md:flex-row">
              <div className="flex-1 p-8 md:p-9">
                <p className="text-xs font-extrabold tracking-[0.25em] text-[#b98a2f] uppercase">
                  DJ Piper P — Golden Ticket Offer
                </p>
                <p className="mt-3 font-serif text-6xl leading-none md:text-7xl">
                  $250 <span className="text-[#ff007f]">off</span>
                </p>
                <p className="mt-3 font-serif text-2xl">
                  The Main Event — full-day wedding package
                </p>
                <p className="mt-3 max-w-md leading-relaxed text-[#6f6a64]">
                  Ceremony to last dance, MC included, everything for the day
                  in one package. Regularly $1,650, yours for{' '}
                  <strong className="text-[#1a1816]">$1,400</strong> when you
                  book by December 31, 2026. The discount shows as its own
                  line on your invoice, so you see exactly what you saved.
                </p>
                <p className="mt-6 flex flex-wrap gap-2.5">
                  <Link
                    to="/book"
                    className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
                  >
                    Book or check a date
                  </Link>
                  <Link
                    to="/weddings"
                    hash="packages"
                    className="inline-flex min-h-11 items-center border border-[#1a1816] bg-transparent px-6 text-sm font-bold tracking-wide text-[#1a1816] uppercase transition hover:bg-[#1a1816] hover:text-white"
                  >
                    See the packages
                  </Link>
                </p>
              </div>
              <div className="relative flex flex-col items-center justify-center gap-2 border-t-[3px] border-dashed border-[#b98a2f] bg-[#b98a2f]/10 px-6 py-7 text-center md:w-44 md:border-t-0 md:border-l-[3px]">
                <span className="absolute top-0 left-1/2 hidden h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white md:block" />
                <span className="absolute bottom-0 left-1/2 hidden h-5 w-5 -translate-x-1/2 translate-y-1/2 rounded-full bg-white md:block" />
                <p className="font-serif text-3xl text-[#ff007f]">SAVE $250</p>
                <p className="text-xs font-bold tracking-[0.2em] text-[#6f6a64] uppercase">
                  Book by
                  <br />
                  Dec 31
                  <br />
                  2026
                </p>
                <div
                  aria-hidden
                  className="mt-2 h-10 w-28"
                  style={{
                    background:
                      'repeating-linear-gradient(90deg, #1a1816 0 2px, transparent 2px 5px, #1a1816 5px 8px, transparent 8px 10px, #1a1816 10px 11px, transparent 11px 15px)',
                  }}
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-4">
              <section className={card}>
                <h2 className={cardTitle}>
                  Weekday weddings,{' '}
                  <span className="text-[#ff007f]">$400 off</span>
                </h2>
                <p className={cardText}>
                  Monday to Wednesday, The Main Event is{' '}
                  <strong>$1,250</strong> instead of $1,650 — same full day,
                  nothing cut.{' '}
                  <Link to="/weekday" className={pageLink}>
                    Why weekday works
                  </Link>
                </p>
              </section>
              <section className={card}>
                <h2 className={cardTitle}>Now booking 2027 &amp; 2028</h2>
                <p className={cardText}>
                  Dates are already going. Yours is{' '}
                  <strong>held free for 30 days</strong> while you decide — no
                  deposit needed to hold it, and no pressure while you think
                  it over.
                </p>
              </section>
              <section className={card}>
                <h2 className={cardTitle}>
                  Uplighting,{' '}
                  <span className="text-[#ff007f]">$15 a light</span>
                </h2>
                <p className={cardText}>
                  Add wired uplighting to any package for $15 per light — the
                  quickest way to change the whole feel of the room once the
                  sun goes down.
                </p>
              </section>
              <section className={card}>
                <h2 className={cardTitle}>Preferred partner pricing</h2>
                <p className={cardText}>
                  Planning with one of my preferred partners, like MG Event
                  Planning? <strong>Ask about preferred pricing</strong> when
                  you book — partner couples save on their package.
                </p>
              </section>
            </div>

            <p className="mt-8 text-sm leading-relaxed text-[#6f6a64]">
              One offer per booking — offers can&rsquo;t be combined, and
              promos don&rsquo;t combine with preferred partner discounts
              either.
            </p>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}
