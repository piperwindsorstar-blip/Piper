import { createFileRoute } from '@tanstack/react-router'
import { QuestionsScreen } from '../../components/portal/questions-screen.tsx'
import { questionSearch } from '../../lib/portal/question-search.ts'

export const Route = createFileRoute('/portal/details')({
  validateSearch: questionSearch,
  component: DetailsPage,
})

function DetailsPage() {
  return <QuestionsScreen section="details" />
}
