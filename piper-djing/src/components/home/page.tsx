import { useRef } from 'react'
import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import { homeLocalBusinessJsonLd, personJsonLd } from '../../lib/seo.ts'
import { Header } from './header.tsx'
import { NowPlaying } from './now-playing.tsx'
import { SiteFooter } from './site-footer.tsx'

/**
 * The homepage is the NP2 "Tracklist" page (Martin's pick, Dec 18–19,
 * 2026): the Now Playing composition replaces the old tabbed sections.
 * The header's Check a date button and the page's two play buttons all
 * open the one date-check dialog NowPlaying renders.
 */
export function HomePage({
  reviews,
  packages = [],
}: {
  reviews: PublicReview[]
  /** Desk package prices; the built-in prices stand in when empty. */
  packages?: PackageOffer[]
}) {
  const dateDialog = useRef<HTMLDialogElement>(null)
  const openDate = () => {
    const dialog = dateDialog.current
    if (dialog && !dialog.open) dialog.showModal()
  }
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
      <Header onCheckDate={openDate} />
      {/* NP2 T2-trimmed (Dec 19, 2026): the one pink rule under the
          header, homepage only — the shared Header stays untouched. */}
      <div aria-hidden="true" className="h-[2px] bg-neon" />
      <main>
        <NowPlaying
          reviews={reviews}
          packages={packages}
          dialogRef={dateDialog}
          onCheckDate={openDate}
        />
      </main>
      <SiteFooter />
    </div>
  )
}
