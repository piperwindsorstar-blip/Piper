import { createFileRoute } from '@tanstack/react-router'
import { HomePage } from '../components/home/page.tsx'
import { getPublicSite } from '../lib/crm/public.functions.ts'
import { HOME_DESCRIPTION, HOME_OG_IMAGE, publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/')({
  loader: () => getPublicSite(),
  staleTime: 5 * 60 * 1000,
  head: () => {
    const head = publicHead({
      path: '/',
      title: 'Brantford wedding DJ | Piper P Wedding DJ',
      description: HOME_DESCRIPTION,
    })
    return {
      ...head,
      meta: head.meta
        .map((item) => {
          if (!('property' in item)) return item
          // Martin's ruling, Dec 18, 2026: the homepage's link preview
          // image is the OG booth photo, whole and uncropped — the same
          // photo the page itself runs as its cover.
          if (item.property === 'og:image')
            return { ...item, content: HOME_OG_IMAGE }
          if (item.property === 'og:image:width')
            return { ...item, content: '720' }
          if (item.property === 'og:image:height')
            return { ...item, content: '961' }
          return item
        })
        .concat(
          { name: 'twitter:image', content: HOME_OG_IMAGE },
          { name: 'theme-color', content: '#0D0D0D' },
        ),
    }
  },
  component: Home,
})

function Home() {
  const { reviews, packages } = Route.useLoaderData()
  return <HomePage reviews={reviews} packages={packages} />
}
