import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { travelFields } from '../bots/travel-fields.ts'
import { listBookings, refreshTravel } from './store.server.ts'
import { drivingKm } from './travel.server.ts'

/**
 * Travel provider logging: an automatic distance remembers which service
 * worked it out (OpenRouteService first, Google Routes only as backup), the
 * record rides the travel cache, and the figure stored on a booking carries
 * it to the desk and the bot API. Same SQLite stub model as the store suites,
 * with fetch replaced so no real service is called.
 */
const db = new DatabaseSync(':memory:')

db.exec(`
CREATE TABLE bookings (
  id integer PRIMARY KEY AUTOINCREMENT,
  slug text NOT NULL UNIQUE,
  partner_one text NOT NULL,
  partner_two text NOT NULL,
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  event_date text NOT NULL,
  stag_date text,
  package_id text NOT NULL,
  with_stag integer NOT NULL DEFAULT 0,
  uplights integer NOT NULL DEFAULT 0,
  venue_km text NOT NULL DEFAULT '[]',
  venue_name text NOT NULL DEFAULT '',
  venue_street text NOT NULL DEFAULT '',
  venue_two_name text NOT NULL DEFAULT '',
  venue_two_street text NOT NULL DEFAULT '',
  sample integer NOT NULL DEFAULT 0,
  status text NOT NULL,
  total_cents integer NOT NULL,
  deposit_cents integer NOT NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  hold_started_on text,
  stag_released integer NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  planning text NOT NULL DEFAULT '',
  portal_passcode text NOT NULL DEFAULT '',
  portal_share text NOT NULL DEFAULT '',
  portal_share_on integer NOT NULL DEFAULT 0
);
CREATE TABLE invoices (
  id integer PRIMARY KEY AUTOINCREMENT,
  slug text NOT NULL UNIQUE,
  booking_id integer NOT NULL UNIQUE,
  status text NOT NULL,
  total_cents integer NOT NULL,
  deposit_cents integer NOT NULL,
  received_cents integer NOT NULL DEFAULT 0
);
CREATE TABLE payments (
  id integer PRIMARY KEY AUTOINCREMENT,
  invoice_id integer NOT NULL,
  cents integer NOT NULL,
  note text NOT NULL DEFAULT ''
)`)

function runSql(sql: string, params: unknown[]): unknown[] {
  const statement = db.prepare(sql)
  if (/^\s*select/i.test(sql)) {
    return statement.all(...(params as never[])) as unknown[]
  }
  statement.run(...(params as never[]))
  return []
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve))

const stub = {
  query: async (sql: string, params: unknown[] = []) => {
    await tick()
    return runSql(sql, params)
  },
  batch: async (statements: { sql: string; params?: unknown[] }[]) =>
    statements.map((statement) => runSql(statement.sql, statement.params ?? [])),
}

const book = {
  idFromName: (name: string) => name,
  get: () => stub,
}

const global = globalThis as { __env__?: unknown }
const previousEnv = global.__env__
global.__env__ = { BOOK: book }

const realFetch = globalThis.fetch
const realOrsKey = process.env.ORS_API_KEY
const realGoogleKey = process.env.GOOGLE_MAPS_API_KEY

after(() => {
  global.__env__ = previousEnv
  globalThis.fetch = realFetch
  if (realOrsKey === undefined) delete process.env.ORS_API_KEY
  else process.env.ORS_API_KEY = realOrsKey
  if (realGoogleKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY
  else process.env.GOOGLE_MAPS_API_KEY = realGoogleKey
  db.close()
})

function reply(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

/** ORS geocodes fine; its directions reply depends on `orsRoute`. */
function fetchWith(orsRoute: 'ok' | 'down'): typeof fetch {
  return async (input) => {
    const url = String(input)
    if (url.startsWith('https://api.openrouteservice.org/geocode/')) {
      return reply({
        features: [
          {
            geometry: { coordinates: [-79.812, 43.258] },
            properties: { layer: 'venue' },
          },
        ],
      })
    }
    if (url.startsWith('https://api.openrouteservice.org/v2/directions/')) {
      return orsRoute === 'ok'
        ? reply({ routes: [{ summary: { distance: 82_400 } }] })
        : reply({ error: { message: 'ORS is down' } }, 500)
    }
    if (url.startsWith('https://routes.googleapis.com/')) {
      return reply({ routes: [{ distanceMeters: 50_000 }] })
    }
    throw new Error(`Unexpected fetch: ${url}`)
  }
}

function keys(ors: boolean, google: boolean) {
  if (ors) process.env.ORS_API_KEY = 'test-ors-key'
  else delete process.env.ORS_API_KEY
  if (google) process.env.GOOGLE_MAPS_API_KEY = 'test-google-key'
  else delete process.env.GOOGLE_MAPS_API_KEY
}

describe('drivingKm provider logging', () => {
  it('an ORS answer records ors, and the cache keeps it', async () => {
    keys(true, false)
    globalThis.fetch = fetchWith('ok')
    const first = await drivingKm('100 Main St, Hamilton, ON')
    assert.deepEqual(first, {
      ok: true,
      km: 82.4,
      cached: false,
      provider: 'ors',
    })
    const second = await drivingKm('100 Main St, Hamilton, ON')
    assert.deepEqual(second, {
      ok: true,
      km: 82.4,
      cached: true,
      provider: 'ors',
    })
  })

  it('a Google fallback records google', async () => {
    keys(true, true)
    globalThis.fetch = fetchWith('down')
    const found = await drivingKm('200 King St, Kitchener, ON')
    assert.deepEqual(found, {
      ok: true,
      km: 50,
      cached: false,
      provider: 'google',
    })
    const cached = await drivingKm('200 King St, Kitchener, ON')
    assert.deepEqual(cached, {
      ok: true,
      km: 50,
      cached: true,
      provider: 'google',
    })
  })
})

describe('the stored booking figure', () => {
  it('carries its provider to the view and the bot fields', async () => {
    keys(true, false)
    globalThis.fetch = fetchWith('ok')
    db.prepare(
      `INSERT INTO bookings (slug, partner_one, partner_two, event_date, package_id,
         venue_street, status, total_cents, deposit_cents)
       VALUES ('travel-provider-test', 'Test', 'Couple', '2027-06-19', 'full',
         '300 Queen St, Cambridge, ON', 'open', 165000, 40000)`,
    ).run()
    const id = Number(
      (
        db
          .prepare('SELECT id FROM bookings WHERE slug = ?')
          .get('travel-provider-test') as { id: number }
      ).id,
    )
    const view = await refreshTravel(id)
    assert.equal(view.travel.source, 'auto')
    assert.equal(view.travel.provider, 'ors')
    assert.equal(view.travel.km, 82.4)
    const stored = db
      .prepare('SELECT travel_provider FROM bookings WHERE id = ?')
      .get(id) as { travel_provider: string }
    assert.equal(stored.travel_provider, 'ors')
    const listed = await listBookings()
    const booking = listed.find((item) => item.id === id)
    assert.equal(booking?.travel.provider, 'ors')
    assert.equal(travelFields(booking!).travelProvider, 'ors')
  })
})
