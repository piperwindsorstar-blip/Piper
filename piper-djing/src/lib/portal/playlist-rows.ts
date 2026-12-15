/**
 * The playlist questions (playlist links, special playlists) as rows,
 * not a free-text box (Martin's ruling, Dec 15, 2026): one row per
 * playlist, each row either a label + link pair ("Persian list:
 * https://…", "Dinner - Spotify.com/1234") or a single freeform line
 * held exactly as written.
 *
 * Storage does not change: on save the rows join back into the same
 * line-based text the plan sheet's playlistLines splits on, and on
 * load the stored text splits into rows. A row parsed from a stored
 * line keeps the separator it was written with (": " or " - "), so a
 * plan nobody touches round-trips byte-identically; a row the couple
 * adds uses the field's usual separator.
 */
export type PlaylistRow =
  | { kind: 'link'; label: string; link: string; sep: string }
  | { kind: 'text'; text: string }

/** The separator a newly added row uses, per stored field. */
export function defaultSeparator(field: string): string {
  return field === 'specialPlaylists' ? ': ' : ' - '
}

const SEPARATORS = [': ', ' - '] as const

/**
 * A tail counts as a link when it is one unbroken token that names a
 * place: a web address, or a dotted host/path like Spotify.com/1234.
 * Anything else after a separator is prose, and the whole line stays
 * a freeform row.
 */
function looksLikeLink(tail: string): boolean {
  if (!tail || /\s/.test(tail)) return false
  if (/^https?:\/\//i.test(tail)) return true
  return /^[^\s.]+\.[^\s]+$/.test(tail)
}

export function parsePlaylistRow(line: string): PlaylistRow {
  for (const sep of SEPARATORS) {
    const at = line.indexOf(sep)
    if (at <= 0) continue
    const label = line.slice(0, at)
    const link = line.slice(at + sep.length)
    if (looksLikeLink(link)) return { kind: 'link', label, link, sep }
  }
  return { kind: 'text', text: line }
}

/**
 * Stored text → rows. Blank lines are dropped and each line trimmed,
 * the same treatment the plan sheet gives them, so what the couple
 * sees in the editor is what the sheet prints.
 */
export function parsePlaylistRows(text: string): PlaylistRow[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parsePlaylistRow)
}

export function playlistRowText(row: PlaylistRow): string {
  if (row.kind === 'text') return row.text.trim()
  const label = row.label.trim()
  const link = row.link.trim()
  if (label && link) return `${label}${row.sep}${link}`
  return label || link
}

export function isBlankPlaylistRow(row: PlaylistRow): boolean {
  return playlistRowText(row) === ''
}

/** Rows → the stored line-based text. Blank rows never reach storage. */
export function serializePlaylistRows(rows: PlaylistRow[]): string {
  return rows.map(playlistRowText).filter(Boolean).join('\n')
}
