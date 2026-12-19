import { createFileRoute, redirect } from '@tanstack/react-router'
import { rsvpHead } from '../../../../../lib/rsvp/head.ts'

export const Route = createFileRoute('/rsvp/$slug/p/$token/review')({
  head: () => rsvpHead('Check your RSVP · DJ Piper P'),
  // The review step was folded into the reply form (live summary + send).
  // Old links land on the form, which is where replies are edited anyway.
  loader: ({ params }) => {
    throw redirect({
      to: '/rsvp/$slug/p/$token',
      params: { slug: params.slug, token: params.token },
    })
  },
})
