import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import {
  RsvpFrame,
  RsvpHeader,
  rsvpButton,
} from '../../../components/rsvp/shell.tsx'
import { rsvpHead } from '../../../lib/rsvp/head.ts'
import {
  checkRsvpSignIn,
  openRsvpSignIn,
} from '../../../lib/rsvp/rsvp.functions.ts'

export const Route = createFileRoute('/rsvp/open/$token')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => rsvpHead('Opening your RSVP · DJ Piper P'),
  loader: async ({ params }) => {
    // A look, never a spend: mail scanners and link checkers fetch
    // this page on their own, and a fetch must not use up the
    // couple's one-time link. A spent or expired link lands on the
    // sign-in page, same as before: a fresh link can be asked for
    // there. The token is spent only by the button below.
    const check = await checkRsvpSignIn({ data: { token: params.token } })
    if (!check.ok) {
      throw redirect({ to: '/rsvp/sign-in' })
    }
    return { token: params.token }
  },
  component: SignInLanding,
})

function SignInLanding() {
  const { token } = Route.useLoaderData()
  const open = useServerFn(openRsvpSignIn)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <RsvpFrame>
      <RsvpHeader />
      <h1 className="portal-display text-4xl">Your RSVP is ready.</h1>
      <p className="mt-2 text-[var(--text-muted)]">
        This link works once, and tapping the button is what uses it — so it
        stays good until you are ready, even if your email app peeked at it
        first.
      </p>
      <div className="mt-6">
        <button
          type="button"
          className={rsvpButton}
          disabled={busy}
          onClick={() => {
            setBusy(true)
            setError('')
            void open({ data: { token } }).then(async (result) => {
              if (!result.ok) {
                setError(
                  'That link has been used or has expired. You can ask for a fresh one on the sign-in page.',
                )
                setBusy(false)
                return
              }
              await router.navigate({ to: '/rsvp/manage' })
            })
          }}
        >
          {busy ? 'Opening…' : 'Sign in to my RSVP'}
        </button>
        {error ? (
          <>
            <p className="mt-3 text-sm text-[var(--pink-soft)]" role="alert">
              {error}
            </p>
            {/*
              The way out of the dead end: a double-tap can land here
              right after the first tap signed this device in, and
              "used or expired" reads like failure to a couple who
              actually got in. /rsvp/manage routes by session —
              signed in, it opens the dashboard; signed out, it
              shows the sign-in gate.
            */}
            <p className="mt-3 text-sm">
              <Link
                to="/rsvp/manage"
                className="text-[var(--pink-soft)] underline"
              >
                Open my RSVP
              </Link>
            </p>
          </>
        ) : null}
      </div>
    </RsvpFrame>
  )
}
