import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { applyHousehold, blankWedding, mealOptions } from './model.ts'
import type { HouseholdPatch, RsvpParty, RsvpWedding } from './model.ts'
import {
  RsvpConflictError,
  readRsvp,
  saveCoupleRsvpWedding,
  saveRsvpWedding,
  updateRsvpWedding,
  writeRsvp,
} from './store.server.ts'

/**
 * The RSVP overwrite guard's atomicity, proven against the live
 * dialect — the planning portal's plan-atomicity harness, pointed at
 * the wedding record. The Book stub models the Durable Object
 * exactly: `query` yields to the event loop before it runs (separate
 * calls interleave freely), `batch` runs synchronously (nothing
 * slips between a compare-and-swap and its read-back).
 *
 * Before the guard, every writer read the record, mutated its copy,
 * and upserted the whole body: two partners on two phones were
 * last-writer-wins, and a couple save could silently erase a guest
 * reply that landed mid-edit (and the other way round). These races
 * are the regression test for that.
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

function guest(id: string, firstName: string): RsvpParty['guests'][number] {
  return {
    id,
    firstName,
    lastName: 'Tester',
    altNames: [],
    isChild: false,
    isPlusOne: false,
    plusOneAllowed: false,
    plusOneOf: '',
    replies: {},
    meal: '',
    dietary: [],
    dietaryNote: '',
    songTitle: '',
    songArtist: '',
  }
}

function party(id: string, token: string, guestId: string): RsvpParty {
  return {
    id,
    name: `Party ${id}`,
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token,
    lastRepliedAt: '',
    phoneReply: false,
    isTest: false,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    lateReplyAt: '',
    replyRevision: 0,
    draftReply: null,
    plusOneAllowed: false,
    eventIds: ['ceremony'],
    guests: [guest(guestId, 'Guest')],
  }
}

async function seed(slug: string): Promise<RsvpWedding> {
  const wedding = blankWedding({
    slug,
    partnerOne: 'Race',
    partnerTwo: 'Test',
    email: 'race@example.com',
    eventDate: '2028-06-10',
    venue: 'The Hall',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'RACE1',
  })
  wedding.paid = true
  wedding.parties = [
    party('party-a', 'token-a', 'guest-a'),
    party('party-b', 'token-b', 'guest-b'),
  ]
  await writeRsvp(wedding)
  const stored = await readRsvp(slug)
  assert.ok(stored)
  return stored
}

/** A guest reply, written the way saveHouseholdReply writes it. */
async function guestReply(
  slug: string,
  token: string,
  guestId: string,
): Promise<void> {
  const current = await readRsvp(slug)
  assert.ok(current)
  const patch: HouseholdPatch = {
    email: '',
    note: '',
    final: true,
    today: '2028-05-01',
    now: '2028-05-01T12:00:00.000Z',
    guests: [
      {
        id: guestId,
        replies: { ceremony: 'attending' },
        // The ceremony asks for a dinner choice; pick the first one
        // the wedding offers, the way the guest page would.
        meal: mealOptions(current)[0] ?? '',
        dietary: [],
        dietaryNote: '',
        song: '',
        plusOneName: '',
      },
    ],
    removePlusOneIds: [],
    addPlusOne: null,
  }
  const saved = await saveRsvpWedding(slug, {}, (fresh) => {
    const applied = applyHousehold(fresh, token, patch)
    return applied.ok ? applied.wedding : null
  })
  assert.equal(saved.wrote, true)
}

function replyOf(wedding: RsvpWedding, partyId: string): string {
  const found = wedding.parties.find((item) => item.id === partyId)
  assert.ok(found)
  return found.lastRepliedAt
}

describe('rsvp overwrite guard', () => {
  it('creation starts at version 1 and a guarded save increments it', async () => {
    const wedding = await seed('race-create')
    assert.equal(wedding.version, 1)
    const saved = await saveRsvpWedding(
      'race-create',
      { baseVersion: 1, saveId: 'save-one' },
      (fresh) => ({ ...fresh, venue: 'The Barn' }),
    )
    assert.equal(saved.wedding.version, 2)
    assert.equal(saved.wedding.venue, 'The Barn')
    assert.equal(saved.wedding.lastSaveId, 'save-one')
    const stored = await readRsvp('race-create')
    assert.equal(stored?.version, 2)
    assert.equal(stored?.venue, 'The Barn')
  })

  it('two couple sessions interleaved: the second conflicts, the first writer’s data intact', async () => {
    const wedding = await seed('race-couple')
    const base = wedding.version
    const first = saveRsvpWedding(
      'race-couple',
      { baseVersion: base, saveId: 'save-a' },
      (fresh) => ({ ...fresh, venue: 'First phone venue' }),
    )
    const second = saveRsvpWedding(
      'race-couple',
      { baseVersion: base, saveId: 'save-b' },
      (fresh) => ({ ...fresh, venue: 'Second phone venue' }),
    )
    const [a, b] = await Promise.allSettled([first, second])
    const landed = [a, b].filter((r) => r.status === 'fulfilled')
    const refused = [a, b].filter((r) => r.status === 'rejected')
    assert.equal(landed.length, 1)
    assert.equal(refused.length, 1)
    const reason = (refused[0] as PromiseRejectedResult).reason
    assert.ok(reason instanceof RsvpConflictError)
    assert.equal((reason as RsvpConflictError).code, 'RSVP_CONFLICT')
    const stored = await readRsvp('race-couple')
    assert.equal(stored?.version, base + 1)
    assert.ok(
      stored?.venue === 'First phone venue' ||
        stored?.venue === 'Second phone venue',
    )
    // The winner's venue is the one that landed; nothing half-written.
    const winner = (landed[0] as PromiseFulfilledResult<{ wedding: RsvpWedding }>).value.wedding
    assert.equal(stored?.venue, winner.venue)
  })

  it('a stale couple save after another save conflicts instead of overwriting', async () => {
    const wedding = await seed('race-stale')
    await saveRsvpWedding(
      'race-stale',
      { baseVersion: wedding.version, saveId: 'save-new' },
      (fresh) => ({ ...fresh, venue: 'New venue' }),
    )
    await assert.rejects(
      saveRsvpWedding(
        'race-stale',
        { baseVersion: wedding.version, saveId: 'save-old' },
        (fresh) => ({ ...fresh, venue: 'Stale venue' }),
      ),
      (error: unknown) => error instanceof RsvpConflictError,
    )
    const stored = await readRsvp('race-stale')
    assert.equal(stored?.venue, 'New venue')
  })

  it('couple save vs guest reply, guest first: the reply survives and the couple save conflicts, then lands on retry', async () => {
    const wedding = await seed('race-guest-first')
    const base = wedding.version
    const reply = guestReply('race-guest-first', 'token-a', 'guest-a')
    const couple = saveRsvpWedding(
      'race-guest-first',
      { baseVersion: base, saveId: 'save-couple' },
      (fresh) => ({ ...fresh, venue: 'Couple venue' }),
    )
    const [replyResult, coupleResult] = await Promise.allSettled([
      reply,
      couple,
    ])
    assert.equal(replyResult.status, 'fulfilled')
    let stored = await readRsvp('race-guest-first')
    assert.ok(stored)
    assert.notEqual(replyOf(stored, 'party-a'), '')
    if (coupleResult.status === 'rejected') {
      // The couple's stale save was refused rather than allowed to
      // erase the reply; saving again from the fresh version lands
      // with the reply still in place.
      assert.ok(
        (coupleResult as PromiseRejectedResult).reason instanceof
          RsvpConflictError,
      )
      await saveRsvpWedding(
        'race-guest-first',
        { baseVersion: stored.version, saveId: 'save-couple-2' },
        (fresh) => ({ ...fresh, venue: 'Couple venue' }),
      )
      stored = await readRsvp('race-guest-first')
      assert.ok(stored)
    }
    assert.equal(stored.venue, 'Couple venue')
    assert.notEqual(replyOf(stored, 'party-a'), '')
  })

  it('couple save vs guest reply, couple first: the reply re-applies onto the saved record', async () => {
    const wedding = await seed('race-couple-first')
    const base = wedding.version
    const couple = saveRsvpWedding(
      'race-couple-first',
      { baseVersion: base, saveId: 'save-couple' },
      (fresh) => ({ ...fresh, venue: 'Couple venue' }),
    )
    const reply = guestReply('race-couple-first', 'token-b', 'guest-b')
    const [coupleResult, replyResult] = await Promise.allSettled([
      couple,
      reply,
    ])
    assert.equal(replyResult.status, 'fulfilled')
    let stored = await readRsvp('race-couple-first')
    assert.ok(stored)
    assert.notEqual(replyOf(stored, 'party-b'), '')
    if (coupleResult.status === 'rejected') {
      await saveRsvpWedding(
        'race-couple-first',
        { baseVersion: stored.version, saveId: 'save-couple-2' },
        (fresh) => ({ ...fresh, venue: 'Couple venue' }),
      )
      stored = await readRsvp('race-couple-first')
      assert.ok(stored)
    }
    assert.equal(stored.venue, 'Couple venue')
    assert.notEqual(replyOf(stored, 'party-b'), '')
  })

  it('two guest replies interleaved: both survive', async () => {
    await seed('race-guests')
    await Promise.all([
      guestReply('race-guests', 'token-a', 'guest-a'),
      guestReply('race-guests', 'token-b', 'guest-b'),
    ])
    const stored = await readRsvp('race-guests')
    assert.ok(stored)
    assert.notEqual(replyOf(stored, 'party-a'), '')
    assert.notEqual(replyOf(stored, 'party-b'), '')
  })

  it('a Desk write racing a couple save: neither is lost', async () => {
    const wedding = await seed('race-desk')
    const base = wedding.version
    const desk = updateRsvpWedding('race-desk', (fresh) => ({
      ...fresh,
      replyEmail: 'desk@example.com',
    }))
    const couple = saveRsvpWedding(
      'race-desk',
      { baseVersion: base, saveId: 'save-couple' },
      (fresh) => ({ ...fresh, venue: 'Couple venue' }),
    )
    const [deskResult, coupleResult] = await Promise.allSettled([desk, couple])
    assert.equal(deskResult.status, 'fulfilled')
    let stored = await readRsvp('race-desk')
    assert.ok(stored)
    assert.equal(stored.replyEmail, 'desk@example.com')
    if (coupleResult.status === 'rejected') {
      await saveRsvpWedding(
        'race-desk',
        { baseVersion: stored.version, saveId: 'save-couple-2' },
        (fresh) => ({ ...fresh, venue: 'Couple venue' }),
      )
      stored = await readRsvp('race-desk')
      assert.ok(stored)
    }
    assert.equal(stored.venue, 'Couple venue')
    assert.equal(stored.replyEmail, 'desk@example.com')
  })

  it('a legacy record with no version field reads as base 0 and its first guarded write lands as 1', async () => {
    const wedding = await seed('race-legacy')
    // Rewrite the stored body the way a pre-guard record looks.
    const raw = db
      .prepare('SELECT body FROM rsvp_weddings WHERE slug = ?')
      .get('race-legacy') as { body: string }
    const body = JSON.parse(raw.body) as Record<string, unknown>
    delete body.version
    delete body.lastSaveId
    db.prepare('UPDATE rsvp_weddings SET body = ? WHERE slug = ?').run(
      JSON.stringify(body),
      'race-legacy',
    )
    const legacy = await readRsvp('race-legacy')
    assert.ok(legacy)
    assert.equal(legacy.version, 0)
    assert.equal(legacy.lastSaveId, '')
    const saved = await saveRsvpWedding(
      'race-legacy',
      { baseVersion: 0, saveId: 'save-legacy' },
      (fresh) => ({ ...fresh, venue: 'Legacy venue' }),
    )
    assert.equal(saved.wedding.version, 1)
    // A second writer still holding the legacy base conflicts.
    await assert.rejects(
      saveRsvpWedding(
        'race-legacy',
        { baseVersion: 0, saveId: 'save-legacy-2' },
        (fresh) => ({ ...fresh, venue: 'Other venue' }),
      ),
      (error: unknown) => error instanceof RsvpConflictError,
    )
    const stored = await readRsvp('race-legacy')
    assert.equal(stored?.venue, 'Legacy venue')
    assert.equal(wedding.slug, stored?.slug)
  })

  it('a save whose response was lost is adopted by its save id, not refused', async () => {
    const wedding = await seed('race-adopt')
    const landed = await saveRsvpWedding(
      'race-adopt',
      { baseVersion: wedding.version, saveId: 'save-lost' },
      (fresh) => ({ ...fresh, venue: 'Landed venue' }),
    )
    // The same save retried with the same id and the same base, as
    // the autosave does when the first response never arrived.
    const adopted = await saveRsvpWedding(
      'race-adopt',
      { baseVersion: wedding.version, saveId: 'save-lost' },
      (fresh) => ({ ...fresh, venue: 'Landed venue' }),
    )
    assert.equal(adopted.adopted, true)
    assert.equal(adopted.wedding.version, landed.wedding.version)
    const stored = await readRsvp('race-adopt')
    assert.equal(stored?.version, landed.wedding.version)
    assert.equal(stored?.venue, 'Landed venue')
  })

  it('guest reply vs couple save through the couple seam, guest first: the reply survives', async () => {
    // The handlers' own road (saveCoupleRsvpWedding) racing the
    // guest road (the re-apply save the reply helper drives): the
    // seam's stricter entry rule changes nothing about the race —
    // the reply is never eaten, and the refused couple save lands
    // on its retry at the fresh version with the reply in place.
    const wedding = await seed('race-seam-guest-first')
    const base = wedding.version
    const reply = guestReply('race-seam-guest-first', 'token-a', 'guest-a')
    const couple = saveCoupleRsvpWedding(
      'race-seam-guest-first',
      { baseVersion: base, saveId: 'save-seam' },
      (fresh) => ({ ...fresh, venue: 'Couple venue' }),
    )
    const [replyResult, coupleResult] = await Promise.allSettled([
      reply,
      couple,
    ])
    assert.equal(replyResult.status, 'fulfilled')
    let stored = await readRsvp('race-seam-guest-first')
    assert.ok(stored)
    assert.notEqual(replyOf(stored, 'party-a'), '')
    if (coupleResult.status === 'rejected') {
      assert.ok(
        (coupleResult as PromiseRejectedResult).reason instanceof
          RsvpConflictError,
      )
      await saveCoupleRsvpWedding(
        'race-seam-guest-first',
        { baseVersion: stored.version, saveId: 'save-seam-2' },
        (fresh) => ({ ...fresh, venue: 'Couple venue' }),
      )
      stored = await readRsvp('race-seam-guest-first')
      assert.ok(stored)
    }
    assert.equal(stored.venue, 'Couple venue')
    assert.notEqual(replyOf(stored, 'party-a'), '')
  })

  it('guest reply vs couple save through the couple seam, couple first: the reply re-applies and survives', async () => {
    const wedding = await seed('race-seam-couple-first')
    const base = wedding.version
    const couple = saveCoupleRsvpWedding(
      'race-seam-couple-first',
      { baseVersion: base, saveId: 'save-seam' },
      (fresh) => ({ ...fresh, venue: 'Couple venue' }),
    )
    const reply = guestReply('race-seam-couple-first', 'token-b', 'guest-b')
    const [coupleResult, replyResult] = await Promise.allSettled([
      couple,
      reply,
    ])
    assert.equal(replyResult.status, 'fulfilled')
    let stored = await readRsvp('race-seam-couple-first')
    assert.ok(stored)
    assert.notEqual(replyOf(stored, 'party-b'), '')
    if (coupleResult.status === 'rejected') {
      await saveCoupleRsvpWedding(
        'race-seam-couple-first',
        { baseVersion: stored.version, saveId: 'save-seam-2' },
        (fresh) => ({ ...fresh, venue: 'Couple venue' }),
      )
      stored = await readRsvp('race-seam-couple-first')
      assert.ok(stored)
    }
    assert.equal(stored.venue, 'Couple venue')
    assert.notEqual(replyOf(stored, 'party-b'), '')
  })

  it('a build that declines writes nothing and reports wrote: false', async () => {
    const wedding = await seed('race-decline')
    const result = await updateRsvpWedding('race-decline', () => null)
    assert.equal(result.wrote, false)
    const stored = await readRsvp('race-decline')
    assert.equal(stored?.version, wedding.version)
  })

  it('the conflict error is its own type, distinct from a plain failure', async () => {
    const wedding = await seed('race-error-type')
    const error = await saveRsvpWedding(
      'race-error-type',
      { baseVersion: wedding.version + 5, saveId: 'save-future' },
      (fresh) => fresh,
    ).catch((caught: unknown) => caught)
    assert.ok(error instanceof RsvpConflictError)
    assert.ok(error instanceof Error)
    assert.equal((error as RsvpConflictError).name, 'RsvpConflictError')
    assert.equal((error as RsvpConflictError).code, 'RSVP_CONFLICT')
    assert.match((error as Error).message, /another phone/)
  })
})
