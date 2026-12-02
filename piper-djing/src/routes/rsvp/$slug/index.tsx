import { createFileRoute } from '@tanstack/react-router'
import { GuestHome } from '../../../components/rsvp/guest-home.tsx'
import { RsvpThemeProvider } from '../../../components/rsvp/shell.tsx'
import { rsvpHead } from '../../../lib/rsvp/head.ts'
import { getRsvpHome } from '../../../lib/rsvp/rsvp.functions.ts'

export const Route = createFileRoute('/rsvp/$slug/')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => rsvpHead('Wedding RSVP · DJ Piper P'),
  validateSearch: (search: Record<string, unknown>): { code: string } => ({
    code: typeof search.code === 'string' ? search.code.slice(0, 20) : '',
  }),
  loader: ({ params }) => getRsvpHome({ data: { slug: params.slug } }),
  component: function Page() {
    const data = Route.useLoaderData()
    const { code } = Route.useSearch()
    const theme = 'theme' in data && data.theme ? data.theme : 'dark'
    return (
      <RsvpThemeProvider
        theme={theme}
        template={'template' in data ? data.template : 'ivory'}
        tint={'tint' in data ? data.tint : 0}
        photo={'photo' in data ? data.photo : null}
      >
        <GuestHome data={data} autoCode={code} />
      </RsvpThemeProvider>
    )
  },
})
