import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { encodeBase64 } from '../rsvp/photo.ts'
import {
  galleryIncluded,
  galleryLinkOf,
  galleryNotSetUp,
  galleryQrMetaOf,
  galleryRedirectDisplay,
  galleryRedirectUrl,
  parseGalleryLink,
  parseGalleryQrUpload,
} from './gallery-qr.ts'

const TODAY = '2026-12-19'

describe('the gallery-not-set-up flag', () => {
  const base = {
    nonWedding: false,
    sample: false,
    status: 'booked',
    eventDate: '2027-06-05',
    hasGallery: false,
    packageId: 'full',
  }

  it('comes with the Main Event and the After Party only', () => {
    assert.equal(galleryIncluded('full'), true)
    assert.equal(galleryIncluded('reception'), true)
    assert.equal(galleryIncluded('ceremony'), false)
    assert.equal(galleryIncluded('stag'), false)
    assert.equal(galleryIncluded('custom'), false)
  })

  it('never flags a package that does not include a gallery', () => {
    assert.equal(
      galleryNotSetUp({ ...base, packageId: 'ceremony' }, TODAY),
      false,
    )
    assert.equal(galleryNotSetUp({ ...base, packageId: 'stag' }, TODAY), false)
    assert.equal(
      galleryNotSetUp({ ...base, packageId: 'reception' }, TODAY),
      true,
    )
  })

  it('flags an upcoming booked Piper wedding with no gallery link stored', () => {
    assert.equal(galleryNotSetUp(base, TODAY), true)
  })

  it('still flags on the wedding day itself', () => {
    assert.equal(
      galleryNotSetUp({ ...base, eventDate: TODAY }, TODAY),
      true,
    )
  })

  it('does not flag once a gallery link is stored', () => {
    assert.equal(galleryNotSetUp({ ...base, hasGallery: true }, TODAY), false)
  })

  it('does not flag a past wedding', () => {
    assert.equal(
      galleryNotSetUp({ ...base, eventDate: '2026-12-18' }, TODAY),
      false,
    )
  })

  it('does not flag a hold or an open date — not a booking yet', () => {
    assert.equal(galleryNotSetUp({ ...base, status: 'hold' }, TODAY), false)
    assert.equal(galleryNotSetUp({ ...base, status: 'open' }, TODAY), false)
  })

  it('does not flag a cancelled or released booking', () => {
    assert.equal(
      galleryNotSetUp({ ...base, status: 'cancelled' }, TODAY),
      false,
    )
    assert.equal(
      galleryNotSetUp({ ...base, status: 'released' }, TODAY),
      false,
    )
  })

  it('does not flag a non-wedding event', () => {
    assert.equal(galleryNotSetUp({ ...base, nonWedding: true }, TODAY), false)
  })

  it('does not flag a test sample', () => {
    assert.equal(galleryNotSetUp({ ...base, sample: true }, TODAY), false)
  })
})

describe('gallery QR metadata off a booking row', () => {
  it('reads a full row back as metadata', () => {
    assert.deepEqual(
      galleryQrMetaOf({
        gallery_qr_mime: 'image/png',
        gallery_qr_version: '12345',
        gallery_qr_bytes: 2048,
      }),
      { version: '12345', mime: 'image/png', bytes: 2048 },
    )
  })

  it('reads an untouched row as no QR', () => {
    assert.equal(
      galleryQrMetaOf({
        gallery_qr_mime: '',
        gallery_qr_version: '',
        gallery_qr_bytes: 0,
      }),
      null,
    )
    assert.equal(galleryQrMetaOf({}), null)
  })

  it('reads a partial row as no QR', () => {
    assert.equal(
      galleryQrMetaOf({ gallery_qr_mime: 'image/png' }),
      null,
    )
  })
})

describe('the gallery QR upload parse', () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])

  it('accepts a PNG data URL and returns its bytes', () => {
    const parsed = parseGalleryQrUpload(
      `data:image/png;base64,${encodeBase64(png)}`,
    )
    assert.equal(parsed.ok, true)
    if (parsed.ok) {
      assert.equal(parsed.mime, 'image/png')
      assert.deepEqual(parsed.bytes, png)
    }
  })

  it('refuses a file type the site will not store', () => {
    const parsed = parseGalleryQrUpload(
      `data:image/gif;base64,${encodeBase64(png)}`,
    )
    assert.equal(parsed.ok, false)
  })

  it('refuses something that is not a data URL', () => {
    assert.equal(parseGalleryQrUpload('https://example.com/qr.png').ok, false)
    assert.equal(parseGalleryQrUpload('').ok, false)
    assert.equal(parseGalleryQrUpload(undefined).ok, false)
  })

  it('refuses an image over the store ceiling', () => {
    const big = new Uint8Array(600 * 1024).fill(7)
    const parsed = parseGalleryQrUpload(
      `data:image/png;base64,${encodeBase64(big)}`,
    )
    assert.equal(parsed.ok, false)
  })
})

describe('the gallery short link', () => {
  it('strips the scheme and trailing slash for print', () => {
    assert.deepEqual(parseGalleryLink('https://hitchpics.com/abc123/'), {
      ok: true,
      link: 'hitchpics.com/abc123',
    })
    assert.deepEqual(parseGalleryLink('hitchpics.com/abc123'), {
      ok: true,
      link: 'hitchpics.com/abc123',
    })
  })

  it('treats blank as clearing the link', () => {
    assert.deepEqual(parseGalleryLink('  '), { ok: true, link: '' })
  })

  it('refuses text that is not a short link', () => {
    assert.equal(parseGalleryLink('not a link').ok, false)
    assert.equal(parseGalleryLink('hitchpics').ok, false)
    assert.equal(
      parseGalleryLink('hitchpics.com/' + 'a'.repeat(90)).ok,
      false,
    )
  })

  it('reads the stored link off a booking row', () => {
    assert.equal(galleryLinkOf({ gallery_link: ' hitchpics.com/x ' }), 'hitchpics.com/x')
    assert.equal(galleryLinkOf({ gallery_link: null }), '')
    assert.equal(galleryLinkOf({}), '')
  })
})

describe('the gallery redirect address', () => {
  it('points at the site itself, keyed by the booking slug', () => {
    assert.equal(
      galleryRedirectUrl('cj-and-laura'),
      'https://piperpweddingdj.services/g/cj-and-laura',
    )
    assert.equal(
      galleryRedirectDisplay('cj-and-laura'),
      'piperpweddingdj.services/g/cj-and-laura',
    )
  })
})
