import { createServerFn } from '@tanstack/react-start'
import { afterResponse } from '../background.server.ts'
import { emailLetter, emailOwner } from '../crm/mail.server.ts'
import { publicUrl } from '../crm/safe-origin.ts'
import { torontoToday } from '../piper/rules.ts'
import {
  PlanConflictError,
  PlanLockedError,
  coupleByPasscode,
  coupleBySlug,
  disableCoupleShare,
  enableCoupleShare,
  ensureCouplePasscode,
  lockCouplePlan,
  openCoupleSignInToken,
  peekCoupleSignInToken,
  planByShareToken,
  readCoupleShare,
  readPortalMaster,
  saveCouplePlanningResult,
  suggestionsForCouple,
} from '../crm/store.server.ts'
import { isCeremonyPackage, isPlanLocked } from '../crm/planning.ts'
import { changeLetter, planLetter, signInLetter } from './letter.ts'
import { overallProgress } from './progress.ts'
import {
  clearTries,
  isDesk,
  noteWrongTry,
  triesLocked,
} from '../auth/session.server.ts'
import {
  coupleSlugFromCookie,
  forgetCoupleSlug,
  intendedSlug,
  noteIntendedSlug,
  rememberCoupleSlug,
} from './session.server.ts'
import { issuePortalSignInForRequest } from './signin-request.server.ts'
import { lookupSongs, resolveSongLink } from './song-search.ts'

export const getPortal = createServerFn({ method: 'GET' }).handler(async () => {
  const slug = await coupleSlugFromCookie()
  if (!slug) return null
  const page = await coupleBySlug(slug)
  if (!page) return null
  const today = torontoToday()
  const share = await readCoupleShare(slug)
  return {
    ...page,
    slug,
    today,
    locked: isPlanLocked(page.planning),
    master: await readPortalMaster(),
    shareToken: share.token,
    shareOn: share.on,
  }
})

/**
 * A couple's /c/<slug> link must open that couple's plan, never whichever
 * plan this browser happened to open first. When the browser is holding a
 * different couple's plan, drop it so the passcode gate asks for this link's
 * passcode instead of silently showing the other plan.
 */
export const resolveCoupleLink = createServerFn({ method: 'GET' })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    noteIntendedSlug(data.slug)
    const current = await coupleSlugFromCookie()
    if (current && current !== data.slug) await forgetCoupleSlug()
    return { ok: true as const }
  })

/** Which plan this browser's last /c/<slug> link pointed at, if any. */
export const portalHintSlug = createServerFn({ method: 'GET' }).handler(
  async () => ({ slug: intendedSlug() }),
)

/**
 * "Email me a sign-in link instead." The answer is the same whether or
 * not the slug is a real booking, so nothing about a plan leaks; when it
 * is real, a one-time link goes to the booking email and nowhere else.
 * The send itself goes out AFTER the answer (afterResponse): awaiting
 * it here would make a real booking's request answer a full mail round
 * trip slower than a stale hint's, and that timing difference alone
 * would leak that a plan exists.
 *
 * Two caps guard the issuing: this caller's address (below), and the
 * booking itself (issuePortalSignInForRequest) — an address can be
 * rotated, so the booking counts its own requests too. A request
 * stopped by either cap sends nothing and issues nothing, and the
 * answer above it never changes.
 */
export const requestPortalSignInLink = createServerFn({ method: 'POST' })
  .validator((data: { slug: string }) => ({
    slug: typeof data.slug === 'string' ? data.slug.slice(0, 80) : '',
  }))
  .handler(async ({ data }) => {
    if (data.slug && !(await triesLocked('portal-signin'))) {
      await noteWrongTry('portal-signin')
      const issued = await issuePortalSignInForRequest(data.slug)
      if (issued) {
        const page = await coupleBySlug(data.slug)
        afterResponse(
          emailLetter(
            issued.email,
            signInLetter({
              url: publicUrl(`/portal/open/${issued.token}`),
              partnerOne: page?.partnerOne ?? '',
              partnerTwo: page?.partnerTwo ?? '',
            }),
          ),
          'portal sign-in link email',
        )
      }
    }
    return { ok: true as const }
  })

/**
 * Looks at an emailed sign-in link WITHOUT spending it. The link
 * lands on a page with a Sign in button; mail scanners fetch links
 * on their own, so the fetch that loads that page must not use the
 * token up — only the button's POST (below) does. The look also
 * reports whether this browser is already signed in to a DIFFERENT
 * plan, so the landing page can say so instead of silently landing
 * the couple in whichever plan the session holds.
 */
export const checkPortalSignInLink = createServerFn({ method: 'GET' })
  .validator((data: { token: string }) => ({
    token: typeof data.token === 'string' ? data.token.slice(0, 120) : '',
  }))
  .handler(async ({ data }) => {
    const slug = await peekCoupleSignInToken(data.token)
    if (!slug) return { ok: false as const, mismatch: false as const }
    const current = await coupleSlugFromCookie()
    return {
      ok: true as const,
      mismatch: current !== '' && current !== slug,
    }
  })

/**
 * Opens an emailed sign-in link: spends the token, starts the session.
 *
 * The order is the whole lesson of Dec 15, 2026: peek first (a dead
 * token is a dead link and nothing else runs for it), mint the
 * passcode BEFORE the spend (the session seal is made from it, and
 * no step after the spend may fail for want of one), then spend,
 * then seal. The two failure answers are kept apart just as
 * carefully: 'dead' is only ever returned for a token that is truly
 * spent, expired, or unknown — anything else that goes wrong is
 * 'error', is logged with its real cause, and is told to the couple
 * as our failure, not as a dead link. Mislabelling an internal error
 * as "used or expired" is what hid the missing-passcode bug: the
 * spend landed, the seal threw, and the couple was told their fresh
 * link had expired.
 */
export const openPortalSignInLink = createServerFn({ method: 'POST' })
  .validator((data: { token: string }) => ({
    token: typeof data.token === 'string' ? data.token.slice(0, 120) : '',
  }))
  .handler(async ({ data }) => {
    try {
      const slug = await peekCoupleSignInToken(data.token)
      if (!slug) return { ok: false as const, reason: 'dead' as const }
      await ensureCouplePasscode(slug)
      const opened = await openCoupleSignInToken(data.token)
      if (opened !== slug) {
        // The token died between the peek and the spend — a twin
        // click spent it first. It IS a dead link now, and is
        // reported as one.
        return { ok: false as const, reason: 'dead' as const }
      }
      await rememberCoupleSlug(slug)
      return { ok: true as const }
    } catch (error) {
      console.error('openPortalSignInLink failed', error)
      return { ok: false as const, reason: 'error' as const }
    }
  })

/** Signs this browser out of the couple's plan, back to the gate. */
export const signOutPortal = createServerFn({ method: 'POST' }).handler(
  async () => {
    await forgetCoupleSlug()
    return { ok: true as const }
  },
)

export const openPortalPasscode = createServerFn({ method: 'POST' })
  .validator((data: { passcode: string }) => data)
  .handler(async ({ data }) => {
    if (await triesLocked('portal-passcode')) {
      return {
        ok: false as const,
        error: 'Too many tries. Wait 15 minutes and try again.',
      }
    }
    const slug = await coupleByPasscode(data.passcode)
    if (!slug) {
      await noteWrongTry('portal-passcode')
      return {
        ok: false as const,
        error: 'That passcode does not match a plan.',
      }
    }
    await clearTries('portal-passcode')
    await rememberCoupleSlug(slug)
    return { ok: true as const }
  })

export const savePortal = createServerFn({ method: 'POST' })
  .validator((data: { planning: unknown }) => data)
  .handler(async ({ data }) => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return {
        ok: false as const,
        auth: true as const,
        error: 'Open the link Piper sent you.',
      }
    try {
      // The couple's snapshot carries the plan version it was loaded
      // from; that is the base the overwrite guard checks against.
      // It also carries the autosaver's save id, so a save that
      // landed but whose response was lost can be adopted on retry
      // instead of refused as a conflict.
      const raw =
        data.planning && typeof data.planning === 'object'
          ? (data.planning as { planVersion?: unknown; lastSaveId?: unknown })
          : {}
      const baseVersion =
        typeof raw.planVersion === 'number' ? raw.planVersion : undefined
      const saveId =
        typeof raw.lastSaveId === 'string' && /^[\w-]{1,80}$/.test(raw.lastSaveId)
          ? raw.lastSaveId
          : undefined
      const { planning, adopted } = await saveCouplePlanningResult(
        slug,
        data.planning,
        { baseVersion, saveId },
      )
      return { ok: true as const, planning, locked: false, adopted }
    } catch (error) {
      if (error instanceof PlanConflictError) {
        return { ok: false as const, conflict: true as const, error: error.message }
      }
      if (error instanceof PlanLockedError) {
        return { ok: false as const, locked: true as const, error: error.message }
      }
      const message = error instanceof Error ? error.message : 'Could not save.'
      return { ok: false as const, error: message }
    }
  })

export const sendPortalPlan = createServerFn({ method: 'POST' }).handler(
  async () => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    const page = await coupleBySlug(slug)
    if (!page) return { ok: false as const, error: 'That page was not found.' }
    if (isPlanLocked(page.planning)) {
      return { ok: false as const, error: 'This plan is already locked.' }
    }
    const progress = overallProgress(
      page.planning,
      await readPortalMaster(),
      isCeremonyPackage(page.packageId),
    )
    const mailed = await emailOwner(
      planLetter({
        partnerOne: page.partnerOne,
        partnerTwo: page.partnerTwo,
        eventDate: page.eventDate,
        slug,
        answered: progress.answered,
        total: progress.total,
      }),
    )
    if (!mailed.delivered) {
      return { ok: false as const, error: mailed.detail }
    }
    const planning = await lockCouplePlan(slug)
    return { ok: true as const, planning }
  },
)

export const sharePortalPlan = createServerFn({ method: 'POST' }).handler(
  async () => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    try {
      const token = await enableCoupleShare(slug)
      return { ok: true as const, token }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not share.'
      return { ok: false as const, error: message }
    }
  },
)

export const stopPortalShare = createServerFn({ method: 'POST' }).handler(
  async () => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    await disableCoupleShare(slug)
    return { ok: true as const }
  },
)

export const getSharedPlan = createServerFn({ method: 'GET' })
  .validator((data: { token: string }) => ({
    token: typeof data.token === 'string' ? data.token.slice(0, 80) : '',
  }))
  .handler(async ({ data }) => planByShareToken(data.token))

export const requestPortalChange = createServerFn({ method: 'POST' })
  .validator((data: { note: string }) => data)
  .handler(async ({ data }) => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    const page = await coupleBySlug(slug)
    if (!page) return { ok: false as const, error: 'That page was not found.' }
    const mailed = await emailOwner(
      changeLetter({
        partnerOne: page.partnerOne,
        partnerTwo: page.partnerTwo,
        eventDate: page.eventDate,
        slug,
        note: data.note,
      }),
    )
    if (!mailed.delivered) return { ok: false as const, error: mailed.detail }
    return { ok: true as const }
  })

export const searchSongs = createServerFn({ method: 'POST' })
  .validator((data: { query: string }) => {
    const query = typeof data.query === 'string' ? data.query : ''
    return { query: query.slice(0, 80) }
  })
  .handler(async ({ data }) => {
    if (!(await coupleSlugFromCookie()) && !(await isDesk())) return []
    try {
      return await lookupSongs(data.query)
    } catch {
      return []
    }
  })

export const resolveLink = createServerFn({ method: 'POST' })
  .validator((data: { link: string }) => {
    const link = typeof data.link === 'string' ? data.link : ''
    return { link: link.slice(0, 300) }
  })
  .handler(async ({ data }) => {
    if (!(await coupleSlugFromCookie()) && !(await isDesk())) return null
    try {
      return await resolveSongLink(data.link)
    } catch {
      return null
    }
  })

export const suggestSongs = createServerFn({ method: 'POST' })
  .validator((data: { slug: string; presetKey: string }) => {
    const slug = typeof data.slug === 'string' ? data.slug : ''
    const presetKey = typeof data.presetKey === 'string' ? data.presetKey : ''
    return { slug: slug.slice(0, 80), presetKey: presetKey.slice(0, 80) }
  })
  .handler(async ({ data }) => {
    const desk = await isDesk()
    const viewer = await coupleSlugFromCookie()
    if (!desk && !viewer) return []
    const slug = desk ? data.slug : viewer
    if (!slug) return []
    try {
      return await suggestionsForCouple(slug, data.presetKey)
    } catch {
      return []
    }
  })
