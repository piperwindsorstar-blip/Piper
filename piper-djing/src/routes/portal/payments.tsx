import { createFileRoute } from '@tanstack/react-router'
import { PaymentsScreen } from '../../components/portal/payments-screen.tsx'
import { getPortalPayments } from '../../lib/portal/portal.functions.ts'

export const Route = createFileRoute('/portal/payments')({
  loader: () => getPortalPayments(),
  component: PaymentsPage,
})

function PaymentsPage() {
  const data = Route.useLoaderData()
  if (!data) return null
  return <PaymentsScreen data={data} />
}
