import {
  entryHasSong,
  entryName,
  momentKind,
  PARTY_OPTIONS,
} from '../crm/planning.ts'
import type { Planning, SongItem, TimelineRow } from '../crm/planning.ts'
import { playlistModel, playlistPresetsFor } from './playlists.ts'
import { playlistRowText } from './playlist-rows.ts'
import { songsOf } from './questions.ts'
import { safeHref, sheetChapters } from './sheet-lines.ts'

/**
 * The wedding's songs as one .m3u8 file, for Martin's DJ software —
 * Desk only, built from the same derivations the plan sheet reads
 * (sheetChapters for the running order, songsOf for the two lists,
 * playlistModel for the playlist links), so the file can never
 * disagree with the sheet he runs the night from.
 *
 * Shape of the file: a standard playlist skeleton that also reads
 * as a plain text list. Chapter and moment names ride in comment
 * lines; every track is an #EXTINF line ("Artist - Title") over a
 * location line — the couple's own link when they gave one, the
 * "Artist - Title" text itself when they didn't (a placeholder the
 * DJ software shows as an unlinked entry, never a made-up file).
 * Playlist links are not tracks, so they ride at the end of the
 * playable part as comment lines only. Do not play closes the file
 * as its own section, and every one of its entries is prefixed
 * "DO NOT PLAY —" in the track title itself, so the warning
 * survives an import into DJ software instead of living only in a
 * comment a playlist view might not show.
 */

/** One line of file text: no raw newlines inside a field. */
function clean(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

function trackLines(item: SongItem, prefix = ''): string[] {
  const title = clean(item.song)
  const artist = clean(item.artist)
  const link = safeHref(item.link)
  const display =
    title && artist
      ? `${artist} - ${title}`
      : title || artist || link || clean(item.link)
  if (!display) return []
  return [`#EXTINF:-1,${prefix}${display}`, link || display]
}

function momentComment(row: TimelineRow): string {
  const label = row.label.trim() || row.activity
  const time = row.time.trim()
  return `# ${label}${time ? ` · ${time}` : ''}`
}

/** The tracks one timeline moment contributes, in sheet order. */
function momentTracks(row: TimelineRow): string[] {
  const kind = momentKind(row.presetKey)
  // Anchors and speeches carry no songs on the sheet. The timed
  // moments (guest arrival, cocktail hour) fall through to the song
  // tail below: it returns nothing until the couple names a song for
  // them, and their picks from then on, in sheet order.
  if (kind === 'anchor' || kind === 'speakers') {
    return []
  }
  if (kind === 'party' || kind === 'entrance-party') {
    const filled = row.entries.filter(entryHasSong)
    if (filled.length === 0) return []
    const lines = [momentComment(row)]
    filled.forEach((entry, index) => {
      const fallback =
        PARTY_OPTIONS.find((option) => option.id === entry.id)?.name ??
        (entry.id.startsWith('pair-') ? `Pair ${index + 1}` : 'Added')
      lines.push(`# ${entryName(entry, fallback)}`)
      lines.push(...trackLines(entry))
    })
    return lines
  }
  // The main song, then every extra song added under the moment —
  // the same order the sheet prints (momentLines), so the file and
  // the sheet can never disagree about a multi-song moment.
  const extras = row.entries.filter(entryHasSong)
  if (!entryHasSong(row) && extras.length === 0) return []
  const lines = [momentComment(row)]
  if (entryHasSong(row)) lines.push(...trackLines(row))
  for (const entry of extras) lines.push(...trackLines(entry))
  if (kind === 'entrance-couple' && row.direct) {
    lines.push('# Straight into the first dance')
  }
  return lines
}

function listSection(
  title: string,
  items: SongItem[],
  prefix = '',
): { lines: string[]; count: number } {
  const filled = items.filter(
    (item) => item.song.trim() || item.artist.trim() || item.link.trim(),
  )
  if (filled.length === 0) return { lines: [], count: 0 }
  const lines = [`# ===== ${title} =====`]
  let count = 0
  for (const item of filled) {
    const track = trackLines(item, prefix)
    if (track.length > 0) {
      lines.push(...track)
      count += 1
    }
  }
  return count > 0 ? { lines, count } : { lines: [], count: 0 }
}

/** Playlist links as comment lines — pointers for prep, never tracks. */
function playlistComments(
  planning: Planning,
  ceremonyOnly: boolean,
): string[] {
  const model = playlistModel(planning, ceremonyOnly)
  const lines: string[] = []
  for (const { field, label } of playlistPresetsFor(ceremonyOnly)) {
    const link = model.presets[field].trim()
    if (link) lines.push(`# Playlist — ${label}: ${clean(link)}`)
  }
  for (const row of model.special) {
    const text = playlistRowText(row)
    if (text) lines.push(`# Playlist — Special: ${clean(text)}`)
  }
  if (lines.length === 0) return []
  return ['# ----- Playlists (links, not tracks) -----', ...lines]
}

export function songListM3u8(
  planning: Planning,
  head: { couple: string; dateLabel: string; ceremonyOnly?: boolean },
): string {
  const ceremonyOnly = head.ceremonyOnly ?? false
  const out: string[] = ['#EXTM3U']
  out.push(
    `# Songs for ${head.couple}${head.dateLabel ? ` — ${head.dateLabel}` : ''}`,
  )
  out.push('# Exported from the wedding plan — DJ Piper P')
  let tracks = 0
  for (const { chapter, rows } of sheetChapters(planning.timeline, ceremonyOnly)) {
    const body: string[] = []
    for (const row of rows) {
      const lines = momentTracks(row)
      tracks += lines.filter((line) => line.startsWith('#EXTINF')).length
      body.push(...lines)
    }
    if (body.length === 0) continue
    out.push('', `# ===== ${chapter} =====`, ...body)
  }
  const must = listSection(
    'Must play',
    songsOf(planning.mustPlayItems, planning.mustPlay),
  )
  if (must.count > 0) {
    out.push('', ...must.lines)
    tracks += must.count
  }
  const playlists = playlistComments(planning, ceremonyOnly)
  if (playlists.length > 0) out.push('', ...playlists)
  const never = listSection(
    'DO NOT PLAY — never play these',
    songsOf(planning.doNotPlayItems, planning.doNotPlay),
    'DO NOT PLAY — ',
  )
  if (never.count > 0) {
    out.push('', ...never.lines)
    tracks += never.count
  }
  if (tracks === 0) out.push('', '# No songs in the plan yet.')
  return `${out.join('\n')}\n`
}

/** `cj-and-laura-2027-03-12-songs.m3u8` — couple + date, file-safe. */
export function songListFilename(
  partnerOne: string,
  partnerTwo: string,
  eventDate: string,
): string {
  const names = [partnerOne, partnerTwo]
    .map(slugify)
    .filter(Boolean)
    .join('-and-')
  const date = /^\d{4}-\d{2}-\d{2}/.test(eventDate)
    ? eventDate.slice(0, 10)
    : ''
  return `${names || 'wedding'}${date ? `-${date}` : ''}-songs.m3u8`
}

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
