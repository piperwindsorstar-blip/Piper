import { createServerFn } from '@tanstack/react-start'
import { afterResponse } from '../background.server.ts'
import { emailOwner, emailSignInLetter } from '../crm/mail.server.ts'
import { publicUrl } from '../crm/safe-origin.ts'
import { torontoToday } from '../piper/rules.ts'
import {
  HandshakeFactsChangedError,
  PlanConflictError,
  PlanLockedError,
  addCoupleChangeRequest,
  cardContextBySlug,
  confirmCouplePlan,
  coupleByPasscode,
  coupleBySlug,
  disableCoupleShare,
  enableCoupleShare,
  ensureCouplePasscode,
  flagCouplePlanChange,
  invoiceBySlug,
  invoiceMoneyFlags,
  markCouplePlanSent,
  openCheckoutSession,
  openCoupleSignInToken,
  paymentsForBooking,
  peekCoupleSignInToken,
  planByShareToken,
  readCoupleShare,
  readPortalMaster,
  saveBookingGalleryCardPicks,
  saveCouplePlanningResult,
  setEtransferPending,
  suggestionsForCouple,
} from '../crm/store.server.ts'
import { weddingForBooking } from '../rsvp/model.ts'
import { listRsvps } from '../rsvp/store.server.ts'
import { portalPhase, rsvpLineFor } from './home-phase.ts'
import type { PortalRsvpLine } from './home-phase.ts'
import { cardQuoteForInvoice, startPortalCheckout } from '../crm/stripe.server.ts'
import { buildPaymentsView } from './payments.ts'
import {
  essentialsPlanApplies,
  handshakeFactsFromUnknown,
  isCeremonyPackage,
  isPlanLockedAt,
} from '../crm/planning.ts'
import { changeLetter, planLetter, signInLetter } from './letter.ts'
import { overallProgress } from './progress.ts'
import {
  clearTries,
  clientKey,
  isDesk,
  noteWrongTry,
  triesLocked,
} from '../auth/session.server.ts'
import {
  coupleSlugFromCookie,
  forgetCoupleSlug,
  intendedSlug,
  noteIntendedSlug,
  passcodeMatchesSlug,
  paymentsVerifiedSlug,
  rememberCoupleSlug,
  renewPaymentsVerified,
} from './session.server.ts'
import { requestPortalSignInByEmail } from './signin-request.server.ts'
import { lookupSongs, resolveSongLink } from './song-search.ts'

export const getPortal = createServerFn({ method: 'GET' }).handler(async () => {
  const slug = await coupleSlugFromCookie()
  if (!slug) return null
  // The plan, its share settings and the master song map are three
  // independent reads of the same slug; run them together instead of
  // one after the other.
  const [page, share, master] = await Promise.all([
    coupleBySlug(slug),
    readCoupleShare(slug),
    readPortalMaster(),
  ])
  if (!page) return null
  const today = torontoToday()
  const essentials = essentialsPlanApplies(
    page.planning,
    page.eventDate,
    page.bookedOn,
    today,
  )
  return {
    ...page,
    slug,
    today,
    essentials,
    locked: isPlanLockedAt(page.planning, page.eventDate, today) && !essentials,
    master,
    shareToken: share.token,
    shareOn: share.on,
    rsvpLine: await portalRsvpLine(page, today, slug),
  }
})

/**
 * The home screen's one-line RSVP status, in the final-weeks and
 * wedding-week phases only. The booking finds its RSVP wedding by
 * the explicit link when the wedding carries one (weddingForBooking:
 * bookingSlug first), else by the name-and-date match, and the line
 * is shaped
 * from the RSVP record's own counts. A couple with no RSVP site —
 * or a read that fails — simply gets no line; the home never
 * breaks over it.
 */
async function portalRsvpLine(
  page: NonNullable<Awaited<ReturnType<typeof coupleBySlug>>>,
  today: string,
  slug: string,
): Promise<PortalRsvpLine | null> {
  const phase = portalPhase(today, page.eventDate)
  if (phase !== 'final-weeks' && phase !== 'wedding-week') return null
  try {
    const wedding = weddingForBooking(
      {
        partnerOne: page.partnerOne,
        partnerTwo: page.partnerTwo,
        eventDate: page.eventDate,
        sample: page.sample,
        slug,
      },
      await listRsvps(),
    )
    return wedding ? rsvpLineFor(wedding, today) : null
  } catch {
    return null
  }
}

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
 * "Email me a sign-in link" from the gate's email form. The
 * decision — match, cap, issue — lives in the request core
 * (signin-request.server.ts); this handler only turns its answer
 * into a send and a reply. The reply is the same whether or not
 * the email matched, so nothing about a plan leaks; when it did
 * match, a one-time link goes to the booking email and nowhere
 * else. The send itself goes out AFTER the answer (afterResponse):
 * awaiting it here would make a matching request answer a full
 * mail round trip slower than a miss, and that timing difference
 * alone would leak that a plan exists.
 */
export const requestPortalSignInLink = createServerFn({ method: 'POST' })
  .validator((data: { email: string }) => ({
    email: typeof data.email === 'string' ? data.email.slice(0, 120) : '',
  }))
  .handler(async ({ data }) => {
    const request = await requestPortalSignInByEmail(data.email, clientKey())
    if (request.answer === 'invalid') {
      return { ok: false as const, error: 'Enter the email on your booking.' }
    }
    if (request.answer === 'issued') {
      const page = await coupleBySlug(request.slug)
      afterResponse(
        emailSignInLetter(
          request.email,
          signInLetter({
            url: publicUrl(`/portal/open/${request.token}`),
            partnerOne: page?.partnerOne ?? '',
            partnerTwo: page?.partnerTwo ?? '',
          }),
        ),
        'portal sign-in link email',
      )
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
    // The lockout check and the passcode lookup are both reads and
    // independent; run them together. The answers are still decided
    // in the same order as when they ran one after the other: a
    // locked-out browser hears about the lockout, and its try is not
    // counted, whether or not the passcode happened to be right.
    const [locked, slug] = await Promise.all([
      triesLocked('portal-passcode'),
      coupleByPasscode(data.passcode),
    ])
    if (locked) {
      return {
        ok: false as const,
        error: 'Too many tries. Wait 15 minutes and try again.',
      }
    }
    if (!slug) {
      await noteWrongTry('portal-passcode')
      return {
        ok: false as const,
        error: 'That passcode does not match a plan.',
      }
    }
    // Clearing the tries and sealing the session are independent;
    // run them together.
    await Promise.all([
      clearTries('portal-passcode'),
      rememberCoupleSlug(slug),
    ])
    return { ok: true as const }
  })

/**
 * The couple's B-Sides table-card picks (style, colourway, size),
 * saved from the portal print page. A preference, not plan data: it
 * rides its own columns on the booking, never the plan autosave.
 */
export const savePortalCardPicks = createServerFn({ method: 'POST' })
  .validator(
    (data: { style?: unknown; colourway?: unknown; size?: unknown }) => data,
  )
  .handler(async ({ data }) => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return {
        ok: false as const,
        auth: true as const,
        error: 'Open the link Piper sent you.',
      }
    try {
      const gallery = await saveBookingGalleryCardPicks(slug, data)
      return { ok: true as const, gallery }
    } catch (error) {
      return {
        ok: false as const,
        error: error instanceof Error ? error.message : 'That did not save.',
      }
    }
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

/**
 * The final-weeks handshake: "Looks right". Records the couple's
 * confirmation on the plan itself, through the store's CAS road —
 * the returned plan is the server's own reading, and the client
 * adopts it whole. Allowed on a locked plan: confirming the facts
 * changes none of them.
 *
 * The tap carries the facts the card was showing. If a fact moved
 * between the card opening and the tap, the store refuses and
 * records nothing; the answer then carries the stored plan, the
 * refreshed facts, and the booking as the server now reads it,
 * so the card re-renders as it now stands with a plain note and
 * the page's header line agrees with it — never a confirmation
 * of facts the couple did not see. A tap carrying no readable
 * fact set confirms the old way (the snapshot still lands, from
 * the server's own derivation).
 */
export const confirmPortalHandshake = createServerFn({ method: 'POST' })
  .validator((data: { facts?: unknown }) => data)
  .handler(async ({ data }) => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    try {
      const shown = handshakeFactsFromUnknown(data?.facts)
      const planning = await confirmCouplePlan(slug, shown ?? undefined)
      return { ok: true as const, planning }
    } catch (error) {
      if (error instanceof HandshakeFactsChangedError) {
        return {
          ok: false as const,
          factsChanged: true as const,
          planning: error.planning,
          facts: error.facts,
          // The booking as the server reads it now, so the page's
          // header line can re-read the same date and venue the
          // refreshed card shows — the page's loaded copy can lag
          // the Desk edit that moved the facts.
          booking: error.booking ?? null,
        }
      }
      const message =
        error instanceof Error ? error.message : 'Could not save.'
      return { ok: false as const, error: message }
    }
  })

/**
 * The handshake's other button: "Something's changed". Flags the
 * booking for Martin in the Desk — no form, no note required; the
 * couple fixes the plan itself (or, on a locked plan, Martin does
 * after they reach him).
 */
export const flagPortalHandshakeChange = createServerFn({
  method: 'POST',
}).handler(async () => {
  const slug = await coupleSlugFromCookie()
  if (!slug)
    return { ok: false as const, error: 'Open the link Piper sent you.' }
  try {
    const planning = await flagCouplePlanChange(slug)
    return { ok: true as const, planning }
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
    if (
      isPlanLockedAt(page.planning, page.eventDate, torontoToday()) &&
      !essentialsPlanApplies(
        page.planning,
        page.eventDate,
        page.bookedOn,
        torontoToday(),
      )
    ) {
      return { ok: false as const, error: 'This plan is finalized.' }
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
        updated: page.planning.planSentAt !== '',
      }),
    )
    if (!mailed.delivered) {
      return { ok: false as const, error: mailed.detail }
    }
    // Sending is a milestone, not a lock: the plan stays editable
    // until it finalizes on its finish-by date. The send does leave
    // one marker — planSentAt, stamped only now that the letter has
    // delivered, so the review page can stand in its sent state and
    // a later send reads as an update. A failed stamp must not
    // un-send a letter Martin already has: the answer carries the
    // plan as the server now reads it either way.
    try {
      await markCouplePlanSent(slug)
    } catch {
      // The letter delivered; the marker is bookkeeping.
    }
    const fresh = await coupleBySlug(slug)
    return { ok: true as const, planning: fresh ? fresh.planning : page.planning }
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
  .validator((data: { note: string }) => ({
    note: typeof data.note === 'string' ? data.note.slice(0, 2000) : '',
  }))
  .handler(async ({ data }) => {
    const slug = await coupleSlugFromCookie()
    if (!slug)
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    const page = await coupleBySlug(slug)
    if (!page) return { ok: false as const, error: 'That page was not found.' }
    const note = data.note.trim()
    if (!note)
      return {
        ok: false as const,
        error: 'Tell Piper what should change first.',
      }
    // Stored first (Pass 4): the request counts as submitted when
    // it lands on the booking, so the couple's confirmation keys
    // off this write. The owner email below is the alert beside
    // the record — best-effort, exactly the letter sent today —
    // and a mail outage can no longer lose the request.
    try {
      await addCoupleChangeRequest(slug, note)
    } catch {
      return {
        ok: false as const,
        error: 'That did not go through. Try again.',
      }
    }
    await emailOwner(
      changeLetter({
        partnerOne: page.partnerOne,
        partnerTwo: page.partnerTwo,
        eventDate: page.eventDate,
        slug,
        note,
      }),
    ).catch(() => null)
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

// --- Payments -----------------------------------------------------------------

/**
 * The Payments page's data — and ONLY the Payments page's. Money
 * renders nowhere else in the portal, and this handler is the one
 * door to it. The step-up comes first: a browser that holds the
 * plan session but not a live payments marker (see session.server)
 * gets back { verified: false } and not one money figure — plan
 * links get forwarded, and a plan left open on a family tablet
 * should not open the couple's money to whoever picks it up.
 *
 * Everything shown is read from the invoice itself: the lines are
 * the invoice page's own lines, the totals are the invoice's
 * stored totals, and the amount the card button pays is the card
 * quote worked out from the live invoice. This handler arranges;
 * it never calculates.
 */
export const getPortalPayments = createServerFn({ method: 'GET' }).handler(
  async () => {
    const slug = await coupleSlugFromCookie()
    if (!slug) return null
    if ((await paymentsVerifiedSlug()) !== slug) {
      return { verified: false as const }
    }
    const page = await coupleBySlug(slug)
    if (!page?.invoiceSlug) return { verified: true as const, view: null }
    const [invoice, context] = await Promise.all([
      invoiceBySlug(page.invoiceSlug),
      cardContextBySlug(page.invoiceSlug),
    ])
    if (!invoice || !context) return { verified: true as const, view: null }
    const [payments, flags, quote, open] = await Promise.all([
      paymentsForBooking(context.bookingId),
      invoiceMoneyFlags(context.bookingId),
      cardQuoteForInvoice(page.invoiceSlug),
      openCheckoutSession(context.bookingId),
    ])
    const processing =
      open !== null &&
      Number.isFinite(Date.parse(open.createdAt)) &&
      Date.now() - Date.parse(open.createdAt) < 15 * 60 * 1000
    const view = buildPaymentsView({
      invoice: {
        packageId: invoice.packageId,
        packageName: invoice.packageName,
        nonWedding: Boolean(invoice.nonWedding),
        eventType: invoice.eventType ?? '',
        lockedTotal: Boolean(invoice.lockedTotal),
        withStag: Boolean(invoice.withStag),
        totalCents: invoice.totalCents,
        discountCents: invoice.discountCents,
        uplights: invoice.uplights,
        venueTwoName: invoice.nonWedding ? '' : (invoice.venueTwoName ?? ''),
        travelFeeCents: invoice.travelFeeCents ?? 0,
        distanceFeeCents: invoice.distanceFeeCents ?? 0,
        lineItems: invoice.lineItems ?? [],
        status: invoice.status,
        depositCents: invoice.depositCents,
        receivedCents: invoice.receivedCents,
        balanceCents: invoice.balanceCents,
        balanceDueOn: context.balanceDueOn ?? '',
        eventDate: context.eventDate,
      },
      payments,
      flags: {
        payLock: flags.payLock,
        etransferPendingCents: flags.etransferPendingCents,
        processing,
        cardDueCents: quote?.baseCents ?? null,
        cardDueLabel: quote?.label ?? '',
        cardChargeCents: quote?.chargeCents ?? null,
        cardHstCents: quote?.hstCents ?? 0,
        cardFeeCents: quote?.feeCents ?? 0,
      },
    })
    return { verified: true as const, view }
  },
)

/**
 * The Payments step-up: the couple types the plan's passcode once
 * more, on this page only. Shares the gate's try limit, so the two
 * doors cannot be worked around each other.
 */
export const verifyPortalPaymentsPasscode = createServerFn({ method: 'POST' })
  .validator((data: { passcode: string }) => ({
    passcode: typeof data.passcode === 'string' ? data.passcode.slice(0, 80) : '',
  }))
  .handler(async ({ data }) => {
    const slug = await coupleSlugFromCookie()
    if (!slug) {
      return { ok: false as const, error: 'Open the link Piper sent you.' }
    }
    if (await triesLocked('portal-passcode')) {
      return {
        ok: false as const,
        error: 'Too many tries. Wait 15 minutes and try again.',
      }
    }
    if (!(await passcodeMatchesSlug(slug, data.passcode))) {
      await noteWrongTry('portal-passcode')
      return {
        ok: false as const,
        error: 'That passcode does not match this plan.',
      }
    }
    await clearTries('portal-passcode')
    await renewPaymentsVerified(slug)
    return { ok: true as const }
  })

/** Opens Stripe Checkout for what this couple's invoice is due now. */
export const startPortalCardPayment = createServerFn({
  method: 'POST',
}).handler(async () => {
  const slug = await coupleSlugFromCookie()
  if (!slug) {
    return { ok: false as const, error: 'Open the link Piper sent you.' }
  }
  if ((await paymentsVerifiedSlug()) !== slug) {
    return {
      ok: false as const,
      error: 'Payments asks for your passcode first.',
    }
  }
  try {
    return await startPortalCheckout(slug)
  } catch {
    return {
      ok: false as const,
      error:
        'Card payment could not start. Please try again, or pay by e-transfer.',
    }
  }
})

/**
 * "I've sent an e-transfer": the couple marks the whole remaining
 * balance as on its way. The card button hides until Martin records
 * the payment the usual way (which clears this) or clears it
 * himself in the Desk — so the other partner cannot pay the same
 * balance by card in the gap.
 */
export const claimPortalEtransfer = createServerFn({
  method: 'POST',
}).handler(async () => {
  const slug = await coupleSlugFromCookie()
  if (!slug) {
    return { ok: false as const, error: 'Open the link Piper sent you.' }
  }
  if ((await paymentsVerifiedSlug()) !== slug) {
    return {
      ok: false as const,
      error: 'Payments asks for your passcode first.',
    }
  }
  const page = await coupleBySlug(slug)
  if (!page?.invoiceSlug) {
    return { ok: false as const, error: 'That invoice was not found.' }
  }
  const context = await cardContextBySlug(page.invoiceSlug)
  if (!context) {
    return { ok: false as const, error: 'That invoice was not found.' }
  }
  const balance = Math.max(0, context.invoice.balanceCents)
  if (balance <= 0) {
    return { ok: false as const, error: 'Nothing is due right now.' }
  }
  const flags = await invoiceMoneyFlags(context.bookingId)
  if (flags.etransferPendingCents <= 0) {
    await setEtransferPending(context.bookingId, balance)
  }
  return { ok: true as const }
})
