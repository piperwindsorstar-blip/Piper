import type { ReactNode } from 'react'
import { MobileQuestionBar, PortalColumns } from './portal-chrome.tsx'

/* The eight-lesson portal tutorial: the same recipe as the RSVP tutorial —
   a drawn screen, three plain steps and a narrated video per lesson — but
   living inside the portal, in the portal's own dark theme. Scripts
   approved by Martin Dec 18–19, 2026; produced Dec 19, 2026 against the
   live product (phased home, songs for the moments, drafts-until-Send). */
export const PORTAL_LESSONS: {
  n: number
  title: string
  blurb: string
  length: string
  steps: ReactNode[]
  note?: string
}[] = [
  {
    n: 1,
    title: 'Getting in',
    blurb:
      'Your passcode, your emailed link, and how this device remembers you.',
    length: '0:44',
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
    title: 'Your plan, phase by phase',
    blurb:
      'The checklist runs the show — and home changes shape as the day gets close.',
    length: '1:23',
    steps: [
      <>
        Home opens on <strong>Overview</strong>: your countdown, how much is{' '}
        <strong>planned</strong>, and a <strong>finish-by</strong> date — with{' '}
        <strong>Your plan in three steps</strong> below it:{' '}
        <strong>Your details</strong>, <strong>Your music</strong>,{' '}
        <strong>Your timeline</strong>. Each step counts its{' '}
        <strong>essentials</strong> — “4 of 9 essentials” — and the step
        you're on lights up.
      </>,
      <>
        In the <strong>last 14 days</strong>, a new card leads the page:{' '}
        <strong>Here's your day as Martin has it</strong>. Check it over and
        tap <strong>Looks right</strong> — or{' '}
        <strong>Something's changed</strong> if a fact is off.
      </>,
      <>
        In the <strong>last 7 days</strong>, home becomes your wedding-week
        page: <strong>Here's your day</strong> — the day itself up top, your
        DJ, and one tap to <strong>Message Martin</strong>.
      </>,
    ],
  },
  {
    n: 3,
    title: 'Event details',
    blurb: 'One screen of cards. Tap to answer — it saves as you type.',
    length: '1:13',
    steps: [
      <>
        Open <strong>Event details</strong> — the{' '}
        <strong>Your details</strong> step on your home checklist.
        Everything's on <strong>one screen</strong>, in cards. Tap a card to
        open it — it <strong>saves as you type</strong>.
      </>,
      <>
        The strip at the top, <strong>From your inquiry</strong>, is what you
        already told Piper. Check it; fix anything there.
      </>,
      <>
        Only the <strong>essentials</strong> count toward your plan; the rest
        are nice to have. And if you booked ceremony music only —{' '}
        <strong>The Aisle</strong> — your portal is a shorter set of cards,
        made for the ceremony.
      </>,
    ],
  },
  {
    n: 4,
    title: 'Your music',
    blurb: 'The vibe, must-play and do-not-play lists, and pasting a song link.',
    length: '1:02',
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
        Stuck on a song spot? Tap <strong>Need a Suggestion?</strong> for
        ideas. Each list holds <strong>200 songs</strong> — fill one and the
        screen says so: “That's 200 songs, the most this list holds. Take one
        off to add another.”
      </>,
    ],
  },
  {
    n: 5,
    title: 'Songs for the moments',
    blurb:
      'The songs that belong to a moment — arrivals, cocktails, entrances, parent dances.',
    length: '1:14',
    steps: [
      <>
        Moments carry their own song spots. Open{' '}
        <strong>Guest arrival &amp; seating</strong> or{' '}
        <strong>Cocktail hour</strong> on your timeline and you'll find{' '}
        <strong>“Any songs you'd love to hear?”</strong> — those are extras;
        they don't count toward your essentials.
      </>,
      <>
        The <strong>First parent dance</strong> and{' '}
        <strong>Second parent dance</strong> ask for the song{' '}
        <strong>and who's dancing</strong> — add their names, and the{' '}
        <strong>names print</strong> on your plan.
      </>,
      <>
        <strong>Special playlists</strong> are lists of your own for a part of
        the day — a dinner set, a cocktail set: paste a playlist link, or type
        the songs out. Fill them and the screen says: “Your special playlists
        are full. Take one off to add another.”
      </>,
    ],
  },
  {
    n: 6,
    title: 'Your timeline',
    blurb: 'Every moment of the day, in order — drag, edit, or fold away.',
    length: '1:04',
    steps: [
      <>
        Your moments run in the order of the day, grouped into{' '}
        <strong>Ceremony</strong>, <strong>Cocktail hour</strong>,{' '}
        <strong>Reception</strong> and <strong>Dancing</strong>. Tap a moment
        to open it — set the <strong>time at the top</strong>, then the song
        and details.
      </>,
      <>
        <strong>Drag a card</strong>, or use Move up / Move down, to change
        the order inside its part of the day.
      </>,
      <>
        Not having a moment? <strong>“Not part of our day”</strong> folds it
        away — and each section lets you add your own.
      </>,
    ],
  },
  {
    n: 7,
    title: 'Review & send',
    blurb:
      'Check it over, send it to Martin — and know what sending actually does.',
    length: '1:03',
    steps: [
      <>
        Review shows your <strong>whole plan</strong> the way Martin sees it —
        read it through. Tap <strong>Send my plan</strong> when you're happy;
        sending locks your plan so Piper can build your night from it.
      </>,
      <>
        Changed your mind after sending? Come back and edit — but an edit is a{' '}
        <strong>draft</strong> until you send again.{' '}
        <strong>
          Nothing reaches Martin, and the counts on your home page don't move,
          until you do.
        </strong>
      </>,
      <>
        Send again, and the new version is the one Martin works from.
      </>,
    ],
    note: 'One update since recording: your plan locks when you send it. Need a change after sending? Tap Request a change on your plan page and say what should change.',
  },
  {
    n: 8,
    title: 'Your plan & invoice',
    blurb: 'The sheet Martin works from on the day, and paying your balance.',
    length: '0:57',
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
      railSubtitle="Eight short lessons"
      rail={<LessonRail />}
    >
      <MobileQuestionBar
        section="Tutorial"
        subsection=""
        count="8 lessons"
        current="overview"
      />
      <p className="text-[13px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
        Tutorial
      </p>
      <h1 className="portal-display mt-3 text-[32px] leading-[1.02] min-[1024px]:text-[52px]">
        How your planner works
      </h1>
      <p className="mt-4 max-w-[600px] text-lg text-[var(--text-muted)]">
        Eight short lessons, each a minute or so. Watch them in order, or jump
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
              {`Lesson ${lesson.n} of 8`}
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
            {lesson.note ? (
              <p className="mt-4 rounded-[14px] border border-[var(--border)] bg-[var(--pink-tint)] px-4 py-3 text-[15px] leading-relaxed">
                {lesson.note}
              </p>
            ) : null}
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
