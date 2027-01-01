import { createHash, timingSafeEqual } from 'node:crypto'
import {
  deleteCookie,
  getCookie,
  getRequest,
  setCookie,
} from '@tanstack/react-start/server'
import { query } from '../db.server.ts'

const COOKIE = 'piper_couple'

/**
 * The couple cookie holds the plan's slug and a seal made from its passcode,
 * so it only opens after the passcode was typed, and a changed passcode ends
 * every open session.
 *
 * That coupling is DELIBERATE (recorded Dec 15, 2026): sessions are
 * sealed with the portal passcode itself, so re-minting or rotating a
 * passcode invalidates that couple's existing sessions. That is the
 * point — if a passcode ever leaks, rotating it must kill every
 * session it sealed, with no separate session store to sweep. The
 * cost is the mirror image: nobody may rotate a passcode casually,
 * because the couple's open browsers all land back on the gate.
 * Revisit only if passcodes ever gain a life apart from sessions.
 */
function seal(slug: string, passcode: string): string {
  return createHash('sha256')
    .update(`piper-couple:${slug}:${passcode.trim().toUpperCase()}`)
    .digest('hex')
    .slice(0, 32)
}

async function passcodeFor(slug: string): Promise<string> {
  const rows = await query<{ portal_passcode?: string }>(
    'SELECT portal_passcode FROM bookings WHERE slug = $1',
    [slug],
  )
  return (rows.at(0)?.portal_passcode ?? '').trim().toUpperCase()
}

export async function coupleSlugFromCookie(): Promise<string> {
  const raw = getCookie(COOKIE)?.trim() ?? ''
  const cut = raw.lastIndexOf('.')
  if (cut <= 0) return ''
  const slug = raw.slice(0, cut)
  const mark = raw.slice(cut + 1)
  try {
    const passcode = await passcodeFor(slug)
    if (!passcode) return ''
    const want = Buffer.from(seal(slug, passcode))
    const got = Buffer.from(mark)
    return want.length === got.length && timingSafeEqual(want, got) ? slug : ''
  } catch {
    return ''
  }
}

export async function forgetCoupleSlug(): Promise<void> {
  deleteCookie(COOKIE, { path: '/' })
  deleteCookie(PAY_COOKIE, { path: '/' })
}

const HINT_COOKIE = 'piper_couple_hint'

/**
 * Remembers which plan a /c/<slug> link pointed at, without opening it.
 * The passcode screen reads it back to offer "email me a sign-in link" —
 * the slug alone grants nothing; the link still goes to the booking email.
 */
export function noteIntendedSlug(slug: string): void {
  const secure = new URL(getRequest().url).protocol === 'https:'
  setCookie(HINT_COOKIE, slug, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
}

export function intendedSlug(): string {
  return (getCookie(HINT_COOKIE) ?? '').trim()
}

export async function rememberCoupleSlug(slug: string): Promise<void> {
  const passcode = await passcodeFor(slug)
  if (!passcode) throw new Error('This plan has no passcode yet.')
  const secure = new URL(getRequest().url).protocol === 'https:'
  setCookie(COOKIE, `${slug}.${seal(slug, passcode)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
  })
  markPaymentsVerified(slug, passcode, secure)
}

const PAY_COOKIE = 'piper_couple_pay'

/**
 * The Payments page's step-up marker. Signing in (passcode or the
 * emailed link — both end in rememberCoupleSlug) also sets this
 * second cookie, sealed the same way but living only 14 days
 * against the session's 180. The plan link gets forwarded to
 * parents and planners, and a plan left open on a family tablet
 * stays open for months; the money page asks again once this
 * marker lapses, while the rest of the portal never notices.
 * Sealed with the passcode like the session, so rotating a
 * passcode ends these too.
 */
function markPaymentsVerified(
  slug: string,
  passcode: string,
  secure: boolean,
): void {
  setCookie(PAY_COOKIE, `${slug}.${seal(slug, passcode)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  })
}

/** Re-marks this browser as payments-verified after a step-up. */
export async function renewPaymentsVerified(slug: string): Promise<void> {
  const passcode = await passcodeFor(slug)
  if (!passcode) throw new Error('This plan has no passcode yet.')
  const secure = new URL(getRequest().url).protocol === 'https:'
  markPaymentsVerified(slug, passcode, secure)
}

/**
 * The session's slug when this browser is ALSO payments-verified
 * for that same plan, else ''. A marker for another plan, a stale
 * seal, or no marker at all all read as unverified.
 */
export async function paymentsVerifiedSlug(): Promise<string> {
  const slug = await coupleSlugFromCookie()
  if (!slug) return ''
  const raw = getCookie(PAY_COOKIE)?.trim() ?? ''
  const cut = raw.lastIndexOf('.')
  if (cut <= 0 || raw.slice(0, cut) !== slug) return ''
  try {
    const passcode = await passcodeFor(slug)
    if (!passcode) return ''
    const want = Buffer.from(seal(slug, passcode))
    const got = Buffer.from(raw.slice(cut + 1))
    return want.length === got.length && timingSafeEqual(want, got) ? slug : ''
  } catch {
    return ''
  }
}

/** Whether a typed passcode is THIS plan's passcode (the step-up check). */
export async function passcodeMatchesSlug(
  slug: string,
  typed: string,
): Promise<boolean> {
  try {
    const stored = await passcodeFor(slug)
    if (!stored || !typed.trim()) return false
    const want = Buffer.from(seal(slug, stored))
    const got = Buffer.from(seal(slug, typed))
    return want.length === got.length && timingSafeEqual(want, got)
  } catch {
    return false
  }
}
