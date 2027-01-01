import QRCode from 'qrcode'
import type { AccessMode } from '../../lib/rsvp/model.ts'

/**
 * The guest link as the link card shows and copies it (Pass H,
 * Dec 17, 2026): the wedding's public link, carrying the invite code
 * in code mode — a guest who lands without the code would be asked
 * for it, so the printed version carries it just like the copied one.
 * The link is always derived from the wedding's CURRENT address, so
 * a rename (Pass G) moves the QR with it; nothing is stored.
 */
export function guestShareLink(
  publicLink: string,
  accessMode: AccessMode,
  inviteCode: string,
): string {
  return accessMode === 'code' ? `${publicLink}?code=${inviteCode}` : publicLink
}

/** The download's name: the site's own address, so the file is findable. */
export function qrFileName(slug: string): string {
  return `${slug}-rsvp-qr.png`
}

/**
 * The QR code itself, as a PNG data URL big enough to print on a
 * card (1024px, with the quiet zone the scanners need). Encodes the
 * plain guest link — no tracking parameters, no shortener.
 */
export async function qrPngDataUrl(link: string): Promise<string> {
  return QRCode.toDataURL(link, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 1024,
  })
}
