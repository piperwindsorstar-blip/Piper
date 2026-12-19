import { blankPlanning, MOMENTS } from './crm/planning.ts'
import type { Planning, SongItem, TimelineRow } from './crm/planning.ts'
import type { SongPlan } from './portal/song-insights.ts'

/**
 * Imported plans: song picks collected from couples' historical planning
 * forms (filled in outside the portal, mostly Pynx weddings), fed into
 * the Desk through the Bots API and merged into the Songs page next to
 * real bookings' plans. Pure, so it is tested without a database.
 */

export type ImportedTimelineItem = {
  /** The moment as the couple's form named it ("First dance"). */
  label: string
  /** A MOMENTS key for night order, or '' when the moment has no preset. */
  presetKey: string
  song: string
  artist: string
  link: string
}

export type ImportedPlanRecord = {
  /** Couple + date, the identity a re-import replaces on. */
  key: string
  couple: string
  eventDate: string
  /** Which book the wedding came from ("Pynx" for the planning forms). */
  lane: string
  /** Where the record came from, for the Desk to show its provenance. */
  source: string
  timeline: ImportedTimelineItem[]
  mustPlayItems: SongItem[]
  doNotPlayItems: SongItem[]
}

export type ImportedPlanCounts = {
  plans: number
  timeline: number
  mustPlay: number
  doNotPlay: number
  songs: number
}

const SHORT = 200
const LONG = 2000
const MAX_PLANS = 500
const MAX_TIMELINE = 160
const MAX_LIST = 240

const PRESET_KEYS = new Set(MOMENTS.map((moment) => moment.key))

function clip(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

function isoDate(value: unknown): string {
  const next = clip(value, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(next) ? next : ''
}

export function importedPlanKey(couple: string, eventDate: string): string {
  return `${couple.trim().toLowerCase()}|${eventDate}`
}

function songItem(value: unknown): SongItem | null {
  const item = asRecord(value)
  const song = clip(item.song, SHORT)
  const link = clip(item.link, LONG)
  if (!song && !link) return null
  return { song, artist: clip(item.artist, SHORT), link }
}

function songList(value: unknown): SongItem[] {
  if (!Array.isArray(value)) return []
  return value
    .slice(0, MAX_LIST)
    .map(songItem)
    .filter((item): item is SongItem => item !== null)
}

function timelineList(value: unknown): ImportedTimelineItem[] {
  if (!Array.isArray(value)) return []
  const rows: ImportedTimelineItem[] = []
  for (const raw of value.slice(0, MAX_TIMELINE)) {
    const item = asRecord(raw)
    const song = clip(item.song, SHORT)
    const link = clip(item.link, LONG)
    if (!song && !link) continue
    const presetKey = clip(item.presetKey, 80)
    rows.push({
      label: clip(item.label, SHORT) || 'Added moment',
      presetKey: PRESET_KEYS.has(presetKey) ? presetKey : '',
      song,
      artist: clip(item.artist, SHORT),
      link,
    })
  }
  return rows
}

/**
 * The stored set from an import payload: a bare list of plans, or an
 * object with a `plans` list. A plan needs a couple and a wedding date;
 * a repeated couple + date keeps the last copy, so re-importing the
 * same payload always lands on the same store.
 */
export function normalizeImportedPlans(value: unknown): ImportedPlanRecord[] {
  const list = Array.isArray(value) ? value : asRecord(value).plans
  if (!Array.isArray(list)) return []
  const byKey = new Map<string, ImportedPlanRecord>()
  for (const raw of list.slice(0, MAX_PLANS)) {
    const item = asRecord(raw)
    const couple = clip(item.couple, SHORT)
    const eventDate = isoDate(item.eventDate)
    if (!couple || !eventDate) continue
    const record: ImportedPlanRecord = {
      key: importedPlanKey(couple, eventDate),
      couple,
      eventDate,
      lane: clip(item.lane, SHORT),
      source: clip(item.source, SHORT),
      timeline: timelineList(item.timeline),
      mustPlayItems: songList(item.mustPlayItems),
      doNotPlayItems: songList(item.doNotPlayItems),
    }
    if (
      record.timeline.length === 0 &&
      record.mustPlayItems.length === 0 &&
      record.doNotPlayItems.length === 0
    ) {
      continue
    }
    byKey.set(record.key, record)
  }
  return [...byKey.values()].sort(
    (left, right) =>
      left.eventDate.localeCompare(right.eventDate) ||
      left.couple.localeCompare(right.couple),
  )
}

export function importedPlanCounts(
  records: readonly ImportedPlanRecord[],
): ImportedPlanCounts {
  const counts: ImportedPlanCounts = {
    plans: records.length,
    timeline: 0,
    mustPlay: 0,
    doNotPlay: 0,
    songs: 0,
  }
  for (const record of records) {
    counts.timeline += record.timeline.length
    counts.mustPlay += record.mustPlayItems.length
    counts.doNotPlay += record.doNotPlayItems.length
  }
  counts.songs = counts.timeline + counts.mustPlay + counts.doNotPlay
  return counts
}

function sectionFor(presetKey: string): string {
  return (
    MOMENTS.find((moment) => moment.key === presetKey)?.section ?? 'Reception'
  )
}

function timelineRow(item: ImportedTimelineItem, index: number): TimelineRow {
  return {
    id: `imported-${index + 1}`,
    presetKey: item.presetKey,
    time: '',
    section: sectionFor(item.presetKey),
    activity: item.label,
    song: item.song,
    artist: item.artist,
    notes: '',
    link: item.link,
    hidden: false,
    label: item.label,
    people: '',
    entries: [],
    mode: '',
    direct: false,
  }
}

/** One imported record as a Songs-page plan, in the portal plan's shape. */
export function songPlanFromImported(
  record: ImportedPlanRecord,
  bookingId: number,
): SongPlan {
  const planning: Planning = {
    ...blankPlanning({
      coupleNames: record.couple,
      email: '',
      phone: '',
      weddingDate: record.eventDate,
      venueName: '',
    }),
    timeline: record.timeline.map(timelineRow),
    mustPlayItems: record.mustPlayItems,
    doNotPlayItems: record.doNotPlayItems,
  }
  return {
    bookingId,
    couple: record.couple,
    eventDate: record.eventDate,
    planning,
    imported: true,
  }
}
