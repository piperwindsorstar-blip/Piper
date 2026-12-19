import { createFileRoute } from '@tanstack/react-router'
import { GUIDE_DESCRIPTION, GuidePage } from '../components/articles/guide.tsx'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/choosing-a-wedding-dj')({
  head: () =>
    publicHead({
      path: '/choosing-a-wedding-dj',
      title: 'How to Choose a Wedding DJ — Piper P Wedding DJ',
      description: GUIDE_DESCRIPTION,
    }),
  component: GuidePage,
})
