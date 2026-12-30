import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'
import { trackEvent } from '../lib/analytics.ts'
import { todayInToronto } from '../lib/crm/date-request.ts'
import {
  sendChecklistRequest,
  sendRescueInquiry,
} from '../lib/crm/public.functions.ts'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/guest-list-rescue')({
  // PAUSED Dec 20, 2026 (Martin's ruling): the public Rescue page stays
  // down until a first Rescue job has run end to end. The page and its
  // forms below stay intact — this redirect is the whole pause. Removing
  // it brings the page back.
  beforeLoad: () => {
    throw redirect({ to: '/rsvp' })
  },
  head: () =>
    publicHead({
      path: '/guest-list-rescue',
      title: 'Guest-List Rescue | Piper P Wedding DJ',
      description:
        'Your wedding guest list a mess? DJ Piper P cleans it up: duplicates merged, plus-ones sorted, missing replies chased, and a final caterer sheet by your caterer’s deadline. $139 for up to 150 guests, $99 for Piper P couples.',
    }),
  component: GuestListRescue,
})

const LIST_SIZES = [
  'Up to 150 guests',
  '151–250 guests',
  'Over 250 guests',
  'I’m booked with DJ Piper P',
] as const

const field =
  'mt-1.5 w-full rounded-[4px] border border-[#d8d2c7] bg-[#fffcf8] px-3.5 py-2.5 text-ink focus:border-[#ff007f] focus:outline-none'

function GuestListRescue() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              Guest-List Rescue · DJ Piper P
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance uppercase md:text-6xl">
              Guest list a mess?
              <br />
              Hand it over.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              It happens to almost everyone. The list started in a
              spreadsheet, half the replies came in by text, your aunt is on
              there twice, and nobody wrote down their meal choice. Send it
              to me as it is — I'll clean it up, chase the people who
              haven't answered, and hand your caterer one sheet that's
              actually right.
            </p>
            <p className="mt-7">
              <a
                href="#start"
                className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
              >
                Rescue my list
              </a>
            </p>

            <section aria-labelledby="checklist-heading" className="mt-14">
              <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
                Free one-pager · Guest-List Rescue
              </p>
              <h2
                id="checklist-heading"
                className="mt-3 font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Chasing RSVPs? Start here.
              </h2>
              <p className="mt-4 max-w-2xl leading-relaxed text-[#2e2926]">
                The RSVP Chase Checklist — the ten things that actually get
                replies back, on one page. The same steps I work through
                when a couple hands me their list.
              </p>
              <ChecklistForm />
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
                    1 · Send it as-is
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Spreadsheet, document, a photo of a notebook page —
                    whatever you've got. Don't tidy it first. The mess is the
                    whole point.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    2 · I clean and chase
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Duplicates merged, plus-ones sorted, missing meal choices
                    chased down. Two rounds of reminders to the guests who
                    haven't replied are included.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    3 · You get the sheet
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    One clean caterer sheet: who's coming, how many, and what
                    each person is eating. Ready to hand over, nothing to
                    re-type.
                  </p>
                </section>
              </div>
            </section>

            <section
              aria-label="The promise"
              className="mt-12 flex flex-wrap gap-8 bg-[#1a1816] px-7 py-7 text-[#f4f1ec]"
            >
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  1–2 business days
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  Your list cleaned and the first reminders out — counted
                  from when I have your list and your payment. Holiday weeks
                  can add a day or two.
                </p>
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-display text-4xl font-extrabold text-[#ff007f]">
                  By your caterer's deadline
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cfc9c0]">
                  We set the date for your final caterer sheet together,
                  before your caterer needs it. The sheet shows every reply
                  received by that date — guests who never answered are
                  marked no-reply.
                </p>
              </div>
            </section>

            <section aria-labelledby="cleaned" className="mt-14">
              <h2
                id="cleaned"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                What "cleaned" means
              </h2>
              <ul className="mt-5 grid gap-2.5">
                {[
                  'Duplicate guests merged — the same person never counted twice',
                  'Plus-ones sorted out — who actually gets one, and their names',
                  'Missing meal choices and replies chased, in two reminder rounds',
                ].map((item) => (
                  <li key={item} className="flex gap-3">
                    <span aria-hidden className="font-bold text-[#ff007f]">
                      —
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 leading-relaxed text-[#2e2926]">
                What it doesn't do: no phoning guests, no hunting down
                addresses (a bounced email gets flagged for you, that's
                all), no seating plan, and no settling plus-one or meal
                disputes. Chasing stops after the two rounds — after that
                the sheet simply shows who never replied. If you're
                starting from scratch, the RSVP service does the whole
                thing cleanly from day one — link below.
              </p>
            </section>

            <section aria-labelledby="cost" className="mt-14">
              <h2
                id="cost"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                What it costs
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className="flex-1 basis-52 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <p className="text-[13px] font-extrabold tracking-[0.12em] text-[#6f6a64] uppercase">
                    Up to 150 guests
                  </p>
                  <p className="mt-1.5 font-display text-[40px] leading-none font-extrabold">
                    $139
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#2e2926]">
                    List cleaned, two reminder rounds, final caterer sheet.
                  </p>
                </section>
                <section className="flex-1 basis-52 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <p className="text-[13px] font-extrabold tracking-[0.12em] text-[#6f6a64] uppercase">
                    151–250 guests
                  </p>
                  <p className="mt-1.5 font-display text-[40px] leading-none font-extrabold">
                    $189
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#2e2926]">
                    Same job, bigger list. Two reminder rounds included.
                  </p>
                </section>
                <section className="flex-1 basis-52 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <p className="text-[13px] font-extrabold tracking-[0.12em] text-[#6f6a64] uppercase">
                    Over 250 guests
                  </p>
                  <p className="mt-1.5 font-display text-[40px] leading-none font-extrabold">
                    Ask
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#2e2926]">
                    Tell me the size of the list and I'll quote it fairly.
                  </p>
                </section>
              </div>
              <div className="mt-4 rounded-[4px] border-2 border-[#ff007f] p-6 text-base leading-relaxed text-[#2e2926]">
                <strong className="text-[#1a1816]">Booked with me?</strong>{' '}
                Your RSVP site is included, and your guest list stays clean
                from the start. Already started your list somewhere else and
                it's gotten messy? If you're one of my couples, I'll rebuild
                it and chase down the missing replies for{' '}
                <strong className="text-[#1a1816]">$99</strong>.
              </div>
              <p className="mt-3 text-sm text-[#6f6a64]">
                Prices in CAD. Paying by card adds no fee.
              </p>
            </section>

            <section aria-labelledby="start-heading" className="mt-14">
              <h2
                id="start-heading"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Start your rescue
              </h2>
              <RescueForm />
            </section>

            <p className="mt-14 border-t border-[#e3ddd4] pt-6 text-[15px] text-[#2e2926]">
              Starting from scratch instead?{' '}
              <Link
                to="/rsvp"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                The RSVP service
              </Link>{' '}
              builds your list clean from day one — free with a DJ Piper P
              booking, $79 on its own.
            </p>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}

function ChecklistForm() {
  const send = useServerFn(sendChecklistRequest)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) {
    return (
      <div
        className="mt-6 max-w-[560px] rounded-[4px] border border-[#e3ddd4] bg-[#f4f1ec] p-6"
        role="status"
      >
        <p className="leading-relaxed text-[#2e2926]">
          Got it — the checklist is on its way to your inbox.
        </p>
      </div>
    )
  }
  return (
    <form
      className="relative mt-6 flex max-w-[640px] flex-wrap items-center gap-3.5 rounded-[4px] border border-[#e3ddd4] bg-[#f4f1ec] p-6 md:p-7"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        setBusy(true)
        setError('')
        void send({
          data: {
            email: String(form.get('email') ?? ''),
            company: String(form.get('company') ?? ''),
          },
        }).then((result) => {
          setBusy(false)
          if (!result.ok) {
            setError(result.error ?? 'That did not send. Try again.')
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
      <label className="min-w-60 flex-1">
        <span className="sr-only">Your email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Your email"
          className="min-h-12 w-full rounded-[4px] border border-[#d8d2c7] bg-white px-3.5 py-2.5 text-ink focus:border-[#ff007f] focus:outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="inline-flex min-h-12 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85 disabled:opacity-60"
      >
        {busy ? 'Sending…' : 'Send me the checklist →'}
      </button>
      {error ? (
        <p role="alert" className="w-full text-sm text-[#8d3b34]">
          {error}
        </p>
      ) : null}
      <p className="w-full text-[13px] text-[#6f6a64]">
        One email with the PDF, then two more over the next few weeks — a
        helpful one, then the offer. No spam, ever.
      </p>
    </form>
  )
}

function RescueForm() {
  const send = useServerFn(sendRescueInquiry)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const today = todayInToronto()
  if (sent) {
    return (
      <div
        id="start"
        className="mt-6 max-w-[560px] scroll-mt-24 rounded-[4px] border border-[#e3ddd4] p-8"
        role="status"
      >
        <p className="text-lg leading-relaxed text-[#2e2926]">
          Got it — I'll reply within one business day with how to send your
          list over.
        </p>
      </div>
    )
  }
  return (
    <form
      id="start"
      className="mt-6 max-w-[560px] scroll-mt-24 rounded-[4px] border border-[#e3ddd4] p-6 md:p-8"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        setBusy(true)
        setError('')
        void send({
          data: {
            partnerOne: String(form.get('partnerOne') ?? ''),
            partnerTwo: String(form.get('partnerTwo') ?? ''),
            email: String(form.get('email') ?? ''),
            eventDate: String(form.get('eventDate') ?? ''),
            catererDate: String(form.get('catererDate') ?? ''),
            signOff: String(form.get('signOff') ?? ''),
            listSize: String(form.get('listSize') ?? ''),
            company: String(form.get('company') ?? ''),
          },
        }).then((result) => {
          setBusy(false)
          if (!result.ok) {
            setError(result.error)
            return
          }
          if (!result.alreadyHaveIt) {
            trackEvent('generate_lead', { inquiry_type: 'rescue' })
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
      <div className="grid gap-4">
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          First partner
          <input name="partnerOne" required autoComplete="given-name" className={field} />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          Second partner
          <input name="partnerTwo" required autoComplete="given-name" className={field} />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          Your email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className={field}
          />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          Wedding date
          <input
            name="eventDate"
            type="date"
            required
            min={today}
            className={field}
          />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          When does your caterer need final numbers?
          <input
            name="catererDate"
            type="date"
            required
            min={today}
            className={field}
          />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          Name to sign the guest emails with
          <input
            name="signOff"
            type="text"
            required
            autoComplete="name"
            placeholder="e.g. Alex & Sam"
            className={field}
          />
        </label>
        <label className="text-[13px] font-bold tracking-[0.04em] text-[#6f6a64] uppercase">
          How big is the list?
          <select name="listSize" required className={field} defaultValue="">
            <option value="" disabled>
              Choose one
            </option>
            {LIST_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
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
        className="mt-6 flex min-h-12 w-full items-center justify-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85 disabled:opacity-60"
      >
        {busy ? 'Sending…' : 'Start my rescue'}
      </button>
      <p className="mt-3 text-[13px] text-[#6f6a64]">
        I'll reply within one business day with how to send your list over.
      </p>
      <p className="mt-2 text-[13px] text-[#6f6a64]">
        Your guest list is deleted 90 days after your wedding, and backup
        copies are erased within 30 days after that.
      </p>
    </form>
  )
}
