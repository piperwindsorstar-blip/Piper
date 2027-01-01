/**
 * The result handling behind Manage's "Email yourself a fresh
 * sign-in link" button, as a pure state machine so the behaviour is
 * testable without a browser.
 *
 * The button used to flip to "Link sent — check your inbox." on ANY
 * answer from the server — including the answer that says the mail
 * never went out (requestRsvpSignIn returns ok:false when the send
 * fails). A failed send was reported to the couple as a success.
 * Here the state only reaches 'sent' when the call's result says the
 * email was actually sent; a failure lands on 'failed', which keeps
 * the button on screen so another attempt is one tap away.
 */

/** The button's life: untouched, sending, sent, or failed (retryable). */
export type SignInLinkStage = 'idle' | 'sending' | 'sent' | 'failed'

export type SignInLinkEvent = 'click' | 'succeeded' | 'failed'

export const SIGN_IN_LINK_START: SignInLinkStage = 'idle'

/** What the couple sees once a send has genuinely gone out. */
export const SIGN_IN_LINK_SENT = 'Link sent — check your inbox.'

/**
 * What the couple sees when a send did not go out. Plain, no server
 * wording and no internal detail — and it never claims a send.
 */
export const SIGN_IN_LINK_FAILED =
  "That didn't send — give it another try in a moment."

/**
 * What the couple sees when the request cap stopped the send: the
 * truth, in the same plain register. The server's capped answer
 * carries these same words (requestRsvpSignIn), and a test keeps
 * the two from drifting apart.
 */
export const SIGN_IN_LINK_CAPPED =
  'Too many link requests just now — wait a few minutes and try again.'

/**
 * The note a failed send shows. A capped request is its own story —
 * nothing was broken, the couple just asked too often — so it gets
 * its own words; every other failure gets the plain one.
 */
export function signInLinkFailureNote(
  result: { ok: boolean; capped?: boolean } | null | undefined,
): string {
  return result?.capped ? SIGN_IN_LINK_CAPPED : SIGN_IN_LINK_FAILED
}

export function signInLinkStep(
  stage: SignInLinkStage,
  event: SignInLinkEvent,
): SignInLinkStage {
  switch (event) {
    case 'click':
      // A click only starts a send from rest or from a failure (the
      // retry). While a send is in flight — or once one has landed —
      // extra clicks change nothing.
      return stage === 'idle' || stage === 'failed' ? 'sending' : stage
    case 'succeeded':
      return stage === 'sending' ? 'sent' : stage
    case 'failed':
      return stage === 'sending' ? 'failed' : stage
  }
}

/**
 * Maps the sign-in request's result to the event the machine
 * understands. This is the step the old button skipped: it treated
 * the click itself as the success. Anything that is not an explicit
 * ok — a failure result, or a call that threw before answering —
 * is a failure.
 */
export function signInLinkOutcome(
  result: { ok: boolean } | null | undefined,
): SignInLinkEvent {
  return result?.ok ? 'succeeded' : 'failed'
}
