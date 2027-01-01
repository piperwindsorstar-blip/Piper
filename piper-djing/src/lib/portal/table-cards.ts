/**
 * The B-Sides table cards: the styles a couple can pick in their
 * portal, the sizes the card prints at, and the print-sheet layout.
 *
 * One source of truth for the portal print page, the Desk and the
 * tests. The sizes are physical: a card picked at 5 x 7 prints at
 * exactly 5 x 7 inches, and the QR never prints smaller than the
 * minimum for the size — a code a guest's phone can't read is a card
 * that does nothing. Card sizes print two to a letter sheet with a
 * dashed cut guide; the full-page sign prints one to a sheet.
 */

export type CardStyleId =
  | 'classic'
  | 'after-dark'
  | 'heirloom'
  | 'big-code'
  | 'tracklist'

export type CardColourway = 'gold' | 'sage'

export type CardSizeId = '4x6' | '5x7' | 'full'

export type CardStyle = {
  id: CardStyleId
  name: string
  /** One plain line under the tile, for a couple who has never seen it. */
  blurb: string
  /** Heirloom carries the gold/sage colourway choice; others don't. */
  colourways: boolean
}

export const CARD_STYLES: readonly CardStyle[] = [
  {
    id: 'classic',
    name: 'Classic',
    blurb: 'The cream card, pink accent.',
    colourways: false,
  },
  {
    id: 'after-dark',
    name: 'After Dark',
    blurb: 'Black, like the album sleeve.',
    colourways: false,
  },
  {
    id: 'heirloom',
    name: 'Heirloom',
    blurb: 'Serif and fine lines, in gold or sage.',
    colourways: true,
  },
  {
    id: 'big-code',
    name: 'Big Code',
    blurb: 'Names and a code you can scan across the room.',
    colourways: false,
  },
  {
    id: 'tracklist',
    name: 'Tracklist',
    blurb: 'A1 scan, A2 snap, A3 share.',
    colourways: false,
  },
] as const

export type CardSize = {
  id: CardSizeId
  name: string
  /** What the size is for, in the couple's words. */
  blurb: string
  /** Card width and height in inches, as printed. */
  widthIn: number
  heightIn: number
  /** The QR's printed size in inches; never below the readable floor. */
  qrIn: number
  /** Cards per letter sheet. */
  perSheet: number
}

export const CARD_SIZES: readonly CardSize[] = [
  {
    id: '4x6',
    name: '4 × 6',
    blurb: 'card',
    widthIn: 4,
    heightIn: 6,
    qrIn: 1.3,
    perSheet: 2,
  },
  {
    id: '5x7',
    name: '5 × 7',
    blurb: 'card',
    widthIn: 5,
    heightIn: 7,
    qrIn: 1.6,
    perSheet: 2,
  },
  {
    id: 'full',
    name: 'Full page',
    blurb: 'sign',
    widthIn: 7.5,
    heightIn: 10,
    qrIn: 4,
    perSheet: 1,
  },
] as const

export const DEFAULT_CARD_STYLE: CardStyleId = 'classic'
export const DEFAULT_CARD_COLOURWAY: CardColourway = 'gold'
export const DEFAULT_CARD_SIZE: CardSizeId = '5x7'

export function cardStyleOf(value: unknown): CardStyleId {
  return CARD_STYLES.some((style) => style.id === value)
    ? (value as CardStyleId)
    : DEFAULT_CARD_STYLE
}

export function cardColourwayOf(value: unknown): CardColourway {
  return value === 'sage' ? 'sage' : DEFAULT_CARD_COLOURWAY
}

export function cardSizeOf(value: unknown): CardSize {
  return (
    CARD_SIZES.find((size) => size.id === value) ??
    CARD_SIZES.find((size) => size.id === DEFAULT_CARD_SIZE)!
  )
}

/** The QR as a share of the card's width, for the on-screen preview. */
export function qrShare(size: CardSize): number {
  return size.qrIn / size.widthIn
}

/**
 * The cards to print: with table numbers on, one card per table,
 * labelled; off, a single sheet's worth — the couple prints the sheet
 * as many times as they need. Table counts are capped so a typo can't
 * ask a phone to lay out a thousand cards.
 */
export const MAX_TABLES = 40

export function printRun(
  size: CardSize,
  tableNumbers: boolean,
  tableCount: number,
): { table: number | null }[] {
  if (!tableNumbers) {
    return Array.from({ length: size.perSheet }, () => ({ table: null }))
  }
  const count = Math.min(
    MAX_TABLES,
    Math.max(1, Math.floor(Number(tableCount) || 0)),
  )
  return Array.from({ length: count }, (_, i) => ({ table: i + 1 }))
}

/** Group a print run into letter sheets of the size's per-sheet count. */
export function sheetsOf<T>(run: T[], perSheet: number): T[][] {
  const sheets: T[][] = []
  for (let i = 0; i < run.length; i += perSheet) {
    sheets.push(run.slice(i, i + perSheet))
  }
  return sheets
}
