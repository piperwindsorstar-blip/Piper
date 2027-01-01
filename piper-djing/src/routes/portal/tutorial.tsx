import { createFileRoute } from '@tanstack/react-router'
import { TutorialScreen } from '../../components/portal/tutorial-screen.tsx'

export const Route = createFileRoute('/portal/tutorial')({
  component: TutorialScreen,
})
