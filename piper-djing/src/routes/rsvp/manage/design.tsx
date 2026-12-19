import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { YourPage } from '../../../components/rsvp/your-page.tsx'

const parent = getRouteApi('/rsvp/manage')

/**
 * The Your page step (reorganization stage 2): the old Invitations
 * studio now lives inside this page's "Look & theme" row, merged with
 * the events, deadline, meals, questions, registry and photo album.
 * The URL stays /design — couples' bookmarks and the Home step card
 * already point here.
 */
export const Route = createFileRoute('/rsvp/manage/design')({
  component: function Page() {
    const data = parent.useLoaderData()
    if (!data || data.mode !== 'ready') return null
    return <YourPage data={data} />
  },
})
