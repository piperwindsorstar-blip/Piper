import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import {
  checkPortalSignInLink,
  openPortalSignInLink,
} from '../lib/portal/portal.functions.ts'
import { privateHead } from '../lib/seo.ts'

export const Route = createFileRoute('/portal_/open/$token')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => privateHead('Opening your plan · DJ Piper P'),
  loader: async ({ params }) => {
    // A look, never a spend: mail scanners and link checkers fetch
    // this page on their own, and a fetch must not use up the
    // couple's one-time link. A spent or expired link lands on the
    // passcode gate, same as before: a fresh link can be asked for
    // there. The token is spent only by the button below.
    const check = await checkPortalSignInLink({
      data: { token: params.token },
    })
    if (!check.ok) throw redirect({ to: '/portal' })
    return { token: params.token, mismatch: check.mismatch }
  },
  component: SignInLanding,
})

const DEAD_LINK_MESSAGE =
  'That link has been used or has expired. Open your plan and ask for a fresh one.'

const WENT_WRONG_MESSAGE =
  'Something went wrong on our side — ask for a fresh link and try again.'

function SignInLanding() {
  const { token, mismatch } = Route.useLoaderData()
  const open = useServerFn(openPortalSignInLink)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <main className="portal px-6 py-24">
      <h1 className="portal-display text-[32px] leading-[1.02] min-[1024px]:text-5xl">
        Your plan is ready.
      </h1>
      <p className="mt-4 max-w-md text-sm text-[var(--text-muted)]">
        This link works once, and tapping the button is what uses it —
        so it stays good until you are ready, even if your email app
        peeked at it first.
      </p>
      {mismatch ? (
        <p className="mt-4 max-w-md text-sm text-[var(--pink-soft)]" role="status">
          You&rsquo;re signed in to a different plan on this device.
          This link opens another plan — tapping the button switches
          this device to it.
        </p>
      ) : null}
      <div className="mt-8 max-w-md">
        <button
          type="button"
          className="min-h-[54px] w-full rounded-full bg-[var(--pink)] text-base font-bold text-[#0d0d0d] disabled:opacity-60"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            setError('')
            void open({ data: { token } })
              .then(async (result) => {
                if (!result.ok) {
                  // A dead link and our own failure are different
                  // stories, and the page tells the one that
                  // actually happened.
                  setError(
                    result.reason === 'dead'
                      ? DEAD_LINK_MESSAGE
                      : WENT_WRONG_MESSAGE,
                  )
                  setBusy(false)
                  return
                }
                await router.navigate({ to: '/portal' })
              })
              .catch(() => {
                setError(WENT_WRONG_MESSAGE)
                setBusy(false)
              })
          }}
        >
          {busy
            ? 'Opening…'
            : mismatch
              ? 'Switch to this plan'
              : 'Sign in to your plan'}
        </button>
        {error ? (
          <>
            <p className="mt-3 text-sm text-[var(--pink-soft)]">{error}</p>
            {/*
              The way out of the dead end, whichever story the error
              tells: a double-tap can land here right after the first
              tap signed this device in, and "used or expired" reads
              like failure to a couple who actually got in. /portal
              routes by session — signed in, it opens the plan;
              signed out, it shows the passcode gate.
            */}
            <p className="mt-3 text-sm">
              <Link
                to="/portal"
                className="text-[var(--pink-soft)] underline"
              >
                Open my plan
              </Link>
            </p>
          </>
        ) : null}
      </div>
    </main>
  )
}
