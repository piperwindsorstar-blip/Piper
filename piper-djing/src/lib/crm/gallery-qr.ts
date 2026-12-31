/**
 * The HitchPics gallery QR image on a booking, and the Desk flag that
 * says a gallery still needs setting up.
 *
 * The QR itself is an image Martin downloads from HitchPics when he
 * creates a couple's gallery (see the HitchPics playbook). It is stored
 * on the booking — the portal record — the same way the RSVP photo is
 * stored on its wedding: small metadata on the record, the bytes in
 * rows of their own, and a serving route that hands the bytes back.
 * Guest photos are a Piper P booking perk (never Pynx, never a
 * non-wedding event), so the flag and the field only ever apply to
 * wedding bookings in this book.
 */
import { PHOTO_MIMES, PHOTO_STORE_MAX, decodeBase64 } from '../rsvp/photo.ts'

export type GalleryQrMeta = {
  /** Changes on every upload, so the served image is never stale. */
  version: string
  mime: string
  /** Bytes of the stored image. */
  bytes: number
}

type GalleryQrRow = {
  gallery_qr_mime?: string | null
  gallery_qr_version?: string | null
  gallery_qr_bytes?: unknown
}

/** The stored QR's metadata off a booking row, or null when none is set. */
export function galleryQrMetaOf(row: GalleryQrRow): GalleryQrMeta | null {
  const mime = (row.gallery_qr_mime ?? '').trim()
  const version = (row.gallery_qr_version ?? '').trim()
  const bytes = Number(row.gallery_qr_bytes ?? 0) || 0
  if (!mime || !version || bytes <= 0) return null
  return { version, mime, bytes }
}

/**
 * Reads the data URL the Desk sends for a gallery QR. Returns a reason
 * when it is not something the site will store. A QR download is a
 * small PNG; the same photo-store ceiling applies.
 */
export function parseGalleryQrUpload(
  value: unknown,
): { ok: true; mime: string; bytes: Uint8Array } | { ok: false; error: string } {
  if (typeof value !== 'string' || !value.startsWith('data:')) {
    return { ok: false, error: 'That upload was not an image.' }
  }
  const comma = value.indexOf(',')
  if (comma < 0) return { ok: false, error: 'That upload was not an image.' }
  const header = value.slice(5, comma)
  const mime = header.split(';')[0]?.trim().toLowerCase() ?? ''
  if (!(PHOTO_MIMES as readonly string[]).includes(mime)) {
    return { ok: false, error: 'Save the QR image as a PNG, JPG or WebP.' }
  }
  const bytes = decodeBase64(value.slice(comma + 1))
  if (!bytes || bytes.length === 0) {
    return { ok: false, error: 'That upload could not be read.' }
  }
  if (bytes.length > PHOTO_STORE_MAX) {
    return { ok: false, error: 'That image is over 500 KB.' }
  }
  return { ok: true, mime, bytes }
}

/**
 * The B-Sides gallery comes with the Main Event ('full') and the
 * After Party ('reception') only — the same line as the RSVP site
 * (Martin's ruling, Dec 30, 2026). The Aisle, the Pre-Party and
 * custom bookings do not include one.
 */
export function galleryIncluded(packageId: string): boolean {
  return packageId === 'full' || packageId === 'reception'
}

/**
 * Whether the Desk shows "Gallery: not set up" for a booking: a real
 * Piper P wedding (never a non-wedding event, never a test sample),
 * booked, still to come, on a package that includes a gallery, with
 * no gallery QR stored. Past weddings, holds and open dates,
 * cancelled and released bookings, and bookings whose QR is on file
 * all stay unflagged — the flag exists so Martin can see at a glance
 * which upcoming couples still need the two-minute HitchPics setup,
 * and noise would bury exactly that.
 */
export function galleryNotSetUp(
  input: {
    nonWedding: boolean
    sample: boolean
    status: string
    eventDate: string
    /** A gallery link is stored, so the /g/<slug> redirect has a target. */
    hasGallery: boolean
    packageId: string
  },
  today: string,
): boolean {
  if (input.nonWedding || input.sample) return false
  if (!galleryIncluded(input.packageId)) return false
  if (input.status !== 'booked') return false
  if (!input.eventDate || input.eventDate < today) return false
  return !input.hasGallery
}

/**
 * The gallery's short typed link, printed under the QR on the couple's
 * table cards for guests whose camera won't scan. Martin copies it
 * from HitchPics when he creates the gallery; it is stored on the
 * booking beside the QR. What is stored is display text: a bare host
 * and path, no scheme, short enough to type.
 */
export function parseGalleryLink(
  value: unknown,
): { ok: true; link: string } | { ok: false; error: string } {
  if (typeof value !== 'string') {
    return { ok: false, error: 'That link could not be read.' }
  }
  const link = value
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
  if (!link) return { ok: true, link: '' }
  if (/\s/.test(link) || !/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(link)) {
    return {
      ok: false,
      error: 'Use the short link HitchPics shows, like hitchpics.com/abc123.',
    }
  }
  if (link.length > 80) {
    return { ok: false, error: 'That link is too long to print on a card.' }
  }
  return { ok: true, link }
}

/** The stored gallery link off a booking row ('' when none is set). */
export function galleryLinkOf(row: { gallery_link?: unknown }): string {
  return typeof row.gallery_link === 'string' ? row.gallery_link.trim() : ''
}

/**
 * The redirect every printed card points at (Martin's ruling,
 * Dec 30, 2026): QR codes and typed links go through the site's own
 * /g/<booking slug>, never straight at HitchPics, so a recreated
 * gallery is a one-line change in the Desk (the stored link is the
 * redirect's target) and every scan is counted on the way through.
 */
export function galleryRedirectUrl(slug: string): string {
  return `https://piperpweddingdj.services/g/${slug}`
}

/** The redirect as printed text under the QR: short enough to type. */
export function galleryRedirectDisplay(slug: string): string {
  return `piperpweddingdj.services/g/${slug}`
}
