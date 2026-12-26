import { Link } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'
import { Fragment } from 'react'
import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import type {
  GoogleReviews,
  ReviewDisplay,
} from '../../lib/crm/google-reviews.ts'
import { PACKAGE_CENTS } from '../../lib/piper/rules.ts'
import { publicUrl } from '../../lib/crm/safe-origin.ts'
import { professionalServiceJsonLd } from '../../lib/seo.ts'
import { GoogleReviewsSection } from '../google-reviews.tsx'
import { CHECKLIST, TIERS, TRUST } from './content.ts'
import { DateCalendarDialog } from './date-calendar.tsx'
import { DateCheckForm } from './date-check-form.tsx'
import { DateDraftProvider, useDateDraft } from './date-draft.tsx'
import { Faq } from './faq.tsx'
import { Header } from './header.tsx'
import { Process } from './process.tsx'
import { Reviews } from './reviews.tsx'
import { SiteFooter } from './site-footer.tsx'
import { StickyBookBar } from './sticky-book-bar.tsx'
import type { Town, TownTheme } from './towns.ts'

const TIER_IDS = ['full', 'reception', 'stag', 'ceremony'] as const

/**
 * The evidence band's testimonial: Todd Munroe's Google review, verbatim
 * from the review record, under the byline the homepage runs (TODD_BYLINE
 * on the home page, plus the Google credit). It stands on the five town
 * pages that have no played venues to list.
 */
const EVIDENCE_QUOTE =
  'Martin was an amazing day from start to finish. Great timing on the entrance, great crowd involvement, amazing music selection. We got married in 2024 and would definitely have Martin back for future events.'
const EVIDENCE_BYLINE = 'Todd Munroe, reviewed Oct 13, 2026 · Google review'

/**
 * Martin himself and one real review, for the towns with no venue list:
 * the cropped booth photo (head and shoulders, the laptop and its PYNX
 * wordmark cropped out, Martin's ruling Dec 25, 2026), three plain
 * sentences, and Todd Munroe's review in the pull quote styling.
 */
function EvidenceBand() {
  return (
    <section className="town-evidence">
      <div className="town-evidence__inner">
        <p className="town-eyebrow">Meet Martin</p>
        <div className="town-evidence__top">
          <figure className="town-evidence__photo">
            <img
              src="/photos/dj-piper-at-the-booth-crop.jpg"
              alt="Martin Piper at the booth, headphones on"
            />
            <figcaption>
              Martin at the booth, where you will find him on the night.
            </figcaption>
          </figure>
          <div className="town-evidence__intro">
            <p>
              <b>Martin Piper is Piper P Wedding DJ</b>, based in Brantford.
            </p>
            <p>
              You deal with him personally the whole way, from the planning
              meeting to the last song.
            </p>
            <p>He runs the whole day himself, ceremony to last song.</p>
          </div>
        </div>
        <figure className="town-evidence__quote">
          <div className="town-evidence__stars" aria-label="5 out of 5 stars">
            ★★★★★
          </div>
          <blockquote>{`“${EVIDENCE_QUOTE}”`}</blockquote>
          <figcaption className="town-evidence__byline">
            {EVIDENCE_BYLINE}
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

/** A button that opens the date calendar, in the town page's own styling. */
function TownCheckButton({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  const { openCalendar } = useDateDraft()
  return (
    <button type="button" onClick={openCalendar} className={className}>
      {children}
    </button>
  )
}

/** The escarpment ridge and waterfall drops, Hamilton's divider motif. */
function EscarpmentDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 10 H120 L138 24 H235 L252 36 H330 L346 46 H390"
        fill="none"
        style={{ stroke: 'var(--town-steel)' }}
        strokeWidth="2.5"
      />
      <path
        d="M0 20 H104 L124 34 H214 L232 46 H390"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
      <path
        d="M150 26 v14 M158 26 v9 M310 38 v8"
        style={{ stroke: 'var(--town-steel)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Paris's divider motif: the Grand River bending through town. */
function RiverDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 16 C 60 6, 110 36, 185 24 S 320 10, 390 22"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="2.5"
      />
      <path
        d="M0 34 C 70 24, 130 48, 205 38 S 330 28, 390 40"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Cambridge's divider motif: the stone arches of old Galt. */
function ArchDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M14 44 V32 A26 20 0 0 1 66 32 V44 M104 44 V32 A26 20 0 0 1 156 32 V44 M194 44 V32 A26 20 0 0 1 246 32 V44 M284 44 V32 A26 20 0 0 1 336 32 V44"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="2.2"
      />
      <path
        d="M0 48 H390"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Woodstock's divider motif: a barn roofline on the concession road. */
function BarnDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 42 H96 L122 22 H168 L186 10 H202 L220 22 H262 L288 42 H390"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="2.5"
      />
      <path
        d="M0 47 H390"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Burlington's divider motif: the Lake Ontario shoreline. */
function ShoreDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 24 Q 33 14, 65 24 T 130 24 T 195 24 T 260 24 T 325 24 T 390 24"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="2.5"
      />
      <path
        d="M0 37 Q 33 29, 65 37 T 130 37 T 195 37 T 260 37 T 325 37 T 390 37"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Guelph's divider motif: coursed limestone, joints staggered. */
function LimestoneDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 14 H390 M0 28 H390 M70 14 V28 M170 14 V28 M280 14 V28 M120 28 V42 M230 28 V42 M335 28 V42"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="1.8"
      />
      <path
        d="M0 42 H390"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Oakville's divider motif: harbour waves. */
function WavesDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 18 Q 24 6, 49 18 T 98 18 T 147 18 T 196 18 T 245 18 T 294 18 T 343 18 T 392 18"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="2.5"
      />
      <path
        d="M0 36 Q 24 26, 49 36 T 98 36 T 147 36 T 196 36 T 245 36 T 294 36 T 343 36 T 392 36"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Kitchener-Waterloo's divider motif: the twin city skyline. */
function SkylineDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 46 H28 V30 H52 V16 H74 V34 H106 V24 H134 V8 H156 V26 H188 V34 H220 V18 H246 V30 H280 V22 H308 V36 H390"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="2.5"
      />
      <path
        d="M0 50 H390"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Niagara's divider motif: vineyard rows running to the escarpment. */
function VinesDivider() {
  return (
    <svg
      className="town-ridge"
      viewBox="0 0 390 52"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M8 50 L168 18 M84 50 L182 18 M158 50 L196 18 M232 50 L210 18 M306 50 L224 18 M382 50 L238 18"
        fill="none"
        style={{ stroke: 'var(--town-panel)' }}
        strokeWidth="2.2"
      />
      <path
        d="M0 18 H390"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
      <path
        d="M120 33 h14 M196 30 h14 M262 33 h14"
        fill="none"
        style={{ stroke: 'var(--town-accent)' }}
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** The town's divider art above its local section, by motif. */
function MotifDivider({ motif }: { motif: TownTheme['motif'] }) {
  switch (motif) {
    case 'escarpment':
      return <EscarpmentDivider />
    case 'river':
      return <RiverDivider />
    case 'arch':
      return <ArchDivider />
    case 'barn':
      return <BarnDivider />
    case 'shore':
      return <ShoreDivider />
    case 'limestone':
      return <LimestoneDivider />
    case 'waves':
      return <WavesDivider />
    case 'skyline':
      return <SkylineDivider />
    case 'vines':
      return <VinesDivider />
    default:
      return null
  }
}

/** Thin waterfall lines down the edge of the local panel (escarpment motif). */
function FallsLines() {
  return (
    <svg
      className="town-falls"
      width="30"
      height="100%"
      viewBox="0 0 30 400"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M6 0 v400 M15 0 v400 M24 0 v400"
        style={{ stroke: 'var(--town-accent-bright)' }}
        strokeWidth="1"
      />
    </svg>
  )
}

/**
 * The weddings page, told for one town, in the town page design
 * (Dec 25, 2026): the ivory wedding family with the town's own colours and
 * motif. Every town runs the short structure: no process or reviews
 * sections, and its own questions only.
 */
export function TownPage({
  town,
  reviews,
  packages,
  google = null,
  display = 'both',
}: {
  town: Town
  reviews: PublicReview[]
  packages: PackageOffer[]
  google?: GoogleReviews | null
  display?: ReviewDisplay
}) {
  const googleShown = Boolean(google && google.reviews.length > 0)
  const showMine = display !== 'google' || !googleShown
  const theme = town.theme
  const themeVars = {
    '--town-panel': theme.panel,
    '--town-panel-soft': theme.panelSoft,
    '--town-panel-line': theme.panelLine,
    '--town-accent': theme.accent,
    '--town-accent-bright': theme.accentBright,
    '--town-accent-soft': theme.accentSoft,
    '--town-accent-soft-ink': theme.accentSoftInk,
    '--town-accent-soft-eyebrow': theme.accentSoftEyebrow,
    '--town-on-panel': theme.onPanel,
    '--town-on-panel-soft': theme.onPanelSoft,
    '--town-on-panel-muted': theme.onPanelMuted,
  } as CSSProperties
  const strip = TIERS.map((tier, index) => {
    const id = TIER_IDS[index] ?? 'full'
    const cents =
      packages.find((item) => item.id === id)?.cents ?? PACKAGE_CENTS[id]
    return {
      name: tier.n,
      price: `$${Math.round(cents / 100).toLocaleString('en-CA')}`,
    }
  })
  return (
    <DateDraftProvider>
      <div
        className="weddings town overflow-x-clip bg-paper pb-20 font-sans text-ink"
        style={themeVars}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: professionalServiceJsonLd(packages, town.name),
          }}
        />
        <Header sectionBase="/weddings" localHrefs={['#packages']} />
        <DateCalendarDialog />
        <main>
          <div className="town-photo">
            <img
              src={town.photo}
              alt={town.photoAlt}
              fetchPriority="high"
              sizes="100vw"
            />
            <span className="town-plate">
              <i aria-hidden="true" />
              {`${town.name} · Ontario`}
            </span>
          </div>
          <section className="town-hero">
            <div className="town-hero__grid">
              <div className="min-w-0">
                <p className="town-eyebrow">{`${town.name} · Wedding DJ`}</p>
                <h1>
                  {`Your ${town.name} `}
                  <em>wedding DJ.</em>
                </h1>
                <p className="town-intro">{town.intro}</p>
                <ul className="town-checks">
                  {CHECKLIST.map((item) => (
                    <li key={item}>
                      <b aria-hidden="true">✦</b>
                      {item}
                    </li>
                  ))}
                </ul>
                <div className="town-btns">
                  <TownCheckButton className="town-btn town-btn--a">
                    {'Check Wedding '}
                    <span>Dates</span>
                  </TownCheckButton>
                  <a href="#packages" className="town-btn town-btn--o">
                    Explore Wedding Packages
                  </a>
                </div>
              </div>
              <div className="town-datecard">
                <DateCheckForm />
              </div>
            </div>
          </section>
          <MotifDivider motif={theme.motif} />
          {town.nearby ? (
            <section className="town-local">
              {theme.motif === 'escarpment' ? <FallsLines /> : null}
              <div className="town-local__inner">
                <p className="town-eyebrow town-eyebrow--bright">
                  {`Weddings in ${town.name}`}
                </p>
                <p className="town-lead">{town.nearby}</p>
                {town.nearbyNote ? (
                  <p className="town-localnote">{town.nearbyNote}</p>
                ) : null}
                {town.venues ? (
                  <ol className="town-rooms">
                    {town.venues.map((venue, index) => (
                      <li key={venue}>
                        <b>{String(index + 1).padStart(2, '0')}</b>
                        {venue}
                        <small>Played</small>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {town.venueLine ? (
                  <p className={town.venues ? 'town-localnote' : 'town-lead'}>
                    {town.venueLine}
                  </p>
                ) : null}
                {town.venueLink ? (
                  <p className="town-lead">
                    <Link
                      to={town.venueLink.href}
                      className="underline underline-offset-4 hover:opacity-80"
                    >
                      {town.venueLink.label} →
                    </Link>
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}
          <div className="town-trust">
            <div className="town-trust__inner">
              {TRUST.map(([, label]) => (
                <div key={label}>
                  <b aria-hidden="true">✦</b>
                  {label}
                </div>
              ))}
            </div>
          </div>
          {town.evidence ? <EvidenceBand /> : null}
          <section className="town-body">
            <p className="town-eyebrow">{`${town.name} weddings`}</p>
            <h2>Planned with you, run on time.</h2>
            {town.body.map((paragraph) => (
              <p key={paragraph} className="town-para">
                {paragraph}
              </p>
            ))}
            {town.pullQuote ? (
              <div className="town-pull">
                <p>{town.pullQuote}</p>
              </div>
            ) : null}
            <div className="town-travel">
              <p className="town-eyebrow town-eyebrow--travel">
                Travel, plainly
              </p>
              <p className="town-travel__text">{`${town.travel} The Aisle, ceremony only, includes travel.`}</p>
            </div>
          </section>
          <section id="packages" className="town-pkgs">
            <div className="town-pkgs__inner">
              <p className="town-eyebrow">Packages</p>
              <p className="town-strip">
                {strip.map((item, index) => (
                  <Fragment key={item.name}>
                    {index > 0 ? (
                      <span className="town-dot" aria-hidden="true">
                        ·
                      </span>
                    ) : null}
                    <span className="town-pi">
                      {item.name}
                      <b>{item.price}</b>
                    </span>
                  </Fragment>
                ))}
              </p>
              <p className="town-more">
                <a href="/weddings#packages">Full package details</a>
                {' are on the weddings page.'}
              </p>
            </div>
          </section>
          {town.shortPage ? null : (
            <>
              <Process />
              {display === 'mine' ? null : (
                <GoogleReviewsSection
                  google={google}
                  variant="light"
                  anchorId={showMine ? 'google-reviews' : 'reviews'}
                  pageUrl={publicUrl(town.path)}
                />
              )}
              {showMine ? <Reviews reviews={reviews} /> : null}
            </>
          )}
          {town.shortPage ? (
            <section className="town-faq">
              <p className="town-eyebrow">Questions</p>
              <h2>{`${town.name} questions`}</h2>
              {town.faq.map(([question, answer]) => (
                <div className="town-qa" key={question}>
                  <h3>{question}</h3>
                  <p>{answer}</p>
                </div>
              ))}
            </section>
          ) : (
            <Faq items={town.faq} />
          )}
          <section className="town-cta">
            <h2>
              {'Check your date '}
              <em>in 30 seconds.</em>
            </h2>
            <TownCheckButton className="town-btn town-cta__btn">
              Check Wedding Dates
            </TownCheckButton>
            <p>One DJ for your whole day, ceremony to last song.</p>
          </section>
        </main>
        <SiteFooter />
        <StickyBookBar />
      </div>
    </DateDraftProvider>
  )
}
