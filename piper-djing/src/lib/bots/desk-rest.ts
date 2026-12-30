const RESOURCES = [
  'leads',
  'bookings',
  'invoices',
  'payments',
  'purchases',
  'money',
  'packages',
  'terms',
  'questions',
  'media',
  'reviews',
  'bots',
  'emails',
  'externals',
  'venues',
  'settings',
  'rsvps',
  'notes',
  'finances',
] as const

export type DeskBotTarget = {
  resource: (typeof RESOURCES)[number]
  id: string | null
}

export function bareBotPath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/')
    ? pathname.slice(0, -1)
    : pathname
}

/** GET /api/bots/v1 is this desk's usage page. Join and glance stay off it. */
export function isDeskUsageRoot(pathname: string): boolean {
  return bareBotPath(pathname) === '/api/bots/v1'
}

export function isDeskGlance(pathname: string): boolean {
  return bareBotPath(pathname) === '/api/bots/v1/glance'
}

export function deskBotTarget(pathname: string): DeskBotTarget | null {
  const bare = bareBotPath(pathname)
  const match = /^\/api\/bots\/v1\/([a-z]+)(?:\/([^/]+))?$/.exec(bare)
  if (!match) return null
  const resource = match[1]
  if (!resource || !(RESOURCES as readonly string[]).includes(resource))
    return null
  return {
    resource: resource as DeskBotTarget['resource'],
    id: match[2] || null,
  }
}

/** /api/bots/v1/hub-feed/{key} — snapshot keys Vows jobs push for the Today page. */
export function hubFeedKey(pathname: string): string | null {
  const match = /^\/api\/bots\/v1\/hub-feed\/([a-z0-9][a-z0-9-]{0,39})$/.exec(
    bareBotPath(pathname),
  )
  return match?.[1] ?? null
}

/** /api/bots/v1/imported-plans — planning-form song picks fed into the Songs page. */
export function isImportedPlansPath(pathname: string): boolean {
  return bareBotPath(pathname) === '/api/bots/v1/imported-plans'
}

/**
 * /api/bots/v1/planning-export — every booking's portal planning JSON,
 * for backups. The bookings resource leaves planning out on purpose
 * (it is the couple's whole plan, not desk summary data), so without
 * this path no backup anywhere contains it. Read-only, and gated to
 * writer/CEO bots in the handler — never public, never couple-facing.
 */
export function isPlanningExportPath(pathname: string): boolean {
  return bareBotPath(pathname) === '/api/bots/v1/planning-export'
}

/**
 * /api/bots/v1/gallery-qr-export — every booking's HitchPics gallery
 * QR image, bytes included, for backups. The bookings resource carries
 * the QR's metadata only (never the bytes), so without this path a
 * backup would restore the record and lose the image. Read-only, and
 * gated to writer/CEO bots in the handler — never public, never
 * couple-facing.
 */
export function isGalleryQrExportPath(pathname: string): boolean {
  return bareBotPath(pathname) === '/api/bots/v1/gallery-qr-export'
}

/**
 * /api/bots/v1/guest-list-totals — the nameless totals kept when a
 * guest list is deleted under the 90-day rule, for backups. The totals
 * are the only record that survives a deletion, so a backup that
 * missed them would lose the count forever. Read-only, writer/CEO
 * bots only, like the other exports.
 */
export function isGuestListTotalsPath(pathname: string): boolean {
  return bareBotPath(pathname) === '/api/bots/v1/guest-list-totals'
}

const RSVP_SLUG = '([a-z0-9]+(?:-[a-z0-9]+)*)'
const RSVP_TOKEN = '([A-Za-z0-9_-]+)'

export type RsvpBotAction =
  | { kind: 'emails'; id: string }
  | { kind: 'questions'; id: string }
  | { kind: 'question-reply'; id: string; questionId: string }
  | { kind: 'guests'; id: string }
  | { kind: 'guest'; id: string; guestId: string }

/** Nested RSVP paths. The two-segment desk routes stay on deskBotTarget. */
export function rsvpBotTarget(pathname: string): RsvpBotAction | null {
  const bare = bareBotPath(pathname)
  const emails = new RegExp(`^/api/bots/v1/rsvps/${RSVP_SLUG}/emails$`).exec(
    bare,
  )
  if (emails?.[1]) return { kind: 'emails', id: emails[1] }
  const questions = new RegExp(
    `^/api/bots/v1/rsvps/${RSVP_SLUG}/questions$`,
  ).exec(bare)
  if (questions?.[1]) return { kind: 'questions', id: questions[1] }
  const reply = new RegExp(
    `^/api/bots/v1/rsvps/${RSVP_SLUG}/questions/${RSVP_TOKEN}/reply$`,
  ).exec(bare)
  if (reply?.[1] && reply[2]) {
    return { kind: 'question-reply', id: reply[1], questionId: reply[2] }
  }
  const guests = new RegExp(`^/api/bots/v1/rsvps/${RSVP_SLUG}/guests$`).exec(
    bare,
  )
  if (guests?.[1]) return { kind: 'guests', id: guests[1] }
  const guest = new RegExp(
    `^/api/bots/v1/rsvps/${RSVP_SLUG}/guests/${RSVP_TOKEN}$`,
  ).exec(bare)
  if (guest?.[1] && guest[2]) {
    return { kind: 'guest', id: guest[1], guestId: guest[2] }
  }
  return null
}
