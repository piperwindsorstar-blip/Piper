import {
  PARTY_OPTIONS,
  entryHasSong,
  entryName,
  momentFilled,
  momentKind,
} from '../crm/planning.ts'
import type { Planning, TimelineRow } from '../crm/planning.ts'
import { playlistLabels, playlistsText } from './playlists.ts'
import {
  INQUIRY_QUESTION_IDS,
  SECTION_ORDER,
  allQuestions,
  isEssentialQuestion,
  isOptional,
  isVisible,
  isYesNo,
  itemAt,
  momentLabel,
  sectionQuestions,
  songsOf,
  textValue,
  yesNoAnswer,
} from './questions.ts'
import type { MasterMap, Question, SectionId } from './questions.ts'

export type SectionProgress = {
  id: SectionId
  answered: number
  total: number
}

export function questionAnswered(
  planning: Planning,
  question: Question,
  ceremonyOnly = false,
): boolean {
  if (!isVisible(planning, question)) return false
  if (question.id === 'playlists') {
    // The one Playlists question counts the groups the couple is
    // shown: for The Aisle, a link in a hidden preset (Cocktail,
    // Dinner, Dance) is not an answer they can see or change.
    return playlistsText(planning, ceremonyOnly).trim() !== ''
  }
  if (question.type === 'song' && question.timelineIndex !== undefined) {
    const row = itemAt(planning.timeline, question.timelineIndex)
    if (!row || row.hidden) return false
    return momentFilled(row)
  }
  if (question.type === 'chips') {
    return planning.genreChips.length > 0 || planning.genres.trim() !== ''
  }
  if (question.type === 'list' && question.id === 'mustPlay') {
    return songsOf(planning.mustPlayItems, planning.mustPlay).length > 0
  }
  if (question.type === 'list' && question.id === 'doNotPlay') {
    return songsOf(planning.doNotPlayItems, planning.doNotPlay).length > 0
  }
  return textValue(planning, question.id).trim() !== ''
}

export function visibleQuestions(
  planning: Planning,
  section?: SectionId,
  master: MasterMap = {},
  ceremonyOnly = false,
): Question[] {
  const source = section
    ? sectionQuestions(planning, section, master, ceremonyOnly)
    : allQuestions(planning, master, ceremonyOnly)
  return source.filter((question) => isVisible(planning, question))
}

/**
 * True when a question's answer came over from the inquiry and already
 * holds a value — the portal confirms it in the "From your inquiry" strip
 * instead of asking it as a question.
 */
export function isTransferred(planning: Planning, question: Question): boolean {
  return (
    INQUIRY_QUESTION_IDS.includes(question.id) &&
    textValue(planning, question.id).trim() !== ''
  )
}

/**
 * The questions that count toward progress: visible, not optional, and
 * not already answered by the inquiry transfer.
 */
export function countedQuestions(
  planning: Planning,
  section?: SectionId,
  master: MasterMap = {},
  ceremonyOnly = false,
): Question[] {
  return visibleQuestions(planning, section, master, ceremonyOnly).filter(
    (question) => !isOptional(question) && !isTransferred(planning, question),
  )
}

/** Optional extras answered, for a light "and 2 extras" note. */
export function extrasProgress(
  planning: Planning,
  section?: SectionId,
  master: MasterMap = {},
  ceremonyOnly = false,
): { answered: number; total: number } {
  const extras = visibleQuestions(
    planning,
    section,
    master,
    ceremonyOnly,
  ).filter(isOptional)
  return {
    answered: extras.filter((question) =>
      questionAnswered(planning, question, ceremonyOnly),
    ).length,
    total: extras.length,
  }
}

export function sectionProgress(
  planning: Planning,
  section: SectionId,
  master: MasterMap = {},
  ceremonyOnly = false,
): SectionProgress {
  const questions = countedQuestions(planning, section, master, ceremonyOnly)
  return {
    id: section,
    answered: questions.filter((question) =>
      questionAnswered(planning, question, ceremonyOnly),
    ).length,
    total: questions.length,
  }
}

/**
 * The essentials plan's progress: only the essential questions in
 * Details and Music count (the Timeline step carries no count — it
 * is the rough order of the night, not a checklist).
 */
export function essentialProgress(
  planning: Planning,
  master: MasterMap = {},
  ceremonyOnly = false,
): { answered: number; total: number; percent: number } {
  const questions = (['details', 'music'] as const).flatMap((section) =>
    countedQuestions(planning, section, master, ceremonyOnly).filter(
      (question) => isEssentialQuestion(section, question.id),
    ),
  )
  const answered = questions.filter((question) =>
    questionAnswered(planning, question, ceremonyOnly),
  ).length
  return {
    answered,
    total: questions.length,
    percent:
      questions.length === 0
        ? 100
        : Math.round((answered / questions.length) * 100),
  }
}

/**
 * Whether the couple has saved ANYTHING in the section — an essential
 * or a nice-to-have. The home's step status reads this, separate from
 * the essentials count above: a couple who filled only the Playlists
 * question (a nice-to-have) has started their music, even though
 * their essentials still read 0 — "Not started" would be plainly
 * wrong, and a section can never look finished on extras alone
 * because the count itself never moves (Martin's ruling, Dec 17,
 * 2026, from the imported-plan sweep).
 */
export function sectionStarted(
  planning: Planning,
  section: SectionId,
  master: MasterMap = {},
  ceremonyOnly = false,
): boolean {
  return visibleQuestions(planning, section, master, ceremonyOnly).some(
    (question) => questionStarted(planning, question, ceremonyOnly),
  )
}

/**
 * Started is a weaker bar than answered, and the two are kept apart
 * on purpose: a timed moment (guest arrival, cocktail hour) is only
 * ANSWERED by its time — its songs are a wishlist extra and never
 * move the essentials count (fix batch, Dec 17, 2026). But a couple
 * who saved songs or notes on that moment HAS started their
 * timeline, exactly as a playlists-only couple has started their
 * music; reading "Not started" over saved work would be wrong.
 */
function questionStarted(
  planning: Planning,
  question: Question,
  ceremonyOnly = false,
): boolean {
  if (questionAnswered(planning, question, ceremonyOnly)) return true
  if (question.type === 'song' && question.timelineIndex !== undefined) {
    const row = itemAt(planning.timeline, question.timelineIndex)
    if (!row || row.hidden) return false
    const kind = momentKind(row.presetKey)
    if (kind !== 'time' && kind !== 'time-notes') return false
    return (
      entryHasSong(row) ||
      row.entries.some(entryHasSong) ||
      row.notes.trim() !== ''
    )
  }
  return false
}

export function overallProgress(
  planning: Planning,
  master: MasterMap = {},
  ceremonyOnly = false,
): {
  answered: number
  total: number
  percent: number
} {
  const questions = countedQuestions(planning, undefined, master, ceremonyOnly)
  const answered = questions.filter((question) =>
    questionAnswered(planning, question, ceremonyOnly),
  ).length
  const total = questions.length
  return {
    answered,
    total,
    percent: total === 0 ? 0 : Math.round((answered / total) * 100),
  }
}

/** "3 of 5 answered · 6 extras": required questions first, extras after. */
export function answeredLabel(
  planning: Planning,
  master: MasterMap = {},
  section?: SectionId,
  ceremonyOnly = false,
): string {
  const questions = countedQuestions(planning, section, master, ceremonyOnly)
  const answered = questions.filter((question) =>
    questionAnswered(planning, question, ceremonyOnly),
  ).length
  const extras = extrasProgress(planning, section, master, ceremonyOnly)
  const base = `${answered} of ${questions.length} essentials`
  return extras.total
    ? `${base} · ${extras.answered} of ${extras.total} nice-to-haves`
    : base
}

export function sectionPercent(
  planning: Planning,
  section: SectionId,
  master: MasterMap = {},
  ceremonyOnly = false,
): number {
  const progress = sectionProgress(planning, section, master, ceremonyOnly)
  if (progress.total === 0) return 0
  return Math.round((progress.answered / progress.total) * 100)
}

/**
 * The first question still open. Questions the couple skipped are passed
 * over, so Continue never sends them back to something they chose to leave.
 */
export function firstUnanswered(
  planning: Planning,
  master: MasterMap = {},
  {
    includeSkipped = false,
    ceremonyOnly = false,
  }: { includeSkipped?: boolean; ceremonyOnly?: boolean } = {},
): Question | null {
  const skipped = new Set(planning.skipped ?? [])
  for (const section of SECTION_ORDER) {
    const next = countedQuestions(planning, section, master, ceremonyOnly).find(
      (question) =>
        !questionAnswered(planning, question, ceremonyOnly) &&
        (includeSkipped || !skipped.has(question.id)),
    )
    if (next) return next
  }
  return null
}

/** Adds a question to the skipped list once. */
export function withSkipped(planning: Planning, id: string): Planning {
  const skipped = planning.skipped ?? []
  if (skipped.includes(id)) return planning
  return { ...planning, skipped: [...skipped, id].slice(-80) }
}

export function stepFrom(
  planning: Planning,
  question: Question,
  direction: 1 | -1,
  master: MasterMap = {},
  ceremonyOnly = false,
): Question | null {
  const visible = visibleQuestions(planning, undefined, master, ceremonyOnly)
  const index = visible.findIndex((item) => item.id === question.id)
  if (index < 0) return visible[0] ?? null
  return visible[index + direction] ?? null
}

/**
 * A party moment is person-first: the couple picks who walks before
 * anyone picks songs, so its summary follows the people, not the
 * songs (Martin's ruling, Dec 17, 2026, from the live test — the
 * collapsed line read "Pick songs" even with nobody chosen). Nobody
 * chosen yet invites people, in the sibling summaries' wording
 * ("Add speakers"); people without songs are named, with the song
 * ask after them; once songs land, momentSummary counts them like
 * every other moment.
 */
function partySummary(row: TimelineRow): string {
  if (row.entries.length === 0) return 'Add people'
  const shown = row.entries.slice(0, 3)
  const names = shown.map((entry, index) =>
    entryName(
      entry,
      PARTY_OPTIONS.find((option) => option.id === entry.id)?.name ??
        (entry.id.startsWith('pair-') ? `Pair ${index + 1}` : 'Someone else'),
    ),
  )
  const extra = row.entries.length - shown.length
  const who = extra > 0 ? `${names.join(', ')} +${extra} more` : names.join(', ')
  return `${who} · ${row.entries.length === 1 ? 'pick a song' : 'pick songs'}`
}

/** The line under a moment: what is set, or what is still to do. */
export function momentSummary(row: TimelineRow): string {
  const kind = momentKind(row.presetKey)
  if (!momentFilled(row)) {
    if (kind === 'time') return 'Set a time'
    if (kind === 'time-notes') return 'Set a time'
    if (kind === 'speakers') return 'Add speakers'
    if (kind === 'party' || kind === 'entrance-party') return partySummary(row)
    return 'Pick a song'
  }
  if (kind === 'time') return row.time.trim()
  if (kind === 'time-notes') return row.time.trim()
  if (kind === 'speakers') {
    const count = row.entries.filter((entry) => entry.name.trim()).length
    return count === 1 ? '1 speaker' : `${count} speakers`
  }
  if (kind === 'party' || kind === 'entrance-party') {
    const count = row.entries.filter(entryHasSong).length
    return count === 1 ? '1 song' : `${count} songs`
  }
  const title = row.song.trim()
  const artist = row.artist.trim()
  if (title && artist) return `${title} · ${artist}`
  return title || artist || 'Song picked'
}

export function railSummary(
  planning: Planning,
  question: Question,
  ceremonyOnly = false,
): string {
  if (question.type === 'song' && question.timelineIndex !== undefined) {
    const row = itemAt(planning.timeline, question.timelineIndex)
    return row ? momentSummary(row) : ''
  }
  if (!questionAnswered(planning, question, ceremonyOnly)) return ''
  if (question.type === 'chips') {
    const chips = planning.genreChips
    if (chips.length) return chips.slice(0, 3).join(', ')
    return planning.genres.trim()
  }
  if (question.id === 'mustPlay') {
    const songs = songsOf(planning.mustPlayItems, planning.mustPlay)
    return songs
      .map((item) => item.song)
      .filter(Boolean)
      .slice(0, 2)
      .join(', ')
  }
  if (question.id === 'doNotPlay') {
    const songs = songsOf(planning.doNotPlayItems, planning.doNotPlay)
    return songs
      .map((item) => item.song)
      .filter(Boolean)
      .slice(0, 2)
      .join(', ')
  }
  if (question.id === 'playlists') {
    return playlistLabels(planning, ceremonyOnly).slice(0, 2).join(', ')
  }
  if (question.timelineIndex !== undefined)
    return momentLabel(planning, question.timelineIndex)
  return textValue(planning, question.id).trim()
}

export function djLine(planning: Planning, question: Question): string {
  const raw = textValue(planning, question.id)
  const value = isYesNo(question.options) ? yesNoAnswer(raw) || raw : raw
  if (question.djReplies && question.djReplies[value])
    return question.djReplies[value]
  if (question.id === 'genres' && planning.genreChips.length > 0) {
    return `Love it. ${planning.genreChips.join(', ')} can shape the night.`
  }
  return question.djNote ?? ''
}

export function shiftIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return ''
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Days from today to the wedding: negative once it has passed, null for a bad date. */
export function daysToWedding(today: string, eventDate: string): number | null {
  const start = Date.parse(`${today}T00:00:00Z`)
  const end = Date.parse(`${eventDate}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  return Math.round((end - start) / 86400000)
}

export function daysUntil(today: string, eventDate: string): number {
  const start = Date.parse(`${today}T00:00:00Z`)
  const end = Date.parse(`${eventDate}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  return Math.max(0, Math.round((end - start) / 86400000))
}
