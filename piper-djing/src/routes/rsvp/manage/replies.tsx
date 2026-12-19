import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { Replies } from '../../../components/rsvp/manage.tsx'

const parent = getRouteApi('/rsvp/manage')

export const Route = createFileRoute('/rsvp/manage/replies')({
  component: function Page() {
    const data = parent.useLoaderData()
    if (!data || data.mode !== 'ready') return null
    return <Replies data={data} />
  },
})
