import { createFileRoute } from '@tanstack/react-router'
import { publicUrl } from '../../lib/crm/safe-origin.ts'
import { footerCreditSlug } from '../../lib/rsvp/credit.ts'
import {
  noteRsvpFooterClick,
  resolveRsvpSlug,
} from '../../lib/rsvp/store.server.ts'

/**
 * The guest-page footer credit's road to the standalone RSVP page:
 * count the tap against the wedding whose page the guest was on, then
 * send them on. The count is a courtesy signal, never a gate — a
 * failure to record it must not strand a guest, so it is best-effort
 * and the redirect goes out either way.
 */
export const Route = createFileRoute('/rsvp/by')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const raw = footerCreditSlug(
          new URL(request.url).searchParams.get('w'),
        )
        if (raw) {
          try {
            // A footer printed before a rename names the old address:
            // the tap still belongs to that wedding, counted under
            // the address it lives at now.
            const slug = await resolveRsvpSlug(raw)
            if (slug) await noteRsvpFooterClick(slug)
          } catch {
            // The guest's tap matters more than the count of it.
          }
        }
        return new Response(null, {
          status: 302,
          headers: {
            location: publicUrl('/rsvp'),
            'cache-control': 'no-store',
          },
        })
      },
    },
  },
})
