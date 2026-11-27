import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import type {
  GoogleReviews,
  ReviewDisplay,
} from '../../lib/crm/google-reviews.ts'
import { BrandStrip } from '../brand-strip.tsx'
import type { PublicBrand } from '../../lib/crm/brands.ts'
import { homeLocalBusinessJsonLd, personJsonLd } from '../../lib/seo.ts'
import { EventCards } from './event-cards.tsx'
import { FinalCta } from './final-cta.tsx'
import { Header } from './header.tsx'
import { Hero } from './hero.tsx'
import { HomeTabs } from './home-tabs.tsx'
import { InstagramStrip } from './instagram-strip.tsx'
import { PromiseTabs } from './promise-tabs.tsx'
import { SiteFooter } from './site-footer.tsx'
import { VenueBand } from './venue-band.tsx'

export function HomePage({
  reviews,
  google = null,
  display = 'both',
  brands = [],
  packages = [],
}: {
  reviews: PublicReview[]
  google?: GoogleReviews | null
  display?: ReviewDisplay
  brands?: PublicBrand[]
  /** Desk package prices; the built-in prices stand in when empty. */
  packages?: PackageOffer[]
}) {
  // "Google only" with nothing from Google still shows the site's own
  // reviews, so the page never loses its reviews or the #reviews anchor.
  const googleShown = Boolean(google && google.reviews.length > 0)
  const showMine = display !== 'google' || !googleShown
  return (
    <div className="home bp overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: personJsonLd() }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: homeLocalBusinessJsonLd() }}
      />
      <Header />
      <main>
        <Hero />
        <VenueBand />
        <BrandStrip brands={brands} tone="dark" />
        <HomeTabs
          packages={packages}
          reviews={reviews}
          google={google}
          display={display}
          showMine={showMine}
        />
        <PromiseTabs />
        <EventCards />
        <InstagramStrip />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  )
}
