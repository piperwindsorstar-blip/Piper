/**
 * Cloudflare Worker entry for the production build.
 *
 * Nitro's cloudflare-module preset normally supplies the entry (its
 * runtime handler). vite.config.ts points Nitro at this file for the
 * Cloudflare build only, so the preset handler can be wrapped with
 * Sentry's withSentry: every fetch / scheduled / queue call runs inside
 * Sentry's context and server errors land in Sentry instead of being
 * discovered by a couple hitting them first.
 *
 * The Durable Object export (Book) is unaffected — it comes from
 * exports.cloudflare.ts, which Nitro merges into the same entry.
 */
import * as Sentry from '@sentry/cloudflare'
// Nitro's preset runtime has no published types or package export; it is
// the exact module the preset itself uses as the Worker entry.
// @ts-expect-error untyped internal module
import handler from './node_modules/nitro/dist/presets/cloudflare/runtime/cloudflare-module.mjs'
import { SENTRY_DSN } from './src/lib/analytics.ts'

export default Sentry.withSentry(
  () => ({
    dsn: SENTRY_DSN,
    tracesSampleRate: 0.1,
  }),
  handler,
)
