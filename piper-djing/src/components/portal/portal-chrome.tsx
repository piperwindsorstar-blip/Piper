import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { signOutPortal } from '../../lib/portal/portal.functions.ts'
import { longDate } from '../../lib/crm/dates.ts'
import { PUBLIC_EMAIL } from '../../lib/crm/defaults.ts'
import { portalPhase } from '../../lib/portal/home-phase.ts'
import {
  overallProgress,
  sectionPercent,
  sectionProgress,
} from '../../lib/portal/progress.ts'
import type { SectionId } from '../../lib/portal/questions.ts'
import { usePortal } from './portal-state.tsx'
import { pairNames } from '../../lib/crm/names.ts'

const STEPS = [
  { id: 'overview', label: 'Overview', to: '/portal' },
  { id: 'details', label: 'Event details', to: '/portal/details' },
  { id: 'music', label: 'Music', to: '/portal/music' },
  { id: 'timeline', label: 'Timeline', to: '/portal/timeline' },
] as const

type StepId = (typeof STEPS)[number]['id'] | 'review'

const SheetClose = createContext<() => void>(() => {})

export function useCloseSheet(): () => void {
  return useContext(SheetClose)
}

/**
 * The mobile menu's shared state, owned by PortalChrome: whether the
 * top panel is open, and the question list ("rail") the current
 * screen has registered into it. PortalColumns registers its rail
 * here because the panel itself lives in the chrome — screens that
 * never render PortalColumns (Payments) still get a working menu,
 * just without a question list.
 */
type MenuRail = { title: string; subtitle: string; node: ReactNode }

type MobileMenuState = {
  open: boolean
  setOpen: (value: boolean | ((value: boolean) => boolean)) => void
  registerRail: (rail: MenuRail | null) => void
}

const MobileMenuContext = createContext<MobileMenuState>({
  open: false,
  setOpen: () => {},
  registerRail: () => {},
})

export function useMobileMenu(): MobileMenuState {
  return useContext(MobileMenuContext)
}

export function PortalChrome({ children }: { children: ReactNode }) {
  const {
    page,
    planning,
    saveState,
    savedLabel,
    saveError,
    saveStuck,
    ceremonyOnly,
    saveConflict,
    reloadForLatest,
  } = usePortal()
  const progress = overallProgress(planning, page.master, ceremonyOnly)
  const path = useRouterState({ select: (state) => state.location.pathname })
  const current = stepFor(path)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuRail, setMenuRail] = useState<MenuRail | null>(null)
  // Wedding week stays calm: inside the last seven days the mobile
  // chrome drops every progress element — no "% planned" in the
  // header line, no per-section tracks under the tabs — so the
  // quiet wedding-week home isn't contradicted by its own header.
  const quiet = portalPhase(page.today, page.eventDate) === 'wedding-week'
  useEffect(() => {
    if (!menuOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  if (path.startsWith('/portal/plan')) return <div>{children}</div>
  const coupleLine = (
    <>
      {`${pairNames(page.partnerOne, page.partnerTwo, '&')} · ${longDate(page.eventDate) ?? ''}`}
      <PlannedFragment percent={progress.percent} quiet={quiet} />
    </>
  )
  return (
    <MobileMenuContext.Provider
      value={{
        open: menuOpen,
        setOpen: setMenuOpen,
        registerRail: setMenuRail,
      }}
    >
      <div className="portal">
        <header className="hidden border-b border-[var(--border)] px-14 py-6 min-[1024px]:flex min-[1024px]:items-center min-[1024px]:justify-between">
          <Link to="/portal" aria-label="DJ Piper P">
            <img src="/brand/dj-piper-p.png" alt="" className="h-10 w-auto" />
          </Link>
          <p className="text-sm text-[var(--text-muted)]">
            {`${pairNames(page.partnerOne, page.partnerTwo, '&')} · ${longDate(page.eventDate) ?? ''} · `}
            <span className="font-bold text-[var(--pink)]">
              {`${progress.percent ?? ''}%`}
            </span>
            {' planned'}
            <Link to="/portal/plan" className="ml-4 underline">
              Our plan
            </Link>
            <Link to="/portal/tutorial" className="ml-4 underline">
              Tutorial
            </Link>
            <Link to="/portal/payments" className="ml-4 underline">
              Payments
            </Link>
            <Link to="/portal/cards" className="ml-4 underline">
              Table cards
            </Link>
            <SignOutButton className="ml-4 underline" />
            <SaveNote
              state={saveState}
              savedLabel={savedLabel}
              error={saveError}
              conflict={saveConflict}
              stuck={saveStuck}
            />
          </p>
        </header>
        <nav
          aria-label="Plan sections"
          className="hidden border-b border-[var(--border)] px-14 py-5 min-[1024px]:flex min-[1024px]:items-center min-[1024px]:justify-between min-[1024px]:gap-6"
        >
          <ol className="flex flex-wrap items-center gap-y-3">
            {STEPS.map((step, index) => {
              const state = stepState(
                step.id,
                current,
                planning,
                page.master,
                ceremonyOnly,
              )
              const lineDone =
                index > 0 &&
                stepState(
                  STEPS[index - 1].id,
                  current,
                  planning,
                  page.master,
                  ceremonyOnly,
                ) === 'done'
              return (
                <li key={step.id} className="flex items-center">
                  {index > 0 ? (
                    <span
                      className={`mx-3 h-0.5 w-8 ${lineDone ? 'bg-[var(--pink)]' : 'bg-[var(--line)]'}`}
                    />
                  ) : null}
                  <Link
                    to={step.to}
                    aria-current={state === 'current' ? 'step' : undefined}
                    className="flex items-center gap-2"
                  >
                    <StepMark index={index + 1} state={state} />
                    <span
                      className={`text-sm ${state === 'upcoming' ? 'text-[var(--text-muted)]' : 'text-white'}`}
                    >
                      {step.label}
                    </span>
                  </Link>
                </li>
              )
            })}
            <li className="flex items-center">
              <span className="mx-3 h-0.5 w-8 bg-[var(--line)]" />
              <Link
                to="/portal/review"
                aria-current={current === 'review' ? 'step' : undefined}
                className={`text-sm ${current === 'review' ? 'text-white underline' : 'text-[var(--text-muted)]'}`}
              >
                Review & send
              </Link>
            </li>
          </ol>
          <FillingInAs />
        </nav>
        <div className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)] px-5 pt-5 pb-4 min-[1024px]:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link to="/portal" aria-label="DJ Piper P">
              <img src="/brand/dj-piper-p.png" alt="" className="h-8 w-auto" />
            </Link>
            <button
              type="button"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((value) => !value)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] px-4 text-sm font-bold ${
                menuOpen
                  ? 'border-[var(--pink)] bg-[var(--pink-tint)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--surface)]'
              }`}
            >
              <BurgerIcon />
              Menu
            </button>
          </div>
          <p className="mt-3 text-sm text-[var(--text-muted)]">{coupleLine}</p>
          <SaveNote
            state={saveState}
            savedLabel={savedLabel}
            error={saveError}
            conflict={saveConflict}
            stuck={saveStuck}
            className="text-[13px] text-[var(--text-faint)]"
          />
        </div>
        <MobileTabs current={current} quiet={quiet} />
        {saveConflict ? (
          <div
            role="alert"
            className="border-b border-[var(--border)] px-6 py-4 min-[1024px]:px-14"
          >
            <div className="mx-auto flex max-w-[820px] flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-sm">
                This plan was just changed on another phone. Reload to see the
                latest — anything you&rsquo;ve typed here is still on this
                screen if you want to copy it first.
              </p>
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-full bg-[var(--pink)] px-5 text-sm font-bold text-[#0d0d0d]"
                onClick={reloadForLatest}
              >
                Reload to see the latest
              </button>
            </div>
          </div>
        ) : null}
        {children}
        {menuOpen ? (
          <MobileMenuPanel
            coupleLine={coupleLine}
            current={current}
            rail={menuRail}
            onClose={() => setMenuOpen(false)}
          />
        ) : null}
      </div>
    </MobileMenuContext.Provider>
  )
}

/** The "% planned" tail of the couple line — dropped entirely in
 * wedding week, where the portal shows no progress anywhere. */
function PlannedFragment({
  percent,
  quiet,
}: {
  percent: number | null
  quiet: boolean
}) {
  if (quiet) return null
  return (
    <>
      {' · '}
      <span className="font-bold text-[var(--pink)]">{`${percent ?? ''}%`}</span>
      {' planned'}
    </>
  )
}

/**
 * The four working sections as a tab row under the mobile header —
 * the job the old segmented bar did, with the full labels the web
 * view uses. In wedding week the per-section progress tracks go
 * away with the rest of the progress chrome; the labels stay.
 */
function MobileTabs({ current, quiet }: { current: StepId; quiet: boolean }) {
  const { page, planning, ceremonyOnly } = usePortal()
  return (
    <nav
      aria-label="Plan sections"
      className="flex gap-1.5 border-b border-[var(--border)] px-5 pt-3 pb-2.5 min-[1024px]:hidden"
    >
      {STEPS.map((step) => {
        const active = step.id === current
        return (
          <Link
            key={step.id}
            to={step.to}
            aria-current={active ? 'step' : undefined}
            className="block flex-1 py-1"
          >
            {quiet ? null : (
              <span className="block h-1 overflow-hidden rounded-full bg-[var(--line)]">
                <span
                  className="block h-full bg-[var(--pink)]"
                  style={{
                    width: segmentWidth(
                      step.id,
                      current,
                      planning,
                      page.master,
                      ceremonyOnly,
                    ),
                  }}
                />
              </span>
            )}
            <span
              className={`mt-1 block truncate text-center text-xs ${
                active ? 'font-bold text-white' : 'text-[var(--text-muted)]'
              }`}
            >
              {step.label}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

/** Which menu row is the page on screen — steps by their routes,
 * plus the pages the step list doesn't cover. */
function menuCurrentFor(
  path: string,
): StepId | 'plan' | 'tutorial' | 'payments' | 'cards' | null {
  if (path.startsWith('/portal/review')) return 'review'
  if (path.startsWith('/portal/details')) return 'details'
  if (path.startsWith('/portal/music')) return 'music'
  if (path.startsWith('/portal/timeline')) return 'timeline'
  if (path.startsWith('/portal/plan')) return 'plan'
  if (path.startsWith('/portal/tutorial')) return 'tutorial'
  if (path.startsWith('/portal/payments')) return 'payments'
  if (path.startsWith('/portal/cards')) return 'cards'
  if (path === '/portal' || path === '/portal/') return 'overview'
  return null
}

/**
 * The full menu, dropped from the top of the screen — every page
 * the web view offers, in the web view's order. Below the menu
 * rows, on screens that have one, sits the screen's question list
 * (the rail PortalColumns registered): the old bottom sheet's last
 * job, rehoused here so nothing reachable before disappears.
 */
function MobileMenuPanel({
  coupleLine,
  current,
  rail,
  onClose,
}: {
  coupleLine: ReactNode
  current: StepId
  rail: MenuRail | null
  onClose: () => void
}) {
  const { page, planning, ceremonyOnly } = usePortal()
  const path = useRouterState({ select: (state) => state.location.pathname })
  const here = menuCurrentFor(path)
  const rowClass = (isHere: boolean) =>
    `flex min-h-[49px] items-center gap-2.5 border-b border-[var(--border)] px-1 text-[15px] ${
      isHere ? 'font-bold text-white' : ''
    }`
  const chevron = (
    <span aria-hidden="true" className="ml-auto text-[var(--text-faint)]">
      ›
    </span>
  )
  const herePill = (
    <span className="ml-auto rounded-full border border-[var(--pink)] bg-[var(--pink-tint)] px-2.5 py-1 text-[11px] font-bold tracking-[0.1em] text-[var(--pink)] uppercase">
      You&rsquo;re here
    </span>
  )
  return (
    <div className="fixed inset-0 z-40 min-[1024px]:hidden">
      <button
        type="button"
        aria-label="Close menu"
        className="absolute inset-0 h-full w-full bg-black/60"
        onClick={onClose}
      />
      <div className="absolute inset-x-0 top-0 max-h-[88vh] overflow-y-auto rounded-b-[24px] border-b border-[var(--border-strong)] bg-[var(--surface)] px-5 pt-5 pb-5">
        <div className="flex items-center justify-between gap-3">
          <Link to="/portal" aria-label="DJ Piper P" onClick={onClose}>
            <img src="/brand/dj-piper-p.png" alt="" className="h-8 w-auto" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-[var(--pink)] bg-[var(--pink-tint)] px-4 text-sm font-bold text-white"
          >
            <CloseIcon />
            Close
          </button>
        </div>
        <p className="mt-3 text-sm text-[var(--text-muted)]">{coupleLine}</p>
        <nav aria-label="Menu" className="mt-2">
          <p className="mt-3 text-[11px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
            Your plan
          </p>
          <ul>
            {STEPS.map((step, index) => (
              <li key={step.id}>
                <Link
                  to={step.to}
                  onClick={onClose}
                  aria-current={here === step.id ? 'step' : undefined}
                  className={rowClass(here === step.id)}
                >
                  <StepMark
                    index={index + 1}
                    state={stepState(
                      step.id,
                      current,
                      planning,
                      page.master,
                      ceremonyOnly,
                    )}
                  />
                  {step.label}
                  {here === step.id ? herePill : chevron}
                </Link>
              </li>
            ))}
            <li>
              <Link
                to="/portal/review"
                onClick={onClose}
                aria-current={here === 'review' ? 'step' : undefined}
                className={rowClass(here === 'review')}
              >
                Review &amp; send
                {here === 'review' ? herePill : chevron}
              </Link>
            </li>
          </ul>
          <p className="mt-4 text-[11px] font-bold tracking-[0.16em] text-[var(--pink)] uppercase">
            More
          </p>
          <ul>
            <li>
              <Link
                to="/portal/plan"
                onClick={onClose}
                aria-current={here === 'plan' ? 'page' : undefined}
                className={rowClass(here === 'plan')}
              >
                Our plan
                {here === 'plan' ? herePill : chevron}
              </Link>
            </li>
            <li>
              <Link
                to="/portal/tutorial"
                onClick={onClose}
                aria-current={here === 'tutorial' ? 'page' : undefined}
                className={rowClass(here === 'tutorial')}
              >
                Tutorial
                {here === 'tutorial' ? herePill : chevron}
              </Link>
            </li>
            <li>
              <Link
                to="/portal/payments"
                onClick={onClose}
                aria-current={here === 'payments' ? 'page' : undefined}
                className={rowClass(here === 'payments')}
              >
                Payments
                {here === 'payments' ? herePill : chevron}
              </Link>
            </li>
            <li>
              <Link
                to="/portal/cards"
                onClick={onClose}
                aria-current={here === 'cards' ? 'page' : undefined}
                className={rowClass(here === 'cards')}
              >
                Table cards
                {here === 'cards' ? herePill : chevron}
              </Link>
            </li>
            {page.invoiceSlug ? (
              <li>
                <Link
                  to="/p/$slug"
                  params={{ slug: page.invoiceSlug }}
                  onClick={onClose}
                  className={rowClass(false)}
                >
                  Invoice
                  {chevron}
                </Link>
              </li>
            ) : null}
            <li>
              <a
                href={sayHelloHref()}
                onClick={onClose}
                className={rowClass(false)}
              >
                Say hello
                {chevron}
              </a>
            </li>
            <li>
              <SignOutButton className={rowClass(false)} onDone={onClose} />
            </li>
          </ul>
        </nav>
        {rail ? (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <h2 className="portal-display text-2xl">{rail.title}</h2>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">
              {rail.subtitle}
            </p>
            <div className="mt-5">{rail.node}</div>
          </div>
        ) : null}
        <div className="mt-6">
          <FillingInAs />
        </div>
      </div>
    </div>
  )
}

function BurgerIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  )
}

function SaveNote({
  state,
  savedLabel,
  error,
  conflict = false,
  stuck = false,
  className = 'ml-3',
}: {
  state: 'idle' | 'saving' | 'saved' | 'error'
  savedLabel: string
  error: string
  conflict?: boolean
  stuck?: boolean
  className?: string
}) {
  if (state === 'saving') return <span className={className}>Saving…</span>
  if (state === 'error') {
    if (conflict) {
      return <span className={className}>Changed on another phone</span>
    }
    if (stuck) {
      // The saver has given up for now: the edits are NOT saved, and
      // the note must not pretend a retry is already on its way.
      return <span className={className}>{`Not saved. ${error ?? ''}`}</span>
    }
    return (
      <span
        className={className}
      >{`Couldn't save, retrying. ${error ?? ''}`}</span>
    )
  }
  if (state === 'saved' && savedLabel) {
    return (
      <span
        className={className}
      >{`All changes saved · ${savedLabel ?? ''}`}</span>
    )
  }
  return null
}

/**
 * Both partners share one login, so this is self-declared: pick your first
 * name and the answers you give are stamped with it, so Piper can tell who
 * filled in what. The choice is remembered per browser.
 */
export function FillingInAs() {
  const { page, fillingInAs, setFillingInAs } = usePortal()
  const names = [page.partnerOne, page.partnerTwo]
    .map((name) => name.trim().split(/\s+/)[0] ?? '')
    .filter(Boolean)
  if (names.length < 2) return null
  return (
    <p className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--text-muted)]">
      <span className="font-bold tracking-[0.08em] uppercase">
        Filling in as
      </span>
      {names.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={fillingInAs === name}
          onClick={() => setFillingInAs(fillingInAs === name ? '' : name)}
          className={`min-h-9 rounded-full border-[1.5px] px-3.5 font-bold ${
            fillingInAs === name
              ? 'border-[var(--pink)] bg-[var(--pink-tint)] text-white'
              : 'border-[var(--border-strong)]'
          }`}
        >
          {name}
        </button>
      ))}
    </p>
  )
}

function StepMark({
  index,
  state,
}: {
  index: number
  state: 'done' | 'current' | 'upcoming'
}) {
  if (state === 'done') {
    return (
      <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-[var(--pink)] text-[#0d0d0d]">
        <CheckIcon />
      </span>
    )
  }
  if (state === 'current') {
    return (
      <span className="grid h-[30px] w-[30px] place-items-center rounded-full border border-[var(--pink)] text-sm font-bold text-[var(--pink)] shadow-[0_0_0_5px_var(--pink-tint)]">
        {index}
      </span>
    )
  }
  return (
    <span className="grid h-[30px] w-[30px] place-items-center rounded-full border border-[var(--border-strong)] text-sm text-[var(--text-muted)]">
      {index}
    </span>
  )
}

function stepFor(path: string): StepId {
  if (path.startsWith('/portal/review')) return 'review'
  if (path.startsWith('/portal/details')) return 'details'
  if (path.startsWith('/portal/music')) return 'music'
  if (path.startsWith('/portal/timeline')) return 'timeline'
  return 'overview'
}

function stepState(
  id: (typeof STEPS)[number]['id'],
  current: StepId,
  planning: ReturnType<typeof usePortal>['planning'],
  master: ReturnType<typeof usePortal>['page']['master'],
  ceremonyOnly = false,
): 'done' | 'current' | 'upcoming' {
  if (current === 'review') {
    if (id === 'overview') return 'done'
    return sectionPercent(planning, id, master, ceremonyOnly) === 100
      ? 'done'
      : 'upcoming'
  }
  if (id === current) return 'current'
  if (id === 'overview') return 'done'
  return sectionPercent(planning, id, master, ceremonyOnly) === 100
    ? 'done'
    : 'upcoming'
}

export function PortalColumns({
  children,
  railTitle,
  railSubtitle,
  rail,
}: {
  children: ReactNode
  railTitle: string
  railSubtitle: string
  /** Optional: a screen whose main content already is the whole list
   * (the timeline day line) passes no rail — a second, section-grouped
   * list beside it only duplicated the day. */
  rail?: ReactNode
}) {
  const menu = useMobileMenu()
  const closeSheet = () => menu.setOpen(false)
  // On mobile the rail — the screen's question list — lives inside
  // the chrome's menu panel now, registered here because this is
  // where it exists. The registered copy carries its own SheetClose
  // provider: it renders in the panel, outside this component's
  // tree, and its question links still need to close the menu.
  useEffect(() => {
    if (!rail) return
    menu.registerRail({
      title: railTitle,
      subtitle: railSubtitle,
      node: (
        <SheetClose.Provider value={closeSheet}>{rail}</SheetClose.Provider>
      ),
    })
    return () => menu.registerRail(null)
    // Registration is refreshed on every render: the rail's content
    // (answers, counts) changes as the couple types.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })
  return (
    <SheetClose.Provider value={closeSheet}>
      <div
        className={`grid gap-14 px-5 py-8 min-[1024px]:px-14 min-[1024px]:py-11 ${
          rail ? 'min-[1024px]:grid-cols-[minmax(0,1fr)_380px]' : ''
        }`}
      >
        <div className="min-w-0 max-w-[760px]">{children}</div>
        {rail ? (
          <aside className="sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-[26px] min-[1024px]:block">
            <h2 className="portal-display text-2xl">{railTitle}</h2>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">
              {railSubtitle}
            </p>
            <div className="mt-6">{rail}</div>
          </aside>
        ) : null}
      </div>
    </SheetClose.Provider>
  )
}

/**
 * Signs this browser out of the plan, back to the passcode gate.
 * Couples open their plan on parents' and venue computers too —
 * leaving it signed in there was the only option before this.
 */
function SignOutButton({
  className,
  onDone,
}: {
  className?: string
  onDone?: () => void
}) {
  const signOut = useServerFn(signOutPortal)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={() => {
        setBusy(true)
        void signOut()
          .then(async () => {
            onDone?.()
            await router.navigate({ to: '/portal' })
          })
          .catch(() => setBusy(false))
      }}
    >
      Sign out
    </button>
  )
}

const BAR_SEGMENTS = ['overview', 'details', 'music', 'timeline'] as const

const SHORT_LABEL: Record<(typeof BAR_SEGMENTS)[number], string> = {
  overview: 'Overview',
  details: 'Details',
  music: 'Music',
  timeline: 'Timeline',
}

export function MobileQuestionBar({
  section,
  subsection,
  count,
  current,
}: {
  section: string
  subsection: string
  /** What the right side says when nothing is saving, e.g. "Question 3 of 11". */
  count: string
  current: StepId
}) {
  const {
    page,
    planning,
    saveState,
    savedLabel,
    ceremonyOnly,
    saveConflict,
    saveStuck,
  } = usePortal()
  const progress = overallProgress(planning, page.master, ceremonyOnly)
  return (
    <div className="mb-6 min-[1024px]:hidden">
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="min-w-0 truncate">
          {section}
          {subsection && subsection !== section ? ` · ${subsection}` : ''}
        </p>
        <p className="shrink-0 text-[var(--text-muted)]" aria-live="polite">
          {saveState === 'saving'
            ? 'Saving…'
            : saveState === 'error'
              ? saveConflict
                ? 'Changed on another phone'
                : saveStuck
                  ? 'Not saved'
                  : "Couldn't save, retrying"
              : saveState === 'saved' && savedLabel
                ? `Saved ${savedLabel}`
                : count}
        </p>
      </div>
      <div
        className="mt-1 flex gap-1.5"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-label="Plan progress"
      >
        {BAR_SEGMENTS.map((id) => {
          const step = STEPS.find((item) => item.id === id)
          return (
            <Link
              key={id}
              to={step?.to ?? '/portal'}
              aria-label={step?.label ?? id}
              aria-current={id === current ? 'step' : undefined}
              className="block flex-1 py-2"
            >
              <span className="block h-1 overflow-hidden rounded-full bg-[var(--line)]">
                <span
                  className="block h-full bg-[var(--pink)]"
                  style={{
                    width: segmentWidth(
                      id,
                      current,
                      planning,
                      page.master,
                      ceremonyOnly,
                    ),
                  }}
                />
              </span>
              <span
                className={`mt-1 block truncate text-[11px] ${id === current ? 'text-white' : 'text-[var(--text-muted)]'}`}
              >
                {SHORT_LABEL[id]}
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

function segmentWidth(
  id: (typeof BAR_SEGMENTS)[number],
  current: StepId,
  planning: ReturnType<typeof usePortal>['planning'],
  master: ReturnType<typeof usePortal>['page']['master'],
  ceremonyOnly = false,
): string {
  if (id === 'overview') return '100%'
  const percent = sectionPercent(planning, id, master, ceremonyOnly)
  // The section you're in always shows a sliver, so you can see where you are.
  return `${id === current ? Math.max(percent, 12) : percent}%`
}

export function sectionCounts(
  planning: ReturnType<typeof usePortal>['planning'],
  section: SectionId,
  master: ReturnType<typeof usePortal>['page']['master'] = {},
  ceremonyOnly = false,
) {
  return sectionProgress(planning, section, master, ceremonyOnly)
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M2 7.2 5.2 10.4 12 3.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  )
}

export function sayHelloHref(): string {
  return `mailto:${PUBLIC_EMAIL}`
}
