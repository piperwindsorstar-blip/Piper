import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import { parseEmailBorder, parseEmailTheme } from './email-design.ts'
import { invitationEmail } from './emails.ts'
import { blankWedding, parseWedding } from './model.ts'
import type { RsvpWedding } from './model.ts'
import { PHOTO_STORE_MAX, parsePhotoUpload } from './photo.ts'
import {
  RsvpConflictError,
  readRsvp,
  saveCoupleRsvpWedding,
  writeRsvp,
} from './store.server.ts'

/**
 * The email picker (Dec 18, 2026): the couple's theme + border
 * choice, and the photo the invitation email carries.
 *
 * The choice lives on the wedding record (Pass 1's fields), the
 * photo in the site's own photo store — the same photo the web
 * invitation wears, at its own proportions. These pins hold the
 * record round-trip, the guarded save the picker's handler funnels
 * through (saveCoupleRsvpWedding, via coupleSave), the upload gate
 * the photo passes on its way in, and the letter the choice lands
 * in. The handler source itself is pinned with the other eighteen
 * couple handlers in guard-refusal-sqlite.test.ts.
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
    partnerOne: 'Picker',
    partnerTwo: 'Trial',
    email: 'picker@example.com',
    eventDate: '2028-06-10',
    venue: 'The Hall',
    priceCents: 7900,
    priceKind: 'standalone',
    inviteCode: 'PICKER1',
  })
  wedding.paid = true
  await writeRsvp(wedding)
  const stored = await readRsvp(slug)
  assert.ok(stored)
  return stored
}

/**
 * The picker's save, in the handler's exact shape: the two values
 * arrive as unknown input, are parsed to the known sets, and are
 * patched over the fresh record inside the guard.
 */
function pickerBuild(input: { emailTheme?: unknown; emailBorder?: unknown }) {
  const emailTheme = parseEmailTheme(input.emailTheme)
  const emailBorder = parseEmailBorder(input.emailBorder)
  return (fresh: RsvpWedding): RsvpWedding => ({
    ...fresh,
    emailTheme,
    emailBorder,
  })
}

describe('the email design record', () => {
  it('carries the choice and the photo through a stored round-trip', () => {
    const wedding = sampleWedding()
    wedding.emailTheme = 'blush'
    wedding.emailBorder = 'vine-corners'
    wedding.photo = { version: '7', width: 1056, height: 792, bytes: 123_456 }
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(wedding)),
      wedding.slug,
    )
    assert.ok(parsed)
    assert.equal(parsed.emailTheme, 'blush')
    assert.equal(parsed.emailBorder, 'vine-corners')
    assert.deepEqual(parsed.photo, {
      version: '7',
      width: 1056,
      height: 792,
      bytes: 123_456,
    })
  })

  it('drops a broken photo and keeps the choice', () => {
    const wedding = sampleWedding()
    wedding.emailTheme = 'slate'
    wedding.emailBorder = 'arch-top'
    const raw = JSON.parse(JSON.stringify(wedding)) as Record<string, unknown>
    // A photo whose version never landed is no photo at all.
    raw.photo = { version: 7, width: 1056, height: 792, bytes: 10 }
    const parsed = parseWedding(raw, wedding.slug)
    assert.ok(parsed)
    assert.equal(parsed.photo, null)
    assert.equal(parsed.emailTheme, 'slate')
    assert.equal(parsed.emailBorder, 'arch-top')
  })

  it('reads stored nonsense as the defaults, never as a new design', () => {
    const wedding = sampleWedding()
    const raw = JSON.parse(JSON.stringify(wedding)) as Record<string, unknown>
    raw.emailTheme = 'black-tie'
    raw.emailBorder = 'scallop'
    const parsed = parseWedding(raw, wedding.slug)
    assert.ok(parsed)
    assert.equal(parsed.emailTheme, 'ivory')
    assert.equal(parsed.emailBorder, 'none')
  })
})

describe('the picker save', () => {
  it('lands through the couple seam and reads back', async () => {
    const wedding = await seed('picker-save')
    const saved = await saveCoupleRsvpWedding(
      'picker-save',
      { baseVersion: wedding.version, saveId: 'picker-save-1' },
      pickerBuild({ emailTheme: 'sage', emailBorder: 'arch-top' }),
    )
    assert.equal(saved.wedding.emailTheme, 'sage')
    assert.equal(saved.wedding.emailBorder, 'arch-top')
    assert.equal(saved.wedding.version, wedding.version + 1)
    const stored = await readRsvp('picker-save')
    assert.ok(stored)
    assert.equal(stored.emailTheme, 'sage')
    assert.equal(stored.emailBorder, 'arch-top')
    // The rest of the record rode through untouched.
    assert.equal(stored.partnerOne, 'Picker')
    assert.equal(stored.inviteCode, 'PICKER1')
  })

  it('parses what the browser sends — unknown values land as defaults', async () => {
    const wedding = await seed('picker-parse')
    const saved = await saveCoupleRsvpWedding(
      'picker-parse',
      { baseVersion: wedding.version, saveId: 'picker-parse-1' },
      pickerBuild({ emailTheme: 'midnight', emailBorder: undefined }),
    )
    assert.equal(saved.wedding.emailTheme, 'ivory')
    assert.equal(saved.wedding.emailBorder, 'none')
  })

  it('refuses a stale or unstamped picker save, and the choice stays', async () => {
    const wedding = await seed('picker-guard')
    await saveCoupleRsvpWedding(
      'picker-guard',
      { baseVersion: wedding.version, saveId: 'picker-guard-1' },
      pickerBuild({ emailTheme: 'terracotta', emailBorder: 'pearl-dot' }),
    )
    // The stale tab, still holding the version it loaded at.
    await assert.rejects(
      saveCoupleRsvpWedding(
        'picker-guard',
        { baseVersion: wedding.version, saveId: 'picker-guard-stale' },
        pickerBuild({ emailTheme: 'sage', emailBorder: 'none' }),
      ),
      (error: unknown) => error instanceof RsvpConflictError,
    )
    // A save with no version at all.
    await assert.rejects(
      saveCoupleRsvpWedding(
        'picker-guard',
        { saveId: 'picker-guard-unstamped' },
        pickerBuild({ emailTheme: 'sage', emailBorder: 'none' }),
      ),
      (error: unknown) => error instanceof RsvpConflictError,
    )
    const stored = await readRsvp('picker-guard')
    assert.ok(stored)
    assert.equal(stored.emailTheme, 'terracotta')
    assert.equal(stored.emailBorder, 'pearl-dot')
  })
})

describe('the photo gate', () => {
  it('accepts the WebP the browser sends after resizing', () => {
    const bytes = new Uint8Array(2048).fill(7)
    const parsed = parsePhotoUpload(
      `data:image/webp;base64,${Buffer.from(bytes).toString('base64')}`,
      1056,
      792,
    )
    assert.equal(parsed.ok, true)
  })

  it('turns away a file that is not a photo, in the product’s words', () => {
    const parsed = parsePhotoUpload(
      'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
      100,
      100,
    )
    assert.equal(parsed.ok, false)
    if (!parsed.ok) {
      assert.equal(parsed.error, 'Save the photo as a JPG, PNG or WebP.')
    }
  })

  it('turns away a photo still over the store ceiling after resizing', () => {
    const bytes = Buffer.alloc(PHOTO_STORE_MAX + 1, 3)
    const parsed = parsePhotoUpload(
      `data:image/jpeg;base64,${bytes.toString('base64')}`,
      1200,
      900,
    )
    assert.equal(parsed.ok, false)
    if (!parsed.ok) {
      assert.equal(
        parsed.error,
        'That photo is still over 500 KB after resizing.',
      )
    }
  })
})

describe('the invitation letter the picker dresses', () => {
  const url = 'https://piperpweddingdj.services/rsvp/sarah-and-michael'

  it('carries the stored photo at its served address, version and all', () => {
    const wedding = sampleWedding()
    wedding.photo = { version: '7', width: 1056, height: 792, bytes: 123_456 }
    const party = wedding.parties[0]
    assert.ok(party)
    const html = invitationEmail(wedding, party, url).html
    assert.match(
      html,
      new RegExp(`/api/rsvp/${wedding.slug}/photo\\?v=7`),
    )
    assert.match(html, /alt="The couple’s photo"/)
  })

  it('runs clean without a photo — no frame, no address, no gap held', () => {
    const wedding = sampleWedding()
    wedding.photo = null
    const party = wedding.parties[0]
    assert.ok(party)
    const html = invitationEmail(wedding, party, url).html
    assert.doesNotMatch(html, /\/api\/rsvp\//)
    assert.doesNotMatch(html, /The couple’s photo/)
  })
})
