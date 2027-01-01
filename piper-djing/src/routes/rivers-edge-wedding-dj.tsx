import { createFileRoute } from '@tanstack/react-router'
import {
  RECAP_DESCRIPTION,
  RECAP_IMAGE,
  RiversEdgePage,
} from '../components/articles/rivers-edge.tsx'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/rivers-edge-wedding-dj')({
  head: () => {
    const head = publicHead({
      path: '/rivers-edge-wedding-dj',
      title: 'Wedding DJ at River’s Edge, Paris | Piper P Wedding DJ',
      description: RECAP_DESCRIPTION,
    })
    return {
      ...head,
      meta: head.meta.map((item) => {
        if ('property' in item && item.property === 'og:image') {
          return { property: 'og:image', content: RECAP_IMAGE }
        }
        if ('property' in item && item.property === 'og:image:width') {
          return { property: 'og:image:width', content: '720' }
        }
        if ('property' in item && item.property === 'og:image:height') {
          return { property: 'og:image:height', content: '1280' }
        }
        return item
      }),
    }
  },
  component: RiversEdgePage,
})
