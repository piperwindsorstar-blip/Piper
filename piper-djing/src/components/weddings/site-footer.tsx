import { Link } from '@tanstack/react-router'
import { LINKS } from './content.ts'
import { Icon } from './icon.tsx'
import { CpdjaBadge } from '../cpdja-badge.tsx'
import { HitchpicsBadge } from '../hitchpics-badge.tsx'
import { TOWN_LIST } from './towns.ts'

export function SiteFooter() {
  return (
    <footer className="border-t border-line px-5 py-10 text-sm text-soft">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-lg font-bold text-ink">Piper P Wedding DJ</p>
          <p className="mt-1 flex items-center gap-1.5">
            <Icon n="pin" className="h-4 w-4 text-neon" />
            Wedding & event DJ · Brantford, Ontario
          </p>
          <p className="mt-1">
            {'Wedding DJ in '}
            {TOWN_LIST.map((town, index) => (
              <span key={town.path}>
                {index > 0 ? ' · ' : ''}
                <a href={town.path} className="underline underline-offset-2 hover:text-ink">
                  {town.name}
                </a>
              </span>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a
            href={`mailto:${LINKS.email}`}
            className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline underline-offset-4 hover:text-ink"
          >
            <Icon n="mail" className="h-4 w-4 text-neon" />{`Email Piper: ${LINKS.email ?? ''}`}
          </a>
          <a
            href={LINKS.insta}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-ink"
          >
            <Icon n="insta" className="h-4 w-4 text-neon" />
            @DJ_PIPERP
          </a>
          {LINKS.facebook ? (
            <a
              href={LINKS.facebook}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-ink"
            >
              <Icon n="facebook" className="h-4 w-4 text-neon" />
              Facebook
            </a>
          ) : null}
          <Link to="/contact" className="hover:text-ink">
            Contact
          </Link>
          <Link to="/faq" className="hover:text-ink">
            FAQ
          </Link>
          <Link to="/wedding-vendors" className="hover:text-ink">
            Vendors
          </Link>
          <Link to="/promos" className="hover:text-ink">
            Promos
          </Link>
          <Link to="/rsvp" className="hover:text-ink">
            RSVP
          </Link>
          <a
            href={LINKS.review}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-ink"
          >
            <Icon n="star" className="h-4 w-4 text-neon" />
            Leave a Google review
          </a>
          <CpdjaBadge />
          <HitchpicsBadge />
        </div>
      </div>
    </footer>
  )
}
