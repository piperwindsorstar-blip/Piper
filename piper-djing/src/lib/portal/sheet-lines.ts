import {
  DAY_CHAPTERS,
  dayChapters,
  entryName,
  momentKind,
  PARTY_OPTIONS,
} from '../crm/planning.ts'
import type { DayChapter, TimelineRow } from '../crm/planning.ts'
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
  ).map((chapter) => ({
    chapter,
    rows: visible.filter((_, index) => chapters[index] === chapter),
  })).filter((group) => group.rows.length > 0)
}

/** What the DJ reads in the song column, whatever kind of moment it is. */
export function momentLines(row: TimelineRow): SheetLine[] {
  const kind = momentKind(row.presetKey)
  // Anchors (Photos, Dinner playlist) are time placeholders, not songs: the
  // row still prints on the sheet, but there is no song line to read.
  if (kind === 'time' || kind === 'time-notes' || kind === 'anchor') return []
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
  const song = songText(row.song, row.artist, row.link)
  const href = safeHref(row.link) || undefined
  if (kind === 'entrance-couple' && row.direct) {
    return [
      { ...song, href },
      { text: 'Straight into the first dance', choice: false },
    ]
  }
  return [{ ...song, href }]
}
