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
 */

export type NudgeStep = 'nine-weeks' | 'three-weeks' | 'lock-warning'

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
