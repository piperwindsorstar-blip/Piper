import { createFileRoute, redirect } from '@tanstack/react-router'
import { openPortalSignInLink } from '../lib/portal/portal.functions.ts'
import { privateHead } from '../lib/seo.ts'

export const Route = createFileRoute('/portal_/open/$token')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader']],
  head: () => privateHead('Opening your plan · DJ Piper P'),
  loader: async ({ params }) => {
    // A spent or expired link lands on the passcode gate, same as the
    // RSVP side: the couple can ask for a fresh link there.
    await openPortalSignInLink({ data: { token: params.token } })
    throw redirect({ to: '/portal' })
  },
})
