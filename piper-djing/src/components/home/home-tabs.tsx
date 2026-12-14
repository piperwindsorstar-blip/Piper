import { useEffect, useRef, useState } from 'react'
import { publicUrl } from '../../lib/crm/safe-origin.ts'
import type { PackageOffer } from '../../lib/crm/packages.ts'
import type { PublicReview } from '../../lib/crm/reviews.ts'
import type {
  GoogleReviews,
  ReviewDisplay,
} from '../../lib/crm/google-reviews.ts'
import { GoogleReviewsSection } from '../google-reviews.tsx'
import { About } from './about.tsx'
import { HIDDEN_HOME_REVIEWS, SCENE_ALT, SCENES } from './content.ts'
import { Packages } from './packages.tsx'
import { Process } from './process.tsx'
import { Reviews } from './reviews.tsx'

const TABS = [
  { key: 'packages', label: 'Packages', hashes: ['#packages'] },
  { key: 'about', label: 'About', hashes: ['#about'] },
  { key: 'reviews', label: 'Reviews', hashes: ['#reviews', '#google-reviews'] },
  { key: 'process', label: 'How it works', hashes: ['#process'] },
] as const

function tabForHash(hash: string): number {
  const index = TABS.findIndex((tab) =>
    (tab.hashes as readonly string[]).includes(hash),
  )
  return index >= 0 ? index : -1
}

/**
 * Packages, About, Reviews and How it works as one tabbed block, so the
 * homepage stays short and nothing is stacked. Every panel stays in the
 * page (hidden when not active) and a link to a section's anchor — from
 * the header menu or another page — opens its tab.
 */
export function HomeTabs({
  packages,
  reviews,
  google,
  display,
  showMine,
}: {
  packages: PackageOffer[]
  reviews: PublicReview[]
  google: GoogleReviews | null
  display: ReviewDisplay
  showMine: boolean
}) {
  const [active, setActive] = useState(0)
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const block = useRef<HTMLElement | null>(null)

  useEffect(() => {
    function openFromHash() {
      const index = tabForHash(window.location.hash)
      if (index >= 0) {
        setActive(index)
        requestAnimationFrame(() => {
          block.current?.scrollIntoView({ block: 'start' })
        })
      }
    }
    openFromHash()
    window.addEventListener('hashchange', openFromHash)
    return () => window.removeEventListener('hashchange', openFromHash)
  }, [])

  function move(next: number) {
    const index = (next + TABS.length) % TABS.length
    setActive(index)
    buttons.current[index]?.focus()
  }

  return (
    <section id="home-tabs" ref={block} className="scroll-mt-24">
      <div className="bp-pad pt-12">
        <div
          role="tablist"
          aria-label="Packages, about, reviews and how it works"
          className="flex gap-1.5 rounded-2xl bg-white/10 p-1.5"
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
              event.preventDefault()
              move(active + 1)
            }
            if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
              event.preventDefault()
              move(active - 1)
            }
            if (event.key === 'Home') {
              event.preventDefault()
              move(0)
            }
            if (event.key === 'End') {
              event.preventDefault()
              move(TABS.length - 1)
            }
          }}
        >
          {TABS.map((tab, index) => {
            const selected = active === index
            return (
              <button
                key={tab.key}
                ref={(node) => {
                  buttons.current[index] = node
                }}
                id={`home-tab-${tab.key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`home-panel-${tab.key}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(index)}
                className={
                  selected
                    ? 'flex-1 rounded-xl bg-white px-2 py-3 text-center font-bold text-black shadow-[inset_0_-3px_0_#ff007f,0_1px_3px_rgba(0,0,0,0.4)]'
                    : 'flex-1 rounded-xl px-2 py-3 text-center font-semibold text-white/60'
                }
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      <div
        id="home-panel-packages"
        role="tabpanel"
        aria-labelledby="home-tab-packages"
        hidden={active !== 0}
      >
        <Packages packages={packages} />
      </div>
      <div
        id="home-panel-about"
        role="tabpanel"
        aria-labelledby="home-tab-about"
        hidden={active !== 1}
      >
        <About />
      </div>
      <div
        id="home-panel-reviews"
        role="tabpanel"
        aria-labelledby="home-tab-reviews"
        hidden={active !== 2}
      >
        <div className="bp-full bp-full--dim block">
          <img
            src={SCENES.reviews}
            alt={SCENE_ALT.reviews}
            className="bp-bg"
            loading="lazy"
            sizes="100vw"
          />
          {display === 'mine' ? null : (
            <GoogleReviewsSection
              google={google}
              variant="dark"
              anchorId={showMine ? 'google-reviews' : 'reviews'}
              pageUrl={publicUrl('/')}
              heading="What people say."
              compact
              hideAuthors={HIDDEN_HOME_REVIEWS}
            />
          )}
          {showMine ? <Reviews reviews={reviews} /> : null}
        </div>
      </div>
      <div
        id="home-panel-process"
        role="tabpanel"
        aria-labelledby="home-tab-process"
        hidden={active !== 3}
      >
        <Process />
      </div>
    </section>
  )
}
