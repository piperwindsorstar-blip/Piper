/**
 * What the passcode gate says around its "Email me a sign-in link"
 * form. The request answers the same whether or not the typed
 * email matches a booking — that sameness is what keeps a plan's
 * existence from leaking — so the words have to stay true in both
 * cases: they may not claim an email was sent, and they may not
 * confirm or deny a plan. A genuine couple still learns what to
 * expect, and what to do when nothing shows up.
 */

/** The offer, shown above the email field. */
export const PORTAL_SIGN_IN_LINK_OFFER =
  'Or enter the email on your booking and I can email a one-time sign-in link to it instead. It works for 7 days.'

/** The button once the request has been made. A request was sent; an email may not have been. */
export const PORTAL_SIGN_IN_LINK_SENT_LABEL = 'Request sent'

/** The note under the form once the request has been made. */
export const PORTAL_SIGN_IN_LINK_NOTE =
  'If this email matches a plan, a sign-in link is on its way to it. Nothing there in a few minutes? Check the spam folder — or open the plan link from your booking email, or use your passcode above.'
