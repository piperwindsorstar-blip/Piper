import { createFileRoute } from '@tanstack/react-router'
import { readBookingGalleryQr } from '../../../../lib/crm/store.server.ts'

/**
 * A booking's HitchPics gallery QR image, served from the site's own
 * domain and nothing else.
 *
 * There is exactly one QR per booking: the image Martin downloaded
 * from HitchPics when he set the couple's gallery up, stored on the
 * booking from the Desk. The version stamp lets the browser keep the
 * image forever while a replacement still shows straight away.
 */
function slugFrom(url: string): string {
  const path = new URL(url).pathname
  const parts = path.split('/').filter((part) => part !== '')
  // /api/portal/<slug>/gallery-qr
  return parts.length === 4 ? decodeURIComponent(parts[2] ?? '') : ''
}

export const Route = createFileRoute('/api/portal/$slug/gallery-qr')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const slug = slugFrom(request.url)
        const found = !slug ? null : await readBookingGalleryQr(slug)
        if (!found) return new Response('No gallery QR', { status: 404 })
        const tag = `"${slug}-qr-${found.version}"`
        const headers: Record<string, string> = {
          'content-type': found.mime,
          'content-length': String(found.bytes.length),
          'cache-control': 'public, max-age=31536000, immutable',
          etag: tag,
          'x-content-type-options': 'nosniff',
        }
        if (request.headers.get('if-none-match') === tag) {
          return new Response(null, { status: 304, headers })
        }
        return new Response(found.bytes.buffer as ArrayBuffer, {
          status: 200,
          headers,
        })
      },
    },
  },
})
