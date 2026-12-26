import { Link, createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'

const PYNX_WEDDINGS_URL = 'https://pynx.ca/services/wedding-dj/'
const PYNX_CONTACT_URL = 'https://pynx.ca/contact'

export const Route = createFileRoute('/date-taken')({
  head: () => ({
    meta: [
      { title: 'That Date Is Taken | Piper P Wedding DJ' },
      {
        name: 'description',
        content:
          'Piper P is already booked on that date. Our friends at Pynx Productions would love to help you out — let them know Piper P referred you.',
      },
      { name: 'robots', content: 'noindex, follow' },
    ],
  }),
  component: DateTakenPage,
})

/* Where couples land when the date they picked is already booked: a warm
   hand-off to Pynx Productions, whose team can cover the date. Styled to the
   main page's rendered look, same as /promos. */
function DateTakenPage() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              That date is taken
            </p>
            <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-balance uppercase md:text-5xl">
              Sorry, Piper P is unavailable but our friends at Pynx
              Productions would love to help you out — let them know Piper P
              referred you.
            </h1>
            <a
              href={PYNX_WEDDINGS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-10 block"
            >
              <img
                src="/pynx-logo-rectangle.png"
                alt="Pynx Productions"
                className="mx-auto w-72 max-w-full"
              />
            </a>
            <div className="mt-8 text-center">
              <a
                href={PYNX_WEDDINGS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
              >
                Pynx Wedding DJ Services
              </a>
            </div>
            <p className="mt-8 text-center text-lg leading-relaxed text-[#2e2926]">
              Talk to Stefhan, the Account Manager:{' '}
              <a
                href={PYNX_CONTACT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1a1816] underline underline-offset-2 hover:text-[#ff007f]"
              >
                pynx.ca/contact
              </a>
            </p>
            <p className="mt-10 text-center text-sm text-[#6f6a64]">
              <Link
                to="/weddings"
                hash="check-dates"
                className="underline underline-offset-2 hover:text-[#1a1816]"
              >
                ← Or head back and try another date
              </Link>
            </p>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}
