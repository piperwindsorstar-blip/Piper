import { Outlet, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { PortalChrome } from '../../components/portal/portal-chrome.tsx'
import { PortalProvider } from '../../components/portal/portal-state.tsx'
import type { PortalPage } from '../../components/portal/portal-state.tsx'
import {
  getPortal,
  openPortalPasscode,
  requestPortalSignInLink,
} from '../../lib/portal/portal.functions.ts'
import {
  PORTAL_SIGN_IN_LINK_NOTE,
  PORTAL_SIGN_IN_LINK_OFFER,
  PORTAL_SIGN_IN_LINK_SENT_LABEL,
} from '../../lib/portal/signin-copy.ts'
import { privateHead } from '../../lib/seo.ts'

export const Route = createFileRoute('/portal')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => {
    const head = privateHead('Your plan · DJ Piper P')
    return {
      ...head,
    }
  },
  loader: () => getPortal(),
  component: PortalLayout,
})

function PortalLayout() {
  const page = Route.useLoaderData()
  if (!page) return <PasscodeGate />
  return (
    <PortalProvider page={toPage(page)} attribution>
      <PortalChrome>
        <Outlet />
      </PortalChrome>
    </PortalProvider>
  )
}

function toPage(
  page: NonNullable<Awaited<ReturnType<typeof getPortal>>>,
): PortalPage {
  return {
    partnerOne: page.partnerOne,
    partnerTwo: page.partnerTwo,
    eventDate: page.eventDate,
    packageId: page.packageId,
    packageName: page.packageName,
    venueName: page.venueName,
    invoiceSlug: page.invoiceSlug,
    slug: page.slug,
    today: page.today,
    locked: page.locked,
    planning: page.planning,
    master: page.master,
    uplights: page.uplights,
    shareToken: page.shareToken,
    shareOn: page.shareOn,
    rsvpLine: page.rsvpLine,
    gallery: page.gallery,
  }
}

function PasscodeGate() {
  const open = useServerFn(openPortalPasscode)
  const requestLink = useServerFn(requestPortalSignInLink)
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [linkError, setLinkError] = useState('')
  const [linkState, setLinkState] = useState<'idle' | 'sending' | 'sent'>(
    'idle',
  )

  return (
    <main className="portal px-6 py-24">
      <h1 className="portal-display text-[32px] leading-[1.02] min-[1024px]:text-5xl">
        Enter the passcode Piper sent you.
      </h1>
      <form
        className="mt-8 max-w-md"
        onSubmit={(event) => {
          event.preventDefault()
          setBusy(true)
          setError('')
          void open({ data: { passcode: code } }).then(async (result) => {
            if (!result.ok) {
              setError(result.error)
              setBusy(false)
              return
            }
            await router.invalidate()
          })
        }}
      >
        <label className="grid gap-2 text-sm text-[var(--text-muted)]">
          Your plan is private. The passcode is in your email from Piper.
          <input
            className="portal-input"
            value={code}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        <button
          type="submit"
          className="mt-4 min-h-[54px] w-full rounded-full bg-[var(--pink)] text-base font-bold text-[#0d0d0d]"
          disabled={busy || code.trim() === ''}
        >
          Open the plan
        </button>
        {error ? (
          <p className="mt-3 text-sm text-[var(--pink-soft)]">{error}</p>
        ) : null}
      </form>
      <div className="mt-10 max-w-md border-t border-[var(--line)] pt-6">
        <p className="text-sm font-bold">No passcode handy?</p>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          {PORTAL_SIGN_IN_LINK_OFFER}
        </p>
        <form
          className="mt-3"
          onSubmit={(event) => {
            event.preventDefault()
            setLinkState('sending')
            setLinkError('')
            void requestLink({ data: { email } }).then((result) => {
              if (!result.ok) {
                setLinkError(result.error)
                setLinkState('idle')
                return
              }
              setLinkState('sent')
            })
          }}
        >
          <label className="grid gap-2 text-sm text-[var(--text-muted)]">
            The email on your booking
            <input
              className="portal-input"
              type="email"
              autoComplete="email"
              spellCheck={false}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button
            type="submit"
            className="mt-3 min-h-[48px] w-full rounded-full border border-[var(--line)] text-sm font-bold disabled:opacity-60"
            disabled={linkState !== 'idle' || email.trim() === ''}
          >
            {linkState === 'sent'
              ? PORTAL_SIGN_IN_LINK_SENT_LABEL
              : linkState === 'sending'
                ? 'Sending…'
                : 'Email me a sign-in link'}
          </button>
          {linkError ? (
            <p className="mt-3 text-sm text-[var(--pink-soft)]">{linkError}</p>
          ) : null}
          {linkState === 'sent' ? (
            <p className="mt-3 text-sm text-[var(--text-muted)]" role="status">
              {PORTAL_SIGN_IN_LINK_NOTE}
            </p>
          ) : null}
        </form>
      </div>
    </main>
  )
}
