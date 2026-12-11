import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isDeskRouteId, manifestHref } from './desk-head.ts'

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
})
