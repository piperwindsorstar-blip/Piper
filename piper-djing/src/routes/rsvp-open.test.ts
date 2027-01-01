import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * The emailed RSVP sign-in link must not be spent by a fetch. Mail
 * scanners open links on their own, so the route's loader may only
 * PEEK at the token; the spend lives behind the page's Sign in
 * button. These pins keep the loader from ever calling the opener
 * again — the regression would be invisible until a couple's link
 * died in their inbox. (The portal link's twin pins live in
 * portal-open.test.ts.)
 */
describe('rsvp sign-in landing page', () => {
  const source = readFileSync(
    new URL('./rsvp/open/$token.tsx', import.meta.url),
    'utf8',
  )
  const loader = source.slice(
    source.indexOf('loader:'),
    source.indexOf('component:'),
  )

  it('the loader peeks and never opens', () => {
    assert.ok(loader.includes('checkRsvpSignIn'))
    assert.ok(!loader.includes('openRsvpSignIn'))
  })

  it('a dead link lands on the sign-in page, where a fresh one can be asked for', () => {
    assert.ok(loader.includes("redirect({ to: '/rsvp/sign-in' })"))
  })

  it('the button is what opens the link', () => {
    const screen = source.slice(source.indexOf('component:'))
    assert.ok(screen.includes('openRsvpSignIn'))
    assert.ok(screen.includes('Sign in to my RSVP'))
  })
})
