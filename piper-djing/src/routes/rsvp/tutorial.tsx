import { Link, createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { RsvpLogo } from '../../components/rsvp/shell.tsx'
import { rsvpHead } from '../../lib/rsvp/head.ts'

export const Route = createFileRoute('/rsvp/tutorial')({
  head: () => rsvpHead('RSVP Tutorial · DJ Piper P', true, '/rsvp/tutorial'),
  component: RsvpTutorial,
})

/* The nine-lesson tutorial Martin approved from the mockup on Nov 26, 2026:
   every lesson pairs the same graphic the video opens on with plain steps
   and a short narrated video. Public on purpose — it teaches
   couples and shows buyers how the product works. Re-presented Dec 14, 2026
   in the couples portal tutorial's dark style (numbered rows, prev/next),
   same lessons, titles, blurbs and lengths. */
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
    length: '0:56',
    steps: [
      <>
        Open the <strong>sign-in link</strong> in your welcome email — it works
        for 7 days.
      </>,
      <>
        After that, this device <strong>remembers you for 30 days</strong>. Just
        open the page.
      </>,
      <>
        On a new device? Enter your email on the sign-in page and a{' '}
        <strong>fresh link</strong> is on its way.
      </>,
    ],
  },
  {
    n: 2,
    title: 'Add your guests',
    blurb: 'Paste your list, one party per line.',
    length: '0:43',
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
        Tap <strong>Save guest list</strong>.
      </>,
    ],
  },
  {
    n: 3,
    title: 'Dinner choices',
    blurb: 'The meals your guests pick from.',
    length: '0:51',
    steps: [
      <>
        Open <strong>Your page</strong> and tap the{' '}
        <strong>Meal options</strong> row.
      </>,
      <>
        <strong>One meal per box</strong> — these are exactly what guests pick
        from.
      </>,
      <>
        No save button: <strong>changes save on their own</strong>.
      </>,
    ],
  },
  {
    n: 4,
    title: 'Share your link',
    blurb: 'One link for everyone. The code rides inside it.',
    length: '0:55',
    steps: [
      <>
        On the <strong>Replies</strong> step, find the{' '}
        <strong>Your guest link</strong> card and tap <strong>Copy link</strong>.
      </>,
      <>
        Tap <strong>Open</strong> beside it to see your page the way guests
        see it.
      </>,
      <>
        Send it anywhere — wedding website, texts, email.{' '}
        <strong>The code rides inside it.</strong>
      </>,
      <>
        A party lost theirs? Their own <strong>Copy link</strong> is on their
        card, on the Guests page.
      </>,
    ],
  },
  {
    n: 5,
    title: 'Watch the replies',
    blurb: "Who's in, who's out, who's still deciding.",
    length: '2:33',
    steps: [
      <>
        The <strong>Replies</strong> step shows the counts,{' '}
        <strong>Latest replies</strong>, and who's <strong>still to reply</strong>.
      </>,
      <>
        Tap <strong>Send a reminder to all</strong> — one round every 24 hours,
        to every waiting party with an email. Rounds keep working{' '}
        <strong>after the deadline</strong>.
      </>,
      <>
        The <strong>automatic reminder</strong> emails each waiting party{' '}
        <strong>once</strong>, in the last 7 days before the deadline.
      </>,
      <>
        The deadline is a due date, not a closing door:{' '}
        <strong>late replies still come in</strong> — and they count, even
        after you lock the count.
      </>,
    ],
  },
  {
    n: 6,
    title: 'Mark a reply by hand',
    blurb: 'For answers that arrive by phone or paper.',
    length: '1:01',
    steps: [
      <>
        Open the party's card.
      </>,
      <>
        Open <strong>Mark their reply</strong> — set each person attending or
        not, pick dinners.
      </>,
      <>
        <strong>Save.</strong> It counts everywhere, and no email is sent.
      </>,
    ],
  },
  {
    n: 7,
    title: 'Seat everyone',
    blurb: 'Tables first: open one, add a party, done.',
    length: '1:26',
    steps: [
      <>
        The top shows how many coming guests <strong>still need a seat</strong>.
        Tap a <strong>table</strong> to open it.
      </>,
      <>
        Tap <strong>Add</strong> to seat a <strong>whole party</strong>{' '}
        together. If a party won't fit, the screen says so.
      </>,
      <>
        Split a party with <strong>Move</strong> — one guest at a time.
      </>,
      <>
        <strong>Arrange room</strong> holds the floor plan. It{' '}
        <strong>saves as you go</strong>, and there's an <strong>Undo</strong>{' '}
        for the last change.
      </>,
    ],
  },
  {
    n: 8,
    title: 'Caterer numbers',
    blurb: 'One report with every count your caterer needs.',
    length: '1:16',
    steps: [
      <>
        Open <strong>Hand-offs</strong> and download the{' '}
        <strong>caterer sheet</strong>.
      </>,
      <>
        It carries the totals, <strong>adults and kids</strong>, every{' '}
        <strong>meal count</strong>, and every <strong>allergy by name</strong>.
      </>,
      <>
        Parties that replied since your last download are marked{' '}
        <strong>Changed since last export: Yes</strong>. The mark clears after
        the next download.
      </>,
      <>
        If a reply comes in after you've sent the caterer sheet,{' '}
        <strong>send it again</strong>.
      </>,
    ],
  },
  {
    n: 9,
    title: 'What your guests see',
    blurb: "Find your name, tap your meal, send. Show them it's easy.",
    length: '0:54',
    steps: [
      <>
        They tap your link and <strong>find their own name</strong> — no
        account, no code.
      </>,
      <>
        One screen: coming or not, <strong>tap a meal</strong>, add a dietary
        note, request a song.
      </>,
      <>
        <strong>Send replies</strong> — done in about a minute, on any phone.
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
          Nine short lessons, each a minute or so — a picture, three plain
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
                {`Lesson ${lesson.n} of 9`}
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
