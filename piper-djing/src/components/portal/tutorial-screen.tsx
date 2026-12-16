import type { ReactNode } from 'react'
import { MobileQuestionBar, PortalColumns } from './portal-chrome.tsx'

/* The seven-lesson portal tutorial Martin approved from the mockup on
   Nov 27, 2026: the same recipe as the RSVP tutorial — a drawn screen, three
   plain steps and a narrated video under a minute per lesson — but living
   inside the portal, in the portal's own dark theme. */
export const PORTAL_LESSONS: {
  n: number
  title: string
  blurb: string
  length: string
  steps: ReactNode[]
}[] = [
  {
    n: 1,
    title: 'Getting in',
    blurb:
      'Your passcode, your emailed link, and how this device remembers you.',
    length: '0:40',
    steps: [
      <>
        Open the <strong>link in your email</strong> from Piper, then type the{' '}
        <strong>passcode</strong> from the same email.
      </>,
      <>
        No passcode handy? On the same page, enter the{' '}
        <strong>email on your booking</strong> and we'll email you a sign-in
        link — tap the button in that email and you're in.
      </>,
      <>
        After that, this device <strong>remembers you</strong> — just open your
        link or the page. Your passcode <strong>never changes</strong>.
      </>,
    ],
  },
  {
    n: 2,
    title: 'Your plan in three steps',
    blurb: 'Details, music, timeline — the checklist runs the show.',
    length: '0:26',
    steps: [
      <>
        Your home page is a <strong>checklist</strong>: Your details, Your
        music, Your timeline.
      </>,
      <>
        The numbers are <strong>live</strong> — they count what you've answered
        as you go.
      </>,
      <>
        When all three are done, <strong>Review &amp; send</strong> lights up.
        You can peek at it any time.
      </>,
    ],
  },
  {
    n: 3,
    title: 'Your details',
    blurb: 'One screen of cards. Tap to answer — it saves as you type.',
    length: '0:28',
    steps: [
      <>
        Everything's on <strong>one screen</strong>, in cards. Tap a card to
        open it — it <strong>saves as you type</strong>.
      </>,
      <>
        The strip at the top, <strong>From your inquiry</strong>, is what you
        already told Piper. Check it; fix anything there.
      </>,
      <>
        Cards marked as <strong>extras</strong> are nice-to-haves — the count
        only tracks what matters.
      </>,
    ],
  },
  {
    n: 4,
    title: 'Your music',
    blurb: 'The vibe, must-play and do-not-play lists, and pasting a song link.',
    length: '0:47',
    steps: [
      <>
        Start with the <strong>vibe</strong>: tap the styles you like, then add
        how the room should feel, in your words.
      </>,
      <>
        <strong>Must play</strong> and <strong>Do not play</strong>: search for
        a song, or <strong>paste a Spotify or YouTube link</strong> and it
        fills itself in.
      </>,
      <>
        Stuck on a song spot? Tap <strong>Need a suggestion?</strong> for ideas.
      </>,
    ],
  },
  {
    n: 5,
    title: 'Your timeline',
    blurb: 'Every moment of the day, in order — drag, edit, or fold away.',
    length: '0:39',
    steps: [
      <>
        Tap a moment to open it — set the <strong>time at the top</strong>,
        then the song and details.
      </>,
      <>
        <strong>Drag a card</strong>, or use Move up / Move down, to change the
        order inside its part of the day.
      </>,
      <>
        Not having a moment? <strong>“Not part of our day”</strong> folds it
        away — and each section lets you add your own.
      </>,
    ],
  },
  {
    n: 6,
    title: 'Review & send',
    blurb: 'Check it over, send it to Martin — change things later if you need.',
    length: '0:58',
    steps: [
      <>
        Review shows your <strong>whole plan</strong> the way Martin sees it —
        read it through.
      </>,
      <>
        Tap <strong>send</strong> when you're happy. Martin builds your day
        from it.
      </>,
      <>
        Changed your mind after sending? Come back, edit, and{' '}
        <strong>send again</strong>.
      </>,
    ],
  },
  {
    n: 7,
    title: 'Your plan & invoice',
    blurb: 'The sheet Martin works from on the day, and paying your balance.',
    length: '0:56',
    steps: [
      <>
        <strong>Our plan</strong> is that same sheet, always up to date — print
        it for your planner or venue if you like.
      </>,
      <>
        Money lives on <strong>Payments</strong>, in the menu. It asks for
        your <strong>passcode once more</strong>, then shows what's paid,
        what's left, and when the balance is due.
      </>,
      <>
        Pay by <strong>card</strong> right there — or send an{' '}
        <strong>e-transfer</strong> and tap{' '}
        <strong>“I've sent an e-transfer”</strong>. Your{' '}
        <strong>invoice</strong> is under the menu's <strong>Invoice</strong>{' '}
        link.
      </>,
    ],
  },
]

function LessonRail() {
  return (
    <nav aria-label="Lessons">
      <ul className="grid gap-1">
        {PORTAL_LESSONS.map((lesson) => (
          <li key={lesson.n}>
            <a
              href={`#lesson-${lesson.n}`}
              className="flex min-h-11 items-baseline gap-3 rounded-[10px] px-2 text-[15px] hover:bg-[var(--field)]"
            >
              <span className="font-bold text-[var(--pink)]">{lesson.n}</span>
              <span>{lesson.title}</span>
              <span className="ml-auto text-[13px] text-[var(--text-faint)]">
                {lesson.length}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function TutorialScreen() {
  return (
    <PortalColumns
      railTitle="Tutorial"
      railSubtitle="Seven short lessons"
      rail={<LessonRail />}
    >
      <MobileQuestionBar
        section="Tutorial"
        subsection=""
        count="7 lessons"
        current="overview"
      />
      <p className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
        Tutorial
      </p>
      <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-[52px]">
        How your planner works
      </h1>
      <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
        Seven short lessons, each under a minute. Watch them in order, or jump
        to the one you need — everything is also written out in three steps.
      </p>
      <a
        href="#lesson-1"
        className="mt-6 flex min-h-[54px] items-center justify-center rounded-full bg-[var(--pink)] px-6 text-base font-bold text-[#0d0d0d]"
      >
        Start with lesson 1
      </a>

      <div className="mt-8 grid gap-3">
        {PORTAL_LESSONS.map((lesson) => (
          <a
            key={lesson.n}
            href={`#lesson-${lesson.n}`}
            className="flex items-center gap-4 rounded-[18px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-4 py-4"
          >
            <span className="portal-display text-[22px] text-[var(--pink)]">
              {lesson.n}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold">{lesson.title}</span>
              <span className="mt-0.5 block text-sm text-[var(--text-muted)]">
                {lesson.blurb}
              </span>
            </span>
            <span className="text-[13px] font-bold text-[var(--text-faint)]">
              {lesson.length}
            </span>
          </a>
        ))}
      </div>

      {PORTAL_LESSONS.map((lesson) => {
        const prev = PORTAL_LESSONS[lesson.n - 2]
        const next = PORTAL_LESSONS[lesson.n]
        return (
          <section
            key={lesson.n}
            id={`lesson-${lesson.n}`}
            aria-labelledby={`lesson-${lesson.n}-title`}
            className="mt-14 scroll-mt-6 border-t border-[var(--border)] pt-8"
          >
            <p className="text-[12px] font-bold tracking-[0.18em] text-[var(--pink)] uppercase">
              {`Lesson ${lesson.n} of 7`}
            </p>
            <h2
              id={`lesson-${lesson.n}-title`}
              className="portal-display mt-2 text-[28px] leading-[1.05]"
            >
              {lesson.title}
            </h2>
            <img
              src={`/portal-tutorial/lesson-${lesson.n}.png`}
              alt={`The ${lesson.title} screen, drawn simply`}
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
              poster={`/portal-tutorial/lesson-${lesson.n}.png`}
              className="mt-6 aspect-video w-full rounded-[14px] bg-black"
            >
              <source
                src={`/portal-tutorial/lesson-${lesson.n}.mp4`}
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

      <p className="mt-14 text-center text-sm text-[var(--text-muted)]">
        Stuck on anything? Say hello from your plan — Martin is happy to help.
      </p>
    </PortalColumns>
  )
}
