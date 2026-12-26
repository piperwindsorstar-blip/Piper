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
import type { Town } from './towns.ts'

const TIER_IDS = ['full', 'reception', 'stag', 'ceremony'] as const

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
 * motif. A town on the short structure (Hamilton first) keeps the page
 * short: no process or reviews sections, and its own questions only. The
 * other towns keep those sections until their own styling pass.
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
        <Header />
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
          {theme.motif === 'escarpment' ? <EscarpmentDivider /> : null}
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
              <p className="town-travel__text">{town.travel}</p>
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
