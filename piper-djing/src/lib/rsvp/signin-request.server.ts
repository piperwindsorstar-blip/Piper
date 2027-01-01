import { noteTryKey, triesLockedKey } from '../auth/session.server.ts'
import type { RsvpWedding } from './model.ts'
import { listRsvps, newToken, updateRsvpWedding } from './store.server.ts'

/**
 * The decision behind "email me a sign-in link" — who gets a link,
 * and what a request may and may not do — lifted out of the server
 * function so it can be exercised without a browser. The handler
 * (requestRsvpSignIn) only turns an answer into a send and a reply.
 *
 * The cap is the portal's five-in-fifteen, counted two ways: by the
 * caller's address and by the email being asked for. Either alone
 * can be rotated — a new address, a new name — so both are counted,
 * and a request counts against both whether or not it matches
 * anything, or probing would be free.
 *
 * A capped request sends nothing and, just as important, WRITES
 * nothing. Issuing a link replaces the wedding's stored token, so
 * before this cap a flood of requests did double damage: it filled
 * the couple's inbox AND kept killing the link they already held.
 * The token a capped flood leaves behind is the one that was live
 * when the cap tripped, and it still opens.
 */
export type RsvpSignInRequest =
  | { answer: 'invalid' }
  | { answer: 'capped'; own: boolean }
  | { answer: 'miss' }
  | { answer: 'issued'; wedding: RsvpWedding; token: string; own: boolean }

export async function requestRsvpSignInLink(
  emailGiven: string,
  callerKey: string,
  ownSlug: string,
): Promise<RsvpSignInRequest> {
  const email = emailGiven.toLowerCase()
  if (!email.includes('@')) return { answer: 'invalid' }

  // Either of the couple's addresses matches — the one the site was
  // set up with, or the partner email they added in Settings. The
  // match changes nothing the caller can see: matched, partner or
  // miss, the handler's reply is the same, so this stays useless
  // as a way to probe for a site.
  const weddings = (await listRsvps()).filter(
    (item) =>
      item.email.toLowerCase() === email ||
      item.partnerEmail.toLowerCase() === email,
  )
  const paid = weddings.find((item) => item.paid)
  const wedding = paid ?? (weddings.length > 0 ? weddings[0] : null)
  const own = wedding !== null && ownSlug !== '' && ownSlug === wedding.slug

  const ipKey = `rsvp-signin:ip:${callerKey}`
  const emailKey = `rsvp-signin:email:${email}`
  if ((await triesLockedKey(ipKey)) || (await triesLockedKey(emailKey))) {
    return { answer: 'capped', own }
  }
  await noteTryKey(ipKey)
  await noteTryKey(emailKey)

  if (!wedding) return { answer: 'miss' }

  const token = newToken()
  const expires = new Date(Date.now() + 7 * 86_400_000).toISOString()
  // Issue the token on the fresh record, through the guard — the
  // list scan above may be a beat old, and a plain write here could
  // erase a guest reply that landed in between.
  const issued = await updateRsvpWedding(wedding.slug, (fresh) => ({
    ...fresh,
    signInToken: token,
    signInExpires: expires,
  }))
  return { answer: 'issued', wedding: issued.wedding, token, own }
}
