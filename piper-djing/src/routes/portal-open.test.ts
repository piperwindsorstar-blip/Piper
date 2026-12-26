import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * The emailed sign-in link must not be spent by a fetch. Mail
 * scanners open links on their own, so the route's loader may only
 * PEEK at the token; the spend lives behind the page's Sign in
 * button. These pins keep the loader from ever calling the opener
 * again — the regression would be invisible until a couple's link
 * died in their inbox.
 */
describe('portal sign-in landing page', () => {
  const source = readFileSync(
    new URL('./portal_.open.$token.tsx', import.meta.url),
    'utf8',
  )
  const loader = source.slice(
    source.indexOf('loader:'),
    source.indexOf('component:'),
  )

  it('the loader peeks and never opens', () => {
    assert.ok(loader.includes('checkPortalSignInLink'))
    assert.ok(!loader.includes('openPortalSignInLink'))
  })

  it('the button is what opens the link', () => {
    const screen = source.slice(source.indexOf('component:'))
    assert.ok(screen.includes('openPortalSignInLink'))
    assert.ok(screen.includes('Sign in to your plan'))
  })

  it('the loader carries the different-plan mismatch to the page', () => {
    assert.ok(loader.includes('check.mismatch'))
    assert.ok(loader.includes('mismatch: check.mismatch'))
  })

  it('a different-plan session is named, and the button offers the switch', () => {
    const screen = source.slice(source.indexOf('component:'))
    assert.ok(screen.includes('signed in to a different plan'))
    assert.ok(screen.includes('Switch to this plan'))
  })

  it('a dead link and a server failure get different messages', () => {
    const screen = source.slice(source.indexOf('component:'))
    assert.ok(screen.includes('That link has been used or has expired.'))
    assert.ok(screen.includes('Something went wrong on our side'))
    assert.ok(
      screen.includes("result.reason === 'dead'"),
      'the page branches on the reason the open reported',
    )
  })
})
