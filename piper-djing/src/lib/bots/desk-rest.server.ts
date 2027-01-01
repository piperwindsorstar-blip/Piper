import { invoiceShownStatus } from '../crm/booking-rules.ts'
import { createHash } from 'node:crypto'
import { query } from '../db.server.ts'
import { listEmails } from '../crm/mail.server.ts'
import { readFinancials } from '../fin/fin.server.ts'
import {
  addMedia,
  bookExternalDate,
  addPayment,
  addQuestion,
  addReviewOnce,
  botFromToken,
  createBooking,
  createInquiry,
  deskProfile,
  getTerms,
  inviteBot,
  listBots,
  listBookingGalleryQrs,
  listBookingPlanning,
  listBookings,
  listCouplePortals,
  listSongPlans,
  listExternalDates,
  listVenues,
  listLeads,
  listMedia,
  listPackageOffers,
  packagesForToken,
  listPayments,
  listQuestions,
  listReviews,
  releaseExternalDate,
  removeExternalDate,
  removeBooking,
  removeVenue,
  removeBot,
  removeLead,
  removeMedia,
  removePayment,
  removeQuestion,
  removeReview,
  saveDeskProfile,
  saveVenue,
  updateVenue,
  sendInvoice,
  setBookedOn,
  setReviewShown,
  updateBooking,
  updateBot,
  updateLead,
  updateMedia,
  updatePackageOffer,
  updatePayment,
  updateQuestion,
  updateReview,
  updateTerms,
  voidBookingInvoice,
} from '../crm/store.server.ts'
import type { BookingView, BotRole, LeadView } from '../crm/store.server.ts'
import type { ReviewDraft } from '../crm/reviews.ts'
import { botSettings } from './settings.server.ts'
import { travelFields } from './travel-fields.ts'
import { isPackageId } from '../crm/defaults.ts'
import { dollarsToCents, optionalDiscount } from '../crm/money.ts'
import {
  addGuestNames,
  moveGuest,
  removeGuest,
  rsvpTotals,
  splitGuestPaste,
  toBotGuests,
} from '../rsvp/guest-list.ts'
import {
  countedParties,
  dietaryLine,
  overviewStats,
  songRows,
} from '../rsvp/model.ts'
import type { RsvpWedding } from '../rsvp/model.ts'
import {
  listCoupleQuestions,
  listRsvps,
  newToken,
  readRsvp,
  replyCoupleQuestion,
  rsvpFooterClicks,
  updateRsvpWedding,
} from '../rsvp/store.server.ts'
import { listRsvpEmails } from '../rsvp/mailer.server.ts'
import {
  latestDeletionReport,
  listGuestListTotals,
} from '../rsvp/deletion.server.ts'
import { listRsvpPurchases } from '../rsvp/purchase.server.ts'
import { notifyCouplePaid } from '../rsvp/notify.server.ts'
import { legacyRole } from './desk-leads.server.ts'
import { selectLeads, toBotLead } from './desk-leads.ts'
import {
  deskBotTarget,
  hubFeedKey,
  isGalleryQrExportPath,
  isGuestListTotalsPath,
  isImportedPlansPath,
  isPlanningExportPath,
  rsvpBotTarget,
} from './desk-rest.ts'
import { readHubFeed, writeHubFeed } from '../hub-feed.server.ts'
import {
  importedPlanCounts,
  readImportedPlans,
  replaceImportedPlans,
} from '../imported-plans.server.ts'
import { songInsights } from '../portal/song-insights.ts'
import { loadMoneySummary } from '../crm/money-summary.server.ts'
import { torontoToday } from '../piper/rules.ts'
import type { DeskBotTarget, RsvpBotAction } from './desk-rest.ts'
import { pairNames } from '../crm/names.ts'
import {
  addNote,
  getNote,
  listNotes,
  removeNote,
  updateNote,
} from '../notes/notes.server.ts'

const DENIED =
  'Send Authorization: Bearer and the token from the desk Bots page.'

type Verdict = 'yes' | 'no' | 'unknown' | BotRole

const HEADERS = {
  'cache-control': 'no-store',
  'x-piper-book': 'desk',
  'access-control-allow-origin': '*',
  'access-control-allow-headers':
    'authorization, content-type, idempotency-key',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
}

export async function deskBotResponse(
  request: Request,
  checkLegacy: (token: string) => Promise<Verdict> = legacyRole,
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: HEADERS })
  }
  const pathname = new URL(request.url).pathname
  const nested = rsvpBotTarget(pathname)
  const target = deskBotTarget(pathname)
  const hubKey = hubFeedKey(pathname)
  const importedPlans = isImportedPlansPath(pathname)
  const planningExport = isPlanningExportPath(pathname)
  const galleryQrExport = isGalleryQrExportPath(pathname)
  const guestListTotals = isGuestListTotalsPath(pathname)
  if (
    !target &&
    !nested &&
    !hubKey &&
    !importedPlans &&
    !planningExport &&
    !galleryQrExport &&
    !guestListTotals
  ) {
    return botJson({ error: 'That resource is not on the desk.' }, 404)
  }
  const token = bearer(request)
  if (!token) return botJson({ error: DENIED }, 401)
  if (
    target &&
    !nested &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    target.resource === 'packages'
  ) {
    const offers = await packagesForToken(token)
    if (!offers) return botJson({ error: DENIED }, 401)
    if (!target.id) return botJson({ packages: offers })
    const item = offers.find((offer) => offer.id === target.id)
    if (!item) return botJson({ error: 'Choose a package.' }, 404)
    return botJson({ package: item })
  }
  const role = await actorRole(token, checkLegacy)
  if (role instanceof Response) return role
  const key = request.headers.get('idempotency-key')?.trim() ?? ''
  const writing = request.method !== 'GET' && request.method !== 'HEAD'
  if (writing && key) {
    const saved = await remembered(token, key)
    if (saved) return saved
  }
  const response = await dispatch(
    request,
    target,
    nested,
    role,
    hubKey,
    importedPlans,
    planningExport,
    galleryQrExport,
    guestListTotals,
  )
  if (writing && key && response.status < 500) {
    await remember(token, key, response)
  }
  return response
}

/** GET /api/bots/v1/glance — a JSON date summary, never the website. */
export async function deskGlanceResponse(
  request: Request,
  checkLegacy: (token: string) => Promise<Verdict> = legacyRole,
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: HEADERS })
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return botJson({ error: 'Use GET.' }, 405)
  }
  const token = bearer(request)
  if (!token) return botJson({ error: DENIED }, 401)
  const role = await actorRole(token, checkLegacy)
  if (role instanceof Response) return role
  const bookings = await listBookings()
  const externalRows = await listExternalDates()
  const taken = bookings
    .filter(
      (booking) =>
        !booking.sample &&
        (booking.status === 'hold' || booking.status === 'booked'),
    )
    .map((booking) => ({
      date: booking.eventDate,
      status: booking.status,
      kind: 'wedding',
      couple: `${pairNames(booking.partnerOne, booking.partnerTwo)}`,
      venue: booking.venueName,
      packageId: booking.packageId,
    }))
  const stag = bookings
    .filter(
      (booking) =>
        booking.withStag &&
        booking.stagDate &&
        !booking.stagReleased &&
        booking.status !== 'cancelled' &&
        booking.status !== 'released',
    )
    .map((booking) => ({
      date: booking.stagDate as string,
      status: booking.status,
      kind: 'stag',
      couple: `${pairNames(booking.partnerOne, booking.partnerTwo)}`,
      venue: booking.venueName,
      packageId: booking.packageId,
    }))
  const external = externalRows
    .filter((row) => !row.released)
    .map((row) => ({
      date: row.eventDate,
      status: 'booked',
      kind: row.kind,
      couple: [row.partnerOne, row.partnerTwo].filter(Boolean).join(' and '),
      venue: row.venueName,
      company: row.company,
    }))
  const dates = [...taken, ...stag, ...external].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  )
  // Couples who tapped "something's changed" on their plan and have
  // not been cleared yet — the same handshake state the Desk Couples
  // panel reads (listCouplePortals / handshakeStateOf), carried here
  // so the morning brief can surface a flag the day it is set instead
  // of waiting for the panel to be opened. A failed read leaves the
  // list empty rather than breaking the glance.
  const portalState = await listCouplePortals().catch(() => null)
  const changeFlags = (portalState?.portals ?? []).flatMap((portal) =>
    portal.handshake.kind === 'flagged'
      ? [
          {
            couple: pairNames(portal.partnerOne, portal.partnerTwo),
            date: portal.eventDate,
            flaggedAt: portal.handshake.at,
          },
        ]
      : [],
  )
  // Open change requests from the finalized window (Pass 4), in the
  // same glance style: who, when their wedding is, how many are
  // waiting, and when the newest landed. The notes themselves stay
  // on the plan in the Desk panel.
  const changeRequests = (portalState?.portals ?? []).flatMap((portal) =>
    portal.openChangeRequests > 0
      ? [
          {
            couple: pairNames(portal.partnerOne, portal.partnerTwo),
            date: portal.eventDate,
            open: portal.openChangeRequests,
            latestAt: portal.changeRequestLatestAt,
          },
        ]
      : [],
  )
  // The guest-page footer credit ("RSVP by DJ Piper P") counts its taps
  // per wedding; the glance carries the tally so it can be read here and
  // in every Desk backup without opening the site.
  const creditRows = await rsvpFooterClicks()
  // The guest-list deletion job's latest report (90-day rule), so the
  // morning brief can name what a dry run would delete, what the
  // activity guard held back, and what a live run deleted. A failed
  // read leaves it null rather than breaking the glance.
  const deletion = await latestDeletionReport().catch(() => null)
  return botJson({
    book: 'piperpweddingdj.services',
    asOf: torontoToday(),
    changeFlags,
    changeRequests,
    guestListDeletion: deletion
      ? {
          mode: deletion.mode,
          runAt: deletion.runAt,
          wouldDelete: deletion.wouldDelete,
          deleted: deletion.deleted,
          guarded: deletion.guarded,
          noClock: deletion.noClock,
        }
      : null,
    counts: {
      taken: taken.length,
      stag: stag.length,
      external: external.length,
    },
    dates,
    rsvpCredit: {
      total: creditRows.reduce((sum, row) => sum + row.clicks, 0),
      byWedding: creditRows.map((row) => ({
        slug: row.slug,
        clicks: row.clicks,
        lastAt: row.lastAt,
      })),
    },
  })
}

async function actorRole(
  token: string,
  checkLegacy: (token: string) => Promise<Verdict>,
): Promise<BotRole | Response> {
  const local = await botFromToken(token)
  if (local) return local.role
  const verdict = await checkLegacy(token)
  if (verdict === 'no') return botJson({ error: DENIED }, 401)
  if (verdict === 'unknown') {
    return botJson({ error: 'The bot could not be checked.' }, 503)
  }
  if (verdict === 'yes') return 'writer'
  return verdict
}

function canWrite(role: BotRole): boolean {
  return role === 'writer' || role === 'ceo'
}

function canManage(role: BotRole): boolean {
  return role === 'ceo'
}

async function dispatch(
  request: Request,
  target: DeskBotTarget | null,
  nested: RsvpBotAction | null,
  role: BotRole,
  hubKey: string | null = null,
  importedPlans = false,
  planningExport = false,
  galleryQrExport = false,
  guestListTotals = false,
): Promise<Response> {
  const method = request.method
  if (
    method !== 'GET' &&
    method !== 'POST' &&
    method !== 'PUT' &&
    method !== 'PATCH' &&
    method !== 'DELETE'
  ) {
    return botJson({ error: 'Use GET, POST, PUT, PATCH, or DELETE.' }, 405)
  }
  if (method !== 'GET' && !canWrite(role)) {
    return botJson({ error: 'This bot can read.' }, 403)
  }
  const body =
    method === 'GET' || method === 'DELETE' ? {} : await readBody(request)
  try {
    if (hubKey) return await hubFeed(method, hubKey, body)
    if (importedPlans) return await importedPlansRoute(method, body)
    if (planningExport) return await planningExportRoute(method, role)
    if (galleryQrExport) return await galleryQrExportRoute(method, role)
    if (guestListTotals) return await guestListTotalsRoute(method, role)
    if (nested) return await rsvpNested(method, nested, body)
    if (!target) {
      return botJson({ error: 'That resource is not on the desk.' }, 404)
    }
    return await route(
      method,
      target,
      role,
      body,
      new URL(request.url).searchParams,
    )
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'That did not save.'
    return botJson({ error: message }, 400)
  }
}

/**
 * GET /api/bots/v1/hub-feed/{key} reads the latest snapshot saved under
 * that key; POST saves the request body as the new snapshot. Any bot can
 * read; the write itself is gated by dispatch (writer or CEO only). The
 * Today page mirrors the 'gigday' key.
 */
async function hubFeed(
  method: string,
  key: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET') {
    const entry = await readHubFeed(key)
    if (!entry) {
      return botJson({ error: 'Nothing is saved under that key yet.' }, 404)
    }
    return botJson({ key, updatedAt: entry.updatedAt, value: entry.value })
  }
  if (method === 'POST') {
    const updatedAt = await writeHubFeed(key, body)
    return botJson({ key, updatedAt, value: body })
  }
  return botJson({ error: 'Use GET or POST.' }, 405)
}

/**
 * GET /api/bots/v1/imported-plans reads the imported planning-form set,
 * with the Songs page totals worked out the same way the page works
 * them out. POST replaces the whole set with the body's plans (writer
 * or CEO, gated by dispatch). Re-importing the same set changes
 * nothing: plans are keyed by couple + wedding date.
 */
async function importedPlansRoute(
  method: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET') {
    const { records, updatedAt } = await readImportedPlans()
    const insights = songInsights(await listSongPlans())
    return botJson({
      updatedAt,
      counts: importedPlanCounts(records),
      plans: records,
      insights: {
        couples: insights.couples,
        couplesWithMusic: insights.couplesWithMusic,
        picks: insights.picks.length,
        doNotPlay: insights.doNotPlay.length,
      },
    })
  }
  if (method === 'POST') {
    const { records, updatedAt } = await replaceImportedPlans(body)
    return botJson({
      updatedAt,
      counts: importedPlanCounts(records),
      plans: records,
    })
  }
  return botJson({ error: 'Use GET or POST.' }, 405)
}

/**
 * GET /api/bots/v1/planning-export — every booking's portal planning
 * JSON, keyed by booking slug, so the Desk backup can carry it. The
 * planning column is the couple's whole portal plan and lives nowhere
 * else; the bookings resource leaves it out, so this export is the
 * only copy a backup makes. Read-only, and a reader bot is not
 * enough: the full set of couples' plans goes to writer/CEO bots only.
 */
async function planningExportRoute(
  method: string,
  role: BotRole,
): Promise<Response> {
  if (method !== 'GET') {
    return botJson({ error: 'Planning is exported read-only here.' }, 405)
  }
  if (!canWrite(role)) {
    return botJson(
      { error: 'The planning export needs a writer or CEO bot.' },
      403,
    )
  }
  const plans = await listBookingPlanning()
  return botJson({
    bookings: plans.length,
    withPlanning: plans.filter((plan) => plan.planning !== null).length,
    plans,
  })
}

/**
 * GET /api/bots/v1/gallery-qr-export — every booking's HitchPics
 * gallery QR, image bytes included as base64, so the Desk backup can
 * carry the image itself. The bookings resource carries the QR's
 * metadata only, so this export is the only copy of the bytes a backup
 * makes. Read-only, and a reader bot is not enough: the full set of
 * couples' gallery images goes to writer/CEO bots only, same as the
 * planning export.
 */
async function galleryQrExportRoute(
  method: string,
  role: BotRole,
): Promise<Response> {
  if (method !== 'GET') {
    return botJson({ error: 'Gallery QRs are exported read-only here.' }, 405)
  }
  if (!canWrite(role)) {
    return botJson(
      { error: 'The gallery QR export needs a writer or CEO bot.' },
      403,
    )
  }
  const qrs = await listBookingGalleryQrs()
  return botJson({
    bookings: qrs.length,
    withGalleryQr: qrs.filter((row) => row.galleryQr !== null).length,
    qrs,
  })
}

/**
 * GET /api/bots/v1/guest-list-totals — the nameless totals kept when a
 * guest list is deleted under the 90-day rule, so the Desk backup can
 * carry them. The totals are the only record that survives a deletion;
 * without this export a backup would hold nothing of a deleted list.
 * Read-only, writer/CEO bots only, like the other exports.
 */
async function guestListTotalsRoute(
  method: string,
  role: BotRole,
): Promise<Response> {
  if (method !== 'GET') {
    return botJson({ error: 'Guest-list totals are exported read-only here.' }, 405)
  }
  if (!canWrite(role)) {
    return botJson(
      { error: 'The guest-list totals export needs a writer or CEO bot.' },
      403,
    )
  }
  const totals = await listGuestListTotals()
  return botJson({ deleted: totals.length, totals })
}

async function route(
  method: string,
  target: DeskBotTarget,
  role: BotRole,
  body: Record<string, unknown>,
  search: URLSearchParams,
): Promise<Response> {
  switch (target.resource) {
    case 'leads':
      return leadResource(method, target.id, body, search)
    case 'bookings':
      return bookingResource(method, target.id, body, search)
    case 'invoices':
      return invoices(method, target.id, body)
    case 'payments':
      return payments(method, target.id, body)
    case 'purchases':
      return purchasesResource(method)
    case 'money':
      return moneyResource(method, target.id)
    case 'packages':
      return packages(method, target.id, body)
    case 'terms':
      return terms(method, body)
    case 'questions':
      return questions(method, target.id, body)
    case 'media':
      return media(method, target.id, body)
    case 'reviews':
      return reviews(method, target.id, body)
    case 'bots':
      return bots(method, target.id, body, role)
    case 'emails':
      if (method !== 'GET') {
        return botJson({ error: 'Emails are a record of what was sent.' }, 405)
      }
      return botJson({ emails: await listEmails() })
    case 'externals':
      return externals(method, target.id, body)
    case 'venues':
      return venues(method, target.id, body)
    case 'settings':
      return settings(method, body, role)
    case 'rsvps':
      return rsvps(method, target.id, body, role, search)
    case 'notes':
      return notesResource(method, target.id, body, search)
    case 'finances':
      return financesResource(method)
    default:
      return botJson({ error: 'That resource is not on the desk.' }, 404)
  }
}

/**
 * GET /api/bots/v1/finances is the Desk's Financials data — income, Pynx
 * shifts and rates — read only, so backups can include it. Financials are
 * recorded in the Desk itself, never through the Bots API.
 */
/**
 * GET /api/bots/v1/purchases is the RSVP purchase ledger — one row per
 * paid RSVP page, linking the Stripe session to the site it opened —
 * read only, so backups can include it. Purchases are recorded by the
 * Stripe webhook when a payment lands, never through the Bots API.
 */
async function purchasesResource(method: string): Promise<Response> {
  if (method !== 'GET') {
    return botJson(
      { error: 'Purchases are read only here. They are recorded when a card payment lands.' },
      405,
    )
  }
  return botJson({ purchases: await listRsvpPurchases() })
}

async function financesResource(method: string): Promise<Response> {
  if (method !== 'GET') {
    return botJson(
      { error: 'Financials are read only here. Record income in the Desk.' },
      405,
    )
  }
  return botJson({ finances: await readFinancials() })
}

async function venues(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET' && !id) return botJson({ venues: await listVenues() })
  if (method === 'GET') {
    const row = (await listVenues()).find((item) => item.id === intId(id))
    if (!row) return botJson({ error: 'That venue is not saved.' }, 404)
    return botJson({ venue: row })
  }
  if (method === 'POST' && !id) {
    return botJson({
      venue: await saveVenue(
        str(body, 'name') || str(body, 'venue'),
        str(body, 'street') || str(body, 'venueStreet') || str(body, 'address'),
      ),
    })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const current = (await listVenues()).find((item) => item.id === intId(id))
    if (!current) return botJson({ error: 'That venue is not saved.' }, 404)
    const name =
      body.name === undefined && body.venue === undefined
        ? current.name
        : str(body, 'name') || str(body, 'venue') || current.name
    const street =
      body.street === undefined &&
      body.venueStreet === undefined &&
      body.address === undefined
        ? current.street
        : body.street !== undefined
          ? str(body, 'street')
          : body.venueStreet !== undefined
            ? str(body, 'venueStreet')
            : str(body, 'address')
    return botJson({
      venue: await updateVenue(intId(id), name, street),
    })
  }
  if (method === 'DELETE' && id) {
    await removeVenue(intId(id))
    return botJson({ ok: true })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function externals(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET' && !id) {
    return botJson({ externals: await listExternalDates() })
  }
  if (method === 'GET') {
    const row = (await listExternalDates()).find(
      (item) => item.id === intId(id),
    )
    if (!row) return botJson({ error: 'That date is not on the book.' }, 404)
    return botJson({ external: row })
  }
  if (method === 'POST' && !id) {
    return botJson({
      external: await bookExternalDate({
        eventDate: str(body, 'eventDate') || str(body, 'date'),
        kind: str(body, 'kind'),
        company: str(body, 'company'),
        label: str(body, 'label') || str(body, 'name'),
        partnerOne:
          str(body, 'partnerOne') || coupleNames(str(body, 'couple'))[0],
        partnerTwo:
          str(body, 'partnerTwo') || coupleNames(str(body, 'couple'))[1],
        venueName: str(body, 'venueName') || str(body, 'venue'),
        venueStreet: str(body, 'venueStreet') || str(body, 'streetAddress'),
        venueTwoName: str(body, 'venueTwoName'),
        venueTwoStreet: str(body, 'venueTwoStreet'),
        notes: str(body, 'notes'),
      }),
    })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    if (body.released !== true) {
      return botJson(
        { error: 'Release the date with released set to true.' },
        400,
      )
    }
    return botJson({ external: await releaseExternalDate(intId(id)) })
  }
  if (method === 'DELETE' && id) {
    await removeExternalDate(intId(id))
    return botJson({ ok: true })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function leadResource(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
  search: URLSearchParams,
): Promise<Response> {
  if (method === 'GET' && !id) {
    const leads = selectLeads(
      (await listLeads()).map((lead) => toBotLead(lead)),
      search,
    )
    return botJson({ leads })
  }
  if (method === 'GET') {
    const lead = (await listLeads()).find((item) => item.id === intId(id))
    if (!lead)
      return botJson({ error: 'That inquiry is not on the desk.' }, 404)
    return botJson({ lead: toBotLead(lead) })
  }
  if (method === 'POST' && !id) {
    const draft = leadDraft(body, null)
    const result = await createInquiry({
      ...draft,
      stagDate: draft.stagDate,
    })
    if (!result.ok) return botJson({ error: result.error }, 400)
    const saved = (await listLeads()).find(
      (lead) =>
        lead.email === draft.email &&
        lead.partnerOne === draft.partnerOne &&
        lead.partnerTwo === draft.partnerTwo,
    )
    return botJson({
      unavailable: result.unavailable,
      lead: saved ? toBotLead(saved) : null,
    })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const current = (await listLeads()).find((item) => item.id === intId(id))
    if (!current)
      return botJson({ error: 'That inquiry is not on the desk.' }, 404)
    return botJson({
      lead: toBotLead(await updateLead(leadDraft(body, current))),
    })
  }
  if (method === 'DELETE' && id) {
    await removeLead(intId(id))
    return botJson({ ok: true })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function bookingResource(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
  search: URLSearchParams,
): Promise<Response> {
  if (method === 'GET' && !id) {
    const date = search.get('date')?.trim() ?? ''
    const q = search.get('q')?.trim().toLowerCase() ?? ''
    const bookings = (await listBookings())
      .filter((booking) => {
        if (date && booking.eventDate !== date && booking.stagDate !== date)
          return false
        if (!q) return true
        return [
          booking.partnerOne,
          booking.partnerTwo,
          booking.email,
          booking.notes,
          booking.packageName,
        ]
          .join('\n')
          .toLowerCase()
          .includes(q)
      })
      .map(botBooking)
    return botJson({ bookings })
  }
  if (method === 'GET') {
    const booking = (await listBookings()).find((item) => item.id === intId(id))
    if (!booking)
      return botJson({ error: 'That booking is not on the book.' }, 404)
    return botJson({ booking: botBooking(booking) })
  }
  if (method === 'POST' && !id) {
    const [one, two] = coupleNames(str(body, 'couple') || str(body, 'name'))
    return botJson({
      booking: botBooking(
        await createBooking({
          partnerOne: str(body, 'partnerOne') || one,
          partnerTwo: str(body, 'partnerTwo') || two,
          email: str(body, 'email'),
          phone: str(body, 'phone'),
          eventDate: str(body, 'eventDate') || str(body, 'weddingDate'),
          stagDate: str(body, 'stagDate') || null,
          packageId: str(body, 'packageId') || str(body, 'service') || 'full',
          withStag: bool(body, 'withStag'),
          uplights: integer(body.uplights, 0),
          venueKm: Array.isArray(body.venueKm)
            ? (body.venueKm as number[])
            : [],
          venueName: str(body, 'venueName') || str(body, 'venue'),
          venueStreet: str(body, 'venueStreet') || str(body, 'streetAddress'),
          venueTwoName: str(body, 'venueTwoName'),
          venueTwoStreet: str(body, 'venueTwoStreet'),
          sample: body.sample === true || body.test === true,
          notes: str(body, 'notes'),
          discountCents: optionalDiscount(body, 0),
          customTotalCents: customCents(body),
          customDepositCents: customDeposit(body),
          lockedTotal: bool(body, 'lockedTotal') || bool(body, 'locked'),
        }),
      ),
    })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const current = (await listBookings()).find((item) => item.id === intId(id))
    if (!current)
      return botJson({ error: 'That booking is not on the book.' }, 404)
    // bookedOn on its own is a one-field write (the mid-way touch backfill);
    // it never runs the full booking edit.
    if (body.bookedOn !== undefined) {
      await setBookedOn(current.id, str(body, 'bookedOn'))
      const refreshed = (await listBookings()).find(
        (item) => item.id === current.id,
      )
      if (!refreshed)
        return botJson({ error: 'That booking is not on the book.' }, 404)
      return botJson({ booking: botBooking(refreshed) })
    }
    const [one, two] = coupleNames(str(body, 'couple') || str(body, 'name'))
    return botJson({
      booking: botBooking(
        await updateBooking({
          id: current.id,
          partnerOne: str(body, 'partnerOne') || one || current.partnerOne,
          partnerTwo: str(body, 'partnerTwo') || two || current.partnerTwo,
          email: body.email === undefined ? current.email : str(body, 'email'),
          phone: body.phone === undefined ? current.phone : str(body, 'phone'),
          eventDate:
            str(body, 'eventDate') ||
            str(body, 'weddingDate') ||
            current.eventDate,
          stagDate:
            body.stagDate === undefined
              ? current.stagDate
              : str(body, 'stagDate') || null,
          packageId:
            str(body, 'packageId') || str(body, 'service') || current.packageId,
          withStag:
            body.withStag === undefined
              ? current.withStag
              : bool(body, 'withStag'),
          uplights:
            body.uplights === undefined
              ? current.uplights
              : integer(body.uplights, 0),
          venueKm: Array.isArray(body.venueKm)
            ? (body.venueKm as number[])
            : current.venueKm,
          venueName:
            body.venueName === undefined && body.venue === undefined
              ? current.venueName
              : str(body, 'venueName') || str(body, 'venue'),
          venueStreet:
            body.venueStreet === undefined && body.streetAddress === undefined
              ? current.venueStreet
              : str(body, 'venueStreet') || str(body, 'streetAddress'),
          venueTwoName:
            body.venueTwoName === undefined
              ? current.venueTwoName
              : str(body, 'venueTwoName'),
          venueTwoStreet:
            body.venueTwoStreet === undefined
              ? current.venueTwoStreet
              : str(body, 'venueTwoStreet'),
          sample:
            body.sample === undefined && body.test === undefined
              ? current.sample
              : body.sample === true || body.test === true,
          notes: body.notes === undefined ? current.notes : str(body, 'notes'),
          discountCents: optionalDiscount(body, current.discountCents),
          customTotalCents:
            body.customTotalCents === undefined &&
            body.customCents === undefined &&
            body.totalCents === undefined
              ? current.customTotalCents
              : customCents(body),
          customDepositCents:
            body.customDepositCents === undefined &&
            body.depositCents === undefined
              ? current.customTotalCents > 0
                ? current.depositCents
                : 0
              : customDeposit(body),
          lockedTotal:
            body.lockedTotal === undefined && body.locked === undefined
              ? current.lockedTotal
              : bool(body, 'lockedTotal') || bool(body, 'locked'),
        }),
      ),
    })
  }
  if (method === 'DELETE' && id) {
    await removeBooking(intId(id))
    return botJson({ ok: true })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function invoices(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  const rows = async () =>
    (await listBookings())
      .filter((booking) => booking.invoice)
      .map((booking) => ({
        id: booking.invoice?.id,
        bookingId: booking.id,
        names: `${pairNames(booking.partnerOne, booking.partnerTwo)}`,
        ...booking.invoice,
        // "paid" once everything is in, the same as the Desk and the invoice page.
        status: booking.invoice ? invoiceShownStatus(booking.invoice) : 'draft',
        ...travelFields(booking),
      }))
  if (method === 'GET' && !id) return botJson({ invoices: await rows() })
  if (method === 'GET') {
    const invoice = (await rows()).find(
      (item) => item.id === intId(id) || item.bookingId === intId(id),
    )
    if (!invoice) return botJson({ error: 'That booking has no invoice.' }, 404)
    return botJson({ invoice })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const invoice = (await rows()).find(
      (item) => item.id === intId(id) || item.bookingId === intId(id),
    )
    if (!invoice) return botJson({ error: 'That booking has no invoice.' }, 404)
    const status = str(body, 'status')
    if (status === 'void') {
      return botJson({
        booking: botBooking(await voidBookingInvoice(invoice.bookingId)),
      })
    }
    if (status === 'sent') {
      return botJson(await sendInvoice(invoice.bookingId))
    }
    return botJson({ error: 'Send status sent or void.' }, 400)
  }
  return botJson({ error: 'An invoice is part of the booking.' }, 405)
}

/**
 * GET /api/bots/v1/money is the desk's Money page: totals, who owes, and
 * payments in by month. GET /api/bots/v1/money/{bookingId} is one couple.
 * Read only: record money through /payments.
 */
async function moneyResource(
  method: string,
  id: string | null,
): Promise<Response> {
  if (method !== 'GET' && method !== 'HEAD') {
    return botJson(
      {
        error:
          'Money is read only. Record a payment or refund with POST /api/bots/v1/payments.',
      },
      405,
    )
  }
  const summary = await loadMoneySummary()
  if (!id) return botJson({ money: summary })
  const bookingId = intId(id)
  const booking = (await listBookings()).find((row) => row.id === bookingId)
  if (!booking)
    return botJson({ error: 'That booking is not on the book.' }, 404)
  const owing =
    summary.whoOwes.find((row) => row.bookingId === bookingId) ?? null
  const paymentsIn = summary.paymentsIn.flatMap((month) =>
    month.payments.filter((payment) => payment.bookingId === bookingId),
  )
  return botJson({
    money: {
      bookingId,
      names: `${pairNames(booking.partnerOne, booking.partnerTwo)}`,
      eventDate: booking.eventDate,
      status: booking.status,
      invoice: booking.invoice
        ? { ...booking.invoice, status: invoiceShownStatus(booking.invoice) }
        : null,
      leftCents:
        owing?.leftCents ?? Math.max(0, booking.invoice?.balanceCents ?? 0),
      hasEmail: booking.email.trim().length > 0,
      payments: paymentsIn,
    },
  })
}

async function payments(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET' && !id)
    return botJson({ payments: await listPayments() })
  if (method === 'GET') {
    const payment = (await listPayments()).find((item) => item.id === intId(id))
    if (!payment)
      return botJson({ error: 'That payment is not on the book.' }, 404)
    return botJson({ payment })
  }
  if (method === 'POST' && !id) {
    return botJson(
      await addPayment(
        intId(String(body.bookingId ?? '')),
        money(body),
        str(body, 'note'),
        paymentDay(body),
        paymentWay(body),
      ),
    )
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    return botJson({
      payment: await updatePayment(
        intId(id),
        money(body),
        str(body, 'note'),
        body.paidOn === undefined && body.paymentDate === undefined
          ? undefined
          : paymentDay(body),
        body.method === undefined && body.paymentMethod === undefined
          ? undefined
          : paymentWay(body),
      ),
    })
  }
  if (method === 'DELETE' && id) {
    await removePayment(intId(id))
    return botJson({ ok: true })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function packages(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET' && !id)
    return botJson({ packages: await listPackageOffers() })
  if (method === 'GET') {
    const item = (await listPackageOffers()).find((offer) => offer.id === id)
    if (!item) return botJson({ error: 'Choose a package.' }, 404)
    return botJson({ package: item })
  }
  if (method === 'DELETE') {
    return botJson({ error: 'These four packages stay.' }, 400)
  }
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    const current = (await listPackageOffers()).find(
      (offer) => offer.id === (id || str(body, 'id')),
    )
    if (!current) return botJson({ error: 'Choose a package.' }, 404)
    const detail =
      str(body, 'detail') ||
      str(body, 'includes') ||
      str(body, 'blurb') ||
      current.detail
    return botJson({
      package: await updatePackageOffer({
        id: current.id,
        name: str(body, 'name') || current.name,
        detail,
        cents:
          body.cents === undefined && body.priceCents === undefined
            ? current.cents
            : money(body),
      }),
    })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function terms(
  method: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET') return botJson({ terms: await getTerms() })
  if (method === 'DELETE') {
    return botJson({ error: 'The terms document stays.' }, 400)
  }
  if (method === 'PATCH' || method === 'PUT' || method === 'POST') {
    return botJson({ terms: await updateTerms(str(body, 'body')) })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function questions(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET' && !id)
    return botJson({ questions: await listQuestions() })
  if (method === 'POST' && !id) {
    await addQuestion(str(body, 'prompt') || str(body, 'question'))
    return botJson({ questions: await listQuestions() })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    return botJson({
      question: await updateQuestion(
        intId(id),
        str(body, 'prompt') || str(body, 'question'),
      ),
    })
  }
  if (method === 'DELETE' && id) {
    await removeQuestion(intId(id))
    return botJson({ questions: await listQuestions() })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

/**
 * The Desk notes: standing facts Vows keeps in Martin's Desk. GET lists
 * them (or one, by id; ?q= filters by text), POST adds one, PATCH/PUT
 * edits one (fields left out keep their current values), DELETE removes
 * one. Writes are writer/CEO, gated by dispatch like every resource.
 */
async function notesResource(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
  search: URLSearchParams,
): Promise<Response> {
  if (method === 'GET' && !id) {
    const q = (search.get('q') ?? '').trim().toLowerCase()
    const all = await listNotes()
    const notes = q
      ? all.filter((note) =>
          `${note.title} ${note.category} ${note.body}`
            .toLowerCase()
            .includes(q),
        )
      : all
    return botJson({ notes })
  }
  if (method === 'GET' && id) {
    const note = await getNote(intId(id))
    if (!note) return botJson({ error: 'That note is not on the desk.' }, 404)
    return botJson({ note })
  }
  if (method === 'POST' && !id) {
    const note = await addNote({
      title: str(body, 'title'),
      body: str(body, 'body'),
      category: str(body, 'category'),
    })
    return botJson({ note, notes: await listNotes() })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const current = await getNote(intId(id))
    if (!current)
      return botJson({ error: 'That note is not on the desk.' }, 404)
    const note = await updateNote(current.id, {
      title: body.title === undefined ? current.title : str(body, 'title'),
      body: body.body === undefined ? current.body : str(body, 'body'),
      category:
        body.category === undefined ? current.category : str(body, 'category'),
    })
    return botJson({ note })
  }
  if (method === 'DELETE' && id) {
    await removeNote(intId(id))
    return botJson({ notes: await listNotes() })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function media(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET' && !id) return botJson({ media: await listMedia() })
  if (method === 'POST' && !id) {
    await addMedia(str(body, 'title'), str(body, 'url'))
    return botJson({ media: await listMedia() })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const current = (await listMedia()).find((item) => item.id === intId(id))
    if (!current)
      return botJson({ error: 'That link is not on the desk.' }, 404)
    return botJson({
      media: await updateMedia(
        current.id,
        str(body, 'title') || current.title,
        str(body, 'url') || current.url,
      ),
    })
  }
  if (method === 'DELETE' && id) {
    await removeMedia(intId(id))
    return botJson({ media: await listMedia() })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function reviews(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
): Promise<Response> {
  if (method === 'GET' && !id) return botJson({ reviews: await listReviews() })
  if (method === 'POST' && !id) {
    const added = await addReviewOnce(reviewDraft(body, null))
    return botJson(
      added.duplicate
        ? { duplicate: true, review: added.review }
        : { review: added.review },
    )
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const current = (await listReviews()).find((item) => item.id === intId(id))
    if (!current)
      return botJson({ error: 'That review is not on the page.' }, 404)
    if (Object.keys(body).length === 1 && typeof body.show === 'boolean') {
      return botJson({ review: await setReviewShown(current.id, body.show) })
    }
    return botJson({
      review: await updateReview(current.id, reviewDraft(body, current)),
    })
  }
  if (method === 'DELETE' && id) {
    await removeReview(intId(id))
    return botJson({ reviews: await listReviews() })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function bots(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
  role: BotRole,
): Promise<Response> {
  if (method === 'GET' && !id) return botJson({ bots: await listBots() })
  if (method !== 'GET' && !canManage(role)) {
    return botJson({ error: 'The Ceo bot changes invites.' }, 403)
  }
  if (method === 'POST' && !id) {
    return botJson(await inviteBot(str(body, 'name'), str(body, 'role')))
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    const current = (await listBots()).find((item) => item.id === intId(id))
    if (!current) return botJson({ error: 'That bot is not on the desk.' }, 404)
    return botJson({
      bot: await updateBot(
        current.id,
        str(body, 'name') || current.name,
        str(body, 'role') || current.role,
      ),
    })
  }
  if (method === 'DELETE' && id) {
    await removeBot(intId(id))
    return botJson({ bots: await listBots() })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function settings(
  method: string,
  body: Record<string, unknown>,
  role: BotRole,
): Promise<Response> {
  if (method === 'GET') return botJson({ settings: await botSettings() })
  if (!canManage(role)) {
    return botJson({ error: 'The Ceo bot changes settings.' }, 403)
  }
  if (method === 'PATCH' || method === 'PUT' || method === 'POST') {
    // payByCard is read-only here: it is switched on the desk.
    const current = await deskProfile()
    await saveDeskProfile({
      email: str(body, 'email') || current.email,
      homeBase: str(body, 'homeBase') || current.homeBase,
      dunsNumber: str(body, 'dunsNumber') || current.dunsNumber,
    })
    return botJson({ settings: await botSettings() })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

async function rsvps(
  method: string,
  id: string | null,
  body: Record<string, unknown>,
  role: BotRole,
  search: URLSearchParams,
): Promise<Response> {
  if (method === 'GET' && !id) {
    return botJson({ rsvps: (await listRsvps()).map(toBotRsvp) })
  }
  if (id === 'questions') {
    if (method !== 'GET') {
      return botJson({ error: 'That action is not on the desk.' }, 405)
    }
    return botJson({
      questions: await listCoupleQuestions(
        undefined,
        search.get('open') === 'true',
      ),
    })
  }
  if (method === 'GET' && id) {
    const wedding = await readRsvp(id)
    if (!wedding)
      return botJson({ error: 'That RSVP is not on the desk.' }, 404)
    return botJson({ rsvp: toBotRsvp(wedding) })
  }
  if ((method === 'PATCH' || method === 'PUT') && id) {
    if (!canManage(role)) {
      return botJson({ error: 'Only the CEO can turn a guest link on.' }, 403)
    }
    const wedding = await readRsvp(id)
    if (!wedding)
      return botJson({ error: 'That RSVP is not on the desk.' }, 404)
    const open = guestLinkOn(body)
    if (open === null) {
      return botJson(
        { error: 'Send guestLink on to open the guest link.' },
        400,
      )
    }
    let wasPaid = wedding.paid
    const saved = await updateRsvpWedding(wedding.slug, (fresh) => {
      wasPaid = fresh.paid
      return { ...fresh, paid: open }
    })
    if (saved.wedding.paid && !wasPaid) await notifyCouplePaid(saved.wedding)
    return botJson({ rsvp: toBotRsvp(saved.wedding) })
  }
  return botJson({ error: 'That action is not on the desk.' }, 405)
}

function toBotRsvp(wedding: RsvpWedding) {
  const stats = overviewStats(wedding, Date.now())
  return {
    id: wedding.slug,
    bookingSlug: wedding.bookingSlug,
    partnerOne: wedding.partnerOne,
    partnerTwo: wedding.partnerTwo,
    email: wedding.email,
    eventDate: wedding.eventDate,
    venue: wedding.venue,
    price: Math.round(wedding.priceCents / 100),
    paid: wedding.paid ? 'yes' : 'no',
    guestLink: wedding.paid ? 'on' : 'off',
    guests: stats.guests,
    repliesIn: stats.repliedGuests,
    meals: stats.meals,
    totals: rsvpTotals(wedding, Date.now()),
    dietaryNotes: dietaryNotes(wedding),
    songs: songRows(wedding).map((row) => ({
      title: row.title,
      artist: row.artist,
      count: row.count,
      who: row.who,
      status: row.status,
    })),
  }
}

function dietaryNotes(wedding: RsvpWedding): { guest: string; note: string }[] {
  const notes: { guest: string; note: string }[] = []
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      const line = dietaryLine(guest, wedding, ', ')
      if (!line) continue
      notes.push({
        guest: `${guest.firstName} ${guest.lastName}`.trim(),
        note: line,
      })
    }
  }
  return notes
}

async function rsvpNested(
  method: string,
  action: RsvpBotAction,
  body: Record<string, unknown>,
): Promise<Response> {
  const wedding = await readRsvp(action.id)
  if (!wedding) return botJson({ error: 'That RSVP is not on the desk.' }, 404)
  if (action.kind === 'emails') {
    if (method !== 'GET') {
      return botJson({ error: 'Emails are a record of what was sent.' }, 405)
    }
    return botJson({ emails: await listRsvpEmails(action.id) })
  }
  if (action.kind === 'questions') {
    if (method !== 'GET') {
      return botJson({ error: 'That action is not on the desk.' }, 405)
    }
    return botJson({ questions: await listCoupleQuestions(action.id) })
  }
  if (action.kind === 'question-reply') {
    if (method !== 'POST') {
      return botJson({ error: 'That action is not on the desk.' }, 405)
    }
    const text = str(body, 'text').trim().slice(0, 2000)
    if (!text) return botJson({ error: 'Send text with the reply.' }, 400)
    const question = await replyCoupleQuestion(
      action.id,
      action.questionId,
      text,
      new Date().toISOString(),
      // 'martin' only when the caller says Martin wrote it himself; the
      // couple's page labels anything else as the Piper P team.
      str(body, 'author'),
    )
    if (!question) {
      return botJson({ error: 'That question is not on the desk.' }, 404)
    }
    return botJson({ question })
  }
  if (action.kind === 'guests') {
    if (method === 'GET') {
      return botJson({ guests: toBotGuests(wedding) })
    }
    if (method !== 'POST') {
      return botJson({ error: 'That action is not on the desk.' }, 405)
    }
    const names = namesFrom(body)
    if (!names) {
      return botJson({ error: 'Send names as a list of guest names.' }, 400)
    }
    const saved = await updateRsvpWedding(wedding.slug, (fresh) =>
      addGuestNames(fresh, names, newToken),
    )
    return botJson({ guests: toBotGuests(saved.wedding) })
  }
  if (method === 'PATCH') {
    const partyId = str(body, 'partyId').trim()
    if (!partyId)
      return botJson({ error: 'Send partyId to move a guest.' }, 400)
    let moveError = ''
    const moved = await updateRsvpWedding(wedding.slug, (fresh) => {
      const result = moveGuest(fresh, action.guestId, partyId)
      if (!result.ok) {
        moveError = result.error
        return null
      }
      return result.wedding
    })
    if (!moved.wrote) return botJson({ error: moveError }, 404)
    return botJson({ guests: toBotGuests(moved.wedding) })
  }
  if (method !== 'DELETE') {
    return botJson({ error: 'That action is not on the desk.' }, 405)
  }
  const removed = await updateRsvpWedding(wedding.slug, (fresh) =>
    removeGuest(fresh, action.guestId),
  )
  if (!removed.wrote) {
    return botJson({ error: 'That guest is not on the desk.' }, 404)
  }
  return botJson({
    removed: action.guestId,
    guests: toBotGuests(removed.wedding),
  })
}

function namesFrom(body: Record<string, unknown>): string[] | null {
  if (!Array.isArray(body.names)) return null
  if (body.names.some((item) => typeof item !== 'string')) return null
  return splitGuestPaste(body.names.join('\n'))
}

function guestLinkOn(body: Record<string, unknown>): boolean | null {
  const link = body.guestLink
  if (link === 'on' || link === true) return true
  if (link === 'off' || link === false) return false
  if (body.paid === 'yes' || body.paid === true) return true
  if (body.paid === 'no' || body.paid === false) return false
  return null
}

function leadDraft(body: Record<string, unknown>, current: LeadView | null) {
  const [one, two] = coupleNames(str(body, 'name') || str(body, 'couple'))
  const withStag =
    body.withStag === undefined
      ? (current?.withStag ?? false)
      : bool(body, 'withStag')
  const packageId =
    str(body, 'packageId') ||
    str(body, 'service') ||
    current?.packageId ||
    'full'
  return {
    id: current?.id ?? 0,
    partnerOne: str(body, 'partnerOne') || one || current?.partnerOne || '',
    partnerTwo: str(body, 'partnerTwo') || two || current?.partnerTwo || '',
    email:
      body.email === undefined ? (current?.email ?? '') : str(body, 'email'),
    phone:
      body.phone === undefined ? (current?.phone ?? '') : str(body, 'phone'),
    eventDate:
      str(body, 'eventDate') ||
      str(body, 'weddingDate') ||
      current?.eventDate ||
      '',
    packageId: isPackageId(packageId)
      ? packageId
      : current?.packageId || 'full',
    withStag,
    stagDate: withStag
      ? body.stagDate === undefined
        ? (current?.stagDate ?? null)
        : str(body, 'stagDate') || null
      : null,
    message:
      body.message === undefined && body.notes === undefined
        ? (current?.message ?? '')
        : str(body, 'message') || str(body, 'notes'),
    stage:
      body.stage === undefined && body.status === undefined
        ? current?.stage
        : str(body, 'stage') || str(body, 'status'),
    fit: body.fit === undefined ? current?.fit : str(body, 'fit'),
  }
}

function reviewDraft(
  body: Record<string, unknown>,
  current: ReviewDraft | null,
): ReviewDraft {
  return {
    quote: str(body, 'quote') || current?.quote || '',
    names:
      body.names === undefined ? (current?.names ?? '') : str(body, 'names'),
    eventType:
      body.eventType === undefined
        ? (current?.eventType ?? '')
        : str(body, 'eventType'),
    town: body.town === undefined ? (current?.town ?? '') : str(body, 'town'),
    date: str(body, 'date') || current?.date || '',
    source: str(body, 'source') || current?.source || 'other',
    show:
      body.show === undefined ? (current?.show ?? false) : bool(body, 'show'),
    stars: body.stars,
    link: body.link,
    externalId: body.externalId,
  }
}

function botBooking(booking: BookingView) {
  return {
    ...travelFields(booking),
    ...booking,
    couple: `${pairNames(booking.partnerOne, booking.partnerTwo)}`,
    weddingDate: booking.eventDate,
    venue: booking.venueName,
    streetAddress: booking.venueStreet,
    service: booking.packageId,
    paidCents: booking.invoice?.receivedCents ?? 0,
    priceCents: booking.invoice?.totalCents ?? booking.totalCents,
  }
}

function coupleNames(value: string): [string, string] {
  const parts = value.split(/\s+and\s+/i).map((part) => part.trim())
  return [parts[0] ?? '', parts[1] ?? '']
}

function str(body: Record<string, unknown>, key: string): string {
  const value = body[key]
  return typeof value === 'string' ? value : ''
}

function bool(body: Record<string, unknown>, key: string): boolean {
  return body[key] === true
}

function integer(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) ? value : fallback
}

function intId(value: string | null): number {
  const id = Number(value)
  if (!Number.isInteger(id)) throw new Error('Send an id.')
  return id
}

function customCents(body: Record<string, unknown>): number {
  if (typeof body.customTotalCents === 'number') return body.customTotalCents
  if (typeof body.customCents === 'number') return body.customCents
  if (body.customTotalDollars !== undefined)
    return dollarsToCents(String(body.customTotalDollars))
  if (body.totalCents !== undefined) return Number(body.totalCents)
  return 0
}

function customDeposit(body: Record<string, unknown>): number {
  if (typeof body.customDepositCents === 'number')
    return body.customDepositCents
  if (body.customDepositDollars !== undefined)
    return dollarsToCents(String(body.customDepositDollars))
  if (typeof body.depositCents === 'number') return body.depositCents
  return 0
}

function paymentDay(body: Record<string, unknown>): string {
  return (
    str(body, 'paidOn') || str(body, 'paymentDate') || str(body, 'date') || ''
  )
}

function paymentWay(body: Record<string, unknown>): string {
  return str(body, 'method') || str(body, 'paymentMethod') || ''
}

function money(body: Record<string, unknown>): number {
  if (typeof body.cents === 'number') return body.cents
  if (typeof body.priceCents === 'number') return body.priceCents
  if (typeof body.amountCents === 'number') return body.amountCents
  if (
    typeof body.amountDollars === 'string' ||
    typeof body.amountDollars === 'number'
  ) {
    return dollarsToCents(String(body.amountDollars))
  }
  throw new Error('Enter an amount.')
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body = (await request.json().catch(() => ({}))) as unknown
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
  return body as Record<string, unknown>
}

function bearer(request: Request): string {
  const header = request.headers.get('authorization') ?? ''
  return header.startsWith('Bearer ')
    ? header.slice('Bearer '.length).trim()
    : ''
}

function botJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: HEADERS })
}

async function remembered(
  token: string,
  key: string,
): Promise<Response | null> {
  await ensureIdempotency()
  const rows = await query<{ status: number; body: string }>(
    'SELECT status, body FROM bot_idempotency WHERE key = $1',
    [scopedKey(token, key)],
  )
  if (rows.length === 0) return null
  const row = rows[0]
  return botJson(JSON.parse(row.body) as unknown, Number(row.status))
}

async function remember(
  token: string,
  key: string,
  response: Response,
): Promise<void> {
  const copy = response.clone()
  const text = await copy.text()
  await query(
    `INSERT INTO bot_idempotency (key, status, body) VALUES ($1, $2, $3)
     ON CONFLICT (key) DO NOTHING`,
    [scopedKey(token, key), copy.status, text || '{}'],
  )
}

function scopedKey(token: string, key: string): string {
  return createHash('sha256')
    .update(token)
    .update('\n')
    .update(key)
    .digest('hex')
}

async function ensureIdempotency(): Promise<void> {
  await query(
    `CREATE TABLE IF NOT EXISTS bot_idempotency (
      key text PRIMARY KEY,
      status integer NOT NULL,
      body text NOT NULL
    )`,
  )
}
