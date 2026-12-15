import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  PORTAL_SIGN_IN_LINK_NOTE,
  PORTAL_SIGN_IN_LINK_OFFER,
  PORTAL_SIGN_IN_LINK_SENT_LABEL,
} from './signin-copy.ts'

/**
 * "Email me a sign-in link instead" answers the same whether the
 * hinted slug is a live booking, a deleted one, or nothing at all —
 * that sameness keeps a plan's existence from leaking. The old
 * button flipped to "Link sent — check your email" in every case,
 * so a couple whose booking was gone (or whose hint was stale) was
 * told an email was coming that never existed. The words now have
 * to stay true in both cases: conditional about the send, silent
 * about the plan, and still useful to a genuine couple.
 */
describe('portal sign-in link wording', () => {
  it('never claims a link was sent', () => {
    for (const copy of [
      PORTAL_SIGN_IN_LINK_OFFER,
      PORTAL_SIGN_IN_LINK_SENT_LABEL,
      PORTAL_SIGN_IN_LINK_NOTE,
    ]) {
      assert.ok(!copy.includes('Link sent'), copy)
      assert.ok(!copy.includes('check your email'), copy)
    }
  })

  it('speaks conditionally, so it neither confirms nor denies a plan', () => {
    assert.ok(
      PORTAL_SIGN_IN_LINK_NOTE.startsWith(
        "If this device is linked to a plan, a sign-in link is on its way to that plan's email.",
      ),
    )
    assert.ok(
      PORTAL_SIGN_IN_LINK_OFFER.startsWith(
        'If this device is linked to a plan,',
      ),
    )
  })

  it('tells a genuine couple what to do when nothing arrives', () => {
    assert.ok(PORTAL_SIGN_IN_LINK_NOTE.includes('spam folder'))
    assert.ok(PORTAL_SIGN_IN_LINK_NOTE.includes('booking email'))
    assert.ok(PORTAL_SIGN_IN_LINK_NOTE.includes('passcode'))
  })

  it('the gate reports the outcome with this wording and no other', () => {
    const source = readFileSync(
      new URL('../../routes/portal/route.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(source.includes('PORTAL_SIGN_IN_LINK_NOTE'))
    assert.ok(source.includes('PORTAL_SIGN_IN_LINK_SENT_LABEL'))
    assert.ok(source.includes('PORTAL_SIGN_IN_LINK_OFFER'))
    assert.ok(!source.includes('Link sent'))
  })
})
