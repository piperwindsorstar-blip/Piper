import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'
import { sendDjInterest } from '../lib/crm/public.functions.ts'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/for-djs')({
  head: () =>
    publicHead({
      path: '/for-djs',
      title: 'For DJs — The Planning Portal | Piper P Wedding DJ',
      description:
        'The planning portal DJ Piper P’s couples use — details, music, timeline, one clean plan sheet — opening to a small first group of wedding DJs outside Brantford & Brant County. Register interest.',
    }),
  component: ForDjs,
})

const field =
  'mt-1.5 w-full rounded-[4px] border border-[#d8d2c7] bg-[#fffcf8] px-3.5 py-2.5 text-ink focus:border-[#ff007f] focus:outline-none'

const card =
  'flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6'
const cardTitle = 'font-display text-xl font-extrabold tracking-tight uppercase'
const cardText = 'mt-2 text-[15px] leading-relaxed text-[#2e2926]'

function ForDjs() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              For wedding DJs · by DJ Piper P
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance uppercase md:text-6xl">
              The planning portal my couples actually finish.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              No more chasing planning details through email threads and
              spreadsheets. My couples plan their whole day in one portal —
              details, music, timeline — and I work the wedding from one clean
              plan sheet. I built it for my own bookings, I use it at every
              wedding, and I’m opening it to a small first group of DJs outside
              my area.
            </p>
            <p className="mt-7">
              <Link
                to="/portal/tutorial"
                className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
              >
                Watch it work →
              </Link>
              <a
                href="#interest"
                className="ml-3 inline-flex min-h-11 items-center border-2 border-[#1a1816] bg-white px-6 text-sm font-bold tracking-wide text-[#1a1816] uppercase transition hover:opacity-85"
              >
                Register interest
              </a>
            </p>
            <p className="mt-2.5 text-[13px] text-[#6f6a64]">
              The tutorial is the same one my couples get — eight short lessons,
              no sales pitch.
            </p>

            <section aria-labelledby="the-problem" className="mt-14">
              <h2
                id="the-problem"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                The problem it solves
              </h2>
              <p className="mt-4 max-w-2xl leading-relaxed text-[#2e2926]">
                Every DJ knows the drill. The first dance song arrives by text
                at midnight. The timeline lives in a spreadsheet the couple
                stopped updating in March. Half the details show up in the week
                you’re also doing three other weddings. The portal ends that:
                one link, one passcode, and the couple’s whole plan in one place
                — filled in by them, a little at a time, long before the week
                of.
              </p>
            </section>

            <section aria-labelledby="couples-get" className="mt-14">
              <h2
                id="couples-get"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                What your couples get
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className={card}>
                  <h3 className={cardTitle}>Three steps, that’s it</h3>
                  <p className={cardText}>
                    Your details, your music, your timeline. The home page is a
                    checklist, and the count only tracks the essentials —
                    everything else is marked nice to have, so nobody feels
                    behind.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>Nothing to install</h3>
                  <p className={cardText}>
                    A link and a passcode from their email. No account, no app.
                    Lost the passcode? The sign-in screen emails them a fresh
                    link. It saves as they type, on whatever device they pick
                    up.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>A tutorial that teaches it</h3>
                  <p className={cardText}>
                    Eight short video lessons walk the couple through the whole
                    thing, so you’re not the tech support line. Most couples
                    never ask a single how-do-I question.
                  </p>
                </section>
              </div>
            </section>

            <section aria-labelledby="you-get" className="mt-14">
              <h2
                id="you-get"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                What you get
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className={card}>
                  <h3 className={cardTitle}>One plan sheet</h3>
                  <p className={cardText}>
                    Every answer lands on one sheet — songs, times, names, the
                    details that matter on the day. Print it, work from it,
                    done. It’s the same sheet I run my own weddings from.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>Reminders that send themselves</h3>
                  <p className={cardText}>
                    Gentle nudges go out on their own as the wedding gets close,
                    so plans don’t arrive in a panic the week before. You stop
                    being the reminder service.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>Couples who show up prepared</h3>
                  <p className={cardText}>
                    When a couple can see their own progress, they finish.
                    Do-not-play lists, must-plays, pronunciations, the timeline
                    — settled weeks out, not at the reception.
                  </p>
                </section>
              </div>
              <div className="mt-8 flex flex-wrap gap-8 bg-[#1a1816] px-7 py-7 text-[#f4f1ec]">
                <div className="min-w-40 flex-1">
                  <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                    3 steps
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                    Details, music, timeline. That’s the whole couple
                    experience.
                  </p>
                </div>
                <div className="min-w-40 flex-1">
                  <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                    8 lessons
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                    The video tutorial is included — your couples teach
                    themselves.
                  </p>
                </div>
                <div className="min-w-40 flex-1">
                  <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                    Every wedding
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                    This isn’t a demo. It’s the portal my own booked couples are
                    using right now.
                  </p>
                </div>
              </div>
            </section>

            <section aria-labelledby="first-group" className="mt-14">
              <h2
                id="first-group"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                How the first group works
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className={card}>
                  <h3 className={cardTitle}>1 · Register interest</h3>
                  <p className={cardText}>
                    Five boxes below. I read every one myself — this stays small
                    on purpose.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>2 · See it properly</h3>
                  <p className={cardText}>
                    Watch the tutorial, then we talk. You see the couple side
                    and the DJ side, and I answer straight about what it does
                    and doesn’t do.
                  </p>
                </section>
                <section className={card}>
                  <h3 className={cardTitle}>3 · First-group pricing</h3>
                  <p className={cardText}>
                    The monthly price gets set with the DJs who join the first
                    group — fair for a working DJ, and locked for the group that
                    helped shape it.
                  </p>
                </section>
              </div>
              <p className="mt-5 max-w-2xl leading-relaxed text-[#2e2926]">
                One boundary, up front: the portal is only offered to DJs{' '}
                <strong className="text-[#1a1816]">
                  outside Brantford &amp; Brant County
                </strong>
                . It’s my home turf — I’m not licensing it to my own
                competition.
              </p>
            </section>

            <section
              id="interest"
              aria-labelledby="interest-heading"
              className="mt-14 scroll-mt-24"
            >
              <h2
                id="interest-heading"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Register interest
              </h2>
              <DjInterestForm />
            </section>

            <section aria-labelledby="straight-answers" className="mt-14">
              <h2
                id="straight-answers"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Straight answers
              </h2>
              <div className="mt-6 grid max-w-[680px] gap-6">
                <div>
                  <h3 className={cardTitle}>Can I get it today?</h3>
                  <p className={cardText}>
                    Not yet — the first group is forming now. Registering
                    interest is how you get in line, and the first group helps
                    set the price and the order things get built.
                  </p>
                </div>
                <div>
                  <h3 className={cardTitle}>What will it cost?</h3>
                  <p className={cardText}>
                    A small monthly fee, set with the first group before anyone
                    pays anything. If the number doesn’t make sense for a
                    working DJ, it doesn’t ship.
                  </p>
                </div>
                <div>
                  <h3 className={cardTitle}>
                    Does it carry my branding or yours?
                  </h3>
                  <p className={cardText}>
                    Honest answer: right now it runs as the Piper P portal.
                    Branding options are one of the first things the first group
                    weighs in on, before launch — not promised until it’s built.
                  </p>
                </div>
                <div>
                  <h3 className={cardTitle}>Who supports it?</h3>
                  <p className={cardText}>
                    Me. That’s exactly why the group stays small — I’d rather
                    ten DJs get a portal that works than a hundred get a ticket
                    queue.
                  </p>
                </div>
              </div>
            </section>

            <p className="mt-14 text-sm text-[#6f6a64]">
              DJ Piper P · Piper P Wedding DJ · Brantford, Ontario · The DJ you
              meet is the DJ you get — for my couples, and for this.
            </p>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}

function DjInterestForm() {
  const send = useServerFn(sendDjInterest)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) {
    return (
      <div
        className="mt-6 max-w-[680px] rounded-[4px] border border-[#e3ddd4] bg-[#f4f1ec] p-8"
        role="status"
      >
        <p className="text-lg leading-relaxed text-[#2e2926]">
          Got it — you’re on the list. I’ll email you myself when the first
          group opens.
        </p>
      </div>
    )
  }
  return (
    <form
      className="mt-6 max-w-[680px] rounded-[4px] border border-[#e3ddd4] bg-[#f4f1ec] p-6 md:p-8"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        setBusy(true)
        setError('')
        void send({
          data: {
            name: String(form.get('name') ?? ''),
            business: String(form.get('business') ?? ''),
            area: String(form.get('area') ?? ''),
            email: String(form.get('email') ?? ''),
            weddingsPerYear: String(form.get('weddingsPerYear') ?? ''),
            company: String(form.get('company') ?? ''),
          },
        }).then((result) => {
          setBusy(false)
          if (!result.ok) {
            setError(result.error)
            return
          }
          setSent(true)
        })
      }}
    >
      {/* Honeypot: hidden from people, filled by bots. A filled company
          field is dropped silently on the server. */}
      <div
        aria-hidden="true"
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label>
          Company
          <input name="company" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          Your name
          <input name="name" required autoComplete="name" className={field} />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          DJ business name
          <input
            name="business"
            autoComplete="organization"
            className={field}
          />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          City / area you cover
          <input name="area" required className={field} />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className={field}
          />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          Weddings a year
          <input name="weddingsPerYear" inputMode="numeric" className={field} />
        </label>
      </div>
      {error ? (
        <p role="alert" className="mt-4 text-sm text-[#8d3b34]">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-6 flex min-h-12 w-full items-center justify-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85 disabled:opacity-60 sm:w-auto"
      >
        {busy ? 'Sending…' : 'Put me on the list →'}
      </button>
      <p className="mt-3 text-[13px] text-[#6f6a64]">
        No spam, no list-selling. One email from me when the first group opens.
      </p>
    </form>
  )
}
