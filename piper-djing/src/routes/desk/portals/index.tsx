import { createFileRoute } from '@tanstack/react-router'
import { CouplesPanel } from '../../../components/desk/couples-panel.tsx'
import { getPortalDesk } from '../../../lib/crm/desk.functions.ts'
import { deskHead } from '../../../lib/desk-head.ts'

export const Route = createFileRoute('/desk/portals/')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => deskHead('Portals · DJ Piper P'),
  loader: () => getPortalDesk(),
  component: PortalsRoute,
})

function PortalsRoute() {
  const data = Route.useLoaderData()
  return <CouplesPanel data={data} />
}
