import { PUBLIC_EMAIL } from '../crm/defaults.ts'
import { longDate } from '../crm/dates.ts'
import { hasCoupleAddress } from '../crm/mail-copy.ts'
import type { Letter } from '../crm/mail-copy.ts'
import { entryHasSong, momentKind } from '../crm/planning.ts'
import type { Planning } from '../crm/planning.ts'
import { shiftIso } from './progress.ts'
import { songsOf } from './questions.ts'
import { pairNames } from '../crm/names.ts'

/**
 * Plan reminders: three gentle automated emails to a booked couple whose
 * music plan is not finished — 9 weeks and 3 weeks before the wedding, and
 * 10 days before the plan locks (the finish-by date, 5 days before the
 * wedding). Each step goes once per couple; a couple who finishes, or whose
 * plan is locked, gets nothing. The letters never mention money and never
 * state plan progress — no percentages, no answered counts.
 *
 * Alongside them sits the mid-way touch (below): a single warm check-in
 * halfway between the booking day and the wedding, for the quiet months
 * when a couple would otherwise hear nothing. And after the wedding, the
 * anniversary playlist (bottom): a keepsake email on the first
 * anniversary, only for couples who asked for it while planning.
 */

export type NudgeStep =
  | 'nine-weeks'
  | 'three-weeks'
  | 'lock-warning'
  | 'midway'
  | 'anniversary'

/**
 * Days before the finish-by date each step covers, newest last. The steps
 * are anchored to the wedding date: finish-by is the wedding minus 5 days,
 * so 9 weeks before the wedding is 58 days before finish-by, 3 weeks
 * before is 16, and 10 days before the lock date is 10. Each window runs
 * until the next step's day, so a missed daily run still catches up, and
 * nothing is due past the finish-by date.
 */
export const NUDGE_STEPS: { step: NudgeStep; from: number; to: number }[] = [
  { step: 'nine-weeks', from: 58, to: 17 },
  { step: 'three-weeks', from: 16, to: 11 },
  { step: 'lock-warning', from: 10, to: 0 },
]

export const NUDGE_LABEL: Record<NudgeStep, string> = {
  'nine-weeks': '9 weeks before the wedding',
  'three-weeks': '3 weeks before the wedding',
  'lock-warning': '10 days before the plan locks',
  midway: 'Halfway to the wedding',
  anniversary: 'First anniversary playlist',
}

/** The couple's finish-by date: always 5 days before the wedding. */
export function finishDate(_planning: Pick<Planning, 'dueDate'>, eventDate: string): string {
  return shiftIso(eventDate, -5)
}

/** Whole days from one ISO date to another; negative once it has passed. */
export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return Number.NaN
  return Math.round((end - start) / 86_400_000)
}

export function stepFor(days: number): NudgeStep | null {
  if (!Number.isFinite(days)) return null
  return NUDGE_STEPS.find((item) => days <= item.from && days >= item.to)?.step ?? null
}

export type NudgeCouple = {
  status: string
  sample: boolean
  email: string
  eventDate: string
  planning: Pick<Planning, 'dueDate' | 'planLocked'>
  percent: number
}

export type NudgeDue = { step: NudgeStep; finish: string; days: number }

/** Why a couple gets no reminder, for the desk. Empty when one is due. */
export function nudgeBlock(couple: NudgeCouple, today: string): string {
  if (couple.sample) return 'Test booking'
  if (couple.status !== 'booked') return 'Not booked yet'
  if (!(couple.eventDate > today)) return 'Wedding has passed'
  if (couple.percent >= 100) return 'Plan finished'
  const finish = finishDate(couple.planning, couple.eventDate)
  if (couple.planning.planLocked) {
    return 'Plan locked'
  }
  const days = daysBetween(today, finish)
  if (days > 58) return 'More than 9 weeks to go'
  if (!hasCoupleAddress(couple.email)) return 'No email on file'
  return ''
}

/** The reminder due today, or null. Sending once per step is the caller's job. */
export function nudgeDue(couple: NudgeCouple, today: string): NudgeDue | null {
  if (nudgeBlock(couple, today)) return null
  const finish = finishDate(couple.planning, couple.eventDate)
  const days = daysBetween(today, finish)
  const step = stepFor(days)
  return step ? { step, finish, days } : null
}

export function nudgeLetter(input: {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  link: string
  due: NudgeDue
  answered: number
  total: number
  percent: number
  next: string
}): Letter {
  const { due } = input
  const finish = longDate(due.finish)
  // No progress statements and no money talk in these letters, ever: the
  // only state a letter may name is a not-yet-started plan, in plain words.
  const notStarted =
    due.step === 'nine-weeks' && input.answered === 0
      ? "You haven't started your music plan yet. "
      : ''
  const ask =
    due.step === 'lock-warning'
      ? `Your plan locks on ${finish} — five days before your wedding — so please finish it by then, and I can build your night around it.`
      : `Please finish it by ${finish} so I can build your night around it.`
  const subject =
    due.step === 'lock-warning'
      ? 'Your music plan locks soon'
      : due.step === 'three-weeks'
        ? 'Your music plan: three weeks to go'
        : 'A gentle reminder about your music plan'
  const lines = [
    `Hello ${pairNames(input.partnerOne, input.partnerTwo)},`,
    '',
    'This is a gentle automated reminder.',
    '',
    `${notStarted}${ask}`,
    input.next ? `Next up: ${input.next}.` : '',
    '',
    `Open your plan: ${input.link}`,
    "It saves as you go, and you can skip anything you're not sure about yet.",
    '',
    `Wedding date: ${longDate(input.eventDate)}`,
    '',
    `Martin · DJ Piper P\n${PUBLIC_EMAIL}`,
  ]
  return {
    subject,
    text: lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    fromName: 'Martin at DJ Piper P',
  }
}

/**
 * The mid-way touch: one warm check-in in the quiet months between the
 * booking and the wedding, sent halfway between the day the couple booked
 * and the wedding day. It is not a plan chase — the letter asks for
 * nothing, says nothing about plan progress, and never mentions money.
 * Its window closes the day the nine-weeks plan reminder window opens, so
 * the two never overlap. A booking with no booked-on date on file never
 * gets one.
 */
export type MidwayCouple = NudgeCouple & { bookedOn: string }

/** Halfway between the booking day and the wedding, or null when unknowable. */
export function midwayDate(bookedOn: string, eventDate: string): string | null {
  const booked = (bookedOn ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(booked)) return null
  const span = daysBetween(booked, eventDate)
  if (!Number.isFinite(span) || span <= 0) return null
  return shiftIso(booked, Math.floor(span / 2))
}

/** Why a couple gets no mid-way touch, for the desk. Empty when one is due. */
export function midwayBlock(couple: MidwayCouple, today: string): string {
  if (couple.sample) return 'Test booking'
  if (couple.status !== 'booked') return 'Not booked yet'
  if (!(couple.eventDate > today)) return 'Wedding has passed'
  if (couple.percent >= 100) return 'Plan finished'
  if (couple.planning.planLocked) return 'Plan locked'
  const midway = midwayDate(couple.bookedOn, couple.eventDate)
  if (!midway) return 'No booked date on file'
  if (today < midway) return 'Halfway point still to come'
  const finish = finishDate(couple.planning, couple.eventDate)
  if (daysBetween(today, finish) <= 58) return 'Plan reminders have started'
  if (!hasCoupleAddress(couple.email)) return 'No email on file'
  return ''
}

/** The mid-way touch due today, or null. Sending once is the caller's job. */
export function midwayDue(couple: MidwayCouple, today: string): NudgeDue | null {
  if (midwayBlock(couple, today)) return null
  const midway = midwayDate(couple.bookedOn, couple.eventDate)
  if (!midway) return null
  return { step: 'midway', finish: midway, days: daysBetween(today, midway) }
}

export function midwayLetter(input: {
  partnerOne: string
  partnerTwo: string
  venueName: string
  eventDate: string
}): Letter {
  const venue = (input.venueName ?? '').trim()
  const place = venue ? ` at ${venue}` : ''
  const lines = [
    `Hi ${pairNames(input.partnerOne, input.partnerTwo)},`,
    '',
    'This is a gentle automated reminder.',
    '',
    `Just checking in from my side — your day${place} on ${longDate(input.eventDate)} is getting closer, and I'm looking forward to it.`,
    '',
    'No homework and nothing you need to do. If you happen to be in a planning mood sometime, your planning portal is there whenever you want it — song ideas, the moments that matter to you, anything you want the night to feel like. Add to it in dribs and drabs, or leave it all for later. Both are completely fine.',
    '',
    "Mostly I just wanted you to know your date is in good hands and it's very much on my radar.",
    '',
    'All the best,',
    'Martin',
    'DJ Piper P — Piper P Wedding DJ',
    'Instagram: @dj_piperp',
  ]
  return {
    subject: 'Just checking in',
    text: lines.join('\n').trim(),
    fromName: 'Martin at DJ Piper P',
  }
}

/**
 * The anniversary playlist: while planning, a couple can ask to have
 * their playlist sent back on their first anniversary — the first dance,
 * the songs on their moments, and the ones that filled the floor. It is
 * a keepsake, not a chase: no prices, no pitch, and it only goes to a
 * couple who opted in and actually recorded songs. A couple with no
 * songs in their plan gets nothing — never a half-empty email.
 */
export type AnniversarySong = { song: string; artist: string }

export type AnniversaryMoment = AnniversarySong & { label: string }

export type AnniversarySongs = {
  firstDance: AnniversarySong | null
  moments: AnniversaryMoment[]
  dance: AnniversarySong[]
}

function songOf(item: { song: string; artist: string }): AnniversarySong {
  return { song: item.song.trim(), artist: item.artist.trim() }
}

function sameSong(a: AnniversarySong, b: AnniversarySong): boolean {
  return (
    a.song.toLowerCase() === b.song.toLowerCase() &&
    a.artist.toLowerCase() === b.artist.toLowerCase()
  )
}

/**
 * The moments whose songs are a WISHLIST, not a record of the day:
 * guest arrival and cocktail hour ask "Any songs you'd love to
 * hear?" — requests Martin may or may not have played, on parts of
 * the day with no single remembered moment. They stay out of the
 * anniversary playlist: an anniversary email naming a song that may
 * never have played would sound made up (Claude's call, adopted by
 * Martin, Dec 17, 2026). The exclusion keys on these being wishlist
 * questions — NOT on their moment kind. They happen to be the two
 * timed moments today, but a future timed moment with real songs of
 * the day must still count, so the timed kinds are deliberately not
 * skipped below.
 */
const WISHLIST_PRESET_KEYS: ReadonlySet<string> = new Set([
  'guest-arrival',
  'cocktail-hour',
])

/** The songs worth sending back, pulled from the couple's own plan. */
export function anniversarySongs(planning: Planning): AnniversarySongs {
  let firstDance: AnniversarySong | null = null
  const moments: AnniversaryMoment[] = []
  const dance: AnniversarySong[] = []
  for (const row of planning.timeline) {
    if (row.hidden) continue
    const label = row.label.trim() || row.activity
    const kind = momentKind(row.presetKey)
    if (row.presetKey === 'first-dance') {
      if (entryHasSong(row)) firstDance = songOf(row)
      continue
    }
    if (row.presetKey === 'open-dance') {
      // The song that opened the floor belongs with the dance songs.
      if (entryHasSong(row)) dance.push(songOf(row))
      continue
    }
    if (WISHLIST_PRESET_KEYS.has(row.presetKey)) continue
    if (kind === 'speakers' || kind === 'anchor') {
      continue
    }
    if (kind === 'party' || kind === 'entrance-party') {
      const entries = row.entries.filter(entryHasSong)
      if (entries.length > 0) {
        for (const entry of entries) {
          moments.push({
            label: entry.name.trim() ? `${label} — ${entry.name.trim()}` : label,
            ...songOf(entry),
          })
        }
      } else if (entryHasSong(row)) {
        moments.push({ label, ...songOf(row) })
      }
      continue
    }
    if (entryHasSong(row)) moments.push({ label, ...songOf(row) })
  }
  for (const item of songsOf(planning.mustPlayItems, planning.mustPlay)) {
    if (item.song.trim() || item.artist.trim()) dance.push(songOf(item))
  }
  // A song the couple already gets as their first dance or a moment is
  // not listed twice on the dance floor.
  const named = [
    ...(firstDance ? [firstDance] : []),
    ...moments.map(({ label: _label, ...song }) => song),
  ]
  const unique = dance.filter(
    (item, index) =>
      !named.some((song) => sameSong(song, item)) &&
      dance.findIndex((other) => sameSong(other, item)) === index,
  )
  return {
    firstDance,
    moments: moments.slice(0, 20),
    dance: unique.slice(0, 24),
  }
}

export function hasAnniversarySongs(songs: AnniversarySongs): boolean {
  return Boolean(
    songs.firstDance || songs.moments.length > 0 || songs.dance.length > 0,
  )
}

/**
 * The first anniversary of a wedding date. A 29 February wedding marks
 * it on 28 February in the years without a 29th — the day before, never
 * a day late into March.
 */
export function anniversaryDate(eventDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return ''
  const [year, month, day] = eventDate.split('-').map(Number)
  if (!year || !month || !day) return ''
  const clamped = month === 2 && day === 29 ? 28 : day
  const date = new Date(Date.UTC(year + 1, month - 1, clamped))
  if (!Number.isFinite(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

export type AnniversaryCouple = {
  status: string
  sample: boolean
  email: string
  eventDate: string
  optedIn: boolean
  songs: AnniversarySongs
}

/** Days after the anniversary the send still goes out, catching up a missed run. */
export const ANNIVERSARY_WINDOW_DAYS = 7

/** Why a couple gets no anniversary playlist, for the desk. Empty when one is due. */
export function anniversaryBlock(
  couple: AnniversaryCouple,
  today: string,
): string {
  if (couple.sample) return 'Test booking'
  if (couple.status !== 'booked') return 'Not booked yet'
  if (!couple.optedIn) return 'Not opted in'
  const date = anniversaryDate(couple.eventDate)
  if (!date) return 'No wedding date on file'
  if (today < date) return 'Anniversary still to come'
  if (daysBetween(date, today) > ANNIVERSARY_WINDOW_DAYS)
    return 'Anniversary has passed'
  if (!hasAnniversarySongs(couple.songs)) return 'No songs recorded'
  if (!hasCoupleAddress(couple.email)) return 'No email on file'
  return ''
}

/**
 * The anniversary playlist due today, or null. The finish it carries is
 * the anniversary date itself, which never moves — so the caller's claim
 * on it can only ever be taken once, however long the window runs.
 */
export function anniversaryDue(
  couple: AnniversaryCouple,
  today: string,
): NudgeDue | null {
  if (anniversaryBlock(couple, today)) return null
  const date = anniversaryDate(couple.eventDate)
  return { step: 'anniversary', finish: date, days: daysBetween(today, date) }
}

export function anniversaryLetter(input: {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  songs: AnniversarySongs
}): Letter {
  const songLine = (item: AnniversarySong) =>
    item.artist ? `"${item.song}" — ${item.artist}` : `"${item.song}"`
  const lines = [
    `Hi ${pairNames(input.partnerOne, input.partnerTwo)},`,
    '',
    'This is a gentle automated reminder.',
    '',
    'Happy anniversary — one year ago today, you two got married. Back when you were planning, you asked me to send your playlist when this day came, so here it is: the songs from your night.',
  ]
  if (input.songs.firstDance) {
    lines.push('', 'Your first dance:', songLine(input.songs.firstDance))
  }
  if (input.songs.moments.length > 0) {
    lines.push(
      '',
      'The moments:',
      ...input.songs.moments.map(
        (moment) => `${moment.label}: ${songLine(moment)}`,
      ),
    )
  }
  if (input.songs.dance.length > 0) {
    lines.push(
      '',
      'On the dance floor:',
      ...input.songs.dance.map(songLine),
    )
  }
  lines.push(
    '',
    'Hope it brings the night back for a few minutes.',
    '',
    'If a friend of yours gets engaged, you know where to find me.',
    '',
    'All the best,',
    'Martin',
    'DJ Piper P — Piper P Wedding DJ',
    'Instagram: @dj_piperp',
  )
  return {
    subject: 'Happy anniversary — your playlist from the night',
    text: lines.join('\n').trim(),
    fromName: 'Martin at DJ Piper P',
  }
}

export type NudgeRow = {
  slug: string
  couple: string
  eventDate: string
  finish: string
  percent: number
  email: string
  /** Why nothing goes out, or '' when a reminder is due or waiting. */
  block: string
  /** The step that would go out today, if any. */
  due: string
  last: { step: string; at: string; delivered: boolean; detail: string } | null
}
