import { Link } from '@tanstack/react-router'
import type { RefObject } from 'react'
import type { PackageId } from '../../lib/crm/defaults.ts'
import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import { PACKAGE_CENTS } from '../../lib/piper/rules.ts'
import { DateChecker } from './date-checker.tsx'
import { LINKS, LOGO_SRC, PORTRAIT_ALT, PORTRAIT_SRC } from './content.ts'

/**
 * The NP2 "Tracklist" homepage (Martin's pick, Dec 18–19, 2026; built from
 * the approved true mockup homepage-np2-final-2026-12-18.pdf). One calm
 * column: the booth readout with the OG photo whole, the play-button date
 * check, the packages as a tracklist, one review standing plain, the
 * venues, and the two commitment lines over a matching play-control close.
 * Copy is Martin's ruled wording — short sentences, few dashes, no claims
 * the business can't back.
 *
 * The T2-trimmed pass (Dec 19, 2026, Claude's critique, Martin's ruling)
 * compresses the rhythm to the r8 takes (20px section gaps, heading to
 * content ~12px) and keeps exactly three pink devices: the bigger track
 * numbers, the pink rule under the header (in page.tsx), and the pink
 * band behind the commitment lines — with the splatter logo standing as
 * a divider just before the band. Sections carry pb-0 so bp-pad's shared
 * bottom padding doesn't silently widen the gaps past the set rhythm.
 */

export const WHOLE_DAY_LINE =
  'One DJ for your whole day. Ceremony to last song.'
export const RATING_LINE = '5.0 on Google · 8 reviews'
export const PLANNING_LINE =
  'Includes a planning call, a written timeline and your must-play and do-not-play lists.'
export const TODD_BYLINE = 'Todd Munroe, reviewed Oct 13, 2026'

const TOWNS_LINE =
  'I’m Martin Piper, and I DJ weddings in Brantford, Hamilton, Cambridge, Paris, Woodstock, Burlington, Guelph, Oakville and Brant County.'

/** The six venues, as listed in the approved mockup. */
const VENUES = [
  'River’s Edge at the Arlington',
  'Brantford Golf & Country Club',
  'Polish Hall',
  'Embee Gardens',
  'Pearle Hotel & Spa',
  'Earth to Table: The Farm',
] as const

type Track = {
  id: PackageId
  num: string
  name: string
  /** The length line under the name. Each package carries only its own. */
  len: string
  /**
   * Martin's ruling, Dec 19, 2026: the planning line goes on The Main
   * Event, The Pre-Party and The Aisle — not The After Party.
   */
  planning: boolean
  hot?: boolean
}

const TRACKS: readonly Track[] = [
  {
    id: 'full',
    num: '01',
    name: 'The Main Event',
    len: 'Full day. Dance floor lighting included.',
    planning: true,
    hot: true,
  },
  {
    id: 'reception',
    num: '02',
    name: 'The After Party',
    // Martin's ruling, Dec 19, 2026: The After Party starts at the
    // cocktail hour too — cocktail hour + reception, not dinner-only.
    len: 'Cocktails to last song',
    planning: false,
  },
  {
    id: 'stag',
    num: '03',
    name: 'The Pre-Party',
    len: 'Stag and doe',
    planning: true,
  },
  {
    id: 'ceremony',
    num: '04',
    name: 'The Aisle',
    len: 'Ceremony, paid in full',
    planning: true,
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
      {/* The readout: the OG photo whole, exactly as it is. */}
      <section className="bp-pad pt-5 pb-0">
        <div className="mx-auto max-w-3xl">
          <p className="bp-k bp-pink">Brantford wedding DJ</p>
          <div className="mt-3 flex items-start gap-3 min-[400px]:gap-4">
            <img
              src={PORTRAIT_SRC}
              alt={PORTRAIT_ALT}
              width={720}
              height={961}
              fetchPriority="high"
              className="h-auto w-[108px] flex-none min-[400px]:w-[124px] sm:w-[150px]"
            />
            <div className="min-w-0">
              <h1 className="font-display text-[27px] leading-[1.05] font-extrabold">
                Your wedding
              </h1>
              <p className="mt-0.5 text-[17px]">Piper P</p>
              <p className="mt-[5px] text-[17px] leading-[1.4]">
                {WHOLE_DAY_LINE}
              </p>
              <dl className="mt-1.5">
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
            </div>
          </div>
          <div className="mt-4">
            <PlayCheck onOpen={onCheckDate} />
          </div>
          <p className="mt-3 text-[17px] leading-[1.42]">{TOWNS_LINE}</p>
          <p className={`mt-1.5 ${SMALL_ON_BLACK}`}>
            Member, Canadian Professional DJ Association
          </p>
        </div>
      </section>

      {/* The packages as a tracklist. */}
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
              <span aria-hidden="true" className="w-[34px] flex-none" />
              <span className="text-[20px] leading-[1.25] font-semibold text-neon">
                What’s included
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* One review, standing plain — clearly past the packages section. */}
      {todd ? (
        <section id="reviews" className="bp-pad mt-5 pb-0 scroll-mt-24">
          <div className="mx-auto max-w-3xl border-t border-white/10 pt-2.5">
            <blockquote className="text-[17px] leading-[1.42]">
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
          </div>
        </section>
      ) : null}

      <section aria-labelledby="np-venues-title" className="bp-pad mt-5 pb-0">
        <div className="mx-auto max-w-3xl">
          <h2 id="np-venues-title" className="bp-k bp-pink">
            Venues I’ve played
          </h2>
          <div className="mt-2">
            {VENUES.map((venue) => (
              <p key={venue} className="mt-[5px] text-[17px] leading-[1.42]">
                {venue}
              </p>
            ))}
          </div>
        </div>
      </section>

      {/* The splatter divider: the real logo asset standing alone,
          never behind text, just before the commitment band. */}
      <div className="bp-pad mt-5 pb-0" aria-hidden="true">
        <div className="mx-auto flex max-w-3xl justify-center">
          <img src={LOGO_SRC} alt="" className="h-16 w-auto" loading="lazy" />
        </div>
      </div>

      {/* The two commitment lines on their pink band, and the matching
          play-control close. */}
      <section className="bp-pad mt-5 pb-0">
        <div className="mx-auto max-w-3xl">
          <div className="mx-[-14px] bg-neon px-[14px] py-[13px] text-black">
            <p className="text-[20px] leading-[1.3] font-semibold">
              I reply personally within one business day.
            </p>
            <p className="mt-2.5 text-[20px] leading-[1.3] font-semibold">
              I follow up after your wedding.
            </p>
          </div>
          <div className="mt-4">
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
        className={`w-[34px] flex-none font-display text-[22px] leading-[1.25] font-extrabold ${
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
        {track.planning ? (
          <p
            className={`mt-[5px] ${track.hot ? 'text-sm leading-[1.4] text-black' : SMALL_ON_BLACK}`}
          >
            {PLANNING_LINE}
          </p>
        ) : null}
      </div>
      <p className="text-right text-[20px] leading-[1.25] font-bold">{price}</p>
    </>
  )
}
