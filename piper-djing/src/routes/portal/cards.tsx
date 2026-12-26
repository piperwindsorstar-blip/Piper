import { createFileRoute } from '@tanstack/react-router'
import { TableCardsScreen } from '../../components/portal/table-cards-screen.tsx'

export const Route = createFileRoute('/portal/cards')({
  component: TableCardsScreen,
})
