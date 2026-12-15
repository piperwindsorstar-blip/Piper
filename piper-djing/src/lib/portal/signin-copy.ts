/**
 * What the passcode gate says around "Email me a sign-in link
 * instead." The request answers the same whether or not the slug
 * this device is hinting at is a live booking — that sameness is
 * what keeps a plan's existence from leaking — so the words have to
 * stay true in both cases: they may not claim an email was sent,
 * and they may not confirm or deny a plan. A genuine couple still
 * learns what to expect, and what to do when nothing shows up.
 */

/** The offer, shown above the button while the gate has a hint. */
export const PORTAL_SIGN_IN_LINK_OFFER =
  'If this device is linked to a plan, I can email a one-time sign-in link to the address on that booking instead. It works for 7 days.'

/** The button once the request has been made. A request was sent; an email may not have been. */
export const PORTAL_SIGN_IN_LINK_SENT_LABEL = 'Request sent'

/** The note under the button once the request has been made. */
export const PORTAL_SIGN_IN_LINK_NOTE =
  "If this device is linked to a plan, a sign-in link is on its way to that plan's email. Nothing there in a few minutes? Check the spam folder — or open the plan link from your booking email on this device, or use your passcode above."
