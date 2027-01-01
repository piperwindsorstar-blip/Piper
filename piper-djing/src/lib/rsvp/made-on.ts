/**
 * The "Made …" line the printed hand-offs carry (Pass A, Dec 16, 2026):
 * when this copy was generated, Toronto time, and how many coming guests
 * it reports — so two printouts a week apart can be told apart on paper,
 * and the caterer can see which one is newest. Pure: the caller passes
 * the moment of generation.
 */

const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  month: 'short',
  day: 'numeric',
})

const timeFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const fileDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** "Made Dec 16 · 11:44 p.m. · 84 coming" */
export function madeOnLine(now: Date, coming: number): string {
  return `Made ${dateFormat.format(now)} · ${timeFormat.format(now)} · ${coming} coming`
}

/** "2026-12-16" in Toronto — the generation day, for download filenames. */
export function madeOnFileDay(now: Date): string {
  const parts = fileDayFormat.formatToParts(now)
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

const fileTimeFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/**
 * "2026-12-16-2344" in Toronto — the generation day AND time, for
 * download filenames, so two downloads on the same day can be told
 * apart in a downloads folder (checkpoint fix, Dec 16, 2026).
 */
export function madeOnFileStamp(now: Date): string {
  const parts = fileTimeFormat.formatToParts(now)
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${madeOnFileDay(now)}-${get('hour')}${get('minute')}`
}
