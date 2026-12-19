import { noteTryKey, triesLockedKey } from '../auth/session.server.ts'
import { bookingsByEmail, issueCoupleSignInToken } from '../crm/store.server.ts'
import type { BookingEmailMatch } from '../crm/store.server.ts'
import { torontoToday } from '../piper/rules.ts'

/**
 * Issuing a portal sign-in link for a request from the passcode
 * gate, behind the booking's own cap. The gate already counts the
 * caller's address (triesLocked('portal-signin') in the handler);
 * an address alone is defeated by rotating addresses, so the
 * booking being linked to gets a count of its own, in the same
 * five-in-fifteen shape.
 *
 * A capped request issues NOTHING: issuing replaces the booking's
 * stored token, so a flood of capped requests would keep killing
 * the link the couple already holds. Null is also what a stale
 * hint gets, and the gate's answer is the same either way — the
 * caller never learns which of the two it was.
 */
export async function issuePortalSignInForRequest(
  slug: string,
): Promise<{ email: string; token: string } | null> {
  if (!slug) return null
  const key = `portal-signin-booking:${slug}`
  if (await triesLockedKey(key)) return null
  await noteTryKey(key)
  return issueCoupleSignInToken(slug)
}

/**
 * Which booking an email address's sign-in link belongs to, when
 * the address is on file for more than one: the nearest wedding
 * still to come, and when all of them are past, the most recent
 * one. Dates are YYYY-MM-DD, so they sort as written; a tie on the
 * day goes to the lower slug, so the pick never depends on the
 * order the store happened to return the rows in. Real couples
 * have one booking per address — this rule is what keeps a shared
 * address (and Martin's own test bookings) deterministic.
 */
export function pickSignInBooking(
  matches: BookingEmailMatch[],
  today: string,
): BookingEmailMatch | null {
  const byDayThenSlug = (a: BookingEmailMatch, b: BookingEmailMatch) =>
    a.eventDate === b.eventDate
      ? a.slug < b.slug
        ? -1
        : a.slug > b.slug
          ? 1
          : 0
      : a.eventDate < b.eventDate
        ? -1
        : 1
  const upcoming = matches
    .filter((match) => match.eventDate >= today)
    .sort(byDayThenSlug)
  if (upcoming.length > 0) return upcoming[0]
  const past = matches.slice().sort(byDayThenSlug)
  return past.at(-1) ?? null
}

/**
 * The decision behind the gate's "email me a sign-in link" form —
 * the RSVP sign-in core (lib/rsvp/signin-request.server.ts) ported
 * to the portal: the couple types the email on their booking, and
 * a match is issued a link through the booking's own cap above.
 * The handler (requestPortalSignInLink) only turns an answer into
 * a send and a reply.
 *
 * The cap is five-in-fifteen counted two ways, by the caller's
 * address and by the email being asked for, and a request counts
 * against both whether or not it matches anything — either alone
 * can be rotated, and free probing is what the pair prevents. A
 * capped request issues NOTHING (issuing replaces the booking's
 * stored token, so a capped flood would keep killing the link the
 * couple already holds) and the handler's answer never changes:
 * capped, miss, and issued all read the same on the gate.
 */
export type PortalEmailSignInRequest =
  | { answer: 'invalid' }
  | { answer: 'capped' }
  | { answer: 'miss' }
  | { answer: 'issued'; slug: string; email: string; token: string }

export async function requestPortalSignInByEmail(
  emailGiven: string,
  callerKey: string,
): Promise<PortalEmailSignInRequest> {
  const email = emailGiven.trim().toLowerCase()
  if (!email.includes('@')) return { answer: 'invalid' }

  const ipKey = `portal-signin:ip:${callerKey}`
  const emailKey = `portal-signin:email:${email}`
  if ((await triesLockedKey(ipKey)) || (await triesLockedKey(emailKey))) {
    return { answer: 'capped' }
  }
  await noteTryKey(ipKey)
  await noteTryKey(emailKey)

  const pick = pickSignInBooking(await bookingsByEmail(email), torontoToday())
  if (!pick) return { answer: 'miss' }

  const issued = await issuePortalSignInForRequest(pick.slug)
  if (!issued) return { answer: 'capped' }
  return {
    answer: 'issued',
    slug: pick.slug,
    email: issued.email,
    token: issued.token,
  }
}
