import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { PackageId } from '../../lib/crm/defaults.ts'
import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import { PACKAGE_CENTS } from '../../lib/piper/rules.ts'
import { DateChecker } from './date-checker.tsx'
import { LINKS, LOGO_ALT, LOGO_SRC, PORTRAIT_ALT, PORTRAIT_SRC } from './content.ts'

/**
 * The Album Sleeve homepage (M1 makeover, Martin's pick Dec 19, 2026,
 * built from the r9-m1 mockup with Claude's three fixes). The playlist
 * concept stays — readout, tracklist, play-button date checks — but the
 * page is shaped like a record release: the splatter logo as title art
 * on black above the booth photo as the cover, the readout under it,
 * the packages as the back-cover tracklist, the towns as the credits,
 * Todd's review set big, the venues compressed to a "Played at"
 * caption under the review (Dec 29, 2026), and a sticky play bar
 * that keeps the date check one tap away.
 *
 * Claude's fixes, baked in: the whole-day line sits in the readout at
 * lead size, not in the credits; the title art stands on black above
 * the photo and never overlays it; and the sticky bar's hide rule (it
 * shows only while no in-page play button and no footer is on screen)
 * means screen one always carries a date check — if the readout's play
 * button starts below the fold, the bar is there from the start.
 * Copy is Martin's ruled wording — short sentences, few dashes, no
 * claims the business can't back. Sections carry pb-0 so bp-pad's
 * shared bottom padding doesn't widen the set 20px rhythm.
 */

export const WHOLE_DAY_LINE =
  'One DJ for your whole day. Ceremony to last song.'
// The non-breaking space in "on time." keeps "time." from orphaning
// onto its own line under the whole-day line (Claude's layout fix,
// Dec 30, 2026).
export const MC_LINE =
  'I’m your MC too. Entrances, speech introductions and announcements, right on time.'
export const RATING_LINE = '5.0 on Google · 8 reviews'
export const TODD_BYLINE = 'Todd Munroe, reviewed Oct 13, 2026'
export const PLAYED_AT_LINE =
  'Played at: River’s Edge at the Arlington · Brantford Golf & Country Club · Polish Hall · Embee Gardens · Pearle Hotel & Spa · Earth to Table: The Farm · + many more'
export const CLOSING_LINE =
  'You get me from the first reply to the last song, and I follow up after your wedding.'

const TOWNS_LINE =
  'I’m Martin Piper, and I DJ weddings in Brantford, Hamilton, Cambridge, Paris, Woodstock, Burlington, Guelph, Oakville and Brant County.'

type Track = {
  id: PackageId
  num: string
  name: string
  /** The length line under the name. Each package carries only its own. */
  len: string
  hot?: boolean
}

const TRACKS: readonly Track[] = [
  {
    id: 'full',
    num: '01',
    name: 'The Main Event',
    len: 'Full day wedding package up to 1am',
    hot: true,
  },
  {
    id: 'reception',
    num: '02',
    name: 'The After Party',
    // Martin's ruling, Dec 19, 2026: The After Party starts at the
    // cocktail hour too — cocktail hour + reception, not dinner-only.
    len: 'Cocktails to last song',
  },
  {
    id: 'stag',
    num: '03',
    name: 'The Pre-Party',
    len: 'Stag and Doe',
  },
  {
    id: 'ceremony',
    num: '04',
    name: 'The Aisle',
    len: 'Ceremony only',
  },
]

const SMALL_ON_BLACK = 'text-sm leading-[1.4] text-[#a8a8a8]'

function PlayCheck({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex items-center gap-4 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neon"
      aria-label="Check a date"
    >
      <span
        aria-hidden="true"
        className="flex h-[60px] w-[60px] flex-none items-center justify-center rounded-full bg-neon"
      >
        <svg width="20" height="22" viewBox="0 0 20 22" aria-hidden="true">
          <polygon points="2,1 19,11 2,21" fill="#000" />
        </svg>
      </span>
      <span>
        <span className="block text-[20px] leading-[1.25] font-bold">
          Check a date
        </span>
        <span className={`mt-0.5 block ${SMALL_ON_BLACK}`}>
          Free · no commitment
        </span>
      </span>
    </button>
  )
}

/**
 * The sticky bar: one slim line pinned to the bottom of the screen —
 * "Your wedding · Piper P" on the left and a "Check a date" pill on
 * the right (Martin, Dec 20, 2026: the old two-line mini player with
 * the cover thumb was too tall). Two hide rules stack: Claude's
 * eligibility rule (the bar shows only while NO in-page play button
 * is visible and the footer is not on screen, so it never doubles up
 * an ask already in view) and, on mobile only, a scroll rule —
 * scrolling down slides it away, scrolling up brings it straight
 * back, so the date check is never more than one flick away. On
 * desktop the scroll rule never hides it. The page root carries
 * bottom padding (page.tsx) so the bar never covers content, and
 * the slide respects reduced motion.
 */
function StickyBar({ onOpen }: { onOpen: () => void }) {
  const [visible, setVisible] = useState(false)
  const [scrollHidden, setScrollHidden] = useState(false)
  useEffect(() => {
    const plays = document.querySelectorAll('[data-np-play]')
    const footer = document.querySelector('.home footer')
    if (plays.length === 0) return
    const seen = new Map<Element, boolean>()
    const update = () => {
      let anyPlay = false
      let footerSeen = false
      seen.forEach((isIntersecting, el) => {
        if (footer && el === footer) footerSeen = isIntersecting
        else if (isIntersecting) anyPlay = true
      })
      setVisible(!anyPlay && !footerSeen)
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        seen.set(entry.target, entry.isIntersecting)
      }
      update()
    })
    plays.forEach((el) => observer.observe(el))
    if (footer) observer.observe(footer)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let lastY = window.scrollY
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const y = window.scrollY
        if (window.innerWidth >= 768) {
          setScrollHidden(false)
        } else if (y > lastY + 6) {
          setScrollHidden(true)
        } else if (y < lastY - 2) {
          setScrollHidden(false)
        }
        lastY = y
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])
  const shown = visible && !scrollHidden
  return (
    <div
      data-np-bar
      aria-hidden={!shown}
      className={`fixed inset-x-0 bottom-0 z-50 flex h-11 items-center gap-3 border-t-2 border-neon bg-black px-4 transition-transform duration-200 motion-reduce:transition-none ${
        shown ? 'translate-y-0' : 'invisible translate-y-full'
      }`}
    >
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className="font-bold">Your wedding</span>{' '}
        <span className="text-[#a8a8a8]">· Piper P</span>
      </p>
      <button
        type="button"
        onClick={onOpen}
        aria-label="Check a date"
        tabIndex={shown ? 0 : -1}
        className="flex h-8 flex-none items-center rounded-full bg-neon px-3.5 text-[13px] font-bold text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon"
      >
        Check a date
      </button>
    </div>
  )
}

export function NowPlaying({
  reviews,
  packages = [],
  dialogRef,
  onCheckDate,
}: {
  reviews: PublicReview[]
  /** Desk package prices; the built-in prices stand in when empty. */
  packages?: PackageOffer[]
  dialogRef: RefObject<HTMLDialogElement | null>
  onCheckDate: () => void
}) {
  const priceFor = (id: PackageId) => {
    const cents =
      packages.find((item) => item.id === id)?.cents ?? PACKAGE_CENTS[id]
    return `$${Math.round(cents / 100).toLocaleString('en-CA')}`
  }
  const todd = reviews.find((review) => review.names === 'Todd Munroe')
  return (
    <>
      {/* The sleeve front: the eyebrow, the splatter title art on black
          above the cover, and the OG photo whole as the cover — the
          title art never overlays the photo. */}
      <section className="bp-pad pt-5 pb-0">
        <div className="mx-auto max-w-3xl">
          <h1 className="bp-k bp-pink">Brantford wedding DJ</h1>
          <div className="mt-3.5 flex justify-center">
            <img
              src={LOGO_SRC}
              alt={LOGO_ALT}
              width={600}
              height={412}
              fetchPriority="high"
              className="h-24 w-auto"
            />
          </div>
          <img
            src={PORTRAIT_SRC}
            alt={PORTRAIT_ALT}
            width={720}
            height={961}
            fetchPriority="high"
            className="mt-4 h-auto w-full"
          />
        </div>
      </section>

      {/* The readout under the cover: title, artist, the whole-day
          line at lead size, the label rows, and the play-button date
          check. */}
      <section className="bp-pad mt-4 pb-0">
        <div className="mx-auto max-w-3xl">
          <h2 className="font-display text-[30px] leading-[1.05] font-extrabold">
            Your wedding
          </h2>
          <p className="mt-0.5 text-[17px]">Piper P</p>
          <p className="mt-[5px] text-[20px] leading-[1.3]">
            {WHOLE_DAY_LINE}
          </p>
          {/* The MC line steps down from the lead: 17px in the readout
              label grey, tight under the whole-day line, with the
              wider gap before the Date row (Claude's layout fixes,
              ruled by Martin, Dec 30, 2026). */}
          <p className="mt-2 text-[17px] leading-[1.35] text-[#a8a8a8]">
            {MC_LINE}
          </p>
          <dl className="mt-[10px]">
            <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[12.5px] leading-[1.4] min-[400px]:gap-3">
              <dt className="text-[#a8a8a8]">Date</dt>
              <dd className="text-right font-semibold whitespace-nowrap">
                Yours to pick
              </dd>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[12.5px] leading-[1.4] min-[400px]:gap-3">
              <dt className="text-[#a8a8a8]">Rating</dt>
              <dd className="text-right font-semibold whitespace-nowrap">
                {RATING_LINE}
              </dd>
            </div>
          </dl>
          <div data-np-play className="mt-4">
            <PlayCheck onOpen={onCheckDate} />
          </div>
        </div>
      </section>

      {/* The back cover: the packages as a tracklist. */}
      <section
        id="packages"
        aria-labelledby="np-packages-title"
        className="bp-pad mt-5 pb-0 scroll-mt-24"
      >
        <div className="mx-auto max-w-3xl">
          <h2
            id="np-packages-title"
            className="text-[28px] leading-[1.15] font-bold"
          >
            Packages
          </h2>
          <div className="mt-3">
            {TRACKS.map((track, index) => (
              <div
                key={track.id}
                className={
                  track.hot
                    ? 'mx-[-14px] flex gap-3 bg-neon px-[14px] py-[11px] text-black'
                    : `flex gap-3 py-[9px] ${index > 0 ? 'border-t border-[#a8a8a8]/35' : ''}`
                }
              >
                <TrackBody track={track} price={priceFor(track.id)} />
              </div>
            ))}
            {/* What's included is the tracklist's last row (Martin's
                ruling, Dec 19, 2026): same row shape, number column left
                empty, the whole row the link to the Weddings page. */}
            <Link
              to="/weddings"
              className="flex min-h-11 items-center gap-3 border-t border-[#a8a8a8]/35 py-[9px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neon"
            >
              <span aria-hidden="true" className="w-[46px] flex-none" />
              <span className="text-[20px] leading-[1.25] font-semibold text-neon">
                What’s included
              </span>
            </Link>
            {/* The RSVP note: a sleeve-note paragraph under the
                tracklist, not a track of its own — aligned to the
                track text column, in the scope-line grey, with the
                RSVP site itself the link (homepage gap check,
                Dec 30, 2026). The credits section's own top margin
                keeps the gap below it wider than the one above. */}
            <p className="mt-[14px] ml-[58px] text-[16px] leading-[1.45] text-[#a8a8a8]">
              The Main Event and The After Party come with{' '}
              <Link
                to="/rsvp"
                className="text-neon underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neon"
              >
                my RSVP site
              </Link>
              . Guests reply online, pick their meals and request songs.
            </p>
          </div>
        </div>
      </section>

      {/* The credits: the towns and the association line in small type,
          under their own hairline. The whole-day line is NOT here — it
          sits in the readout (Claude's fix). */}
      <section className="bp-pad mt-5 pb-0">
        <div className="mx-auto max-w-3xl border-t border-[#a8a8a8]/35 pt-2.5">
          <p className={SMALL_ON_BLACK}>{TOWNS_LINE}</p>
          <p className={`mt-[5px] ${SMALL_ON_BLACK}`}>
            Member, Canadian Professional DJ Association
          </p>
        </div>
      </section>

      {/* One review, set big and standing plain — no label over it;
          the quote and its byline speak for themselves. */}
      {todd ? (
        <section id="reviews" className="bp-pad mt-5 pb-0 scroll-mt-24">
          <div className="mx-auto max-w-3xl">
            <blockquote className="text-[23px] leading-[1.35] font-semibold">
              {`“${todd.quote}”`}
            </blockquote>
            <p className={`mt-1.5 ${SMALL_ON_BLACK}`}>{TODD_BYLINE}</p>
            <a
              href={LINKS.review}
              target="_blank"
              rel="noreferrer"
              className="mt-2.5 inline-block text-[17px] font-semibold text-neon focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neon"
            >
              Read them on Google
            </a>
            <p className={`mt-2 ${SMALL_ON_BLACK}`}>{PLAYED_AT_LINE}</p>
          </div>
        </section>
      ) : null}

      {/* The close: the single commitment line standing plain, the
          splatter divider after it, then the matching play-control
          close. */}
      <section className="bp-pad mt-5 pb-0">
        <div className="mx-auto max-w-3xl">
          <p className="text-[20px] leading-[1.3] font-semibold">
            {CLOSING_LINE}
          </p>
          <div className="mt-4 flex justify-center" aria-hidden="true">
            <img
              src={LOGO_SRC}
              alt=""
              className="h-16 w-auto"
              loading="lazy"
            />
          </div>
          <div data-np-play className="mt-3">
            <PlayCheck onOpen={onCheckDate} />
          </div>
          <a
            href={`mailto:${LINKS.email}`}
            className="mt-3 inline-block text-[17px] font-semibold text-neon focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neon"
          >
            {LINKS.email}
          </a>
        </div>
      </section>

      {/* The sticky play bar (see StickyBar): the date check stays one
          tap away between the in-page play buttons. */}
      <StickyBar onOpen={onCheckDate} />

      {/* The real date checker, in a dialog the play buttons open. */}
      <dialog
        ref={dialogRef}
        aria-label="Check a date"
        className="m-auto w-[min(30rem,calc(100vw-2rem))] border-0 bg-transparent p-0 backdrop:bg-black/80"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close()
        }}
      >
        <div className="relative">
          <DateChecker embedded />
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="absolute top-2 right-2 flex h-10 w-10 items-center justify-center text-lg text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      </dialog>
    </>
  )
}

function TrackBody({ track, price }: { track: Track; price: string }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`w-[46px] flex-none font-display text-[28px] leading-[1.25] font-extrabold ${
          track.hot ? 'text-black' : 'text-neon'
        }`}
      >
        {track.num}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[20px] leading-[1.25] font-bold">{track.name}</p>
        <p
          className={`mt-[3px] ${track.hot ? 'text-sm leading-[1.4] text-black' : SMALL_ON_BLACK}`}
        >
          {track.len}
        </p>
      </div>
      <p className="text-right text-[20px] leading-[1.25] font-bold">{price}</p>
    </>
  )
}
