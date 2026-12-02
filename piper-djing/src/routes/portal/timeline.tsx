import { createFileRoute } from '@tanstack/react-router'
import { TimelineScreen } from '../../components/portal/timeline-screen.tsx'
import { questionSearch } from '../../lib/portal/question-search.ts'

export const Route = createFileRoute('/portal/timeline')({
  validateSearch: questionSearch,
  component: TimelinePage,
})

function TimelinePage() {
  return <TimelineScreen />
}
