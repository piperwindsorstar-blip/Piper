import { Link, createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { RsvpLogo } from '../../components/rsvp/shell.tsx'
import { rsvpHead } from '../../lib/rsvp/head.ts'

export const Route = createFileRoute('/rsvp/tutorial')({
  head: () => rsvpHead('RSVP Tutorial · DJ Piper P', true, '/rsvp/tutorial'),
  component: RsvpTutorial,
})

/* The eleven-lesson tutorial: every lesson pairs the same graphic the
   video opens on with plain steps and a short narrated video. Public on
   purpose — it teaches couples and shows buyers how the product works.
   Seating has its own series (/rsvp/seating-tutorial); this page keeps a
   pointer to it. Scripts approved by Martin Dec 18–19, 2026; produced
   Dec 19, 2026 against the live product (email design picker included). */
const LESSONS: {
  n: number
  title: string
  blurb: string
  length: string
  steps: ReactNode[]
}[] = [
  {
    n: 1,
    title: 'Getting in',
    blurb: 'Your email link is your key. No password, ever.',
    length: '0:38',
    steps: [
      <>
        Open the <strong>sign-in link</strong> in your welcome email — it works
        for 7 days.
      </>,
      <>
        After that, this device <strong>remembers you for 30 days</strong>.
        Just open the page.
      </>,
      <>
        On a new device? Enter your email on the sign-in page and a{' '}
        <strong>fresh link</strong> is on its way. Your partner can get in the
        same way — add their email under <strong>Partner's email</strong> in
        Site settings.
      </>,
    ],
  },
  {
    n: 2,
    title: 'Add your guests',
    blurb: 'Paste your list, one party per line.',
    length: '0:41',
    steps: [
      <>
        <strong>Paste your list</strong> — one party per line, commas between
        people who share a reply.
      </>,
      <>
        Open a party card to tick <strong>Child</strong> or allow a{' '}
        <strong>plus-one</strong>. Extras live under “More for this party”.
      </>,
      <>
        Tap <strong>Save guest list</strong>. The list holds{' '}
        <strong>500 names</strong> in all — paste more than that and the
        screen tells you, in so many words, and the rest aren't added.
      </>,
    ],
  },
  {
    n: 3,
    title: 'Dinner choices',
    blurb:
      'The meals your guests pick from — and the dietary answers, kept separate on purpose.',
    length: '0:44',
    steps: [
      <>
        Open <strong>Your page</strong> and tap the{' '}
        <strong>Meal options</strong> row. <strong>One meal per box</strong> —
        these are exactly what guests pick from.
      </>,
      <>
        Now the <strong>Dietary options</strong> row. It holds two different
        things: <strong>Dietary</strong> preferences, like vegetarian or
        dairy-free — and <strong>Allergies</strong>.
      </>,
      <>
        They're kept separate on purpose: guests answer each on its own, and{' '}
        <strong>every allergy is treated as serious</strong> — allergies reach
        your caterer by name. No save button:{' '}
        <strong>changes save on their own</strong>.
      </>,
    ],
  },
  {
    n: 4,
    title: 'Make it yours: look, photo & email design',
    blurb:
      "Your page's style, your photo, and a design of their own for your emails.",
    length: '1:01',
    steps: [
      <>
        Open <strong>Your page</strong> and tap <strong>Look &amp; theme</strong>:
        pick a style and colour for the page, make the words yours, and add{' '}
        <strong>your photo</strong>.
      </>,
      <>
        Scroll to the <strong>Email design</strong> section at the bottom.
        Pick your <strong>Colours</strong> — Ivory, Sage, Blush, Slate or
        Terracotta — and a <strong>Frame</strong>: No Border, Double Rule,
        Pearl Dot, Deco Corners, Vine Corners or Arch Top. Pick a frame and
        the card's corner motif steps aside — the two never share a corner.
      </>,
      <>
        Your photo sits at the top of the <strong>invitation email</strong>{' '}
        only — the reminder and confirmation run without it. The preview under{' '}
        <strong>Your invitation email</strong> shows the real email as you
        pick, and <strong>changes save on their own</strong>.
      </>,
    ],
  },
  {
    n: 5,
    title: 'Share your link',
    blurb:
      'One link for everyone — plus a QR code for the invite, and an address you can change.',
    length: '0:52',
    steps: [
      <>
        On the <strong>Replies</strong> step, find the{' '}
        <strong>Your guest link</strong> card and tap <strong>Copy link</strong>.
        Tap <strong>Open</strong> beside it to see your page the way guests
        see it.
      </>,
      <>
        Putting the link on a digital invitation? Tap{' '}
        <strong>Download QR code</strong> on the same card, add the code to
        the invite, and make it tappable with the same link — guests can't
        scan their own screen.
      </>,
      <>
        Want a better address? It's under <strong>Site settings</strong>{' '}
        (through <strong>More</strong>): type the new one and tap{' '}
        <strong>Change address</strong>. Your old address{' '}
        <strong>keeps working</strong> — it sends guests to the new one.
      </>,
    ],
  },
  {
    n: 6,
    title: 'Watch the replies',
    blurb: "Who's in, who's out, who's still deciding.",
    length: '0:42',
    steps: [
      <>
        The <strong>Replies</strong> step shows the counts,{' '}
        <strong>Latest replies</strong>, and who's <strong>still to reply</strong>.
      </>,
      <>
        Every answer lands in the counts as it comes in —{' '}
        <strong>meals, dietary answers and songs included</strong> — so what
        you see is always current.
      </>,
      <>
        The deadline is a due date, not a closing door:{' '}
        <strong>late replies still come in</strong> — and they count, even
        after you lock the count.
      </>,
    ],
  },
  {
    n: 7,
    title: 'Reminders',
    blurb: 'One tap nudges everyone still deciding — once a day, never more.',
    length: '1:00',
    steps: [
      <>
        On the <strong>Replies</strong> step, tap{' '}
        <strong>Send a reminder to all</strong> — one round goes to every
        waiting party with an email, each with their own private link.
      </>,
      <>
        One round every <strong>24 hours</strong> — if one went out recently,
        the button says when the next can go. Rounds keep working{' '}
        <strong>after the deadline</strong>.
      </>,
      <>
        The <strong>automatic reminder</strong> emails each waiting party{' '}
        <strong>once</strong>, in the last 7 days before the deadline. A party
        with <strong>no email</strong> can't be reached either way — their{' '}
        <strong>Guests card</strong> carries their link to send by text.
      </>,
    ],
  },
  {
    n: 8,
    title: 'Mark a reply by hand',
    blurb: 'For answers that arrive by phone or paper.',
    length: '0:37',
    steps: [
      <>Open the party's card.</>,
      <>
        Open <strong>Mark their reply</strong> — set each person attending or
        not, pick their meals and dietary answers.
      </>,
      <>
        <strong>Save.</strong> It counts everywhere, and no email is sent.
      </>,
    ],
  },
  {
    n: 9,
    title: 'Caterer numbers',
    blurb:
      "One sheet with every count your caterer needs — marked Draft until it's truly final.",
    length: '1:02',
    steps: [
      <>
        Open <strong>Hand-offs</strong> and <strong>Download</strong> or{' '}
        <strong>Print</strong> the <strong>Caterer sheet</strong>.
      </>,
      <>
        It carries the totals, <strong>adults and kids</strong>, every{' '}
        <strong>meal count</strong>, and the{' '}
        <strong>allergies in their own columns, allergy guests first</strong>{' '}
        — and it's stamped <strong>Made</strong> with the date, the time, and
        how many are coming. While anyone coming is still unseated, the screen
        calls it a <strong>Draft</strong>; it turns <strong>Final</strong>{' '}
        once every coming guest has a seat.
      </>,
      <>
        If replies change after a download, Hand-offs says so —{' '}
        <strong>“N parties changed since your last caterer sheet.”</strong>{' '}
        Send the sheet again. Printed it? When it reaches your caterer, tap{' '}
        <strong>Mark as sent</strong> and the count starts over.
      </>,
    ],
  },
  {
    n: 10,
    title: 'Hand-offs: lists, songs & escort cards',
    blurb: 'Every other file your people will ask you for, in one place.',
    length: '0:57',
    steps: [
      <>
        Open <strong>Hand-offs</strong>. The <strong>Escort cards</strong>{' '}
        file gives each guest's name and table, ready to print, and the{' '}
        <strong>Song list</strong> gathers every guest's song request for the
        DJ.
      </>,
      <>
        Under <strong>More downloads</strong>: the{' '}
        <strong>Full guest list</strong> — every guest, every event, their
        status and contact email.
      </>,
      <>
        Also there: the <strong>Seating chart</strong> (download it, or print
        the chart itself) and the <strong>Timeline</strong> — every moment of
        the day, for you and the DJ. Every file opens in Excel or Google
        Sheets, and downloads work any time.
      </>,
    ],
  },
  {
    n: 11,
    title: 'What your guests see',
    blurb: "Find your name, tap your meal, send. Show them it's easy.",
    length: '0:51',
    steps: [
      <>
        They tap your link. How they get in depends on the way you picked in{' '}
        <strong>Site settings</strong>: with <strong>Invite link</strong>, the
        code rides inside the link — tap and they're in. With{' '}
        <strong>Name check-in</strong>, they find their own name on your list.
        With <strong>Open link</strong>, anyone with the link can open it.
      </>,
      <>
        One screen per person: coming or not, <strong>tap a meal</strong>,
        then <strong>Dietary preference</strong> and{' '}
        <strong>Allergies</strong> — two separate picks, and every allergy is
        treated as serious.
      </>,
      <>
        They can add a song request, then tap <strong>Send replies</strong> —
        done in about a minute, on any phone.
      </>,
    ],
  },
]

function RsvpTutorial() {
  return (
    <div
      className="portal min-h-screen"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at left, #2A1220 0%, #0D0D0D 55%)',
      }}
    >
      <div className="mx-auto w-full max-w-[880px] px-5 py-10">
        <div className="flex items-center justify-between gap-3">
          <RsvpLogo className="h-9 w-auto" />
          <p className="text-sm text-[var(--text-muted)]">RSVP Tutorial</p>
        </div>
        <p className="mt-10 text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
          Tutorial
        </p>
        <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-[52px]">
          Your RSVP, step by step.
        </h1>
        <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
          Eleven short lessons, each a minute or so — a picture, three plain
          steps, and a narrated video. Watch them in order the first time;
          after that, jump to the one you need.
        </p>
        <a
          href="#lesson-1"
          className="mt-6 flex min-h-[54px] items-center justify-center rounded-full bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d] min-[640px]:inline-flex"
        >
          Start with lesson 1
        </a>

        <nav aria-label="Lessons" className="mt-8 grid gap-3">
          {LESSONS.map((lesson) => (
            <a
              key={lesson.n}
              href={`#lesson-${lesson.n}`}
              className="flex items-center gap-4 rounded-[18px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-4 py-4"
            >
              <span className="portal-display text-[22px] text-[var(--pink)]">
                {lesson.n}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold">
                  {lesson.title}
                </span>
                <span className="mt-0.5 block text-sm text-[var(--text-muted)]">
                  {lesson.blurb}
                </span>
              </span>
              <span className="text-[13px] font-bold text-[var(--text-faint)]">
                {lesson.length}
              </span>
            </a>
          ))}
        </nav>

        {LESSONS.map((lesson) => {
          const prev = LESSONS[lesson.n - 2]
          const next = LESSONS[lesson.n]
          return (
            <section
              key={lesson.n}
              id={`lesson-${lesson.n}`}
              aria-labelledby={`lesson-${lesson.n}-title`}
              className="mt-14 scroll-mt-6 border-t border-[var(--border)] pt-8"
            >
              <p className="text-[12px] font-bold tracking-[0.18em] text-[var(--pink)] uppercase">
                {`Lesson ${lesson.n} of 11`}
              </p>
              <h2
                id={`lesson-${lesson.n}-title`}
                className="portal-display mt-2 text-[28px] leading-[1.05]"
              >
                {lesson.title}
              </h2>
              <img
                src={`/tutorial/lesson-${lesson.n}.png`}
                alt={`The ${lesson.title} screen, with the key parts marked`}
                className="mt-5 w-full rounded-[14px] border border-[var(--border)]"
                loading="lazy"
              />
              <ol className="mt-6 grid gap-4">
                {lesson.steps.map((step, i) => (
                  <li key={i} className="flex gap-3 leading-relaxed">
                    <span
                      aria-hidden
                      className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[var(--pink-tint)] text-sm font-bold text-[var(--pink)]"
                    >
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <video
                controls
                preload="none"
                poster={`/tutorial/lesson-${lesson.n}.png`}
                className="mt-6 aspect-video w-full rounded-[14px] bg-black"
              >
                <source
                  src={`/tutorial/lesson-${lesson.n}.mp4`}
                  type="video/mp4"
                />
              </video>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                {`Watch: ${lesson.title} · ${lesson.length} · with narration`}
              </p>
              <div className="mt-6 flex gap-3">
                {prev ? (
                  <a
                    href={`#lesson-${prev.n}`}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full border-[1.5px] border-[var(--border-strong)] px-4 text-center text-sm font-bold text-[var(--text-muted)]"
                  >
                    {`← Lesson ${prev.n} · ${prev.title}`}
                  </a>
                ) : (
                  <span className="flex-1" />
                )}
                {next ? (
                  <a
                    href={`#lesson-${next.n}`}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full bg-[var(--pink)] px-4 text-center text-sm font-bold text-[#0d0d0d]"
                  >
                    {`Lesson ${next.n} · ${next.title} →`}
                  </a>
                ) : (
                  <a
                    href="#lesson-1"
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full bg-[var(--pink)] px-4 text-center text-sm font-bold text-[#0d0d0d]"
                  >
                    Back to lesson 1
                  </a>
                )}
              </div>
            </section>
          )
        })}

        <section className="mt-16 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-7 py-8">
          <h2 className="portal-display text-3xl">
            Seating has its own tutorial
          </h2>
          <p className="mt-2 max-w-xl leading-relaxed text-[var(--text-muted)]">
            The table chart maker gets six short lessons of its own — tables
            first, seating a party, arranging the room, and printing the
            chart.
          </p>
          <p className="mt-5">
            <Link
              to="/rsvp/seating-tutorial"
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-6 text-sm font-bold text-[#0d0d0d]"
            >
              Watch the seating tutorial
            </Link>
          </p>
        </section>

        <section className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-7 py-8">
          <h2 className="portal-display text-3xl">Don't have your RSVP yet?</h2>
          <p className="mt-2 max-w-xl leading-relaxed text-[var(--text-muted)]">
            It's free with a DJ Piper P booking, or $79 on its own. Five
            minutes from paying to your page being live.
          </p>
          <p className="mt-5">
            <Link
              to="/rsvp"
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-6 text-sm font-bold text-[#0d0d0d]"
            >
              Get your RSVP page
            </Link>
          </p>
        </section>

        <p className="mt-10 text-center text-sm text-[var(--text-faint)]">
          RSVP by DJ Piper P · piperpweddingdj.services
        </p>
      </div>
    </div>
  )
}
