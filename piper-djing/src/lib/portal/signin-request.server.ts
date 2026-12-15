import { noteTryKey, triesLockedKey } from '../auth/session.server.ts'
import { issueCoupleSignInToken } from '../crm/store.server.ts'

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
