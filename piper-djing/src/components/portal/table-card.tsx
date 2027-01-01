import type { CSSProperties } from 'react'
import type {
  CardColourway,
  CardStyleId,
} from '../../lib/portal/table-cards.ts'

/**
 * One B-Sides table card, in the style the couple picked. The same
 * component renders the on-screen preview and the printed card: the
 * root font size is a fixed share of the card's width, and everything
 * inside is sized in em, so the card laid out at 320px on a phone is
 * the card that prints at 5 inches — only the width changes.
 *
 * Every card carries the couple's names and date, their gallery QR,
 * the short typed link under the code (for a camera that won't scan),
 * and one quiet credit line at the bottom. The QR's share of the
 * width comes from the size's printed minimum, so a preview never
 * promises a smaller code than the paper gets.
 */
export function TableCard({
  style,
  colourway,
  names,
  dateLabel,
  qrSrc,
  link,
  table,
  widthCss,
  heightCss,
  qrShare,
  cutGuide = false,
}: {
  style: CardStyleId
  colourway: CardColourway
  names: string
  dateLabel: string
  qrSrc: string
  link: string
  table: number | null
  /** The card's rendered width: a px string on screen, inches in print. */
  widthCss: string
  /** Exact printed height (inches) in print; unset on screen. */
  heightCss?: string
  /** QR width as a share of the card width (the size's printed floor). */
  qrShare: number
  /** Dashed outline, for the printed sheet's cut guide. */
  cutGuide?: boolean
}) {
  const share = style === 'big-code' ? Math.min(0.62, qrShare * 1.4) : qrShare
  const root: CSSProperties = {
    fontSize: `calc(${widthCss} * 0.045)`,
    width: widthCss,
    ...(heightCss ? { height: heightCss, overflow: 'hidden' } : {}),
    ...(cutGuide
      ? { outline: '1px dashed #a79fc0', outlineOffset: '-1px' }
      : {}),
  }
  const qrStyle: CSSProperties = { width: `${share * 100}%` }

  const credit = (
    <p className="tc-credit">The B-Sides by DJ Piper P · runs on HitchPics</p>
  )
  const tableLine =
    table !== null ? <p className="tc-table">Table {table}</p> : null
  const linkLine = link ? <p className="tc-link">{link}</p> : null

  if (style === 'tracklist') {
    return (
      <div className="tc tc-track" style={root}>
        <p className="tc-title">
          The <em>B-Sides</em>
        </p>
        <p className="tc-names">{names}</p>
        <p className="tc-date">{dateLabel}</p>
        {tableLine}
        <div className="tc-qr" style={qrStyle}>
          {qrSrc ? <img src={qrSrc} alt="The couple's guest photo gallery QR code" /> : null}
        </div>
        {linkLine}
        <div className="tc-steps">
          <div>
            <b>A1</b>Scan the code
          </div>
          <div>
            <b>A2</b>Snap your photos
          </div>
          <div>
            <b>A3</b>Add them to the album
          </div>
        </div>
        <p className="tc-small">No app needed.</p>
        {credit}
      </div>
    )
  }

  if (style === 'big-code') {
    return (
      <div className="tc tc-big" style={root}>
        <p className="tc-names">{names}</p>
        <p className="tc-date">{dateLabel}</p>
        {tableLine}
        <div className="tc-qr" style={qrStyle}>
          {qrSrc ? <img src={qrSrc} alt="The couple's guest photo gallery QR code" /> : null}
        </div>
        {linkLine}
        <p className="tc-scan">Scan to share your photos</p>
        <p className="tc-small">No app needed.</p>
        {credit}
      </div>
    )
  }

  const themed =
    style === 'after-dark'
      ? 'tc tc-dark'
      : style === 'heirloom'
        ? `tc tc-heirloom tc-${colourway}`
        : 'tc tc-classic'
  return (
    <div className={themed} style={root}>
      <p className="tc-title">
        The <em>B-Sides</em>
      </p>
      <p className="tc-names">{names}</p>
      <p className="tc-date">{dateLabel}</p>
      {tableLine}
      <div className="tc-qr" style={qrStyle}>
        {qrSrc ? <img src={qrSrc} alt="The couple's guest photo gallery QR code" /> : null}
      </div>
      {linkLine}
      <p className="tc-scan">Scan to share your photos</p>
      <p className="tc-small">No app needed.</p>
      {credit}
    </div>
  )
}
