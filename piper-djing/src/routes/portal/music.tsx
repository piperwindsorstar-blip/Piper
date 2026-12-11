import { createFileRoute } from '@tanstack/react-router'
import { QuestionsScreen } from '../../components/portal/questions-screen.tsx'
import { questionSearch } from '../../lib/portal/question-search.ts'

export const Route = createFileRoute('/portal/music')({
  validateSearch: questionSearch,
  component: MusicPage,
})

function MusicPage() {
  return <QuestionsScreen section="music" />
}
