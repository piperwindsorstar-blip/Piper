import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { coupleRegistryUrl } from './store.server.ts'

/**
 * The guest page's registry link crosses from the RSVP record into the
 * CRM bookings table (the plan lives there), so it is driven through a
 * SQLite-backed stub like the live Book — the same dialect care as the
 * couple-questions suite.
 */
const db = new DatabaseSync(':memory:')

db.exec(`
CREATE TABLE bookings (
  slug text PRIMARY KEY,
  partner_one text NOT NULL DEFAULT '',
  partner_two text NOT NULL DEFAULT '',
  event_date text NOT NULL DEFAULT '',
  sample integer NOT NULL DEFAULT 0,
  planning text NOT NULL DEFAULT ''
)`)

function addBooking(
  slug: string,
  one: string,
  two: string,
  date: string,
  sample: number,
  planning: string,
) {
  db.prepare(
    `INSERT INTO bookings (slug, partner_one, partner_two, event_date, sample, planning)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(slug, one, two, date, sample, planning)
}

addBooking(
  'real-booking',
  'Tester',
  'Vows',
  '2027-06-19',
  0,
  JSON.stringify({
    registryUrl: 'https://www.zola.com/registry/vowsandtester',
  }),
)
addBooking(
  'sample-booking',
  'Sample',
  'Pair',
  '2027-06-20',
  1,
  JSON.stringify({ registryUrl: 'https://example.com/sample-registry' }),
)
addBooking(
  'bad-link-booking',
  'Pat',
  'Sam',
  '2027-07-01',
  0,
  JSON.stringify({ registryUrl: 'javascript:alert(1)' }),
)
addBooking('no-plan-booking', 'Jo', 'Alex', '2027-08-01', 0, '')

const stub = {
  query: async (sql: string, params: unknown[] = []) => {
    const statement = db.prepare(sql)
    if (/^\s*select/i.test(sql)) {
      return statement.all(...(params as never[])) as unknown[]
    }
    statement.run(...(params as never[]))
    return []
  },
}

const book = {
  idFromName: (name: string) => name,
  get: () => stub,
}

const global = globalThis as { __env__?: unknown }
const previousEnv = global.__env__
global.__env__ = { BOOK: book }

after(() => {
  global.__env__ = previousEnv
  db.close()
})

const wedding = {
  partnerOne: 'Vows',
  partnerTwo: 'Tester',
  eventDate: '2027-06-19',
  registryUrl: '',
}

describe('couple registry link on the SQLite book (live dialect)', () => {
  it('falls back to the matched booking’s plan when the wedding has none', async () => {
    assert.equal(
      await coupleRegistryUrl(wedding),
      'https://www.zola.com/registry/vowsandtester',
    )
  })

  it('the wedding’s own link wins over the booking plan’s', async () => {
    assert.equal(
      await coupleRegistryUrl({
        ...wedding,
        registryUrl: 'https://www.amazon.ca/wedding/registry/OWN',
      }),
      'https://www.amazon.ca/wedding/registry/OWN',
    )
  })

  it('the wedding’s own link shows with no booking behind it at all', async () => {
    assert.equal(
      await coupleRegistryUrl({
        partnerOne: 'Solo',
        partnerTwo: 'Standalone',
        eventDate: '2027-10-02',
        registryUrl: 'https://www.zola.com/registry/solo',
      }),
      'https://www.zola.com/registry/solo',
    )
  })

  it('a wedding value that is not a web address renders nothing — no fallback resurrection', async () => {
    assert.equal(
      await coupleRegistryUrl({
        ...wedding,
        registryUrl: 'javascript:alert(1)',
      }),
      '',
    )
    assert.equal(
      await coupleRegistryUrl({
        ...wedding,
        registryUrl: 'zola.com/registry/no-scheme',
      }),
      '',
    )
  })

  it('a sample booking alone never surfaces a link', async () => {
    assert.equal(
      await coupleRegistryUrl({
        partnerOne: 'Sample',
        partnerTwo: 'Pair',
        eventDate: '2027-06-20',
        registryUrl: '',
      }),
      '',
    )
  })

  it('a stored plan value that is not a web address renders nothing', async () => {
    assert.equal(
      await coupleRegistryUrl({
        partnerOne: 'Pat',
        partnerTwo: 'Sam',
        eventDate: '2027-07-01',
        registryUrl: '',
      }),
      '',
    )
  })

  it('no plan, or no matching booking, means no link', async () => {
    assert.equal(
      await coupleRegistryUrl({
        partnerOne: 'Jo',
        partnerTwo: 'Alex',
        eventDate: '2027-08-01',
        registryUrl: '',
      }),
      '',
    )
    assert.equal(
      await coupleRegistryUrl({
        partnerOne: 'Nobody',
        partnerTwo: 'Here',
        eventDate: '2027-09-01',
        registryUrl: '',
      }),
      '',
    )
  })
})
