import { Link, createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/weekday')({
  head: () =>
    publicHead({
      path: '/weekday',
      title: 'Weekday Weddings — $400 Off Mon–Wed | Piper P Wedding DJ',
      description:
        'Monday-to-Wednesday weddings with DJ Piper P: The Main Event full package for $1,250 instead of $1,650. Same whole day, same planning — $400 off, made for shift workers and weekday couples in Brantford and Brant County.',
    }),
  component: WeekdayWeddings,
})

function WeekdayWeddings() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              Weekday Weddings · DJ Piper P
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance uppercase md:text-6xl">
              Your weekend is a Tuesday.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              If you work shifts, Saturday isn't a day off — it's the
              busiest day of the week. So get married on a day your whole
              crew can actually be there. Monday to Wednesday weddings get
              the full package, the whole day, and $400 off — because my
              Tuesday is wide open and your Tuesday is your Saturday.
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
              The weekday price is on The Main Event, my full package.
            </p>

            <section aria-labelledby="why-weekday" className="mt-14">
              <h2
                id="why-weekday"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Why weekday works
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    1 · Your people can come
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Nurses, paramedics, plant crews, hospital staff, anyone
                    on a rotation — their days off land mid-week. A Tuesday
                    wedding is the one they don't have to book off, trade
                    away, or miss.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    2 · Your venue, your pick
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Saturdays at the good venues go a year or more out.
                    Their Mondays are sitting there waiting. The room you
                    actually wanted gets a lot easier to land.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    3 · Same wedding, $400 less
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Nothing is cut. Same full day — ceremony to last song —
                    same planning, same portal, same me. It's the same
                    wedding on a quieter day of my week.
                  </p>
                </section>
              </div>
            </section>

            <section
              aria-label="The weekday price"
              className="mt-12 flex flex-wrap gap-8 bg-[#1a1816] px-7 py-7 text-[#f4f1ec]"
            >
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  $1,250
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  The Main Event, Monday to Wednesday. Regular price $1,650.
                </p>
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  $400 off
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  Flat — not a percentage, not a teaser. Book a Mon–Wed date
                  and that's the price.
                </p>
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  Whole day
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  Set up and sound checked before guests arrive, ceremony,
                  dinner, speeches, dance floor, last song. The day doesn't
                  shrink because the date did.
                </p>
              </div>
            </section>

            <section aria-labelledby="how-booking-works" className="mt-14">
              <h2
                id="how-booking-works"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                How booking works
              </h2>
              <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#2e2926]">
                Same as any date: check yours is open, we talk, you get the
                planning portal and a planning meeting before the day, and
                I look after the music from the ceremony through to the
                end of the night. Weekday dates also come with the free
                30-day hold — ask and I'll take yours off the market while
                you decide.
              </p>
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
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Which days?</strong> Monday, Tuesday and
                    Wednesday. Thursday and Friday weddings are regular
                    price.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Which package?</strong> The Main Event — the
                    full package. $1,250 instead of $1,650.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Is anything cut for the lower price?</strong>{' '}
                    No. Same hours, same gear, same planning, same portal.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Can I combine it with another offer?</strong>{' '}
                    No — one offer per booking. The weekday price is the
                    offer.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Do guests take a day off?</strong> Some will —
                    the ones on regular schedules trade one vacation day.
                    Your shift-working crew is already off. Most couples
                    find the yeses come easier, not harder.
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
              · Weekend date instead?{' '}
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
