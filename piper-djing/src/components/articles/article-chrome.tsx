import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

/** The mockup pages' own minimal header: the graffiti logo, home. */
export function ArticleHeader() {
  return (
    <header>
      <div className="wrap">
        <Link to="/" aria-label="Piper P Wedding DJ — home">
          <img className="logo" src="/photos/logo-graffiti-main.jpg" alt="DJ Piper P" />
        </Link>
      </div>
    </header>
  )
}

/** The mockup pages' footer strip: ring logo + the one-line business ID. */
export function ArticleFooter() {
  return (
    <footer>
      <div className="wrap">
        <img className="ring" src="/photos/logo-ring-vinyl.png" alt="Piper P Wedding DJ" />
        <p>
          <b>Piper P Wedding DJ</b> — Brantford &amp; Brant County, Ontario ·
          piperpweddingdj.services
        </p>
      </div>
    </footer>
  )
}

/**
 * The mockups' date-checker CTA, wired the way the rest of the site links
 * the checker: through to the weddings page's date calendar.
 */
export function CheckerCta({ heading, text }: { heading: ReactNode; text: ReactNode }) {
  return (
    <section className="cta">
      <div className="wrap">
        <h2>{heading}</h2>
        <p>{text}</p>
        <div className="checker">
          <div className="datebox">
            <span>Your wedding date</span>
            Pick a date…
          </div>
          <Link to="/weddings" hash="check-dates" className="checkbtn">
            Check your date
          </Link>
        </div>
      </div>
    </section>
  )
}
