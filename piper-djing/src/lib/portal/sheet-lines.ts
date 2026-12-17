import {
  DAY_CHAPTERS,
  dayChapters,
  entryHasSong,
  entryName,
  momentFilled,
  momentKind,
  PARTY_OPTIONS,
} from '../crm/planning.ts'
import type { DayChapter, Planning, TimelineRow } from '../crm/planning.ts'
import { playlistModel } from './playlists.ts'
import type { PlaylistPresetField } from './playlists.ts'
import { linkPlatform } from './questions.ts'

export type SheetLine = {
  text: string
  choice: boolean
  href?: string
  /** A person's name shown bold; on its own line when nameBlock is set. */
  name?: string
  nameBlock?: boolean
}

export function safeHref(link: string): string {
  const next = link.trim()
  return /^https?:\/\//i.test(next) ? next : ''
}

/**
 * The playlists a couple typed into one box (special playlists,
 * playlist links), one entry per line: they wrote them on separate
 * lines, so the sheet shows them on separate lines (Martin's ruling,
 * Dec 15, 2026). Blank lines the textarea kept are dropped and each
 * line is trimmed; a single unbroken entry stays one line, exactly
 * as typed.
 */
export function playlistLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function songText(
  song: string,
  artist: string,
  link: string,
): { text: string; choice: boolean } {
  const title = song.trim()
  const name = artist.trim()
  if (title && name) return { text: `${title} — ${name}`, choice: false }
  if (title || name) return { text: title || name, choice: false }
  const platform = linkPlatform(link)
  if (platform) return { text: platform, choice: false }
  if (link.trim()) return { text: 'Link', choice: false }
  return { text: "DJ's choice", choice: true }
}

/**
 * The run of show, grouped the way the couple's portal groups it: by
 * chapter (Ceremony / Cocktail hour / Reception / Dancing), kind-based,
 * through the same dayChapters the day line uses — so the sheet Martin
 * runs the night from shows the same day the couple saw. Moments stay
 * in stored order inside their chapter; hidden moments are left off
 * (the sheet lists them separately as "not part of our day").
 */
export function sheetChapters(
  timeline: TimelineRow[],
  ceremonyOnly = false,
): Array<{ chapter: DayChapter; rows: TimelineRow[] }> {
  const visible = timeline.filter((row) => !row.hidden)
  const chapters = dayChapters(visible)
  return DAY_CHAPTERS.filter(
    (chapter) => !ceremonyOnly || chapter === 'Ceremony',
  )
    .map((chapter) => ({
      chapter,
      rows: visible.filter((_, index) => chapters[index] === chapter),
    }))
    .filter((group) => group.rows.length > 0)
}

export type OutsideAisleAnswer = {
  label: string
  chapter: DayChapter
  time: string
  lines: string[]
  notes: string
}

/**
 * What a ceremony-only couple answered outside the Ceremony chapter —
 * for the Desk only, so an answer given before a downgrade (a first
 * dance picked while they were still a full-day booking) stays
 * visible to Martin even though the couple's own portal and sheet
 * show the ceremony alone. Read-only reference: filled moments only,
 * in day order; a moment the couple later hid still counts, because
 * they did answer it. The playlist presets The Aisle hides ride
 * along at the end, in their own day order. Empty when they never
 * answered anything outside the ceremony, and the Desk renders no
 * section at all then.
 */
export function outsideAisleAnswers(planning: Planning): OutsideAisleAnswer[] {
  const chapters = dayChapters(planning.timeline)
  const answers: OutsideAisleAnswer[] = []
  planning.timeline.forEach((row, index) => {
    const chapter = chapters[index]
    if (!chapter || chapter === 'Ceremony') return
    if (!momentFilled(row)) return
    const lines = momentLines(row)
      .map((line) => [line.name, line.text].filter(Boolean).join(' ').trim())
      .filter((text) => text !== '' && text !== '—')
    answers.push({
      label: row.label.trim() || row.activity,
      chapter,
      time: row.time.trim(),
      lines,
      notes: row.notes.trim(),
    })
  })
  answers.push(...outsideAislePlaylists(planning))
  return answers
}

/**
 * The playlist presets The Aisle hides, in the same reference: a
 * ceremony-only couple sees Pre-ceremony and Ceremony in their
 * Playlists question, so a Cocktail, Dinner or Dance link they saved
 * (before a downgrade, or folded in from the legacy box) belongs
 * here too, under the chapter of the day it belongs to. Read from
 * the combined model, so a folded legacy line shows the link it
 * folded to, exactly as the sheet would have printed it.
 */
const OUTSIDE_AISLE_PRESETS: Array<{
  field: PlaylistPresetField
  label: string
  chapter: DayChapter
}> = [
  { field: 'cocktail', label: 'Cocktail playlist', chapter: 'Cocktail hour' },
  { field: 'dinner', label: 'Dinner playlist', chapter: 'Reception' },
  { field: 'dance', label: 'Dance playlist', chapter: 'Dancing' },
]

function outsideAislePlaylists(planning: Planning): OutsideAisleAnswer[] {
  const model = playlistModel(planning, true)
  const answers: OutsideAisleAnswer[] = []
  for (const { field, label, chapter } of OUTSIDE_AISLE_PRESETS) {
    const link = model.presets[field].trim()
    if (!link) continue
    answers.push({ label, chapter, time: '', lines: [link], notes: '' })
  }
  return answers
}

/** What the DJ reads in the song column, whatever kind of moment it is. */
export function momentLines(row: TimelineRow): SheetLine[] {
  const kind = momentKind(row.presetKey)
  // Anchors (Photos, Dinner playlist) are time placeholders, not songs: the
  // row still prints on the sheet, but there is no song line to read.
  if (kind === 'anchor') return []
  // The timed moments (guest arrival, cocktail hour) print nothing in
  // the song column until the couple names a song for them — their
  // time is the answer. Once they do, their songs print below exactly
  // like a song moment's (the shared tail), never as "DJ's choice":
  // an arrival with no songs picked is not a gap to fill.
  if (
    (kind === 'time' || kind === 'time-notes') &&
    !entryHasSong(row) &&
    !row.entries.some(entryHasSong)
  ) {
    return []
  }
  if (kind === 'speakers') {
    const named = row.entries.filter((entry) => entry.name.trim())
    if (named.length === 0) return [{ text: '—', choice: false }]
    return named.map((entry) => ({
      name: entry.name.trim(),
      text: entry.time.trim() ? `· ${entry.time.trim()}` : '',
      choice: false,
    }))
  }
  if (kind === 'party' || kind === 'entrance-party') {
    if (row.entries.length === 0) return [{ text: "DJ's choice", choice: true }]
    const prefix =
      kind === 'entrance-party' && row.mode === 'pairs' ? 'Pairs' : ''
    return row.entries.map((entry, index) => {
      const fallback =
        PARTY_OPTIONS.find((option) => option.id === entry.id)?.name ??
        (entry.id.startsWith('pair-') ? `Pair ${index + 1}` : 'Added')
      const song = songText(entry.song, entry.artist, entry.link)
      return {
        name: `${prefix && index === 0 ? `${prefix}: ` : ''}${entryName(entry, fallback)}`,
        nameBlock: true,
        text: song.text,
        choice: song.choice,
        href: safeHref(entry.link) || undefined,
      }
    })
  }
  // A song moment's songs, in the order they play: the main song,
  // then every extra song the couple added under it (a second
  // processional song, a medley part). An added-but-unfilled extra is
  // a slot, not a pick, so it prints nothing; and when extras carry
  // the moment on their own, no "DJ's choice" line stands in for a
  // main song nobody picked.
  const filled = row.entries.filter(entryHasSong)
  const lines: SheetLine[] = []
  if (entryHasSong(row) || filled.length === 0) {
    lines.push({
      ...songText(row.song, row.artist, row.link),
      href: safeHref(row.link) || undefined,
    })
  }
  for (const entry of filled) {
    lines.push({
      ...songText(entry.song, entry.artist, entry.link),
      href: safeHref(entry.link) || undefined,
    })
  }
  if (kind === 'entrance-couple' && row.direct) {
    lines.push({ text: 'Straight into the first dance', choice: false })
  }
  return lines
}
