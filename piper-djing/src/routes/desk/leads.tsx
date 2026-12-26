import { createFileRoute } from '@tanstack/react-router'
import { LeadsPanel } from '../../components/desk/leads-panel.tsx'
import { getLeads } from '../../lib/crm/desk.functions.ts'
import { deskHead } from '../../lib/desk-head.ts'

export const Route = createFileRoute('/desk/leads')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => deskHead('Leads · DJ Piper P'),
  loader: () => getLeads(),
  component: LeadsRoute,
})

function LeadsRoute() {
  const leads = Route.useLoaderData()
  return <LeadsPanel leads={leads} />
}
