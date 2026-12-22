import { createServerFn } from '@tanstack/react-start'
import { requireDesk } from '../auth/session.server.ts'
import { isReviewDisplay } from './google-reviews.ts'
import type { ReviewDisplay, ReviewPage } from './google-reviews.ts'
import {
  googleStatus,
  refreshGoogleReviews,
  searchGooglePlaces,
} from './google-reviews.server.ts'
import { forgetPublicSite } from './public-memory.ts'
import { parseGalleryQrUpload } from './gallery-qr.ts'
import { readFinancials } from '../fin/fin.server.ts'
import { mondayOf, shiftHours, weeklyHours } from '../fin/fin.ts'
import { gigDaySnapshot, readHubFeed } from '../hub-feed.server.ts'
import { todayInToronto } from './date-request.ts'
import { drivingKm, mapsConfigured } from './travel.server.ts'
import { travelFromKm } from './travel.ts'
import { listRsvpPurchases } from '../rsvp/purchase.server.ts'
import {
  cardQuoteForInvoice,
  cardStatus,
  setCardPayments,
  invoiceHstOn,
  setInvoiceHst,
  startCheckout,
} from './stripe.server.ts'
import { masterFromDrafts } from '../portal/master.ts'
import { rememberCoupleSlug } from '../portal/session.server.ts'
import { songInsights } from '../portal/song-insights.ts'
import type { ChoiceOption } from '../portal/questions.ts'
import { usesEdgeBook } from '../db.server.ts'
import {
  emailBooking,
  emailInvoice,
  listEmails,
  mailStatus,
} from './mail.server.ts'
import type { ReviewDraft } from './reviews.ts'
import {
  refreshTravel,
  setTravelManual,
  addMedia,
  addPayment,
  addQuestion,
  clearEtransferPending,
  clearCouplePlanChangeFlag,
  listBookingMoneyFlags,
  setInvoicePayLock,
  PlanConflictError,
  coupleBySlug,
  couplePortalForDesk,
  listCouplePortals,
  listPlanContacts,
  setCoupleEmail,
  saveCouplePasscode,
  saveBookingGalleryQr,
  clearBookingGalleryQr,
  saveBookingGalleryLink,
  saveCouplePlanning,
  saveDeskPlanning,
  savePortalDeskFields,
  savePortalMaster,
  bookExternalDate,
  createBooking,
  listExternalDates,
  listBlockedDates,
  blockDate,
  unblockDate,
  listVenues,
  releaseExternalDate,
  removeExternalDate,
  removeBooking,
  removeVenue,
  saveVenue,
  updateVenue,
  getTerms,
  inviteBot,
  invoiceBySlug,
  listBots,
  listBookings,
  listLeads,
  listMedia,
  listPayments,
  listQuestions,
  sendInvoice,
  setBookingStatus,
  updateBooking,
  kindWordsOn,
  setKindWords,
  addReview,
  listReviews,
  removeReview,
  setReviewShown,
  updateReview,
  updateTerms,
  voidBookingInvoice,
  listPackageOffers,
  updatePackageOffer,
  updateQuestion,
  removeQuestion,
  updateMedia,
  removeMedia,
  updateLead,
  removeLead,
  setLeadResponded,
  setLeadStage,
  setLeadFit,
  updatePayment,
  removePayment,
  deskProfile,
  saveDeskProfile,
  updateBot,
  removeBot,
  readReviewDisplay,
  setReviewDisplay,
  listPlanProgress,
  listSongPlans,
  setBookingNotes,
  setInvoiceNote,
} from './store.server.ts'
import { planNudgeOverview, setPlanReminders } from '../portal/nudges.server.ts'
import {
  balanceNudgeOverview,
  setBalanceReminders,
} from './balance-nudges.server.ts'
import type { BalanceRow } from './balance-nudges.ts'
import type { BookingPatch } from './store.server.ts'

function fail(error: unknown) {
  return {
    ok: false as const,
    error: error instanceof Error ? error.message : 'That did not save.',
  }
}

function overviewFrom(
  bookings: Awaited<ReturnType<typeof listBookings>>,
  leads: Awaited<ReturnType<typeof listLeads>>,
  externalDates: Awaited<ReturnType<typeof listExternalDates>>,
) {
  return {
    bookings: bookings.length,
    leads: leads.length,
    totalCents: countedTotalFrom(bookings),
    upcoming: bookings.filter(
      (booking) =>
        !booking.sample &&
        (booking.status === 'hold' || booking.status === 'booked'),
    ),
    external: externalDates.filter((row) => !row.released),
  }
}

function countedTotalFrom(
  bookings: Awaited<ReturnType<typeof listBookings>>,
): number {
  return bookings.reduce((sum, booking) => {
    if (
      booking.sample ||
      booking.status === 'cancelled' ||
      booking.status === 'released'
    ) {
      return sum
    }
    return sum + booking.totalCents
  }, 0)
}

export const getOverview = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    const [bookings, leads, externalDates] = await Promise.all([
      listBookings(),
      listLeads(),
      listExternalDates(),
    ])
    return overviewFrom(bookings, leads, externalDates)
  },
)

/** One read for the desk frame, so opening it is a single request. */
export const getDesk = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDesk()
  const [
    bookings,
    payments,
    leads,
    externalDates,
    questions,
    media,
    reviews,
    bots,
    packages,
    venues,
    blockedDates,
  ] = await Promise.all([
    listBookings(),
    listPayments(),
    listLeads(),
    listExternalDates(),
    listQuestions(),
    listMedia(),
    listReviews(),
    listBots(),
    listPackageOffers(),
    listVenues(),
    listBlockedDates().catch(() => []),
  ])
  const plans = await listPlanProgress().catch(() => [])
  const moneyFlags = await listBookingMoneyFlags().catch(() => [])
  // The hub's two mirror tiles: this week's Pynx hours from Financials,
  // and the latest Gig Day snapshot Vows pushed into the hub feed.
  const today = todayInToronto()
  const fin = await readFinancials().catch(() => null)
  const week = fin
    ? weeklyHours(fin.shifts).find((row) => row.monday === mondayOf(today))
    : undefined
  const pynxWeek = {
    total: week?.total ?? 0,
    gigs: week?.gigs ?? 0,
    today: fin
      ? fin.shifts
          .filter((shift) => shift.date === today && shift.kind === 'hourly')
          .map((shift) => ({
            start: shift.start,
            end: shift.end,
            hours: shiftHours(shift),
          }))
      : [],
  }
  const gigFeed = await readHubFeed('gigday').catch(() => null)
  return {
    overview: overviewFrom(bookings, leads, externalDates),
    plans,
    moneyFlags,
    pynxWeek,
    gigDay: gigFeed ? gigDaySnapshot(gigFeed.value) : null,
    bookings,
    payments,
    leads,
    externalDates,
    questions,
    media,
    reviews,
    bots,
    packages,
    venues,
    blockedDates,
  }
})

export const getExternalDates = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return listExternalDates()
  },
)

export const addExternalDate = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      eventDate: string
      kind: string
      company: string
      label: string
      partnerOne: string
      partnerTwo: string
      venueName: string
      venueStreet: string
      venueTwoName: string
      venueTwoStreet: string
      notes: string
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, external: await bookExternalDate(data) }
    } catch (error) {
      return fail(error)
    }
  })

export const saveBlockedDate = createServerFn({ method: 'POST' })
  .validator((data: { date: string; note?: string; unblock?: boolean }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      const dates = data.unblock
        ? await unblockDate(String(data.date ?? ''))
        : await blockDate(String(data.date ?? ''), String(data.note ?? ''))
      return { ok: true as const, dates }
    } catch (error) {
      return fail(error)
    }
  })

export const releaseExternal = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        external: await releaseExternalDate(data.id),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteExternal = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeExternalDate(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteBooking = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeBooking(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const getVenues = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDesk()
  return listVenues()
})

export const addVenue = createServerFn({ method: 'POST' })
  .validator((data: { name: string; street: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        venue: await saveVenue(data.name, data.street),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const editVenue = createServerFn({ method: 'POST' })
  .validator((data: { id: number; name: string; street: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        venue: await updateVenue(data.id, data.name, data.street),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteVenue = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeVenue(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const getBookings = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return listBookings()
  },
)

export const saveNotes = createServerFn({ method: 'POST' })
  .validator((data: { id: number; notes: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await setBookingNotes(data.id, String(data.notes ?? ''))
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const saveInvoiceNote = createServerFn({ method: 'POST' })
  .validator((data: { id: number; note: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await setInvoiceNote(data.id, String(data.note ?? ''))
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const getInvoices = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return listBookings()
  },
)

export const getPayments = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    const [bookings, payments, rsvp] = await Promise.all([
      listBookings(),
      listPayments(),
      listRsvpPurchases().catch(() => []),
    ])
    const reminders = await balanceNudgeOverview(bookings).catch(() => ({
      on: true,
      rows: [] as BalanceRow[],
    }))
    return { bookings, payments, rsvp, reminders }
  },
)

export const getLeads = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDesk()
  return listLeads()
})

export const getPackages = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return listPackageOffers()
  },
)

export const savePackage = createServerFn({ method: 'POST' })
  .validator(
    (data: { id: string; name: string; detail: string; cents: number }) => data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, package: await updatePackageOffer(data) }
    } catch (error) {
      return fail(error)
    }
  })

export const getTermsPage = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return { body: await getTerms() }
  },
)

export const getQuestions = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return listQuestions()
  },
)

export const getMedia = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDesk()
  return listMedia()
})

export const getBots = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDesk()
  return listBots()
})

export const getReviews = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return listReviews()
  },
)

export const getSettings = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    const mail = mailStatus()
    return {
      ...(await deskProfile()),
      localBook: !process.env.DATABASE_URL && !usesEdgeBook(),
      mailReady: mail.ready,
      mailFrom: mail.from,
      kindWords: await kindWordsOn(),
      emails: await listEmails(),
      card: await cardStatus().catch(() => ({
        configured: false,
        enabled: false,
        live: false,
      })),
      invoiceHst: await invoiceHstOn(),
    }
  },
)

export const saveSettings = createServerFn({ method: 'POST' })
  .validator(
    (data: { email: string; homeBase: string; dunsNumber?: string }) => data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, ...(await saveDeskProfile(data)) }
    } catch (error) {
      return fail(error)
    }
  })

export const saveKindWords = createServerFn({ method: 'POST' })
  .validator((data: { on: boolean }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, on: await setKindWords(data.on) }
    } catch (error) {
      return fail(error)
    }
  })

export const saveReview = createServerFn({ method: 'POST' })
  .validator((data: ReviewDraft) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, review: await addReview(data) }
    } catch (error) {
      return fail(error)
    }
  })

export const editReview = createServerFn({ method: 'POST' })
  .validator((data: { id: number } & ReviewDraft) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      const { id, ...draft } = data
      return { ok: true as const, review: await updateReview(id, draft) }
    } catch (error) {
      return fail(error)
    }
  })

export const showReview = createServerFn({ method: 'POST' })
  .validator((data: { id: number; show: boolean }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        review: await setReviewShown(data.id, data.show),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteReview = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeReview(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const getCouple = createServerFn({ method: 'POST' })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    return coupleBySlug(data.slug)
  })

export const savePortalDesk = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      slug: string
      unlock: boolean
      finalize?: boolean
      reopen?: boolean
      closeChangeRequestAt?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        planning: await savePortalDeskFields(data.slug, data),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const saveCouplePlanningForm = createServerFn({ method: 'POST' })
  .validator((data: { slug: string; planning: unknown }) => data)
  .handler(async ({ data }) => {
    try {
      return {
        ok: true as const,
        planning: await saveCouplePlanning(data.slug, data.planning),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const getInvoicePage = createServerFn({ method: 'POST' })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    const invoice = await invoiceBySlug(data.slug)
    if (!invoice) return invoice
    // Null hides "Pay by card": Stripe off, not set up, or nothing due.
    return { ...invoice, card: await cardQuoteForInvoice(data.slug) }
  })

/** Public: opens Stripe Checkout for what this invoice owes right now. */
export const startCardPayment = createServerFn({ method: 'POST' })
  .validator((data: { slug?: unknown; amountCents?: unknown }) => ({
    slug: typeof data.slug === 'string' ? data.slug.trim().slice(0, 120) : '',
    amountCents:
      typeof data.amountCents === 'number' ? data.amountCents : undefined,
  }))
  .handler(async ({ data }) => {
    if (!data.slug)
      return { ok: false as const, error: 'That invoice was not found.' }
    try {
      return await startCheckout(data.slug, data.amountCents)
    } catch {
      return {
        ok: false as const,
        error:
          'Card payment could not start. Please try again, or pay by e-transfer.',
      }
    }
  })

export const saveCardPayments = createServerFn({ method: 'POST' })
  .validator((data: { on?: unknown }) => ({ on: data.on === true }))
  .handler(async ({ data }) => {
    await requireDesk()
    const status = await cardStatus()
    if (data.on && !status.configured) {
      return {
        ok: false as const,
        error:
          'Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Cloudflare first.',
      }
    }
    return { ok: true as const, card: await setCardPayments(data.on) }
  })

export const saveInvoiceHst = createServerFn({ method: 'POST' })
  .validator((data: { on?: unknown }) => ({ on: data.on === true }))
  .handler(async ({ data }) => {
    await requireDesk()
    return { ok: true as const, on: await setInvoiceHst(data.on) }
  })

export const saveBooking = createServerFn({ method: 'POST' })
  .validator((data: BookingPatch) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, booking: await updateBooking(data) }
    } catch (error) {
      return fail(error)
    }
  })

export const addBooking = createServerFn({ method: 'POST' })
  .validator((data: Omit<BookingPatch, 'id'>) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, booking: await createBooking(data) }
    } catch (error) {
      return fail(error)
    }
  })

export const changeStatus = createServerFn({ method: 'POST' })
  .validator(
    (data: { id: number; action: 'release' | 'cancel' | 'release-stag' }) =>
      data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        booking: await setBookingStatus(data.id, data.action),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const markSent = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      const result = await sendInvoice(data.id)
      return { ok: true as const, newlyBooked: result.newlyBooked }
    } catch (error) {
      return fail(error)
    }
  })

export const markVoid = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await voidBookingInvoice(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const recordPayment = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      id: number
      cents: number
      note: string
      paidOn?: string
      method?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      const result = await addPayment(
        data.id,
        data.cents,
        data.note,
        data.paidOn,
        data.method,
      )
      return { ok: true as const, newlyBooked: result.newlyBooked }
    } catch (error) {
      return fail(error)
    }
  })

/** Clears a couple's "e-transfer sent" claim without recording a payment. */
export const clearEtransferClaim = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await clearEtransferPending(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

/** The "invoice being updated" switch: pauses portal card payments. */
export const saveInvoicePayLock = createServerFn({ method: 'POST' })
  .validator((data: { id: number; on?: unknown }) => ({
    id: data.id,
    on: data.on === true,
  }))
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await setInvoicePayLock(data.id, data.on)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const saveTerms = createServerFn({ method: 'POST' })
  .validator((data: { body: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, body: await updateTerms(data.body) }
    } catch (error) {
      return fail(error)
    }
  })

export const saveQuestion = createServerFn({ method: 'POST' })
  .validator((data: { prompt: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await addQuestion(data.prompt)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const editQuestion = createServerFn({ method: 'POST' })
  .validator((data: { id: number; prompt: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        question: await updateQuestion(data.id, data.prompt),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteQuestion = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeQuestion(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const saveMedia = createServerFn({ method: 'POST' })
  .validator((data: { title: string; url: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await addMedia(data.title, data.url)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const editMedia = createServerFn({ method: 'POST' })
  .validator((data: { id: number; title: string; url: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        media: await updateMedia(data.id, data.title, data.url),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteMedia = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeMedia(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const saveLead = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      id: number
      partnerOne: string
      partnerTwo: string
      email: string
      phone: string
      eventDate: string
      packageId: string
      withStag: boolean
      stagDate: string
      message: string
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        lead: await updateLead({
          ...data,
          stagDate: data.stagDate || null,
        }),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteLead = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeLead(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const markLeadResponded = createServerFn({ method: 'POST' })
  .validator((data: { id: number; responded: boolean }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await setLeadResponded(data.id, data.responded)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const moveLeadStage = createServerFn({ method: 'POST' })
  .validator((data: { id: number; stage: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await setLeadStage(data.id, data.stage)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const setLeadFitTag = createServerFn({ method: 'POST' })
  .validator((data: { id: number; fit: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await setLeadFit(data.id, data.fit)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const editPayment = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      id: number
      cents: number
      note: string
      paidOn?: string
      method?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        payment: await updatePayment(
          data.id,
          data.cents,
          data.note,
          data.paidOn,
          data.method,
        ),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deletePayment = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removePayment(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const editBot = createServerFn({ method: 'POST' })
  .validator((data: { id: number; name: string; role: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        bot: await updateBot(data.id, data.name, data.role),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const deleteBot = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await removeBot(data.id)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const sendBookingMail = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, ...(await emailBooking(data.id)) }
    } catch (error) {
      return fail(error)
    }
  })

export const sendInvoiceMail = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      const before = await invoiceState(data.id)
      if (before === 'void') {
        throw new Error('A void invoice is not emailed.')
      }
      const mail = await emailInvoice(data.id)
      if (!mail.delivered || before !== 'draft') {
        return { ok: true as const, ...mail, markedSent: false }
      }
      // A sent email is a sent invoice: mark it, so the Needs you reminder clears.
      try {
        await sendInvoice(data.id)
        return { ok: true as const, ...mail, markedSent: true }
      } catch (error) {
        const reason =
          error instanceof Error
            ? error.message
            : 'It could not be marked sent.'
        return {
          ok: true as const,
          delivered: true,
          detail: `The invoice email went out, but it is not marked sent: ${reason}`,
          markedSent: false,
        }
      }
    } catch (error) {
      return fail(error)
    }
  })

async function invoiceState(id: number): Promise<string | null> {
  const booking = (await listBookings()).find((item) => item.id === id)
  if (!booking) throw new Error('That booking is not on the book.')
  return booking.invoice?.status ?? null
}

type MasterDraftInput = {
  id: string
  label: string
  helper: string
  rail: string
  djNote: string
  hidden: boolean
  chips: string
  options: ChoiceOption[]
  replies: { value: string; text: string }[]
}

export const getPortalDesk = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    const [portals, nudges, contacts] = await Promise.all([
      listCouplePortals(),
      planNudgeOverview().catch(() => ({ on: true, lastRun: null, rows: [] })),
      listPlanContacts(),
    ])
    const emails = Object.fromEntries(
      contacts.map((item) => [item.slug, item.email]),
    )
    return { ...portals, nudges, emails }
  },
)

export const saveBalanceRemindersDesk = createServerFn({ method: 'POST' })
  .validator((data: { on?: unknown }) => ({ on: data.on === true }))
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, on: await setBalanceReminders(data.on) }
    } catch (error) {
      return fail(error)
    }
  })

export const savePlanRemindersDesk = createServerFn({ method: 'POST' })
  .validator((data: { on?: unknown }) => ({ on: data.on === true }))
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, on: await setPlanReminders(data.on) }
    } catch (error) {
      return fail(error)
    }
  })

export const saveCoupleEmailDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug?: unknown; email?: unknown }) => ({
    slug: typeof data.slug === 'string' ? data.slug : '',
    email: typeof data.email === 'string' ? data.email : '',
  }))
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        email: await setCoupleEmail(data.slug, data.email),
      }
    } catch (error) {
      return fail(error)
    }
  })

export const savePortalMasterDesk = createServerFn({ method: 'POST' })
  .validator((data: { drafts: MasterDraftInput[] }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      const master = await savePortalMaster(masterFromDrafts(data.drafts))
      return { ok: true as const, master }
    } catch (error) {
      return fail(error)
    }
  })

/**
 * The couple tapped "Something's changed" on the final-weeks
 * handshake; Martin clears the flag here once he has handled it.
 * (A later "Looks right" from the couple clears it too.)
 */
export const clearPlanChangeFlagDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await clearCouplePlanChangeFlag(data.slug)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const saveCouplePasscodeDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug: string; passcode: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        passcode: await saveCouplePasscode(data.slug, data.passcode),
      }
    } catch (error) {
      return fail(error)
    }
  })

/**
 * The booking's HitchPics gallery QR, set from the Desk: Martin
 * uploads the QR image he downloaded from HitchPics, and it is stored
 * on the booking for the portal to serve. Setting one clears the
 * couple's "Gallery: not set up" flag.
 */
export const saveGalleryQrDesk = createServerFn({ method: 'POST' })
  .validator(
    (data: { slug?: unknown; dataUrl?: unknown }) => ({
      slug: typeof data.slug === 'string' ? data.slug : '',
      dataUrl: typeof data.dataUrl === 'string' ? data.dataUrl : '',
    }),
  )
  .handler(async ({ data }) => {
    await requireDesk()
    const parsed = parseGalleryQrUpload(data.dataUrl)
    if (!parsed.ok) return { ok: false as const, error: parsed.error }
    try {
      const galleryQr = await saveBookingGalleryQr(data.slug, {
        mime: parsed.mime,
        bytes: parsed.bytes,
      })
      return { ok: true as const, galleryQr }
    } catch (error) {
      return fail(error)
    }
  })

/**
 * The booking's gallery short link, set from the Desk: the typed
 * fallback printed under the QR on the couple's table cards.
 */
export const setGalleryLinkDesk = createServerFn({ method: 'POST' })
  .validator(
    (data: { slug?: unknown; link?: unknown }) => ({
      slug: typeof data.slug === 'string' ? data.slug : '',
      link: typeof data.link === 'string' ? data.link : '',
    }),
  )
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      const galleryLink = await saveBookingGalleryLink(data.slug, data.link)
      return { ok: true as const, galleryLink }
    } catch (error) {
      return fail(error)
    }
  })

/** Clears a booking's stored gallery QR from the Desk. */
export const clearGalleryQrDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug?: unknown }) => ({
    slug: typeof data.slug === 'string' ? data.slug : '',
  }))
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await clearBookingGalleryQr(data.slug)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const getCouplePortalDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    return couplePortalForDesk(data.slug)
  })

/**
 * Open one couple's portal from the Desk. The couple portal holds a single
 * couple per browser, so this points that browser at the chosen couple —
 * switching couples in the Desk always lands on the right plan.
 */
export const openCouplePortalDesk = createServerFn({ method: 'POST' })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      await rememberCoupleSlug(data.slug)
      return { ok: true as const }
    } catch (error) {
      return fail(error)
    }
  })

export const saveDeskPlan = createServerFn({ method: 'POST' })
  .validator((data: { slug: string; planning: unknown }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      // The editor's snapshot carries the plan version it was loaded
      // from; that is the base the overwrite guard checks against,
      // exactly as on the couple's own save.
      const raw =
        data.planning && typeof data.planning === 'object'
          ? (data.planning as { planVersion?: unknown })
          : {}
      const baseVersion =
        typeof raw.planVersion === 'number' ? raw.planVersion : undefined
      return {
        ok: true as const,
        planning: await saveDeskPlanning(data.slug, data.planning, {
          baseVersion,
        }),
      }
    } catch (error) {
      if (error instanceof PlanConflictError) {
        return {
          ok: false as const,
          conflict: true as const,
          error: 'This plan changed since you opened it.',
        }
      }
      return fail(error)
    }
  })

export const saveBot = createServerFn({ method: 'POST' })
  .validator((data: { name: string; role: string }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return { ok: true as const, ...(await inviteBot(data.name, data.role)) }
    } catch (error) {
      return fail(error)
    }
  })

// --- Google reviews --------------------------------------------------------

/** The desk's Google reviews panel: what the site shows, and where. */
export const getGoogleReviewSettings = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireDesk()
  const [status, display] = await Promise.all([
    googleStatus().catch((error: unknown) => ({
      configured: false,
      ok: false,
      error:
        error instanceof Error ? error.message : 'Google could not be checked.',
      rating: 0,
      count: 0,
      shown: 0,
      fetchedAt: '',
      mapsUri: '',
    })),
    readReviewDisplay(),
  ])
  return { status, display }
})

export const saveReviewDisplay = createServerFn({ method: 'POST' })
  .validator((data: { page?: string; mode?: string }) => ({
    page: (data.page === 'weddings' ? 'weddings' : 'home') as ReviewPage,
    mode: isReviewDisplay(data.mode) ? data.mode : ('both' as ReviewDisplay),
  }))
  .handler(async ({ data }) => {
    await requireDesk()
    const display = await setReviewDisplay(data.page, data.mode)
    await forgetPublicSite()
    return { ok: true as const, display }
  })

export const refreshGoogle = createServerFn({ method: 'POST' }).handler(
  async () => {
    await requireDesk()
    return refreshGoogleReviews()
  },
)

export const findGooglePlace = createServerFn({ method: 'POST' })
  .validator((data: { query?: string }) => ({
    query:
      typeof data.query === 'string' ? data.query.trim().slice(0, 200) : '',
  }))
  .handler(async ({ data }) => {
    await requireDesk()
    if (!data.query)
      return { ok: false as const, error: 'Type the business name and town.' }
    return searchGooglePlaces(data.query)
  })

// --- travel ----------------------------------------------------------------

/** Recalculate: ask Google again for the driving distance, even if paid. */
export const recalcTravel = createServerFn({ method: 'POST' })
  .validator((data: { id?: unknown }) => ({ id: Number(data.id) }))
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        booking: await refreshTravel(data.id, { force: true }),
      }
    } catch (error) {
      return fail(error)
    }
  })

/** The owner's own distance and/or fee; both blank goes back to automatic. */
export const saveTravel = createServerFn({ method: 'POST' })
  .validator((data: { id?: unknown; km?: unknown; fee?: unknown }) => {
    const number = (value: unknown) => {
      if (value === null || value === undefined) return null
      const text = String(value).replace(/[$,\s]/g, '')
      if (text === '') return null
      const parsed = Number(text)
      return Number.isFinite(parsed) ? parsed : Number.NaN
    }
    const fee = number(data.fee)
    return {
      id: Number(data.id),
      km: number(data.km),
      feeCents:
        fee == null
          ? null
          : Number.isNaN(fee)
            ? Number.NaN
            : Math.round(fee * 100),
    }
  })
  .handler(async ({ data }) => {
    await requireDesk()
    try {
      return {
        ok: true as const,
        booking: await setTravelManual(data.id, {
          km: data.km,
          feeCents: data.feeCents,
        }),
      }
    } catch (error) {
      return fail(error)
    }
  })

/** Desk: the driving distance and fee for any address. Changes nothing. */
export const checkDistance = createServerFn({ method: 'POST' })
  .validator((data: { address?: unknown; packageId?: unknown }) => ({
    address:
      typeof data.address === 'string' ? data.address.trim().slice(0, 200) : '',
    packageId: typeof data.packageId === 'string' ? data.packageId : 'full',
  }))
  .handler(async ({ data }) => {
    await requireDesk()
    if (!mapsConfigured()) {
      return {
        ok: false as const,
        error: 'ORS_API_KEY is not set in Cloudflare.',
      }
    }
    const found = await drivingKm(data.address)
    if (!found.ok)
      return { ok: false as const, error: `${found.reason}: ${found.detail}` }
    const figure = travelFromKm(found.km, data.packageId)
    return {
      ok: true as const,
      km: found.km,
      cached: found.cached,
      provider: found.provider,
      feeCents: figure.feeCents ?? 0,
      tier: figure.tier,
      hotel: figure.hotel,
    }
  })

/** The desk Songs page: every song and music choice couples made in their portals. */
export const getSongInsights = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireDesk()
    return songInsights(await listSongPlans())
  },
)
