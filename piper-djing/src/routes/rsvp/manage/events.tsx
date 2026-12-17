import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * Events & questions moved into the Your page step (reorganization
 * stage 2): the events and the deadline live in its rows now. The old
 * URL redirects there — no dead ends for bookmarks or old emails.
 */
export const Route = createFileRoute('/rsvp/manage/events')({
  beforeLoad: () => {
    throw redirect({ to: '/rsvp/manage/design' })
  },
})
