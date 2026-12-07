/**
 * Google Analytics 4 (gtag.js) helpers.
 *
 * The tag itself is injected from the root route head (see routes/__root.tsx).
 * These helpers are safe to call anywhere: they no-op during SSR and when
 * the tag has not loaded, so a blocked or slow tag never breaks the site.
 */

export const GA_MEASUREMENT_ID = 'G-4DCWKNKJYX'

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
