import { createFileRoute, redirect } from '@tanstack/react-router'
import { ReplyDone } from '../../../../../components/rsvp/household.tsx'
import { RsvpThemeProvider } from '../../../../../components/rsvp/shell.tsx'
import { rsvpHead } from '../../../../../lib/rsvp/head.ts'
import {
  getHousehold,
  rsvpCanonicalSlug,
} from '../../../../../lib/rsvp/rsvp.functions.ts'

type DoneSearch = { sent: string }

export const Route = createFileRoute('/rsvp/$slug/p/$token/done')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => rsvpHead("You're on the list · DJ Piper P"),
  validateSearch: (search: Record<string, unknown>): DoneSearch => ({
    sent: search.sent === '1' ? '1' : '',
  }),
  loader: async ({ params, location }) => {
    const data = await getHousehold({
      data: { slug: params.slug, token: params.token },
    })
    if (!data) {
      // Same road as the form: an old address follows the rename.
      const canonical = await rsvpCanonicalSlug({
        data: { slug: params.slug },
      })
      if (canonical && canonical !== params.slug) {
        throw redirect({
          to: '/rsvp/$slug/p/$token/done',
          params: { slug: canonical, token: params.token },
          search: {
            sent:
              new URLSearchParams(location.searchStr).get('sent') === '1'
                ? '1'
                : '',
          },
        })
      }
    }
    return data
  },
  component: function Page() {
    const data = Route.useLoaderData()
    const { slug } = Route.useParams()
    const { sent } = Route.useSearch()
    if (!data) return null
    return (
      <RsvpThemeProvider
        theme={data.theme}
        template={data.template}
        tint={data.tint}
        photo={data.photo}
        slug={slug}
      >
        <ReplyDone data={data} sent={sent === '1'} />
      </RsvpThemeProvider>
    )
  },
})
