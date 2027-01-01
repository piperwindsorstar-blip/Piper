import { createFileRoute } from '@tanstack/react-router'
import {
  readGalleryRedirectTarget,
  recordGalleryScan,
} from '../../lib/crm/store.server.ts'

/**
 * The gallery redirect every printed table card points at
 * (Dec 30, 2026 ruling): /g/<booking slug> counts the scan and
 * sends the guest on to the couple's HitchPics gallery. The cards
 * never carry the HitchPics address itself, so a recreated gallery
 * is a one-line change in the Desk — the stored link is the target
 * here — and the scan count is how Martin knows a printed card
 * landed on the right gallery. A booking with no gallery set up
 * sends the guest to the B-Sides page instead of an error.
 */
function slugFrom(url: string): string {
  const path = new URL(url).pathname
  const parts = path.split('/').filter((part) => part !== '')
  // /g/<slug>
  return parts.length === 2 ? decodeURIComponent(parts[1] ?? '') : ''
}

export const Route = createFileRoute('/g/$slug')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const slug = slugFrom(request.url)
        const target = !slug ? null : await readGalleryRedirectTarget(slug)
        if (!target) {
          return new Response(null, {
            status: 302,
            headers: {
              location: 'https://piperpweddingdj.services/guest-photos',
              'cache-control': 'no-store',
            },
          })
        }
        // The count is a nice-to-have on the guest's path: a failed
        // write must never strand a guest at the door of the album.
        try {
          await recordGalleryScan(slug)
        } catch {
          // The redirect below still goes out.
        }
        return new Response(null, {
          status: 302,
          headers: { location: target, 'cache-control': 'no-store' },
        })
      },
    },
  },
})
