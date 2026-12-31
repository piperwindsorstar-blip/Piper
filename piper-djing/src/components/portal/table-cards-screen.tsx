import { useEffect, useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { longDate } from '../../lib/crm/dates.ts'
import {
  galleryIncluded,
  galleryRedirectUrl,
} from '../../lib/crm/gallery-qr.ts'
import { pairNames } from '../../lib/crm/names.ts'
import { qrPngDataUrl } from '../rsvp/qr-link.ts'
import { savePortalCardPicks } from '../../lib/portal/portal.functions.ts'
import {
  CARD_SIZES,
  CARD_STYLES,
  MAX_TABLES,
  cardSizeOf,
  printRun,
  qrShare,
  sheetsOf,
} from '../../lib/portal/table-cards.ts'
import type {
  CardColourway,
  CardSizeId,
  CardStyleId,
} from '../../lib/portal/table-cards.ts'
import { usePortal } from './portal-state.tsx'
import { TableCard } from './table-card.tsx'

/**
 * The B-Sides print page: the couple picks a card style and a print
 * size, sees the card exactly as it will print, and prints it. Their
 * picks are saved on the booking, so a reprint matches the first run.
 * The printed sheet lays the cards out at their true inches on letter
 * paper — two to a sheet for the card sizes, with a dashed cut guide.
 */
export function TableCardsScreen() {
  const { page } = usePortal()
  const savePicks = useServerFn(savePortalCardPicks)
  const [style, setStyle] = useState<CardStyleId>(page.gallery.style)
  const [colourway, setColourway] = useState<CardColourway>(
    page.gallery.colourway,
  )
  const [sizeId, setSizeId] = useState<CardSizeId>(page.gallery.size)
  const [tableNumbers, setTableNumbers] = useState(false)
  const [tableCount, setTableCount] = useState(10)

  const names = pairNames(page.partnerOne, page.partnerTwo, '&')
  const dateLabel = longDate(page.eventDate) ?? ''
  // The card's QR is generated from the site's own redirect address
  // (/g/<slug>), never the HitchPics QR: a recreated gallery is then
  // a one-line change in the Desk, and every scan is counted.
  const [qrSrc, setQrSrc] = useState('')
  useEffect(() => {
    let live = true
    void qrPngDataUrl(galleryRedirectUrl(page.slug)).then((url) => {
      if (live) setQrSrc(url)
    })
    return () => {
      live = false
    }
  }, [page.slug])
  const size = cardSizeOf(sizeId)
  const styleMeta = CARD_STYLES.find((entry) => entry.id === style)

  function pick(next: {
    style?: CardStyleId
    colourway?: CardColourway
    size?: CardSizeId
  }) {
    if (next.style) setStyle(next.style)
    if (next.colourway) setColourway(next.colourway)
    if (next.size) setSizeId(next.size)
    void savePicks({
      data: {
        style: next.style ?? style,
        colourway: next.colourway ?? colourway,
        size: next.size ?? sizeId,
      },
    }).catch(() => {})
  }

  if (
    !galleryIncluded(page.packageId) &&
    !page.gallery.hasQr &&
    !page.gallery.hasLink
  ) {
    return (
      <main className="mx-auto w-full max-w-2xl px-6 py-10">
        <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--pink)] uppercase">
          Your portal · The B-Sides
        </p>
        <h1 className="portal-display mt-2 text-3xl">Your table cards</h1>
        <p className="mt-3 leading-relaxed text-[var(--text-muted)]">
          The B-Sides guest photo album comes with the Main Event and
          After Party packages, and your booking doesn't include it.
          If you'd like to add it, ask Martin — he's the one who can
          sort that out.
        </p>
      </main>
    )
  }

  if (!page.gallery.hasLink) {
    return (
      <main className="mx-auto w-full max-w-2xl px-6 py-10">
        <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--pink)] uppercase">
          Your portal · The B-Sides
        </p>
        <h1 className="portal-display mt-2 text-3xl">Your table cards</h1>
        <p className="mt-3 leading-relaxed text-[var(--text-muted)]">
          Your guest photo album is being set up. Once it's ready, this is
          where you'll pick a style and print the cards for your tables —
          each one carries the code your guests scan to share their photos
          into your album.
        </p>
      </main>
    )
  }

  const run = printRun(size, tableNumbers, tableCount)
  const sheets = sheetsOf(run, size.perSheet)
  const landscape = size.perSheet > 1

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-10">
      <div className="no-print">
        <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--pink)] uppercase">
          Your portal · The B-Sides
        </p>
        <h1 className="portal-display mt-2 text-3xl">Your table cards</h1>
        <p className="mt-3 leading-relaxed text-[var(--text-muted)]">
          Pick a style, pick a size, print a card for each table. Guests
          scan the code on the day and their photos land in your album.
        </p>

        <p className="mt-7 font-mono text-[11px] tracking-[0.16em] text-[var(--text-faint)] uppercase">
          Style
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2.5">
          {CARD_STYLES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => pick({ style: entry.id })}
              className="text-center"
              aria-pressed={style === entry.id}
            >
              <span
                className={`block overflow-hidden rounded-xl border px-2 py-3 ${
                  style === entry.id
                    ? 'ring-2 ring-[var(--pink)] ring-offset-2 ring-offset-[var(--bg)]'
                    : ''
                } ${tileClasses(entry.id, colourway)}`}
              >
                <span className="block font-[family-name:var(--font-display)] text-[13px] font-extrabold">
                  {entry.id === 'big-code' ? names : 'The B-Sides'}
                </span>
                <span className="mt-0.5 block text-[11px] font-bold">
                  {entry.id === 'big-code' ? dateLabel : names}
                </span>
                <span className="mx-auto mt-2 block h-8 w-8 rounded bg-white p-0.5">
                  {qrSrc ? (
                    <img src={qrSrc} alt="" className="h-full w-full" />
                  ) : null}
                </span>
              </span>
              <span className="mt-1.5 block text-[12px] font-bold text-[var(--text)]">
                {entry.name}
              </span>
            </button>
          ))}
        </div>

        {styleMeta?.colourways ? (
          <div className="mt-4 flex gap-2">
            {(
              [
                ['gold', 'Gold'],
                ['sage', 'Sage'],
              ] as [CardColourway, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => pick({ colourway: id })}
                aria-pressed={colourway === id}
                className={`rounded-full border px-4 py-2 text-sm font-bold ${
                  colourway === id
                    ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                    : 'border-[var(--border-strong)] bg-white text-[var(--text-muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {style === 'after-dark' ? (
          <p className="mt-4 rounded-xl bg-[var(--pink-tint)] px-4 py-3 text-sm leading-relaxed text-[var(--pink-soft)]">
            Best printed at a print shop. Dark cards use a lot of ink, and
            home printers leave a white edge.
          </p>
        ) : null}

        <div className="mt-6 flex justify-center">
          <TableCard
            style={style}
            colourway={colourway}
            names={names}
            dateLabel={dateLabel}
            qrSrc={qrSrc}
            link={page.gallery.link}
            table={tableNumbers ? 5 : null}
            widthCss="300px"
            qrShare={qrShare(size)}
          />
        </div>

        <p className="mt-7 font-mono text-[11px] tracking-[0.16em] text-[var(--text-faint)] uppercase">
          Size
        </p>
        <div className="mt-2 flex gap-2">
          {CARD_SIZES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => pick({ size: entry.id })}
              aria-pressed={sizeId === entry.id}
              className={`flex-1 rounded-full border px-3 py-2.5 text-center ${
                sizeId === entry.id
                  ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                  : 'border-[var(--border-strong)] bg-white text-[var(--text-muted)]'
              }`}
            >
              <span className="block text-[15px] font-bold">{entry.name}</span>
              <span className="block text-[11px] opacity-70">
                {entry.blurb}
              </span>
            </button>
          ))}
        </div>

        <label className="mt-6 flex items-center gap-3 text-[15px] text-[var(--text)]">
          <input
            type="checkbox"
            checked={tableNumbers}
            onChange={(event) => setTableNumbers(event.target.checked)}
            className="h-5 w-5 accent-[var(--pink)]"
          />
          Print a table number on each card
        </label>
        {tableNumbers ? (
          <label className="mt-3 flex items-center gap-3 text-[15px] text-[var(--text)]">
            Tables
            <input
              type="number"
              min={1}
              max={MAX_TABLES}
              value={tableCount}
              onChange={(event) =>
                setTableCount(
                  Math.min(
                    MAX_TABLES,
                    Math.max(1, Number(event.target.value) || 1),
                  ),
                )
              }
              className="portal-input w-24 min-h-0 py-2"
            />
          </label>
        ) : null}

        <button
          type="button"
          onClick={() => window.print()}
          className="mt-7 block w-full rounded-full bg-[var(--pink)] py-4 text-center text-[17px] font-bold text-white"
        >
          Print cards
        </button>
        <p className="mt-4 text-sm leading-relaxed text-[var(--text-muted)]">
          {tableNumbers
            ? 'One card per table, numbered. The cards print two to a sheet on letter paper — the dashed line is your cut guide.'
            : 'Print as many as you like — the code is the same on every card. The cards print two to a sheet on letter paper, one to a sheet at full page; the dashed line is your cut guide.'}
        </p>
      </div>

      <style>{`@page bsides { size: letter ${landscape ? 'landscape' : 'portrait'}; margin: 0.4in; } .bsides-sheet { page: bsides; }`}</style>
      <div className="bsides-print" aria-hidden="true">
        {sheets.map((sheet, sheetIndex) => (
          <div
            key={sheetIndex}
            className={`bsides-sheet ${landscape ? 'bsides-sheet-landscape' : 'bsides-sheet-portrait'}`}
          >
            {sheet.map((card, cardIndex) => (
              <TableCard
                key={cardIndex}
                style={style}
                colourway={colourway}
                names={names}
                dateLabel={dateLabel}
                qrSrc={qrSrc}
                link={page.gallery.link}
                table={card.table}
                widthCss={`${size.widthIn}in`}
                heightCss={`${size.heightIn}in`}
                qrShare={qrShare(size)}
                cutGuide
              />
            ))}
          </div>
        ))}
      </div>
    </main>
  )
}

function tileClasses(style: CardStyleId, colourway: CardColourway): string {
  switch (style) {
    case 'after-dark':
      return 'border-[#17121f] bg-[#17121f] text-[#faf7fc]'
    case 'heirloom':
      return colourway === 'sage'
        ? 'border-[#b9c2a8] bg-[#f7f6ee] text-[#44543a]'
        : 'border-[#c9bfa8] bg-[#fffdf7] text-[#2b2620]'
    case 'big-code':
      return 'border-2 border-[#221d2b] bg-white text-[#221d2b]'
    case 'tracklist':
      return 'border border-[#221d2b] bg-[#fffcf8] text-[#221d2b]'
    default:
      return 'border-[#e3dcf2] bg-[#fffcf8] text-[#221d2b]'
  }
}
