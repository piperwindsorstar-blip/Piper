import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { LOGO_ALT, LOGO_SRC, NAV } from './content.ts'

/** The phone menu: the same items, order and destinations as the inner pages. */
const MENU = [
  ['Home', '/'],
  ['Weddings', '/weddings'],
  ['Vendors', '/wedding-vendors'],
  ['Promos', '/promos'],
  ['FAQ', '/faq'],
  ['Book', '/book'],
  ['RSVP', '/rsvp'],
  ['Couples Sign In', '/portal'],
] as const

export function Header({
  anchorBase = '',
  onCheckDate,
}: {
  anchorBase?: '' | '/'
  /** When given, Check a date opens this instead of following the anchor. */
  onCheckDate?: () => void
}) {
  const [open, setOpen] = useState(false)
  const links = NAV.map((item) => ({
    label: item.label,
    href: item.href.startsWith('/') ? item.href : `${anchorBase}${item.href}`,
  }))
  return (
    <header
      className="bp-header"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="bp-header__bar">
        <Link
          to="/"
          aria-label={LOGO_ALT}
          className="inline-flex shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hot"
        >
          <img src={LOGO_SRC} alt="" className="h-11 w-auto sm:h-14" />
        </Link>
        <nav aria-label="Main" className="bp-header__nav">
          {links.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="bp-header__actions">
          {onCheckDate ? (
            <button
              type="button"
              onClick={onCheckDate}
              className="bp-btn bp-btn--small whitespace-nowrap"
            >
              Check a date
            </button>
          ) : (
            <a
              href={anchorBase ? `${anchorBase}#check-a-date` : '#check-a-date'}
              className="bp-btn bp-btn--small whitespace-nowrap"
            >
              Check a date
            </a>
          )}
          <button
            type="button"
            className="bp-menu-button"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((value) => !value)}
          >
            <span aria-hidden="true">{open ? '✕' : '☰'}</span>
          </button>
        </div>
      </div>
      {open ? (
        <nav id="site-menu" aria-label="Menu" className="bp-menu">
          {MENU.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setOpen(false)}>
              {label}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  )
}
