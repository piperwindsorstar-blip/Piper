import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  SIGN_IN_LINK_CAPPED,
  SIGN_IN_LINK_FAILED,
  SIGN_IN_LINK_SENT,
  SIGN_IN_LINK_START,
  signInLinkFailureNote,
  signInLinkOutcome,
  signInLinkStep,
  type SignInLinkEvent,
  type SignInLinkStage,
} from './sign-in-link.ts'

/**
 * The defect (flagged Dec 15, 2026): Manage's "Email yourself a
 * fresh sign-in link" button flipped to "Link sent — check your
 * inbox." on ANY response from requestRsvpSignIn — it never looked
 * at the result, and the server does answer ok:false when the mail
 * send fails. A couple whose link never went out was told it had.
 * These tests pin the fix: 'sent' is reachable only through a
 * result that says the email was sent, and a failure leaves the
 * button usable for another try.
 */

function play(events: Array<SignInLinkEvent>): SignInLinkStage {
  return events.reduce<SignInLinkStage>(
    (stage, event) => signInLinkStep(stage, event),
    SIGN_IN_LINK_START,
  )
}

describe('the sign-in link button machine', () => {
  it('reaches sent only through a click and a successful result', () => {
    assert.equal(play(['click', 'succeeded']), 'sent')
  })

  it('a click alone never reaches sent', () => {
    assert.equal(play(['click']), 'sending')
    assert.equal(play([]), 'idle')
  })

  it('a failed result lands on failed, not sent', () => {
    assert.equal(play(['click', 'failed']), 'failed')
  })

  it('a failure leaves the button usable: the next click sends again', () => {
    assert.equal(play(['click', 'failed', 'click']), 'sending')
    assert.equal(play(['click', 'failed', 'click', 'succeeded']), 'sent')
  })

  it('clicks during a send, or after one landed, change nothing', () => {
    assert.equal(play(['click', 'click']), 'sending')
    assert.equal(play(['click', 'succeeded', 'click']), 'sent')
  })

  it('stray results outside a send are ignored', () => {
    assert.equal(play(['succeeded']), 'idle')
    assert.equal(play(['failed']), 'idle')
    assert.equal(play(['click', 'failed', 'succeeded']), 'failed')
  })
})

describe('the result decides, not the click', () => {
  it('an ok result is the success event', () => {
    assert.equal(signInLinkOutcome({ ok: true }), 'succeeded')
  })

  it('a not-ok result — the mail failed — is the failure event', () => {
    assert.equal(signInLinkOutcome({ ok: false }), 'failed')
  })

  it('no result at all (the call threw) is the failure event', () => {
    assert.equal(signInLinkOutcome(null), 'failed')
    assert.equal(signInLinkOutcome(undefined), 'failed')
  })

  it('the full path: click, then the outcome of each kind of answer', () => {
    const after = (result: { ok: boolean } | null) =>
      signInLinkStep(
        signInLinkStep(SIGN_IN_LINK_START, 'click'),
        signInLinkOutcome(result),
      )
    assert.equal(after({ ok: true }), 'sent')
    assert.equal(after({ ok: false }), 'failed')
    assert.equal(after(null), 'failed')
  })
})

describe('the wording', () => {
  it('success keeps the existing words', () => {
    assert.equal(SIGN_IN_LINK_SENT, 'Link sent — check your inbox.')
  })

  it('failure never claims a send and leaks no server detail', () => {
    assert.equal(
      SIGN_IN_LINK_FAILED,
      "That didn't send — give it another try in a moment.",
    )
    assert.ok(!/sent|inbox/i.test(SIGN_IN_LINK_FAILED.replace("didn't send", '')))
  })
})

describe('the capped failure gets its own truthful note', () => {
  it('a capped result shows the capped words', () => {
    assert.equal(
      signInLinkFailureNote({ ok: false, capped: true }),
      SIGN_IN_LINK_CAPPED,
    )
    assert.equal(
      SIGN_IN_LINK_CAPPED,
      'Too many link requests just now — wait a few minutes and try again.',
    )
  })

  it('every other failure — and no result at all — shows the plain note', () => {
    assert.equal(signInLinkFailureNote({ ok: false }), SIGN_IN_LINK_FAILED)
    assert.equal(signInLinkFailureNote(null), SIGN_IN_LINK_FAILED)
    assert.equal(signInLinkFailureNote(undefined), SIGN_IN_LINK_FAILED)
  })

  it('the capped words never claim a send either', () => {
    assert.ok(!/sent|inbox/i.test(SIGN_IN_LINK_CAPPED))
  })

  it("the server's capped answer carries these same words", () => {
    const functions = readFileSync(
      new URL('../../lib/rsvp/rsvp.functions.ts', import.meta.url),
      'utf8',
    )
    const handler = functions.slice(
      functions.indexOf('export const requestRsvpSignIn'),
      functions.indexOf('export const checkRsvpSignIn'),
    )
    assert.ok(handler.includes(SIGN_IN_LINK_CAPPED))
  })
})

describe('the Manage button is wired to the result (source pin)', () => {
  const source = readFileSync(new URL('./manage.tsx', import.meta.url), 'utf8')
  const button = source.slice(
    source.indexOf('function SignInLinkButton'),
    source.indexOf('export function ManageShell'),
  )

  it('the button block was found', () => {
    assert.ok(button.length > 0)
    assert.ok(button.includes('Email yourself a fresh sign-in link'))
  })

  it('its state derives from the call result through the outcome map', () => {
    assert.ok(button.includes('signInLinkOutcome('))
    assert.ok(button.includes('signInLinkStep('))
  })

  it('its failure note derives from the result too — capped is its own story', () => {
    assert.ok(button.includes('signInLinkFailureNote('))
  })

  it('the old unconditional flip is gone', () => {
    assert.ok(!button.includes('setSent(true)'))
    assert.ok(!source.includes('.then(() => setSent(true))'))
  })

  it('both outcome wordings come from the shared constants', () => {
    assert.ok(button.includes('SIGN_IN_LINK_SENT'))
    assert.ok(button.includes('SIGN_IN_LINK_FAILED'))
  })
})
