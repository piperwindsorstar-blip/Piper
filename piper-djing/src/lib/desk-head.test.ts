import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  installMeta,
  installSurface,
  isPortalRouteId,
  isRsvpRouteId,
  isDeskRouteId,
  manifestHref,
} from './desk-head.ts'

describe('isDeskRouteId', () => {
  it('matches the desk layout and its children', () => {
    assert.equal(isDeskRouteId('/desk'), true)
    assert.equal(isDeskRouteId('/desk/'), true)
    assert.equal(isDeskRouteId('/desk/bookings'), true)
    assert.equal(isDeskRouteId('/desk/studio/songs'), true)
  })

  it('does not match the root or public routes', () => {
    assert.equal(isDeskRouteId('__root__'), false)
    assert.equal(isDeskRouteId('/'), false)
    assert.equal(isDeskRouteId('/weddings'), false)
    assert.equal(isDeskRouteId('/login'), false)
    assert.equal(isDeskRouteId('/portal'), false)
  })
})

describe('manifestHref', () => {
  it('gives desk renders the desk manifest', () => {
    assert.equal(
      manifestHref(['__root__', '/desk', '/desk/']),
      '/desk.webmanifest',
    )
    assert.equal(
      manifestHref(['__root__', '/desk', '/desk/money']),
      '/desk.webmanifest',
    )
  })

  it('gives every other render the site-wide manifest', () => {
    assert.equal(manifestHref(['__root__', '/']), '/manifest.webmanifest')
    assert.equal(
      manifestHref(['__root__', '/weddings']),
      '/manifest.webmanifest',
    )
    assert.equal(manifestHref(['__root__']), '/manifest.webmanifest')
    assert.equal(manifestHref([]), '/manifest.webmanifest')
  })

  it('gives portal renders the portal manifest', () => {
    assert.equal(
      manifestHref(['__root__', '/portal', '/']),
      '/portal.webmanifest',
    )
    assert.equal(
      manifestHref(['__root__', '/portal_/open/$token']),
      '/portal.webmanifest',
    )
  })

  it('gives RSVP guest and manage renders the RSVP manifest', () => {
    assert.equal(
      manifestHref(['__root__', '/rsvp/$slug/']),
      '/rsvp.webmanifest',
    )
    assert.equal(
      manifestHref(['__root__', '/rsvp/manage', '/guests']),
      '/rsvp.webmanifest',
    )
    assert.equal(
      manifestHref(['__root__', '/rsvp/sign-in']),
      '/rsvp.webmanifest',
    )
  })

  it('keeps the desk ahead of its nested RSVP child', () => {
    assert.equal(
      manifestHref(['__root__', '/desk', '/rsvp']),
      '/desk.webmanifest',
    )
    assert.equal(installSurface(['__root__', '/desk', '/rsvp']), 'desk')
  })
})

describe('install surface matchers', () => {
  it('matches the portal and RSVP trees only', () => {
    assert.equal(isPortalRouteId('/portal'), true)
    assert.equal(isPortalRouteId('/portal_/open/$token'), true)
    assert.equal(isPortalRouteId('/portals/$slug/'), false)
    assert.equal(isRsvpRouteId('/rsvp'), true)
    assert.equal(isRsvpRouteId('/rsvp/manage'), true)
    assert.equal(isRsvpRouteId('/desk/rsvp'), false)
  })
})

describe('installMeta', () => {
  it('names a saved portal like a wedding plan', () => {
    assert.deepEqual(installMeta(['__root__', '/portal', '/']), {
      appTitle: 'Wedding Plan',
      themeColor: '#0D0D0D',
      statusBarStyle: 'black',
    })
  })

  it('names a saved RSVP page for the RSVP', () => {
    assert.deepEqual(installMeta(['__root__', '/rsvp/$slug/']), {
      appTitle: 'Wedding RSVP',
      themeColor: '#0D0D0D',
      statusBarStyle: 'black',
    })
  })

  it('keeps the business name everywhere else', () => {
    assert.deepEqual(installMeta(['__root__', '/weddings']), {
      appTitle: 'DJ Piper P',
      themeColor: '#f4f1ec',
      statusBarStyle: 'black',
    })
    assert.deepEqual(installMeta(['__root__', '/desk', '/']), {
      appTitle: 'DJ Piper P',
      themeColor: '#f4f1ec',
      statusBarStyle: 'black',
    })
  })
})
