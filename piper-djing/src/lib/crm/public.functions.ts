import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { travelFromKm } from './travel.ts'
import { drivingKm } from './travel.server.ts'
import { isPackageId, packageName } from './defaults.ts'
import { parseDateRequest, todayInToronto } from './date-request.ts'
import {
  phoneProblem,
  publicDateProblem,
  stagAllowed,
} from './inquiry-checks.ts'
import { emailLetter, emailOwner } from './mail.server.ts'
import { checklistLetter, inquiryConfirmationLetter } from './mail-copy.ts'
import { readPublicSite } from './public-site.server.ts'
import { readGoogleReviews } from './google-reviews.server.ts'
import { listPublicVendors } from './vendors.server.ts'
import { listPublicBrands } from './brands.server.ts'
import {
  createChecklistRequest,
  createDjInterest,
  createEventInquiry,
  createInquiry,
  dateOpen,
  getTerms,
  listPackageOffers,
} from './store.server.ts'
import { pairNames } from './names.ts'

/** "Jordan Biggs" → "Jordan": the confirmation greeting uses first names. */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

export const getPublicSite = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [site, google, brands] = await Promise.all([
      readPublicSite(),
      readGoogleReviews(),
      // Read fresh, so a desk change shows on the next page load.
      listPublicBrands().catch(() => []),
    ])
    return {
      ...site,
      brands,
      // A snapshot cached before this setting existed shows both.
      reviewDisplay: site.reviewDisplay ?? { home: 'both', weddings: 'both' },
      google,
    }
  },
)

/** The vendors page: read-only, visible vendors only, straight from the Book. */
export const getPublicVendors = createServerFn({ method: 'GET' }).handler(
  async () => ({ groups: await listPublicVendors() }),
)

export const getPublicTerms = createServerFn({ method: 'GET' }).handler(
  async () => ({ body: await getTerms() }),
)

export const checkDate = createServerFn({ method: 'POST' })
  .validator((data: { date: string }) => data)
  .handler(async ({ data }) => {
    const open = await dateOpen(data.date)
    return { open }
  })

export const sendDateRequest = createServerFn({ method: 'POST' })
  .validator(
    (data: { date: string; eventType: string; company: string }) => data,
  )
  .handler(async ({ data }) => {
    const parsed = parseDateRequest(data, todayInToronto())
    if (!parsed.ok) return parsed
    if (parsed.silent) return { ok: true as const }
    let open = false
    try {
      open = await dateOpen(parsed.date)
    } catch {
      open = false
    }
    const result = await emailOwner({
      subject: `Date check: ${parsed.eventType} on ${parsed.date}`,
      text: [
        `A couple asked about a ${parsed.eventType.toLowerCase()} on ${parsed.date}.`,
        open
          ? 'The book shows that date as open.'
          : 'The book shows that date as held or blocked.',
      ].join('\n'),
    })
    if (!result.delivered) {
      return {
        ok: false as const,
        error:
          'That request did not send. Email PiperPWeddingDJ@gmail.com and Piper will write back.',
      }
    }
    return { ok: true as const }
  })

export const sendEventInquiry = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      name: string
      email: string
      phone: string
      eventDate: string
      event: string
      venueName?: string
      venueStreet?: string
      referral?: string
      message: string
      company?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    // Honeypot: a filled "company" field means a bot. Fake success, save nothing.
    if (data.company?.trim()) return { ok: true as const, unavailable: false }
    const problem =
      publicDateProblem(data.eventDate, todayInToronto()) ??
      phoneProblem(data.phone, false)
    if (problem) return { ok: false as const, error: problem }
    const result = await createEventInquiry(data)
    if (!result.ok) return result
    // A repeat submit: their inquiry is already on file. No second owner
    // note and no second confirmation — the page tells them itself.
    if (result.alreadyHaveIt) return result
    try {
      await emailOwner({
        subject: `Inquiry from ${data.name.trim()}`,
        text: [
          data.name.trim(),
          data.email.trim(),
          data.phone.trim(),
          `Event: ${data.event.trim()}`,
          `Date: ${data.eventDate}`,
          `Venue: ${[data.venueName?.trim(), data.venueStreet?.trim()].filter(Boolean).join(', ') || 'not given'}`,
          `Referral: ${data.referral?.trim() || 'none'}`,
          'Custom quote: Piper sets the price.',
          `Note: ${data.message.trim()}`,
        ].join('\n'),
      })
    } catch {
      // The lead is already saved. Mail trouble must not hide the inquiry.
    }
    try {
      await emailLetter(
        data.email.trim(),
        inquiryConfirmationLetter({
          names: firstName(data.name),
          eventDate: data.eventDate,
          unavailable: result.unavailable,
        }),
      )
    } catch {
      // The lead is already saved. Mail trouble must not hide the inquiry.
    }
    return result
  })

/**
 * /guest-list-rescue: a Rescue inquiry rides the event-inquiry machinery —
 * the event label lands in the lead's package_id, so the Ladder shows it
 * verbatim as "Guest-List Rescue", and the list size rides in the message.
 * No confirmation letter: the standard letter is wedding-date copy and
 * does not fit. The page confirms, and Piper replies personally.
 */
export const sendRescueInquiry = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      partnerOne: string
      partnerTwo: string
      email: string
      eventDate: string
      catererDate: string
      signOff: string
      listSize: string
      company?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    // Honeypot: a filled "company" field means a bot. Fake success, save nothing.
    if (data.company?.trim()) return { ok: true as const, unavailable: false }
    const problem = publicDateProblem(
      data.eventDate,
      todayInToronto(),
      'The wedding date',
    )
    if (problem) return { ok: false as const, error: problem }
    const catererProblem = publicDateProblem(
      data.catererDate,
      todayInToronto(),
      "The caterer's final-numbers date",
    )
    if (catererProblem) return { ok: false as const, error: catererProblem }
    const signOff = data.signOff.trim().slice(0, 80)
    if (!signOff) {
      return {
        ok: false as const,
        error: 'Add the name to sign the guest emails with.',
      }
    }
    const name = pairNames(data.partnerOne, data.partnerTwo)
    const result = await createEventInquiry({
      name,
      email: data.email,
      phone: '',
      eventDate: data.eventDate,
      event: 'Guest-List Rescue',
      message: [
        `List size: ${data.listSize.trim()}`,
        `Caterer needs final numbers: ${data.catererDate}`,
        `Guest emails sign off as: ${signOff}`,
      ].join('\n'),
    })
    if (!result.ok) return result
    // A repeat submit: their inquiry is already on file. No second owner note.
    if (result.alreadyHaveIt) return result
    try {
      await emailOwner({
        subject: `Inquiry from ${name}`,
        text: [
          name,
          data.email.trim(),
          'Event: Guest-List Rescue',
          `Date: ${data.eventDate}`,
          `List size: ${data.listSize.trim()}`,
          `Caterer needs final numbers: ${data.catererDate}`,
          `Guest emails sign off as: ${signOff}`,
        ].join('\n'),
      })
    } catch {
      // The lead is already saved. Mail trouble must not hide the inquiry.
    }
    return result
  })

/**
 * /for-djs: a DJ registering interest in licensing the planning portal.
 * The lead lands in the Ladder under its own service label (see
 * createDjInterest) — no wedding date, no confirmation letter; the page
 * confirms, and Piper writes back himself when the first group opens.
 */
export const sendDjInterest = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      name: string
      business: string
      area: string
      email: string
      weddingsPerYear: string
      company?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    // Honeypot: a filled "company" field means a bot. Fake success, save nothing.
    if (data.company?.trim()) return { ok: true as const }
    if (!data.name.trim()) {
      return {
        ok: false as const,
        error: 'Add your name, so I know who I’m writing back to.',
      }
    }
    if (!data.area.trim()) {
      return {
        ok: false as const,
        error:
          'Add the city or area you cover — the portal only goes to DJs outside Brantford & Brant County.',
      }
    }
    if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) {
      return {
        ok: false as const,
        error: 'That email doesn’t look right — check it and try again.',
      }
    }
    const result = await createDjInterest({
      name: data.name,
      business: data.business,
      area: data.area,
      email: data.email,
      weddingsPerYear: data.weddingsPerYear,
    })
    if (!result.ok) return result
    // A repeat submit: they're already on the list. No second owner note.
    if (result.alreadyHaveIt) return result
    try {
      await emailOwner({
        subject: `Portal interest from ${data.name.trim()}`,
        text: [
          data.name.trim(),
          data.email.trim(),
          'Service: Portal for DJs — interest',
          `Business: ${data.business.trim() || 'not given'}`,
          `Area: ${data.area.trim()}`,
          `Weddings a year: ${data.weddingsPerYear.trim() || 'not given'}`,
        ].join('\n'),
      })
    } catch {
      // The lead is already saved. Mail trouble must not hide it.
    }
    return result
  })

/**
 * /guest-list-rescue: the free RSVP Chase Checklist. One email field —
 * the lead lands in the Ladder under its own service label (see
 * createChecklistRequest), the checklist goes out by email with a
 * download link (the mail system carries text attachments only), and
 * Piper gets the usual owner note. No GA generate_lead fires for a
 * checklist download — same call as the /for-djs interest form.
 */
export const sendChecklistRequest = createServerFn({ method: 'POST' })
  .validator((data: { email: string; company?: string }) => data)
  .handler(async ({ data }) => {
    // Honeypot: a filled "company" field means a bot. Fake success, save nothing.
    if (data.company?.trim()) return { ok: true as const }
    if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) {
      return {
        ok: false as const,
        error: 'That email doesn’t look right — check it and try again.',
      }
    }
    const result = await createChecklistRequest({ email: data.email })
    if (!result.ok) return result
    // A repeat download: they're already on the list. No second owner
    // note and no second email — the page tells them it's on its way.
    if (result.alreadyHaveIt) return result
    try {
      await emailOwner({
        subject: 'Checklist download from the Rescue page',
        text: [
          data.email.trim(),
          'Service: RSVP Chase Checklist',
          'Asked for the free RSVP Chase Checklist on /guest-list-rescue.',
        ].join('\n'),
      })
    } catch {
      // The lead is already saved. Mail trouble must not hide it.
    }
    try {
      await emailLetter(data.email.trim(), checklistLetter())
    } catch {
      // The lead is already saved. Mail trouble must not hide it.
    }
    return result
  })

export const sendInquiry = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      partnerOne: string
      partnerTwo: string
      email: string
      phone: string
      eventDate: string
      packageId: string
      withStag: boolean
      stagDate: string
      message: string
      venueName: string
      venueStreet: string
      venueTwoName: string
      venueTwoStreet: string
      referral: string
      company?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    // Honeypot: a filled "company" field means a bot. Fake success, save nothing.
    if (data.company?.trim()) return { ok: true as const, unavailable: false }
    const today = todayInToronto()
    const problem =
      publicDateProblem(data.eventDate, today, 'The wedding date') ??
      (data.withStag && !stagAllowed(data.packageId)
        ? 'A stag and doe on its own date goes with The Main Event.'
        : null) ??
      (data.withStag && data.stagDate
        ? publicDateProblem(data.stagDate, today, 'The stag and doe date')
        : null) ??
      phoneProblem(data.phone, false)
    if (problem) return { ok: false as const, error: problem }
    const result = await createInquiry({
      ...data,
      stagDate: data.stagDate || null,
    })
    if (!result.ok) return result
    // A repeat submit: their inquiry is already on file. No second owner
    // note and no second confirmation — the page tells them itself.
    if (result.alreadyHaveIt) return result
    const offers = await listPackageOffers()
    const packageLabel =
      offers.find((item) => item.id === data.packageId)?.name ??
      (isPackageId(data.packageId)
        ? packageName(data.packageId)
        : data.packageId)
    const stag = data.withStag
      ? `Yes${data.stagDate ? `, ${data.stagDate}` : ''}`
      : 'No'
    try {
      await emailOwner({
        subject: `Inquiry from ${pairNames(data.partnerOne, data.partnerTwo)}`,
        text: [
          `${pairNames(data.partnerOne, data.partnerTwo)}`,
          data.email.trim(),
          data.phone.trim(),
          `Wedding date: ${data.eventDate}`,
          `Package: ${packageLabel}`,
          `Stag and doe: ${stag}`,
          `Venue: ${data.venueName.trim() || 'not booked yet'}`,
          data.venueStreet.trim() ? `Venue street: ${data.venueStreet.trim()}` : '',
          data.venueTwoName.trim()
            ? `Second venue: ${data.venueTwoName.trim()} (${data.venueTwoStreet.trim()})`
            : '',
          data.referral.trim() ? `Referred by: ${data.referral.trim()}` : '',
          `Note: ${data.message.trim()}`,
        ].join('\n'),
      })
    } catch {
      // The lead is already saved. Mail trouble must not hide the inquiry.
    }
    try {
      await emailLetter(
        data.email.trim(),
        inquiryConfirmationLetter({
          names: pairNames(
            firstName(data.partnerOne),
            firstName(data.partnerTwo),
          ),
          eventDate: data.eventDate,
          unavailable: result.unavailable,
        }),
      )
    } catch {
      // The lead is already saved. Mail trouble must not hide the inquiry.
    }
    return result
  })

const travelAsks = new Map<string, number[]>()

/** 30 travel look-ups a minute per visitor is plenty for typing an address. */
function travelAllowed(): boolean {
  let ip = 'local'
  try {
    const request = getRequest()
    ip =
      (request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for') ||
        'local').split(',')[0]?.trim() || 'local'
  } catch {
    // No request (tests): allow.
  }
  const now = Date.now()
  const recent = (travelAsks.get(ip) ?? []).filter((at) => now - at < 60_000)
  if (recent.length >= 30) return false
  recent.push(now)
  travelAsks.set(ip, recent)
  return true
}

/**
 * /book: the travel fee for the venue address the couple typed. Only the
 * fee and tier go back; the distance from home is not shown publicly.
 */
export const estimateTravel = createServerFn({ method: 'POST' })
  .validator((data: { address?: unknown; packageId?: unknown }) => ({
    address: typeof data.address === 'string' ? data.address.trim().slice(0, 200) : '',
    packageId:
      typeof data.packageId === 'string' && isPackageId(data.packageId)
        ? data.packageId
        : 'full',
  }))
  .handler(async ({ data }) => {
    if (!data.address) return { ok: false as const, reason: 'no-address' as const }
    if (!travelAllowed()) return { ok: false as const, reason: 'busy' as const }
    const found = await drivingKm(data.address)
    if (!found.ok) {
      return {
        ok: false as const,
        reason: found.reason === 'not-found' ? ('not-found' as const) : ('unavailable' as const),
      }
    }
    const figure = travelFromKm(found.km, data.packageId)
    return {
      ok: true as const,
      feeCents: figure.feeCents ?? 0,
      tier: figure.tier,
      hotel: figure.hotel,
    }
  })
