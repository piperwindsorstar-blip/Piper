/**
 * The one long-date style every surface shares — "17 December 2026",
 * en-GB day-first. Both readers below format through here so the
 * style can never drift apart again: longDate names a stored
 * calendar day (read in UTC, the day as written), and the portal's
 * stampDateLabel names a stored instant on Toronto's calendar.
 */
export function longDateLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

export function longDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return longDateLabel(new Date(Date.UTC(year, month - 1, day)), 'UTC')
}

/** "Saturday, June 5, 2027" — the weekday spelled out, US order. */
export function fullDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
