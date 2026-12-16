import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ManageHome } from '../../../components/rsvp/home.tsx'

const parent = getRouteApi('/rsvp/manage')

export const Route = createFileRoute('/rsvp/manage/')({
  component: function Page() {
    const data = parent.useLoaderData()
    if (!data || data.mode !== 'ready') return null
    return <ManageHome data={data} />
  },
})
