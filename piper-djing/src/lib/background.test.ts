import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * The sign-in link requests answer the same whether or not anything
 * was found — that sameness is the anti-enumeration wall. An AWAITED
 * email send would quietly break it: a match answers a full mail
 * round trip slower than a miss, and the timing alone says the
 * thing exists. These pins keep both request handlers sending via
 * afterResponse (the mail goes out after the answer), and keep the
 * one honest exception honest: a caller already signed in to the
 * very wedding they are emailing about is told the real result.
 */
const read = (url: string) => readFileSync(new URL(url, import.meta.url), 'utf8')

describe('afterResponse', () => {
  const source = read('./background.server.ts')

  it('hands the work to the runtime waitUntil when the request carries one', () => {
    assert.ok(source.includes('waitUntil'))
    assert.ok(source.includes('getRequest()'))
  })

  it('logs a failed background send instead of losing it', () => {
    assert.ok(source.includes('console.error'))
    assert.ok(source.includes('.catch('))
  })
})

describe('portal sign-in link request timing', () => {
  const source = read('./portal/portal.functions.ts')
  const handler = source.slice(
    source.indexOf('export const requestPortalSignInLink'),
    source.indexOf('export const checkPortalSignInLink'),
  )

  it('sends the link email after the answer, never awaited inside it', () => {
    assert.ok(handler.includes('afterResponse('))
    assert.ok(
      !handler.includes('await emailLetter'),
      'an awaited send makes a real booking answer slower than a stale hint',
    )
  })
})

describe('rsvp sign-in link request timing', () => {
  const source = read('./rsvp/rsvp.functions.ts')
  const handler = source.slice(
    source.indexOf('export const requestRsvpSignIn'),
    source.indexOf('export const checkRsvpSignIn'),
  )

  it('public callers get the deferred send and the uniform answer', () => {
    assert.ok(handler.includes('afterResponse('))
    assert.ok(handler.includes('sendRsvpEmail(letter)'))
  })

  it('only a caller signed in to that same wedding gets the awaited, honest result', () => {
    // The comparison itself moved into the request core with the
    // cap (Dec 15, 2026): the handler hands the core the session
    // slug, the core flags the own-address caller, and only that
    // flag opens the awaited path below. The behaviour the pin
    // protects is unchanged — and the core's own flag is covered
    // behaviourally in rsvp/signin-request.test.ts.
    assert.ok(handler.includes('rsvpSlugFromCookie()'))
    const core = read('./rsvp/signin-request.server.ts')
    assert.ok(core.includes('ownSlug === wedding.slug'))
    const honest = handler.slice(handler.indexOf('if (request.own)'))
    assert.ok(honest.includes('await sendRsvpEmail(letter)'))
    assert.ok(honest.includes('mailed.delivered'))
  })
})
