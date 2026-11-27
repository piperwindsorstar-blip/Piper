import { createServerFn } from '@tanstack/react-start'
import { emailOwner } from '../crm/mail.server.ts'
import { torontoToday } from '../piper/rules.ts'
import {
  coupleByPasscode,
  coupleBySlug,
  disableCoupleShare,
  enableCoupleShare,
  lockCouplePlan,
  planByShareToken,
  readCoupleShare,
  readPortalMaster,
  saveCouplePlanning,
  suggestionsForCouple,
} from '../crm/store.server.ts'
import { isPlanLocked } from '../crm/planning.ts'
import { changeLetter, planLetter } from './letter.ts'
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
  rememberCoupleSlug,
} from './session.server.ts'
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
    locked: isPlanLocked(page.planning, today),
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
    const current = await coupleSlugFromCookie()
    if (current && current !== data.slug) await forgetCoupleSlug()
    return { ok: true as const }
  })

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
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    try {
      const planning = await saveCouplePlanning(slug, data.planning)
      return { ok: true as const, planning, locked: false }
    } catch (error) {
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
    if (isPlanLocked(page.planning, torontoToday())) {
      return { ok: false as const, error: 'This plan is already locked.' }
    }
    const progress = overallProgress(page.planning, await readPortalMaster())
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
