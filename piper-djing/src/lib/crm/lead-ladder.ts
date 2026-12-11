/**
 * The enquiry ladder (approved plan, Dec 6, 2026 — ~/workspace/learning/enquiry-ladder-plan.md).
 * Four stages, two exits. Fit is a tag on the lead, never a stage.
 * Stage ids are stored on the lead row; labels are what Martin sees.
 */
export const LEAD_STAGES = [
  { id: 'new', label: 'New Enquiry' },
  { id: 'talking', label: 'Talking' },
  { id: 'booked', label: 'Booked' },
  { id: 'reviewed', label: 'Reviewed / Referred' },
  { id: 'date-taken', label: 'Date Taken' },
  { id: 'went-quiet', label: 'Went Quiet' },
] as const

export type LeadStage = (typeof LEAD_STAGES)[number]['id']

export const LEAD_STAGE_IDS: ReadonlySet<string> = new Set(
  LEAD_STAGES.map((stage) => stage.id),
)

export function asLeadStage(value: unknown): LeadStage {
  return typeof value === 'string' && LEAD_STAGE_IDS.has(value)
    ? (value as LeadStage)
    : 'new'
}

export function leadStageLabel(stage: LeadStage): string {
  return LEAD_STAGES.find((item) => item.id === stage)?.label ?? 'New Enquiry'
}

export const LEAD_FITS = [
  { id: 'strong', label: 'Strong Fit' },
  { id: 'standard', label: 'Standard' },
  { id: 'long', label: 'Long Shot' },
] as const

export type LeadFit = '' | (typeof LEAD_FITS)[number]['id']

export function asLeadFit(value: unknown): LeadFit {
  return value === 'strong' || value === 'standard' || value === 'long'
    ? value
    : ''
}

export function leadFitLabel(fit: LeadFit): string {
  return LEAD_FITS.find((item) => item.id === fit)?.label ?? ''
}

export type NextStep = { text: string; tone: 'due' | 'ok' | 'quiet' }

/**
 * The next thing owed on a lead, from the approved follow-up cadence
 * (first reply within the hour, then Day 1–2, Day 4, Day 7 hold, Day 14
 * breakup — counted from the enquiry landing; a reply resets the clock,
 * which the Talking stage already expresses).
 */
export function nextStepForLead(input: {
  stage: LeadStage
  responded: boolean
  createdAt: string | null
  now?: Date
}): NextStep {
  switch (input.stage) {
    case 'booked':
      return { text: 'On the booking track — cadence done', tone: 'ok' }
    case 'reviewed':
      return { text: 'Review or referral in — the payoff', tone: 'ok' }
    case 'date-taken':
      return { text: 'Date was taken — referral sent', tone: 'quiet' }
    case 'went-quiet':
      return { text: 'Went quiet — reopens if they reply', tone: 'quiet' }
    case 'talking':
      return {
        text: 'Real conversation going — cadence paused',
        tone: 'ok',
      }
  }
  // stage === 'new'
  if (!input.responded) {
    return { text: 'Reply due — within the hour', tone: 'due' }
  }
  const created = input.createdAt ? Date.parse(input.createdAt) : NaN
  if (Number.isNaN(created)) {
    return { text: 'First reply sent — Day 1–2 touch next', tone: 'quiet' }
  }
  const now = input.now ?? new Date()
  const days = Math.max(0, Math.floor((now.getTime() - created) / 86_400_000))
  if (days < 1)
    return { text: 'First reply sent — Day 1–2 touch next', tone: 'quiet' }
  if (days < 3) return { text: 'Day 1–2 touch due', tone: 'due' }
  if (days < 7) return { text: 'Day 4 follow-up due', tone: 'due' }
  if (days < 14)
    return { text: 'Day 7 — offer the free 30-day hold', tone: 'due' }
  if (days < 21) return { text: 'Day 14 — breakup touch due', tone: 'due' }
  return { text: 'Breakup window passed — Went Quiet if no reply', tone: 'due' }
}
