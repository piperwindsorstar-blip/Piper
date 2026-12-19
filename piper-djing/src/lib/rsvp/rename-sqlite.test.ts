import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { blankWedding } from './model.ts'
import type { RsvpWedding } from './model.ts'
import {
  RsvpConflictError,
  RsvpSlugTakenError,
  readRsvp,
  renameRsvpWedding,
  resolveRsvpSlug,
  updateRsvpWedding,
  writeRsvp,
} from './store.server.ts'

/**
 * Pass G (Dec 17, 2026): the couple-editable site address.
 *
 * A rename is the one couple save that changes the record's own
 * key, so it gets the guard's full treatment at the store seam:
 * unstamped and stale renames are refused and write nothing, a
 * landed rename whose answer was lost is adopted on retry, and the
 * old address stays on the record as an alias that resolves to the
 * wedding forever — another wedding can never claim it, because
 * claiming it means moving a row onto a key the store refuses to
 * hand over twice (and the handler checks aliases before that).
 */
const db = new DatabaseSync(':memory:')

db.exec(`
CREATE TABLE rsvp_weddings (
  slug text PRIMARY KEY,
  email text NOT NULL DEFAULT '',
  paid integer NOT NULL DEFAULT 0,
  sample integer NOT NULL DEFAULT 0,
  price_cents integer NOT NULL DEFAULT 3000,
  body text NOT NULL DEFAULT '{}'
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

after(() => {
  global.__env__ = previousEnv
  db.close()
})

async function seed(slug: string): Promise<RsvpWedding> {
  const wedding = blankWedding({
    slug,
    partnerOne: 'Jess',
    partnerTwo: 'Brett',
    email: 'jess@example.com',
    eventDate: '2028-07-25',
    venue: 'The Hall',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'JESS1',
  })
  wedding.paid = true
  await writeRsvp(wedding)
  const stored = await readRsvp(slug)
  assert.ok(stored)
  return stored
}

describe('renameRsvpWedding', () => {
  it('moves the record and keeps the old address as an alias', async () => {
    const before = await seed('jess-and-brett')
    const saved = await renameRsvpWedding(
      'jess-and-brett',
      { baseVersion: before.version, saveId: 'save-rename-1' },
      'jessica-and-brett',
    )
    assert.equal(saved.wrote, true)
    assert.equal(saved.wedding.slug, 'jessica-and-brett')
    assert.equal(saved.wedding.version, before.version + 1)
    assert.deepEqual(saved.wedding.previousSlugs, ['jess-and-brett'])
    assert.equal(await readRsvp('jess-and-brett'), null)
    const moved = await readRsvp('jessica-and-brett')
    assert.ok(moved)
    assert.equal(moved.partnerOne, 'Jess')
    assert.deepEqual(moved.previousSlugs, ['jess-and-brett'])
  })

  it('resolves current addresses, old addresses, and nothing else', async () => {
    assert.equal(
      await resolveRsvpSlug('jess-and-brett'),
      'jessica-and-brett',
    )
    assert.equal(
      await resolveRsvpSlug('jessica-and-brett'),
      'jessica-and-brett',
    )
    assert.equal(await resolveRsvpSlug('nobody-and-no-one'), null)
    assert.equal(await resolveRsvpSlug('Not An Address'), null)
    assert.equal(await resolveRsvpSlug(''), null)
  })

  it('refuses an unstamped rename and writes nothing', async () => {
    await assert.rejects(
      renameRsvpWedding('jessica-and-brett', {}, 'jb-2028'),
      RsvpConflictError,
    )
    const still = await readRsvp('jessica-and-brett')
    assert.ok(still)
    assert.deepEqual(still.previousSlugs, ['jess-and-brett'])
    assert.equal(await readRsvp('jb-2028'), null)
  })

  it('refuses a stale rename and writes nothing', async () => {
    const current = await readRsvp('jessica-and-brett')
    assert.ok(current)
    // Another save lands first, moving the version on.
    await updateRsvpWedding('jessica-and-brett', (fresh) => ({
      ...fresh,
      venue: 'The Other Hall',
    }))
    await assert.rejects(
      renameRsvpWedding(
        'jessica-and-brett',
        { baseVersion: current.version, saveId: 'save-stale' },
        'jb-2028',
      ),
      RsvpConflictError,
    )
    const still = await readRsvp('jessica-and-brett')
    assert.ok(still)
    assert.equal(still.venue, 'The Other Hall')
    assert.deepEqual(still.previousSlugs, ['jess-and-brett'])
    assert.equal(await readRsvp('jb-2028'), null)
  })

  it('adopts a landed rename whose answer was lost', async () => {
    const current = await readRsvp('jessica-and-brett')
    assert.ok(current)
    const landed = await renameRsvpWedding(
      'jessica-and-brett',
      { baseVersion: current.version, saveId: 'save-lost' },
      'jb-2028',
    )
    assert.equal(landed.wrote, true)
    // The retry arrives at the OLD address, under the same save id.
    const retry = await renameRsvpWedding(
      'jessica-and-brett',
      { baseVersion: current.version, saveId: 'save-lost' },
      'jb-2028',
    )
    assert.equal(retry.adopted, true)
    assert.equal(retry.wrote, false)
    assert.equal(retry.wedding.slug, 'jb-2028')
    assert.equal(retry.wedding.version, landed.wedding.version)
  })

  it('accumulates aliases across renames, and a rename back unlists the address', async () => {
    const current = await readRsvp('jb-2028')
    assert.ok(current)
    assert.deepEqual(current.previousSlugs, [
      'jess-and-brett',
      'jessica-and-brett',
    ])
    assert.equal(await resolveRsvpSlug('jess-and-brett'), 'jb-2028')
    assert.equal(await resolveRsvpSlug('jessica-and-brett'), 'jb-2028')
    // Back to the very first address: it leaves the alias list (it
    // is the address again) and the intermediate one joins it.
    const back = await renameRsvpWedding(
      'jb-2028',
      { baseVersion: current.version, saveId: 'save-back' },
      'jess-and-brett',
    )
    assert.equal(back.wedding.slug, 'jess-and-brett')
    assert.deepEqual(back.wedding.previousSlugs, [
      'jessica-and-brett',
      'jb-2028',
    ])
    assert.equal(await resolveRsvpSlug('jb-2028'), 'jess-and-brett')
    assert.equal(await resolveRsvpSlug('jessica-and-brett'), 'jess-and-brett')
  })

  it("refuses to move onto another wedding's address", async () => {
    await seed('taken-name')
    const current = await readRsvp('jess-and-brett')
    assert.ok(current)
    await assert.rejects(
      renameRsvpWedding(
        'jess-and-brett',
        { baseVersion: current.version, saveId: 'save-clash' },
        'taken-name',
      ),
      RsvpSlugTakenError,
    )
    const still = await readRsvp('jess-and-brett')
    assert.ok(still)
    assert.equal(still.version, current.version)
  })
})

describe('the rename handler, by source', () => {
  const source = readFileSync(
    new URL('./rsvp.functions.ts', import.meta.url),
    'utf8',
  )

  it('renameRsvpSite re-issues the session cookie at the new address', () => {
    const fn = source.slice(source.indexOf('export const renameRsvpSite'))
    assert.match(fn, /rememberRsvpSlug\(saved\.wedding\.slug\)/)
    assert.match(fn, /renameSlugProblem\(/)
  })

  it('saveRsvpSetup pins the stored aliases over any payload', () => {
    assert.match(source, /parsed\.previousSlugs = fresh\.previousSlugs/)
  })

  it('ownedWedding heals a cookie left at an old address', () => {
    const fn = source.slice(
      source.indexOf('async function ownedWedding'),
      source.indexOf('function guardFields'),
    )
    assert.match(fn, /resolveRsvpSlug\(slug\)/)
    assert.match(fn, /rememberRsvpSlug\(canonical\)/)
  })
})
