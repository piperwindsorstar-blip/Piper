import { Link, createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { RsvpLogo } from '../../components/rsvp/shell.tsx'
import { rsvpHead } from '../../lib/rsvp/head.ts'

export const Route = createFileRoute('/rsvp/seating-tutorial')({
  head: () =>
    rsvpHead(
      'Table Chart Maker Tutorial · DJ Piper P',
      true,
      '/rsvp/seating-tutorial',
    ),
  component: SeatingTutorial,
})

/* The six-lesson table chart maker series: seating gets its own public
   page (Martin, Dec 18, 2026), in the RSVP tutorial's style — the same
   graphic the video opens on, three plain steps, a short narrated video.
   Linked from the Seating step in Manage and from the RSVP tutorial.
   Scripts approved by Martin Dec 18–19, 2026; produced Dec 19, 2026. */
const LESSONS: {
  n: number
  title: string
  blurb: string
  length: string
  steps: ReactNode[]
}[] = [
  {
    n: 1,
    title: 'Tables first',
    blurb: 'Your tables, your counts — seating starts here.',
    length: '0:51',
    steps: [
      <>
        Open <strong>Seating</strong>. The top counts it for you:{' '}
        <strong>
          how many coming guests are seated, and how many still need a seat
        </strong>
        . Only guests who said they're coming can be seated.
      </>,
      <>
        Tap <strong>+ Add a table</strong> for each table your venue gives
        you. A table holds <strong>up to 30 seats</strong>.
      </>,
      <>
        Tap a table to open it — that's where the seating happens.
      </>,
    ],
  },
  {
    n: 2,
    title: 'Seat a party',
    blurb: "Parties sit together — and when one won't fit, the screen helps.",
    length: '1:04',
    steps: [
      <>
        Open a table, find the party in the list, and tap{' '}
        <strong>Add to</strong> that table — the{' '}
        <strong>whole party sits together</strong>.
      </>,
      <>
        If they won't fit, the screen says so:{' '}
        <strong>“Won't fit here — only 3 seats free here”</strong> — and if
        another table has room, it <strong>names that table</strong>.
      </>,
      <>
        Your ways out: make the table bigger with{' '}
        <strong>Change size</strong> (up to 30 seats), or tap{' '}
        <strong>Seat some of them now</strong> and place the rest at another
        table.
      </>,
    ],
  },
  {
    n: 3,
    title: 'Split & move',
    blurb: "One guest at a time — by button, or by dragging their name.",
    length: '0:50',
    steps: [
      <>
        To split a party, open the table they're on and use{' '}
        <strong>Move</strong> — it sends <strong>one guest at a time</strong>{' '}
        to another table.
      </>,
      <>
        Or <strong>drag the guest's name</strong>: press, pull it to the new
        table, let go. It works with a mouse or a finger.
      </>,
      <>
        A plus-one whose name you don't know yet still takes a seat — they sit
        as <strong>“Guest”</strong> until their name comes in.
      </>,
    ],
  },
  {
    n: 4,
    title: 'Arrange the room',
    blurb: 'The floor plan: your tables, laid out like your venue.',
    length: '0:50',
    steps: [
      <>
        Tap <strong>Arrange room</strong> for the floor plan.
      </>,
      <>
        <strong>Drag tables</strong> to where they'll sit in your venue. Tap a
        table to change its <strong>shape, size or seats</strong>.
      </>,
      <>
        You can seat from here, too: <strong>tap a guest, then tap their
        table</strong> — or drag a name onto a seat.{' '}
        <strong>It saves as you go</strong> — close it whenever; it's kept.
      </>,
    ],
  },
  {
    n: 5,
    title: 'Fixing mistakes',
    blurb: 'Undo, unseat, resize — nothing here is permanent.',
    length: '1:01',
    steps: [
      <>
        Changed your mind? Tap <strong>↩ Undo last change</strong> — it takes
        back the last thing you did.
      </>,
      <>
        To unseat someone, open their table and tap them again — the screen
        asks you to <strong>tap again to confirm</strong>, and they go back to{' '}
        <strong>Still need a seat</strong>.
      </>,
      <>
        A table won't shrink under the people sitting at it: the screen tells
        you how many to move first, in so many words —{' '}
        <strong>
          “8 guests sit at Table 2. Move 2 before making it 6 seats.”
        </strong>
      </>,
    ],
  },
  {
    n: 6,
    title: 'Print & hand off',
    blurb: 'The seating chart and escort cards, ready for the day.',
    length: '0:56',
    steps: [
      <>
        In <strong>Hand-offs</strong>, the <strong>Seating chart</strong>{' '}
        downloads the whole room — table, seat, party, guest, meal — or tap{' '}
        <strong>Print</strong> to print the chart itself. Anyone still
        unseated is listed last.
      </>,
      <>
        The <strong>Escort cards</strong> file gives each guest's name and
        table, ready to print for the door.
      </>,
      <>
        Seated someone new? <strong>Download again</strong> — every file is
        made fresh when you tap, so the copy you hand over is the current one.
      </>,
    ],
  },
]

function SeatingTutorial() {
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
          <p className="text-sm text-[var(--text-muted)]">
            Table Chart Maker Tutorial
          </p>
        </div>
        <p className="mt-10 text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
          Tutorial
        </p>
        <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-[52px]">
          Seating, step by step.
        </h1>
        <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
          Six short lessons on the table chart maker — a picture, three plain
          steps, and a narrated video. Start with your tables; the parties
          sit themselves from there.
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
                {`Lesson ${lesson.n} of 6`}
              </p>
              <h2
                id={`lesson-${lesson.n}-title`}
                className="portal-display mt-2 text-[28px] leading-[1.05]"
              >
                {lesson.title}
              </h2>
              <img
                src={`/seating-tutorial/lesson-${lesson.n}.png`}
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
                poster={`/seating-tutorial/lesson-${lesson.n}.png`}
                className="mt-6 aspect-video w-full rounded-[14px] bg-black"
              >
                <source
                  src={`/seating-tutorial/lesson-${lesson.n}.mp4`}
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
          <h2 className="portal-display text-3xl">New to the RSVP page?</h2>
          <p className="mt-2 max-w-xl leading-relaxed text-[var(--text-muted)]">
            The main tutorial walks the whole RSVP — guests, replies,
            reminders and hand-offs — in eleven short lessons.
          </p>
          <p className="mt-5">
            <Link
              to="/rsvp/tutorial"
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--pink)] px-6 text-sm font-bold text-[#0d0d0d]"
            >
              Watch the RSVP tutorial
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
