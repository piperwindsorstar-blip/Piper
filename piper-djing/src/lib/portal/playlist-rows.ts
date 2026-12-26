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
 * place: a web address, a dotted host/path like Spotify.com/1234, or
 * a spotify: URI (the form Spotify's own share menu hands out).
 * Anything else after a separator is prose, and the whole line stays
 * a freeform row.
 */
function looksLikeLink(tail: string): boolean {
  if (!tail || /\s/.test(tail)) return false
  if (/^https?:\/\//i.test(tail)) return true
  if (/^spotify:\S+$/i.test(tail)) return true
  return /^[^\s.]+\.[^\s]+$/.test(tail)
}

export function parsePlaylistRow(line: string): PlaylistRow {
  // Anchor on the link: try split points from the right, so a label
  // that itself contains ": " or " - " ("Father - Daughter dance -
  // https://…") stays whole, and a link's own "https:" colon is never
  // mistaken for a separator. The first split (from the right) whose
  // tail is one link-like token wins.
  const splits: { at: number; sep: string }[] = []
  for (const sep of SEPARATORS) {
    let from = 0
    for (;;) {
      const at = line.indexOf(sep, from)
      if (at < 0) break
      if (at > 0) splits.push({ at, sep })
      from = at + 1
    }
  }
  splits.sort((a, b) => b.at - a.at)
  for (const { at, sep } of splits) {
    const link = line.slice(at + sep.length)
    if (looksLikeLink(link)) {
      return { kind: 'link', label: line.slice(0, at), link, sep }
    }
  }
  return { kind: 'text', text: line }
}

/**
 * One row whose field was pasted into with line breaks becomes one
 * row per line (Claude's edge case, Dec 15, 2026): the first line
 * stays in the field it was pasted into, and each following line is
 * parsed as a row of its own, by the usual rules — so a paste can
 * never silently change the row count on the next load. A row with
 * no line breaks comes back untouched, which is what keeps every
 * stored value's round trip byte-identical.
 */
export function expandRowLines(row: PlaylistRow): PlaylistRow[] {
  if (row.kind === 'text') {
    if (!/[\r\n]/.test(row.text)) return [row]
    return parsePlaylistRows(row.text)
  }
  let { label, link } = row
  const extras: PlaylistRow[] = []
  if (/[\r\n]/.test(label)) {
    const lines = label.split(/\r?\n/)
    label = lines[0] ?? ''
    extras.push(...parsePlaylistRows(lines.slice(1).join('\n')))
  }
  if (/[\r\n]/.test(link)) {
    const lines = link.split(/\r?\n/)
    link = lines[0] ?? ''
    extras.push(...parsePlaylistRows(lines.slice(1).join('\n')))
  }
  if (extras.length === 0) return [row]
  return [{ ...row, label, link }, ...extras]
}

/** The three fields a playlist row exposes to a paste. */
export type PlaylistField = 'label' | 'link' | 'text'

function fieldValue(row: PlaylistRow, field: PlaylistField): string {
  if (row.kind === 'text') return row.text
  return field === 'label' ? row.label : row.link
}

function withFieldValue(
  row: PlaylistRow,
  field: PlaylistField,
  value: string,
): PlaylistRow {
  if (row.kind === 'text') return { kind: 'text', text: value }
  return field === 'label' ? { ...row, label: value } : { ...row, link: value }
}

/**
 * A real paste, intercepted at the input (Claude's objection, Dec
 * 15, 2026): the playlist fields are single-line inputs, and a
 * single-line input strips the line breaks out of pasted text before
 * the page ever sees the value — so the editor reads the clipboard
 * itself and hands the raw text here. The pasted text joins the end
 * of the field's current content (the caret position is not
 * consulted), then the usual split-and-parse applies:
 *
 * - Into a still-empty row, the pasted lines ARE the rows: each one
 *   parses by the usual rules, so a first line written "Dinner -
 *   https://a" becomes a label + link row — it never sits whole in
 *   the link box.
 * - Into a row that already holds something, the first line stays in
 *   the field it landed in (expandRowLines' rule) and the following
 *   lines parse as rows of their own. Existing content is preserved.
 *
 * CRLF pastes and blank pasted lines behave as everywhere else here:
 * blanks vanish. No stored value ever passes through this path, so
 * the byte-identical round trip is untouched.
 */
export function applyPaste(
  row: PlaylistRow,
  field: PlaylistField,
  pastedText: string,
): PlaylistRow[] {
  const joined = fieldValue(row, field) + pastedText
  if (!/[\r\n]/.test(joined)) return [withFieldValue(row, field, joined)]
  if (isBlankPlaylistRow(row)) return parsePlaylistRows(joined)
  return expandRowLines(withFieldValue(row, field, joined))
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
