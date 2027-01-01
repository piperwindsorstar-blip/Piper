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
        'Offers from DJ Piper P: a free 30-day date hold, uplighting at $15 a light, and $400 off Monday-to-Wednesday weddings.',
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

            <div className="mt-10 flex flex-wrap gap-4">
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
