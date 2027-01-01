import { getRequest } from '@tanstack/react-start/server'

/**
 * Runs work AFTER the response has gone out, for the handlers whose
 * answer must not wait on the work — the sign-in link requests.
 * Their answers are deliberately the same whether or not anything
 * was found (a plan for this hint, an RSVP for this email), and an
 * awaited email send would break that sameness: a real match would
 * answer a full SMTP round trip slower than a miss, and the timing
 * alone would tell a prober the thing exists.
 *
 * On Cloudflare the request carries the runtime's waitUntil (srvx
 * defines it on the request object), which keeps the Worker alive
 * until the work settles. Where there is no waitUntil — local dev,
 * the Node runtime — the process outlives the response anyway, so
 * the floating promise still runs; the catch below keeps a failure
 * from surfacing as an unhandled rejection, and logs it instead.
 * Callers whose sends keep their own durable log (the RSVP mailer
 * writes every attempt to the Desk log) lose nothing by the result
 * going unread here.
 */
export function afterResponse(work: Promise<unknown>, label: string): void {
  const guarded = Promise.resolve(work).catch((error: unknown) => {
    console.error(`afterResponse: ${label} failed`, error)
  })
  const request = getRequest() as Request & {
    waitUntil?: (promise: Promise<unknown>) => void
  }
  if (typeof request.waitUntil === 'function') {
    request.waitUntil(guarded)
  }
}
