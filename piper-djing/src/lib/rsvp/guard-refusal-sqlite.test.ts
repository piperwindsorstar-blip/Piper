import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { blankWedding, parseWedding } from './model.ts'
import type { RsvpWedding } from './model.ts'
import {
  RsvpConflictError,
  readRsvp,
  saveCoupleRsvpWedding,
  writeRsvp,
} from './store.server.ts'

/**
 * The overwrite guard's second pass (Dec 16, 2026): the refusal of
 * an UNSTAMPED couple save.
 *
 * The guard's first pass made a couple save that carries its base
 * version safe — but a save that arrived with NO base version fell
 * onto the store's re-read-and-re-apply road, where a stale
 * whole-form payload (the Settings page's is the proven case) is
 * last-writer-wins with extra steps. A device-browser check on the
 * test wedding proved it live: a stale Settings page flipped a
 * checkbox, got "✓ Saved", and overwrote the newer value.
 *
 * The fix is a seam in the store, saveCoupleRsvpWedding — the only
 * road coupleSave (and so all eighteen couple handlers) may take —
 * which refuses a call with no base version outright, the same
 * conflict a stale version earns. These pins hold that refusal at
 * the seam the handlers actually use, and hold the handlers to the
 * seam by source, the way the send-targets suite pins its handlers.
 * The re-apply road itself is untouched: guest replies, system
 * stamps, and the desk still travel it (atomicity-sqlite.test.ts).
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
    partnerOne: 'Guard',
    partnerTwo: 'Trial',
    email: 'guard@example.com',
    eventDate: '2028-06-10',
    venue: 'The Hall',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'GUARD1',
  })
  wedding.paid = true
  await writeRsvp(wedding)
  const stored = await readRsvp(slug)
  assert.ok(stored)
  return stored
}

function rawBody(slug: string): string {
  const row = db
    .prepare('SELECT body FROM rsvp_weddings WHERE slug = ?')
    .get(slug) as { body: string }
  return row.body
}

/**
 * The saveRsvpSetup build, in shape: a whole-form payload parsed
 * over the fresh record. Every Settings field comes from the
 * caller's own snapshot — fields the caller is not "editing" ride
 * along at their snapshot values, which is exactly why a stale
 * whole-form save must never land over a newer record.
 */
function settingsBuild(fields: Record<string, unknown>) {
  return (fresh: RsvpWedding): RsvpWedding | null => {
    const parsed = parseWedding(
      {
        ...fresh,
        ...fields,
        parties: fresh.parties,
        songStatus: fresh.songStatus,
        paid: fresh.paid,
        priceCents: fresh.priceCents,
        priceKind: fresh.priceKind,
        sample: fresh.sample,
        email: fresh.email,
        signInToken: '',
      },
      fresh.slug,
    )
    if (!parsed) return null
    parsed.paid = fresh.paid
    parsed.priceCents = fresh.priceCents
    parsed.priceKind = fresh.priceKind
    parsed.sample = fresh.sample
    parsed.email = fresh.email
    parsed.partnerOne = fresh.partnerOne
    parsed.partnerTwo = fresh.partnerTwo
    parsed.eventDate = fresh.eventDate
    return parsed
  }
}

const SETTINGS_ON = {
  accessMode: 'code',
  inviteCode: 'GUARD1',
  showContact: true,
  contactPhone: '555-0100',
}

const SETTINGS_STALE = {
  accessMode: 'code',
  inviteCode: 'GUARD1',
  showContact: false,
  contactPhone: '',
}

describe('the couple seam refuses what the guard cannot check', () => {
  it('(a) a stale whole-form Settings save conflicts and the newer values stay intact', async () => {
    const wedding = await seed('guard-stale-form')
    // The other load saves first: contact details on, phone set.
    const landed = await saveCoupleRsvpWedding(
      'guard-stale-form',
      { baseVersion: wedding.version, saveId: 'save-newer' },
      settingsBuild(SETTINGS_ON),
    )
    assert.equal(landed.wedding.version, wedding.version + 1)
    assert.equal(landed.wedding.showContact, true)
    // The stale page, still holding the version it loaded at and its
    // own whole-form snapshot, saves over it — the production repro.
    await assert.rejects(
      saveCoupleRsvpWedding(
        'guard-stale-form',
        { baseVersion: wedding.version, saveId: 'save-stale' },
        settingsBuild(SETTINGS_STALE),
      ),
      (error: unknown) => error instanceof RsvpConflictError,
    )
    const stored = await readRsvp('guard-stale-form')
    assert.ok(stored)
    assert.equal(stored.version, wedding.version + 1)
    assert.equal(stored.showContact, true)
    assert.equal(stored.contactPhone, '555-0100')
  })

  it('(b) the same save with NO base version is refused and writes nothing', async () => {
    const wedding = await seed('guard-unstamped')
    const before = rawBody('guard-unstamped')
    // A save id but no version (a caller that half-learned the guard)…
    await assert.rejects(
      saveCoupleRsvpWedding(
        'guard-unstamped',
        { saveId: 'save-unstamped' },
        settingsBuild(SETTINGS_ON),
      ),
      (error: unknown) =>
        error instanceof RsvpConflictError &&
        (error as RsvpConflictError).code === 'RSVP_CONFLICT',
    )
    // …and neither field at all (an older open tab, a direct caller).
    await assert.rejects(
      saveCoupleRsvpWedding('guard-unstamped', {}, settingsBuild(SETTINGS_ON)),
      (error: unknown) => error instanceof RsvpConflictError,
    )
    // Nothing wrote: the stored body is byte-for-byte what it was.
    assert.equal(rawBody('guard-unstamped'), before)
    const stored = await readRsvp('guard-unstamped')
    assert.equal(stored?.version, wedding.version)
    assert.equal(stored?.showContact, false)
  })

  it('a stamped save through the seam still lands normally', async () => {
    const wedding = await seed('guard-stamped')
    const saved = await saveCoupleRsvpWedding(
      'guard-stamped',
      { baseVersion: wedding.version, saveId: 'save-good' },
      settingsBuild(SETTINGS_ON),
    )
    assert.equal(saved.wrote, true)
    assert.equal(saved.wedding.showContact, true)
    assert.equal(saved.wedding.contactPhone, '555-0100')
  })
})

/**
 * (c) Every couple handler refuses an unstamped call. The handlers
 * themselves need the Start request context and cannot be invoked
 * from this harness, so the pin is two-layer, the send-targets way:
 * behaviourally, the seam they all funnel through refuses (above);
 * by source, each of the eighteen handler blocks reaches the record
 * ONLY through coupleSave — none calls a store write directly — and
 * coupleSave itself calls only the refusing seam.
 */
const COUPLE_HANDLERS = [
  'setRsvpTheme',
  'saveRsvpTemplate',
  'saveRsvpInvite',
  'saveRsvpPhoto',
  'clearRsvpPhoto',
  'saveRsvpEmailDesign',
  'saveRsvpGuestList',
  'saveRsvpMeals',
  'saveRsvpDietary',
  'saveRsvpReplyEmail',
  'saveRsvpParty',
  'markRsvpReply',
  'removeRsvpParty',
  'addRsvpTestParty',
  'saveRsvpSetup',
  'saveSongStatus',
  'lockRsvpFinalCount',
  'restoreRsvpHandMark',
] as const

const functionsSource = readFileSync(
  new URL('./rsvp.functions.ts', import.meta.url),
  'utf8',
)

function blockOf(source: string, marker: string): string {
  const start = source.indexOf(marker)
  assert.ok(start >= 0, `${marker} exists`)
  const next = source.indexOf('\nexport const ', start + 1)
  return source.slice(start, next === -1 ? undefined : next)
}

describe('all eighteen couple handlers funnel through the refusing seam', () => {
  for (const name of COUPLE_HANDLERS) {
    it(`${name} saves only through coupleSave`, () => {
      const block = blockOf(functionsSource, `export const ${name} `)
      assert.ok(
        block.includes('coupleSave('),
        `${name} routes its save through coupleSave`,
      )
      assert.ok(
        !block.includes('saveRsvpWedding('),
        `${name} never calls the store's guarded write directly`,
      )
      assert.ok(
        !block.includes('updateRsvpWedding('),
        `${name} never takes the re-apply road directly`,
      )
      assert.ok(
        !block.includes('writeRsvp('),
        `${name} never writes the record directly`,
      )
    })
  }

  it('there are exactly eighteen coupleSave call sites, one per handler', () => {
    const calls = functionsSource.match(/await coupleSave\(/g) ?? []
    assert.equal(calls.length, COUPLE_HANDLERS.length)
  })

  it('coupleSave itself calls the couple seam and nothing looser', () => {
    const start = functionsSource.indexOf('async function coupleSave(')
    assert.ok(start >= 0, 'coupleSave exists')
    const block = functionsSource.slice(start, start + 1400)
    assert.ok(block.includes('saveCoupleRsvpWedding('))
    assert.ok(!block.includes('await saveRsvpWedding('))
  })

  it('the seam in the store refuses an undefined base version', () => {
    const storeSource = readFileSync(
      new URL('./store.server.ts', import.meta.url),
      'utf8',
    )
    const block = blockOf(storeSource, 'export async function saveCoupleRsvpWedding')
    assert.ok(block.includes('opts.baseVersion === undefined'))
    assert.ok(block.includes('RsvpConflictError'))
  })
})
