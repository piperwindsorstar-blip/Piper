import { PUBLIC_EMAIL } from '../crm/defaults.ts'
import { longDate } from '../crm/dates.ts'
import { hasCoupleAddress } from '../crm/mail-copy.ts'
import type { Letter } from '../crm/mail-copy.ts'
import type { Planning } from '../crm/planning.ts'
import { shiftIso } from './progress.ts'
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
 * when a couple would otherwise hear nothing.
 */

export type NudgeStep =
  | 'nine-weeks'
  | 'three-weeks'
  | 'lock-warning'
  | 'midway'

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
