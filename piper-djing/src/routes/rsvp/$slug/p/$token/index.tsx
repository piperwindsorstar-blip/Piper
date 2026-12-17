import { createFileRoute, redirect } from '@tanstack/react-router'
import { HouseholdForm } from '../../../../../components/rsvp/household.tsx'
import { RsvpThemeProvider } from '../../../../../components/rsvp/shell.tsx'
import { rsvpHead } from '../../../../../lib/rsvp/head.ts'
import {
  getHousehold,
  rsvpCanonicalSlug,
} from '../../../../../lib/rsvp/rsvp.functions.ts'

export const Route = createFileRoute('/rsvp/$slug/p/$token/')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => rsvpHead('Your RSVP · DJ Piper P'),
  loader: async ({ params }) => {
    const data = await getHousehold({
      data: { slug: params.slug, token: params.token },
    })
    if (!data) {
      // A party link printed before a rename names the old address:
      // the token is re-checked at the current one, so a bad token
      // still lands on "does not match" there — never on a form.
      const canonical = await rsvpCanonicalSlug({
        data: { slug: params.slug },
      })
      if (canonical && canonical !== params.slug) {
        throw redirect({
          to: '/rsvp/$slug/p/$token',
          params: { slug: canonical, token: params.token },
        })
      }
    }
    return data
  },
  component: function Page() {
    const data = Route.useLoaderData()
    const { slug } = Route.useParams()
    if (!data) {
      return (
        <main className="portal grid min-h-screen place-items-center px-6">
          <h1 className="portal-display text-4xl">
            That invitation link does not match.
          </h1>
        </main>
      )
    }
    return (
      <RsvpThemeProvider
        theme={data.theme}
        template={data.template}
        tint={data.tint}
        photo={data.photo}
        slug={slug}
      >
        <HouseholdForm data={data} />
      </RsvpThemeProvider>
    )
  },
})
