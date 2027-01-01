/**
 * Client-side monitoring: Sentry error tracking and PostHog analytics.
 *
 * Started once from the router (see src/router.tsx) in the browser only.
 * Both libraries load lazily so the server bundle never executes them.
 *
 * Privacy defaults, deliberate and not to be relaxed casually:
 * - PostHog session recording is OFF — the portal and RSVP pages carry
 *   couples' personal data and must never be recorded.
 * - Autocapture is dropped entirely on sensitive paths (portal, Desk,
 *   RSVP manage/guest pages, payment and share links), and pageview URLs
 *   there are stripped to their section so a sign-in token in a URL can
 *   never leave the site. Sentry breadcrumb URLs get the same treatment.
 */

import {
  POSTHOG_HOST,
  POSTHOG_KEY,
  SENTRY_DSN,
  isSensitivePath,
  sanitizeUrl,
} from './analytics.ts'
import type { CaptureResult } from 'posthog-js'

let started = false

function scrubPosthogEvent(event: CaptureResult | null): CaptureResult | null {
  if (!event?.properties) return event
  const current = event.properties.$current_url
  if (typeof current !== 'string') return event
  let pathname = ''
  try {
    pathname = new URL(current).pathname
  } catch {
    return event
  }
  if (!isSensitivePath(pathname)) return event
  if (event.event === '$autocapture') return null
  event.properties.$current_url = sanitizeUrl(current)
  if (typeof event.properties.$pathname === 'string') {
    event.properties.$pathname = sanitizeUrl(
      `https://piperpweddingdj.services${event.properties.$pathname}`,
    ).replace('https://piperpweddingdj.services', '')
  }
  const referrer = event.properties.$referrer
  if (typeof referrer === 'string' && referrer) {
    event.properties.$referrer = sanitizeUrl(referrer)
  }
  return event
}

export function initMonitoring(): void {
  if (started || typeof window === 'undefined') return
  started = true
  void Promise.all([import('@sentry/react'), import('posthog-js')])
    .then(([Sentry, posthogModule]) => {
      Sentry.init({
        dsn: SENTRY_DSN,
        tracesSampleRate: 0.1,
        integrations: [Sentry.browserTracingIntegration()],
        beforeBreadcrumb: (breadcrumb) => {
          if (breadcrumb.data) {
            for (const key of ['from', 'to', 'url'] as const) {
              const value = breadcrumb.data[key]
              if (typeof value === 'string') {
                breadcrumb.data[key] = sanitizeUrl(
                  value.startsWith('http')
                    ? value
                    : `https://piperpweddingdj.services${value}`,
                ).replace('https://piperpweddingdj.services', '')
              }
            }
          }
          return breadcrumb
        },
      })
      posthogModule.default.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        capture_pageview: true,
        capture_pageleave: true,
        disable_session_recording: true,
        before_send: scrubPosthogEvent,
      })
    })
    .catch(() => {
      // Monitoring must never break the site; a blocked or failed library
      // simply means no events are sent.
    })
}
