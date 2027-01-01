import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { guestShareLink, qrFileName, qrPngDataUrl } from './qr-link.ts'

/**
 * Pass H (Dec 17, 2026), claim 14: the downloadable QR for the guest
 * link. It encodes the very link the link card shows and copies —
 * derived from the wedding's current address, so a rename moves it —
 * as a plain PNG, with nothing added: no tracking, no shortener.
 */

describe('the QR guest link', () => {
  it('is the public link itself when the site is open', () => {
    const link = 'https://piperpweddingdj.services/rsvp/alex-and-jordan'
    assert.equal(guestShareLink(link, 'public', 'CODE1'), link)
    assert.equal(guestShareLink(link, 'checkin', 'CODE1'), link)
  })

  it('carries the invite code in code mode, like the copied link', () => {
    const link = 'https://piperpweddingdj.services/rsvp/alex-and-jordan'
    assert.equal(
      guestShareLink(link, 'code', 'CODE1'),
      `${link}?code=CODE1`,
    )
  })

  it('follows a rename: the link is whatever the current address is', () => {
    const before = guestShareLink(
      'https://piperpweddingdj.services/rsvp/alex-and-jordan',
      'public',
      'CODE1',
    )
    const after = guestShareLink(
      'https://piperpweddingdj.services/rsvp/morgan-lee-day',
      'public',
      'CODE1',
    )
    assert.notEqual(before, after)
    assert.match(after, /morgan-lee-day$/)
  })

  it('the download is named for the site address', () => {
    assert.equal(qrFileName('alex-and-jordan'), 'alex-and-jordan-rsvp-qr.png')
  })

  it('renders a real PNG of the link', async () => {
    const url = await qrPngDataUrl(
      'https://piperpweddingdj.services/rsvp/alex-and-jordan',
    )
    const [head, body] = url.split(',')
    assert.equal(head, 'data:image/png;base64')
    const bytes = Buffer.from(body, 'base64')
    // PNG magic, and big enough to hold a scannable code at print size.
    assert.deepEqual([...bytes.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47])
    assert.ok(bytes.length > 1000)
  })
})

describe('the link card wiring', () => {
  const manage = readFileSync(new URL('./manage.tsx', import.meta.url), 'utf8')

  it('the card derives its link through the one derivation', () => {
    assert.match(manage, /guestShareLink\(\s*data\.publicLink/)
  })

  it('the QR download encodes that same link', () => {
    assert.match(manage, /qrPngDataUrl\(shareLink\)/)
    assert.match(manage, /qrFileName\(data\.wedding\.slug\)/)
    assert.match(manage, /Download QR code/)
  })

  it('the test-party card rides the guarded couple save', () => {
    assert.match(manage, /addRsvpTestParty/)
    assert.match(manage, /party\.isTest/)
    assert.match(manage, /Add a test party/)
    assert.match(manage, /Remove test party/)
  })
})
