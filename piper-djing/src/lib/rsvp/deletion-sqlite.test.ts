import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import { readRsvp, writeRsvp } from './store.server.ts'
import {
  guestListTotalsFor,
  latestDeletionReport,
  runGuestListDeletion,
} from './deletion.server.ts'

/**
 * The deletion job against the live dialect, on the atomicity
 * harness: dry-run first (nothing is deleted, the report names what
 * would go), then live (the totals land in the same batch as the
 * delete), with the 30-day activity guard holding a recently-touched
 * list back in both modes.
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
);
CREATE TABLE rsvp_seating (
  slug text PRIMARY KEY,
  body text NOT NULL DEFAULT '{}',
  updated_at text NOT NULL DEFAULT ''
);
CREATE TABLE rsvp_emails (
  id text PRIMARY KEY,
  slug text NOT NULL,
  party_id text NOT NULL DEFAULT '',
  kind text NOT NULL,
  to_address text NOT NULL,
  subject text NOT NULL,
  delivered integer NOT NULL DEFAULT 0,
  detail text NOT NULL DEFAULT '',
  sent_at text NOT NULL
);
CREATE TABLE bookings (
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'open',
  cancelled_on text,
  partner_one text NOT NULL DEFAULT '',
  partner_two text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  event_date text NOT NULL DEFAULT '',
  sample integer NOT NULL DEFAULT 0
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

function guest(partial: Partial<RsvpGuest> & { id: string }): RsvpGuest {
  return {
    firstName: partial.id,
    lastName: 'Guest',
    altNames: [],
    isChild: false,
    isPlusOne: false,
    plusOneAllowed: false,
    plusOneOf: '',
    replies: { ceremony: 'attending' },
    meal: '',
    dietary: [],
    dietaryNote: '',
    songTitle: '',
    songArtist: '',
    ...partial,
  }
}

function party(partial: Partial<RsvpParty> & { id: string }): RsvpParty {
  return {
    name: partial.id,
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: 'token-' + partial.id,
    lastRepliedAt: '',
    phoneReply: false,
    isTest: false,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    lateReplyAt: '',
    replyRevision: 1,
    draftReply: null,
    plusOneAllowed: false,
    eventIds: ['ceremony'],
    guests: [],
    ...partial,
  }
}

function wedding(
  slug: string,
  parties: RsvpParty[],
): RsvpWedding {
  const base = sampleWedding()
  return {
    ...base,
    slug,
    sample: false,
    partnerOne: 'Alex',
    partnerTwo: 'Sam',
    eventDate: '2026-09-19',
    parties,
  }
}

async function seed() {
  const due = wedding('due-one', [
    party({
      id: 'a',
      lastRepliedAt: '2026-09-20T00:00:00.000Z',
      guests: [guest({ id: 'g1', meal: 'Beef' }), guest({ id: 'g2', meal: 'Beef' })],
    }),
  ])
  const guarded = wedding('guarded-one', [
    party({
      id: 'b',
      lastRepliedAt: '2026-09-20T00:00:00.000Z',
      guests: [guest({ id: 'g3', meal: 'Fish' })],
    }),
  ])
  await writeRsvp(due)
  await writeRsvp(guarded)
  db.prepare(
    'INSERT INTO rsvp_seating (slug, body, updated_at) VALUES (?, ?, ?)',
  ).run('due-one', '{"tables":[]}', '2026-09-21T00:00:00.000Z')
  db.prepare(
    'INSERT INTO rsvp_seating (slug, body, updated_at) VALUES (?, ?, ?)',
  ).run('guarded-one', '{"tables":[]}', '2026-12-25T00:00:00.000Z')
  db.prepare(
    'INSERT INTO rsvp_emails (id, slug, kind, to_address, subject, sent_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run('e1', 'due-one', 'invitation', 'guest@example.com', 'You are invited', '2026-08-01')
}

describe('the deletion job', () => {
  it('dry-run names what it would delete and deletes nothing', async () => {
    await seed()
    const report = await runGuestListDeletion('2026-12-30')
    assert.equal(report.mode, 'dry-run')
    assert.deepEqual(
      report.wouldDelete.map((entry) => entry.slug),
      ['due-one'],
    )
    assert.deepEqual(
      report.guarded.map((entry) => entry.slug),
      ['guarded-one'],
    )
    const stillThere = await readRsvp('due-one')
    assert.equal(stillThere?.parties.length, 1)
    assert.equal(await guestListTotalsFor('due-one'), null)
    const saved = await latestDeletionReport()
    assert.equal(saved?.wouldDelete.length, 1)
  })

  it('live mode deletes the list and keeps the nameless totals', async () => {
    db.prepare(
      'INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ).run('guest_list_deletion_mode', 'live')
    const report = await runGuestListDeletion('2026-12-30')
    assert.equal(report.mode, 'live')
    assert.deepEqual(
      report.deleted.map((entry) => entry.slug),
      ['due-one'],
    )
    assert.deepEqual(
      report.guarded.map((entry) => entry.slug),
      ['guarded-one'],
    )
    const stripped = await readRsvp('due-one')
    assert.equal(stripped?.parties.length, 0)
    assert.equal(stripped?.guestListDeletedOn, '2026-12-30')
    assert.equal(stripped?.partnerOne, 'Alex')
    const seating = db
      .prepare('SELECT slug FROM rsvp_seating WHERE slug = ?')
      .all('due-one')
    assert.equal(seating.length, 0)
    const emails = db
      .prepare('SELECT id FROM rsvp_emails WHERE slug = ?')
      .all('due-one')
    assert.equal(emails.length, 0)
    const totals = await guestListTotalsFor('due-one')
    assert.equal(totals?.guests, 2)
    assert.equal(totals?.attending, 2)
    assert.deepEqual(totals?.meals, { Beef: 2 })
    assert.equal(totals?.deletedOn, '2026-12-30')
  })

  it('a deleted list stays settled on later runs', async () => {
    const report = await runGuestListDeletion('2027-01-15')
    assert.equal(
      report.deleted.some((entry) => entry.slug === 'due-one'),
      false,
    )
    assert.equal(
      report.wouldDelete.some((entry) => entry.slug === 'due-one'),
      false,
    )
  })

  it('the day-80 reminder goes once, inside the last ten days', async () => {
    // Wedding Oct 9, 2026: day 80 is Dec 28, day 90 is Jan 7, 2027.
    const dueReminder: RsvpWedding = {
      ...wedding('reminder-one', [
        party({
          id: 'c',
          lastRepliedAt: '2026-10-10T00:00:00.000Z',
          guests: [guest({ id: 'g4', meal: 'Beef' })],
        }),
      ]),
      eventDate: '2026-10-09',
      replyEmail: 'alex@example.com',
    }
    // Wedding Nov 15, 2026: day 80 is Feb 3, 2027 — not yet.
    const early: RsvpWedding = {
      ...wedding('early-one', [
        party({
          id: 'd',
          lastRepliedAt: '2026-11-16T00:00:00.000Z',
          guests: [guest({ id: 'g5', meal: 'Fish' })],
        }),
      ]),
      eventDate: '2026-11-15',
      replyEmail: 'early@example.com',
    }
    await writeRsvp(dueReminder)
    await writeRsvp(early)
    const first = await runGuestListDeletion('2026-12-30')
    assert.deepEqual(
      first.reminded.map((entry) => entry.slug),
      ['reminder-one'],
    )
    assert.equal(first.reminded[0]?.deleteOn, '2027-01-07')
    const stamped = await readRsvp('reminder-one')
    assert.equal(stamped?.guestListReminderOn, '2026-12-30')
    // Still inside the window on a later run: stamped, so never twice.
    const second = await runGuestListDeletion('2027-01-02')
    assert.deepEqual(second.reminded, [])
    const earlyRead = await readRsvp('early-one')
    assert.equal(earlyRead?.guestListReminderOn, '')
  })
})
