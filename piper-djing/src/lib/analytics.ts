/**
 * Google Analytics 4 (gtag.js) helpers.
 *
 * The tag itself is injected from the root route head (see routes/__root.tsx).
 * These helpers are safe to call anywhere: they no-op during SSR and when
 * the tag has not loaded, so a blocked or slow tag never breaks the site.
 */

export const GA_MEASUREMENT_ID = 'G-4DCWKNKJYX'

/**
 * Sentry (error tracking) and PostHog (product analytics) project keys.
 * Both are publishable client keys by design — the Sentry DSN and the
 * PostHog project key are meant to ship in client code, so they live here
 * as plain constants rather than secrets. Initialisation lives in
 * src/lib/monitoring.ts (client) and entry.cloudflare.ts (server).
 */
export const SENTRY_DSN =
  'https://21424e9c0385468c18a03177b75e4e15@o4512609278951424.ingest.us.sentry.io/4512609280983040'
export const POSTHOG_KEY = 'phc_kr9NoXfqESADChoKEyQDX9n5Q6avspJrTYRSQqzFJCTQ'
export const POSTHOG_HOST = 'https://us.i.posthog.com'

/**
 * Paths that carry a couple's private data or a secret token: the planning
 * portal (sign-in and share links carry tokens), the Desk, RSVP manage and
 * guest reply pages, payment return, and share links. Monitoring tools must
 * never record the tail of these URLs or what a visitor clicks on them.
 */
const SENSITIVE_PATH =
  /^\/(portal|desk|pay|share|c|p)(\/|$)|\/rsvp\/(manage|open)(\/|$)|\/rsvp\/[^/]+/

export function isSensitivePath(pathname: string): boolean {
  return SENSITIVE_PATH.test(pathname)
}

/** Strip the private tail off a sensitive URL, keeping only its section. */
export function sanitizeUrl(raw: string): string {
  try {
    const url = new URL(raw)
    if (!isSensitivePath(url.pathname)) return raw
    const section = url.pathname.split('/').filter(Boolean)[0] ?? ''
    return `${url.origin}/${section}/*`
  } catch {
    return raw
  }
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
  }
}

/** Fire a GA4 event. No-op on the server or when gtag is unavailable. */
export function trackEvent(
  name: string,
  params?: Record<string, string | number | boolean>,
): void {
  if (typeof window === 'undefined') return
  window.gtag?.('event', name, params)
}
