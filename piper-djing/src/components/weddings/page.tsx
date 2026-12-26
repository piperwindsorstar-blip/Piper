import { Link } from '@tanstack/react-router'
import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import type {
  GoogleReviews,
  ReviewDisplay,
} from '../../lib/crm/google-reviews.ts'
import { publicUrl } from '../../lib/crm/safe-origin.ts'
import { GoogleReviewsSection } from '../google-reviews.tsx'
import { BrandStrip } from '../brand-strip.tsx'
import type { PublicBrand } from '../../lib/crm/brands.ts'
import { AreaMarquee } from './area-marquee.tsx'
import { DateCalendarDialog } from './date-calendar.tsx'
import { DateDraftProvider } from './date-draft.tsx'
import { Faq } from './faq.tsx'
import { FinalCta } from './final-cta.tsx'
import { GearSection } from './gear-section.tsx'
import { UplightingSection } from './uplighting-section.tsx'
import { Header } from './header.tsx'
import { Hero } from './hero.tsx'
import { Packages } from './packages.tsx'
import { Process } from './process.tsx'
import { Reviews } from './reviews.tsx'
import { SiteFooter } from './site-footer.tsx'
import { StickyBookBar } from './sticky-book-bar.tsx'
import { TrustBar } from './trust-bar.tsx'
import { Eyebrow } from './ui.tsx'
import { professionalServiceJsonLd } from '../../lib/seo.ts'

export function WeddingsPage({
  reviews,
  packages,
  google = null,
  display = 'both',
  brands = [],
}: {
  reviews: PublicReview[]
  packages: PackageOffer[]
  google?: GoogleReviews | null
  display?: ReviewDisplay
  brands?: PublicBrand[]
}) {
  // "Google only" with nothing from Google still shows the site's own
  // reviews, so the page never loses its reviews or the #reviews anchor.
  const googleShown = Boolean(google && google.reviews.length > 0)
  const showMine = display !== 'google' || !googleShown
  return (
    <DateDraftProvider>
      <div className="weddings wed-elegant overflow-x-clip bg-paper pb-20 font-sans text-ink">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: professionalServiceJsonLd(packages),
          }}
        />
        <Header />
        <DateCalendarDialog />
        <main>
          <Hero />
          <TrustBar />
          <Packages packages={packages} />
          <AreaMarquee />
          <Process />
          <GearSection />
          <UplightingSection />
          <BrandStrip brands={brands} tone="light" />
          {display === 'mine' ? null : (
            <GoogleReviewsSection
              google={google}
              variant="light"
              anchorId={showMine ? 'google-reviews' : 'reviews'}
              pageUrl={publicUrl('/weddings')}
            />
          )}
          {showMine ? <Reviews reviews={reviews} /> : null}
          <Faq />
          <section className="mx-auto max-w-3xl px-5 pb-16">
            <Eyebrow>Keep reading</Eyebrow>
            <ul className="mt-4 grid gap-4 text-lg leading-relaxed text-soft">
              <li>
                <Link
                  to="/choosing-a-wedding-dj"
                  className="font-semibold text-neon underline underline-offset-2 hover:text-ink"
                >
                  How to choose a wedding DJ (without the sales pitch)
                </Link>{' '}
                — six questions to ask every DJ you’re considering, and how Piper P scores on
                them.
              </li>
              <li>
                <Link
                  to="/rivers-edge-wedding-dj"
                  className="font-semibold text-neon underline underline-offset-2 hover:text-ink"
                >
                  A night at River’s Edge, Paris
                </Link>{' '}
                — the room Piper plays most, and what a wedding night there looks like from the
                booth.
              </li>
              <li>
                <Link
                  to="/guest-photos"
                  className="font-semibold text-neon underline underline-offset-2 hover:text-ink"
                >
                  The B-Sides: your guests’ photos, all in one album
                </Link>{' '}
                One QR code on your tables collects every photo your guests take into one
                private album. Included with every booking.
              </li>
              <li>
                <Link
                  to="/dj-cancelled"
                  className="font-semibold text-neon underline underline-offset-2 hover:text-ink"
                >
                  Your DJ cancelled?
                </Link>{' '}
                If your date is still open, Piper P takes it at the normal rate. No panic
                pricing, no last-minute surcharge.
              </li>
            </ul>
          </section>
          <FinalCta />
        </main>
        <SiteFooter />
        <StickyBookBar />
      </div>
    </DateDraftProvider>
  )
}
