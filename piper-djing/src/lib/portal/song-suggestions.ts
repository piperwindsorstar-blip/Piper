import type { SongHit } from './song-search.ts'

const CEREMONY = [
  'guest-arrival',
  'bridal-party',
  'bride-processional',
  'registry',
  'recessional',
] as const

const PARENTS = ['mother-son', 'father-daughter'] as const

export type ChosenSong = {
  presetKey: string
  song: string
  artist: string
  link: string
  hidden: boolean
  entries?: readonly { song: string; artist: string; link: string }[]
}

export type PlanSongs = {
  slug: string
  sample: boolean
  timeline: readonly ChosenSong[]
}

export function suggestionHeading(presetKey: string): string {
  if (isCeremony(presetKey)) return "Other couples' ceremony songs so far"
  if (presetKey === 'first-dance') return "Other couples' first dances"
  if (isParent(presetKey)) return "Other couples' parent dances"
  return ''
}

export function songsFromPlans(
  plans: readonly PlanSongs[],
  slug: string,
): ChosenSong[] {
  const chosen: ChosenSong[] = []
  for (const plan of plans) {
    if (plan.sample || plan.slug === slug) continue
    for (const row of plan.timeline) {
      if (row.hidden || !row.presetKey) continue
      for (const pick of [row, ...(row.entries ?? [])]) {
        if (!pick.song.trim()) continue
        chosen.push({
          presetKey: row.presetKey,
          song: pick.song.trim(),
          artist: pick.artist.trim(),
          link: pick.link.trim(),
          hidden: false,
        })
      }
    }
  }
  return chosen
}

export function rankSuggestions(
  presetKey: string,
  chosen: readonly ChosenSong[],
): SongHit[] {
  const pool = poolFor(presetKey)
  if (!pool) return []
  type Variant = { hit: SongHit; count: number; same: boolean }
  const bySong = new Map<
    string,
    { count: number; same: boolean; variants: Map<string, Variant> }
  >()
  for (const row of chosen) {
    if (!pool.has(row.presetKey)) continue
    const title = row.song.trim()
    if (!title) continue
    const artist = row.artist.trim()
    const same = row.presetKey === presetKey
    const link = row.link.trim()
    let group = bySong.get(songKeyOf(title))
    if (!group) {
      group = { count: 0, same: false, variants: new Map() }
      bySong.set(songKeyOf(title), group)
    }
    group.count += 1
    if (same) group.same = true
    const variant = group.variants.get(artist.toLowerCase())
    if (!variant) {
      group.variants.set(artist.toLowerCase(), {
        hit: {
          title: title.slice(0, 120),
          artist: artist.slice(0, 120),
          link: link.slice(0, 300),
        },
        count: 1,
        same,
      })
      continue
    }
    variant.count += 1
    if (same) variant.same = true
    if (link && (same || !variant.hit.link)) {
      variant.hit = { ...variant.hit, link: link.slice(0, 300) }
    }
  }
  const ranked = [...bySong.values()].map((group) => {
    const variants = [...group.variants.values()].sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count
      if (right.same !== left.same)
        return Number(right.same) - Number(left.same)
      if (hasSuffix(right.hit.title) !== hasSuffix(left.hit.title))
        return Number(hasSuffix(left.hit.title)) - Number(hasSuffix(right.hit.title))
      if (!!right.hit.link !== !!left.hit.link)
        return Number(!!right.hit.link) - Number(!!left.hit.link)
      if (!!right.hit.artist !== !!left.hit.artist)
        return Number(!!right.hit.artist) - Number(!!left.hit.artist)
      return 0
    })
    const hit = { ...variants[0]!.hit }
    if (!hit.link) {
      const withLink = variants.find((variant) => variant.hit.link)
      if (withLink) hit.link = withLink.hit.link
    }
    if (!hit.artist) {
      const withArtist = variants.find((variant) => variant.hit.artist)
      if (withArtist) hit.artist = withArtist.hit.artist
    }
    return { hit, count: group.count, same: group.same }
  })
  return ranked
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count
      if (right.same !== left.same)
        return Number(right.same) - Number(left.same)
      return left.hit.title.localeCompare(right.hit.title)
    })
    .slice(0, 5)
    .map((row) => row.hit)
}

function hasSuffix(title: string): boolean {
  return /\([^)]*\)\s*$|\[[^\]]*\]\s*$/.test(title)
}

function songKeyOf(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/\s*\[[^\]]*\]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function poolFor(presetKey: string): Set<string> | null {
  if (isCeremony(presetKey)) return new Set(CEREMONY)
  if (presetKey === 'first-dance') return new Set(['first-dance'])
  if (isParent(presetKey)) return new Set(PARENTS)
  return null
}

function isCeremony(presetKey: string): boolean {
  return CEREMONY.some((key) => key === presetKey)
}

function isParent(presetKey: string): boolean {
  return PARENTS.some((key) => key === presetKey)
}
