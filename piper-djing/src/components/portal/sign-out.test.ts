import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Both couple surfaces gained a Sign out (Dec 15, 2026): couples open
 * their plan and RSVP on parents' and venue computers, and before
 * this the only way out was the session quietly expiring. These pins
 * hold the wiring: each surface's button calls the sign-out that
 * clears ITS session cookie, and lands back on its gate.
 */
const read = (url: string) => readFileSync(new URL(url, import.meta.url), 'utf8')

describe('portal sign out', () => {
  const chrome = read('./portal-chrome.tsx')
  const functions = read('../../lib/portal/portal.functions.ts')
  const session = read('../../lib/portal/session.server.ts')

  it('the chrome offers a plainly labelled Sign out', () => {
    assert.ok(chrome.includes('Sign out'))
    assert.ok(chrome.includes('signOutPortal'))
    assert.ok(chrome.includes("to: '/portal'"), 'signing out lands on the gate')
  })

  it('the sign-out clears the couple session cookie', () => {
    const fn = functions.slice(functions.indexOf('export const signOutPortal'))
    assert.ok(fn.includes('forgetCoupleSlug'))
    assert.ok(session.includes('export async function forgetCoupleSlug'))
    assert.ok(session.includes('deleteCookie(COOKIE'))
  })
})

describe('rsvp sign out', () => {
  const manage = read('../rsvp/manage.tsx')
  const functions = read('../../lib/rsvp/rsvp.functions.ts')
  const session = read('../../lib/rsvp/session.server.ts')

  it('the manage shell offers a plainly labelled Sign out', () => {
    assert.ok(manage.includes('Sign out'))
    assert.ok(manage.includes('signOutRsvp'))
    assert.ok(
      manage.includes("to: '/rsvp/sign-in'"),
      'signing out lands on the sign-in page',
    )
  })

  it('the sign-out clears the rsvp session cookie', () => {
    assert.ok(functions.includes('export const signOutRsvp'))
    assert.ok(functions.includes('forgetRsvpSlug()'))
    assert.ok(session.includes('export function forgetRsvpSlug'))
    assert.ok(session.includes('deleteCookie(MANAGE'))
  })
})
