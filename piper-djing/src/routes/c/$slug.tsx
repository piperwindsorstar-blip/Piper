import { createFileRoute, redirect } from '@tanstack/react-router'
import { resolveCoupleLink } from '../../lib/portal/portal.functions.ts'
import { privateHead } from '../../lib/seo.ts'

/**
 * The link Piper sends a couple. It no longer opens the plan by itself: the
 * plan asks for the couple's passcode first. If this browser is still holding
 * a different couple's plan, that plan is dropped on the way in, so a link
 * can never land on the wrong couple's plan.
 */
export const Route = createFileRoute('/c/$slug')({
  head: () => privateHead('Your date · DJ Piper P'),
  loader: async ({ params }) => {
    await resolveCoupleLink({ data: { slug: params.slug } })
    throw redirect({ to: '/portal' })
  },
})
