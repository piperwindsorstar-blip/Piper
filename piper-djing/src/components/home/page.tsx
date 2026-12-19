import { useRef } from 'react'
import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import { homeLocalBusinessJsonLd, personJsonLd } from '../../lib/seo.ts'
import { Header } from './header.tsx'
import { NowPlaying } from './now-playing.tsx'
import { SiteFooter } from './site-footer.tsx'

/**
 * The homepage is the Album Sleeve page (M1 makeover, Martin's pick,
 * Dec 19, 2026): the Now Playing composition shaped like a record
 * release. The header's Check a date button, the page's two play
 * buttons and the sticky play bar all open the one date-check dialog
 * NowPlaying renders. The root carries bottom padding so the fixed
 * play bar never covers the footer.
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
    <div className="home bp overflow-x-clip pb-[84px]">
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
