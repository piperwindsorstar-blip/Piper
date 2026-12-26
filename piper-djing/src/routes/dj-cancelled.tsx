import { Link, createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/dj-cancelled')({
  head: () =>
    publicHead({
      path: '/dj-cancelled',
      title: 'Your DJ Cancelled? | Piper P Wedding DJ',
      description:
        'Your wedding DJ cancelled? If your date is open, DJ Piper P will take it at the normal rate — no panic pricing, no last-minute surcharge. I reply within 24 hours. Check your date online.',
    }),
  component: DjCancelled,
})

const card =
  'flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6'
const cardTitle = 'font-display text-xl font-extrabold tracking-tight uppercase'
const cardText = 'mt-2 text-[15px] leading-relaxed text-[#2e2926]'

function DjCancelled() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              DJ Cancelled? · DJ Piper P
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance uppercase md:text-6xl">
              Your DJ cancelled. Your wedding didn’t.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              If your DJ just dropped out, don’t panic. Check if I’m free — if
              your date is open, you get the same full day I give every couple,
              at my normal rate. No last-minute surcharge, no panic pricing.
              Just a DJ who shows up and looks after the whole day.
            </p>
            <p className="mt-7">
              <Link
                to="/book"
                className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
              >
                Check your date →
              </Link>
            </p>
            <p className="mt-2.5 text-[13px] text-[#6f6a64]">
              The date checker shows straight away if your date is taken.
            </p>

            <section aria-labelledby="how-it-works" className="mt-14">
              <h2
                id="how-it-works"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                How it works
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className={card}>
                  <h3 className={cardTitle}>1 · Check your date</h3>
                  <p className={cardText}>
                    Put your date in the checker. If it’s open, get in touch —
                    the sooner the better, but even a few days out is worth
                    asking.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>2 · We talk, fast</h3>
                  <p className={cardText}>
                    One quick call. Your venue, your timeline, the songs that
                    matter — first dance, entrances, the ones that have to be
                    right — and anything your last DJ was supposed to handle. I
                    reply within 24 hours, so you’re not left waiting.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>3 · Same full day</h3>
                  <p className={cardText}>
                    Set up and sound checked before guests arrive, ceremony
                    through to the last song. It’s the whole day, not just the
                    dance floor — even on short notice.
                  </p>
                </section>
              </div>
            </section>

            <section
              aria-label="The price"
              className="mt-12 flex flex-wrap gap-8 bg-[#1a1816] px-7 py-7 text-[#f4f1ec]"
            >
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  $1,650
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  The Main Event, my full package — the normal rate, even last
                  minute.
                </p>
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  $1,250
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  If your wedding is a Monday, Tuesday or Wednesday, the weekday
                  price applies instead.
                </p>
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  No panic pricing
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  The price doesn’t go up because your date is close. One offer
                  per booking, same as always.
                </p>
              </div>
            </section>

            <section aria-labelledby="good-to-know" className="mt-14">
              <h2
                id="good-to-know"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Good to know
              </h2>
              <ul className="mt-5 grid gap-2.5">
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">
                    —
                  </span>
                  <span>
                    <strong>How last minute is too last minute?</strong> Ask
                    anyway. If I’m free and the date works, we’ll make it work —
                    even with just a few days to go.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">
                    —
                  </span>
                  <span>
                    <strong>Is the price really the same?</strong> Yes. The Main
                    Event is $1,650, or $1,250 for a Monday to Wednesday
                    wedding. No surcharge for short notice.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">
                    —
                  </span>
                  <span>
                    <strong>What if you’re already booked?</strong> The date
                    checker will tell you straight away, so you’re not left
                    waiting on an answer. If your date is taken,{' '}
                    <Link
                      to="/date-taken"
                      className="font-bold text-[#ff007f] underline underline-offset-4"
                    >
                      here’s where to look next
                    </Link>
                    .
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">
                    —
                  </span>
                  <span>
                    <strong>Do I still get the planning portal?</strong> Yes —
                    your portal, your timeline and your key songs, set up as
                    fast as your date allows.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">
                    —
                  </span>
                  <span>
                    <strong>Where do you cover?</strong> Brantford, Hamilton,
                    Paris, Cambridge and Brant County — about two hours from
                    Brantford.
                  </span>
                </li>
              </ul>
            </section>

            <p className="mt-12 text-sm text-[#6f6a64]">
              For weddings across Brantford, Hamilton, Paris, Cambridge and
              Brant County.
            </p>
            <p className="mt-4 border-t border-[#e3ddd4] pt-6 text-[15px] text-[#2e2926]">
              Ready when you are:{' '}
              <Link
                to="/book"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                Check your date →
              </Link>{' '}
              · Want the full picture first?{' '}
              <Link
                to="/weddings"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                See the packages →
              </Link>
            </p>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}
