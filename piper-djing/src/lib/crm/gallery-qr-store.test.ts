import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { query } from '../db.server.ts'
import { decodeBase64 } from '../rsvp/photo.ts'
import {
  clearBookingGalleryQr,
  coupleBySlug,
  createBooking,
  listBookingGalleryQrs,
  listBookings,
  listCouplePortals,
  readBookingGalleryQr,
  readGalleryRedirectTarget,
  recordGalleryScan,
  saveBookingGalleryCardPicks,
  saveBookingGalleryLink,
  saveBookingGalleryQr,
} from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

/** A 1x1 PNG, the smallest real image a QR upload could be. */
const PNG = decodeBase64(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
)!

describe('the booking gallery QR, end to end in the store', { skip: liveBook }, () => {
  async function makeBooking(eventDate: string, sample = false) {
    const booking = await createBooking({
      partnerOne: 'Gallery',
      partnerTwo: 'Probe',
      email: 'gallery@example.com',
      phone: '555-0100',
      eventDate,
      stagDate: null,
      packageId: 'full',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: 'The Hall',
      venueStreet: '12 Chapel Lane',
      venueTwoName: '',
      venueTwoStreet: '',
      sample,
      notes: '',
    })
    await query("UPDATE bookings SET status = 'booked' WHERE id = $1", [
      booking.id,
    ])
    return booking
  }

  async function portalFor(slug: string) {
    const { portals } = await listCouplePortals()
    return portals.find((portal) => portal.slug === slug)
  }

  it('flags an upcoming booked wedding, stores the QR, and clears the flag', async () => {
    const booking = await makeBooking('2028-08-12')

    const before = await portalFor(booking.slug)
    assert.equal(before?.galleryQr, null)
    assert.equal(before?.galleryNotSetUp, true)
    assert.equal(await readBookingGalleryQr(booking.slug), null)

    const meta = await saveBookingGalleryQr(booking.slug, {
      mime: 'image/png',
      bytes: PNG,
    })
    assert.equal(meta.mime, 'image/png')
    assert.equal(meta.bytes, PNG.length)
    assert.notEqual(meta.version, '')

    // The store/serve round-trip: the bytes that come back are the
    // bytes that went in, with the metadata the route keys its
    // cache on.
    const served = await readBookingGalleryQr(booking.slug)
    assert.equal(served?.mime, 'image/png')
    assert.equal(served?.version, meta.version)
    assert.deepEqual(served?.bytes, PNG)

    const after = await portalFor(booking.slug)
    assert.deepEqual(after?.galleryQr, meta)
    // The flag now keys on the gallery link, not the QR image: the
    // printed cards point at the /g/<slug> redirect, so a QR on file
    // with no link stored still reads as not set up.
    assert.equal(after?.galleryNotSetUp, true)

    // Storing the link gives the redirect a target and clears it.
    await saveBookingGalleryLink(booking.slug, 'hitchpics.com/abc123')
    const linked = await portalFor(booking.slug)
    assert.equal(linked?.galleryNotSetUp, false)

    // The Bots booking record carries the field too.
    const view = (await listBookings()).find((item) => item.slug === booking.slug)
    assert.deepEqual(view?.galleryQr, meta)

    // Clearing takes the image and the metadata together; the flag
    // stays off while the link stands, and returns when it goes.
    await clearBookingGalleryQr(booking.slug)
    assert.equal(await readBookingGalleryQr(booking.slug), null)
    const cleared = await portalFor(booking.slug)
    assert.equal(cleared?.galleryQr, null)
    assert.equal(cleared?.galleryNotSetUp, false)
    await saveBookingGalleryLink(booking.slug, '')
    const unlinked = await portalFor(booking.slug)
    assert.equal(unlinked?.galleryNotSetUp, true)
  })

  it('resolves the redirect target from the stored link and counts scans', async () => {
    const booking = await makeBooking('2028-07-18')

    // No link stored: no target, and the portal shows zero scans.
    assert.equal(await readGalleryRedirectTarget(booking.slug), null)
    const fresh = await portalFor(booking.slug)
    assert.equal(fresh?.galleryScans, 0)
    assert.equal(fresh?.galleryLastScanAt, '')

    await saveBookingGalleryLink(booking.slug, 'hitchpics.com/pear7')
    assert.equal(
      await readGalleryRedirectTarget(booking.slug),
      'https://hitchpics.com/pear7',
    )
    // An unknown slug has no target either.
    assert.equal(await readGalleryRedirectTarget('no-such-booking'), null)

    await recordGalleryScan(booking.slug)
    await recordGalleryScan(booking.slug)
    const scanned = await portalFor(booking.slug)
    assert.equal(scanned?.galleryScans, 2)
    assert.notEqual(scanned?.galleryLastScanAt, '')
  })

  it('replacing the QR keeps one image, at the new version', async () => {
    const booking = await makeBooking('2028-09-02')
    const first = await saveBookingGalleryQr(booking.slug, {
      mime: 'image/png',
      bytes: PNG,
    })
    const second = await saveBookingGalleryQr(booking.slug, {
      mime: 'image/jpeg',
      bytes: PNG,
    })
    assert.notEqual(second.version, first.version)
    const served = await readBookingGalleryQr(booking.slug)
    assert.equal(served?.mime, 'image/jpeg')
    assert.deepEqual(served?.bytes, PNG)
  })

  it('stores the gallery link and the card picks a couple saved', async () => {
    const booking = await makeBooking('2028-12-05')

    // Defaults before anything is set: no link, Classic, gold, 5x7,
    // and no QR yet.
    const fresh = await coupleBySlug(booking.slug)
    assert.deepEqual(fresh?.gallery, {
      hasQr: false,
      hasLink: false,
      link: '',
      style: 'classic',
      colourway: 'gold',
      size: '5x7',
    })

    // The link is normalized for print (scheme stripped) and rides
    // the Desk portal list, the Bots booking view and the backup
    // export.
    const link = await saveBookingGalleryLink(
      booking.slug,
      'https://hitchpics.com/abc123/',
    )
    assert.equal(link, 'hitchpics.com/abc123')
    const portal = await portalFor(booking.slug)
    assert.equal(portal?.galleryLink, 'hitchpics.com/abc123')
    const view = (await listBookings()).find(
      (item) => item.slug === booking.slug,
    )
    assert.equal(view?.galleryLink, 'hitchpics.com/abc123')
    const exported = (await listBookingGalleryQrs()).find(
      (item) => item.slug === booking.slug,
    )
    assert.equal(exported?.galleryLink, 'hitchpics.com/abc123')

    // A link that is not a short typed link is refused.
    await assert.rejects(
      () => saveBookingGalleryLink(booking.slug, 'not a link'),
      /short link/,
    )

    // The couple's picks save and read back; unknown values fall
    // back to the defaults instead of failing.
    const picks = await saveBookingGalleryCardPicks(booking.slug, {
      style: 'heirloom',
      colourway: 'sage',
      size: '4x6',
    })
    assert.deepEqual(picks, {
      hasQr: false,
      hasLink: true,
      link: `piperpweddingdj.services/g/${booking.slug}`,
      style: 'heirloom',
      colourway: 'sage',
      size: '4x6',
    })
    const page = await coupleBySlug(booking.slug)
    assert.deepEqual(page?.gallery, picks)
    const defaulted = await saveBookingGalleryCardPicks(booking.slug, {
      style: 'nonsense',
      size: 'poster',
    })
    assert.equal(defaulted.style, 'classic')
    assert.equal(defaulted.size, '5x7')

    // Blank clears the link.
    assert.equal(await saveBookingGalleryLink(booking.slug, ''), '')
    const cleared = await coupleBySlug(booking.slug)
    assert.equal(cleared?.gallery.link, '')
  })

  it('never flags a past wedding, even with no QR stored', async () => {
    const booking = await makeBooking('2020-01-04')
    const portal = await portalFor(booking.slug)
    assert.equal(portal?.galleryQr, null)
    assert.equal(portal?.galleryNotSetUp, false)
  })

  it('exports the QR bytes for the backup, and null where none is stored', async () => {
    const withQr = await makeBooking('2028-10-20')
    const withoutQr = await makeBooking('2028-11-02')
    const meta = await saveBookingGalleryQr(withQr.slug, {
      mime: 'image/png',
      bytes: PNG,
    })

    const rows = await listBookingGalleryQrs()
    const mine = rows.find((row) => row.slug === withQr.slug)
    assert.equal(mine?.bookingId, withQr.id)
    assert.equal(mine?.galleryQr?.mime, 'image/png')
    assert.equal(mine?.galleryQr?.version, meta.version)
    assert.equal(mine?.galleryQr?.bytes, PNG.length)
    // The export's base64 is the stored image, byte for byte — a
    // restore writes back exactly what was uploaded.
    assert.deepEqual(
      decodeBase64(mine?.galleryQr?.dataBase64 ?? ''),
      PNG,
    )
    const bare = rows.find((row) => row.slug === withoutQr.slug)
    assert.equal(bare?.galleryQr, null)
  })

  it('refuses to store a QR for a booking that is not on the book', async () => {
    await assert.rejects(
      saveBookingGalleryQr('no-such-booking', {
        mime: 'image/png',
        bytes: PNG,
      }),
      /not on the book/,
    )
    await assert.rejects(
      clearBookingGalleryQr('no-such-booking'),
      /not on the book/,
    )
  })
})
