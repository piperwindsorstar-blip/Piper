import { query, queryBatch } from '../db.server.ts'
import { parseSeating } from './seating.ts'
import type { SeatingPlan } from './seating.ts'
import { parseTimeline } from './timeline.ts'
import type { Timeline } from './timeline.ts'

/**
 * The seating chart and the day's timeline each live in their own row, keyed
 * by the couple's RSVP slug. Keeping them out of the wedding record means a
 * guest reply saved at the same moment can never overwrite a seating change,
 * and every read and write is scoped to that one couple.
 *
 * Both records carry the overwrite guard the wedding record got (stage 4):
 * a version counter inside the stored body, a compare-and-swap write, and
 * the same two roads in — a couple save must name the version it was
 * edited from or be refused, and a system write re-reads and re-applies
 * until it lands. The couple's venue layout picture is its own row (a
 * data URL, no JSON body); it carries the same guard on a version
 * column instead, probed in below.
 */
const SEATING = `
CREATE TABLE IF NOT EXISTS rsvp_seating (
  slug text PRIMARY KEY,
  body text NOT NULL DEFAULT '{}',
  updated_at text NOT NULL DEFAULT ''
)`

const TIMELINE = `
CREATE TABLE IF NOT EXISTS rsvp_timeline (
  slug text PRIMARY KEY,
  body text NOT NULL DEFAULT '{}',
  updated_at text NOT NULL DEFAULT ''
)`

/** The couple's own venue layout, traced over on the floor plan. */
const FLOOR_IMAGE = `
CREATE TABLE IF NOT EXISTS rsvp_floor_image (
  slug text PRIMARY KEY,
  data text NOT NULL,
  updated_at text NOT NULL DEFAULT ''
)`

/** A downsized JPEG or PNG as a data URL; the browser shrinks it before upload. */
export const FLOOR_IMAGE_MAX = 1_500_000

let ready = false

async function ensure(): Promise<void> {
  if (ready) return
  await query(SEATING)
  await query(TIMELINE)
  await query(FLOOR_IMAGE)
  // The floor image's guard counter, added to a table that predates
  // it — the crm store's probe-then-add, so an existing production
  // table gains the columns without a migration step.
  for (const [name, definition] of [
    ['version', 'integer NOT NULL DEFAULT 0'],
    ['last_save_id', "text NOT NULL DEFAULT ''"],
  ] as const) {
    try {
      await query(`SELECT ${name} FROM rsvp_floor_image LIMIT 0`)
    } catch {
      try {
        await query(`ALTER TABLE rsvp_floor_image ADD COLUMN ${name} ${definition}`)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!/duplicate column|already exists/i.test(message)) throw error
      }
    }
  }
  ready = true
}

type Row = { slug: string; body: string; updated_at: string }

function parsed<T>(body: string, parse: (raw: unknown) => T): T {
  try {
    return parse(JSON.parse(body) as unknown)
  } catch {
    return parse(null)
  }
}

async function readBody(table: string, slug: string): Promise<string | null> {
  await ensure()
  const rows = await query<Row>(
    `SELECT body FROM ${table} WHERE slug = $1`,
    [slug],
  )
  return rows[0]?.body ?? null
}

async function writeBody(table: string, slug: string, body: unknown) {
  await ensure()
  const savedAt = new Date().toISOString()
  await query(
    `INSERT INTO ${table} (slug, body, updated_at) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO UPDATE SET
       body = EXCLUDED.body,
       updated_at = EXCLUDED.updated_at`,
    [slug, JSON.stringify(body), savedAt],
  )
  return savedAt
}

export async function readSeating(slug: string): Promise<SeatingPlan> {
  const body = await readBody('rsvp_seating', slug)
  return parsed(body ?? '{}', parseSeating)
}

export async function readTimeline(slug: string): Promise<Timeline> {
  const body = await readBody('rsvp_timeline', slug)
  return parsed(body ?? '{}', parseTimeline)
}

// --- the overwrite guard ----------------------------------------------------

/**
 * A couple save of a plan record whose base version is stale: another
 * phone, tab, or the desk saved first. The plans store's twin of the
 * wedding store's RsvpConflictError — same code, same calm message —
 * kept here because the wedding store already imports this module
 * (for deletePlans), so the class cannot ride the other way.
 */
export class PlanConflictError extends Error {
  readonly code = 'RSVP_CONFLICT'
  constructor() {
    super('This RSVP was just changed on another phone.')
    this.name = 'PlanConflictError'
  }
}

type Versioned = { version: number; lastSaveId: string }

type PlanRow<T> = { value: T; text: string | null }

async function readPlanRow<T extends Versioned>(
  table: string,
  slug: string,
  parse: (raw: unknown) => T,
): Promise<PlanRow<T>> {
  const body = await readBody(table, slug)
  if (body === null) return { value: parse(null), text: null }
  return { value: parsed(body, parse), text: body }
}

/**
 * One plan write as a single Book call: a compare-and-swap on the
 * stored body text (write only if the record is still byte-for-byte
 * what was read — or, for a record that does not exist yet, only if
 * it still does not) plus a read-back of what landed, batched
 * together, the wedding store's casWriteRsvp shape.
 */
async function casWritePlan<T extends Versioned>(
  table: string,
  slug: string,
  oldText: string | null,
  next: T,
  savedAt: string,
): Promise<boolean> {
  const newText = JSON.stringify(next)
  const statements =
    oldText === null
      ? [
          {
            sql: `INSERT INTO ${table} (slug, body, updated_at) VALUES ($1, $2, $3)
                  ON CONFLICT (slug) DO NOTHING`,
            params: [slug, newText, savedAt],
          },
          {
            sql: `SELECT body FROM ${table} WHERE slug = $1`,
            params: [slug],
          },
        ]
      : [
          {
            sql: `UPDATE ${table} SET body = $1, updated_at = $2
                  WHERE slug = $3 AND body = $4`,
            params: [newText, savedAt, slug, oldText],
          },
          {
            sql: `SELECT body FROM ${table} WHERE slug = $1`,
            params: [slug],
          },
        ]
  const [, after] = await queryBatch<{ body: string }>(statements)
  return after?.at(0)?.body === newText
}

export type PlanSaveResult<T> = {
  value: T
  /** This save had already landed once; only its response was lost. */
  adopted: boolean
  /** False when the builder declined (nothing needed writing). */
  wrote: boolean
  savedAt: string
}

/**
 * The one road every write to an existing seating or timeline record
 * travels — the wedding store's saveRsvpWedding, adapted to the plan
 * records. A save carrying its base version gets exactly one attempt
 * and is refused with PlanConflictError when the record has moved
 * past it (a retry of the same save, known by its save id, is adopted
 * instead); a save without one re-reads and re-applies until it
 * lands. The store owns `version` and `lastSaveId`.
 */
async function savePlan<T extends Versioned>(
  table: string,
  parse: (raw: unknown) => T,
  slug: string,
  opts: { baseVersion?: number; saveId?: string },
  build: (existing: T) => T | null,
): Promise<PlanSaveResult<T>> {
  await ensure()
  const attempts = opts.baseVersion !== undefined ? 1 : 5
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const row = await readPlanRow(table, slug, parse)
    const existing = row.value
    if (
      opts.baseVersion !== undefined &&
      opts.baseVersion !== existing.version
    ) {
      if (opts.saveId && existing.lastSaveId === opts.saveId) {
        return { value: existing, adopted: true, wrote: false, savedAt: '' }
      }
      throw new PlanConflictError()
    }
    const built = build(existing)
    if (!built) {
      return { value: existing, adopted: false, wrote: false, savedAt: '' }
    }
    const next: T = {
      ...built,
      version: existing.version + 1,
      lastSaveId: opts.saveId ?? '',
    }
    const savedAt = new Date().toISOString()
    if (await casWritePlan(table, slug, row.text, next, savedAt)) {
      return { value: next, adopted: false, wrote: true, savedAt }
    }
    if (opts.baseVersion !== undefined) {
      const again = await readPlanRow(table, slug, parse)
      if (
        opts.saveId &&
        again.value.lastSaveId === opts.saveId &&
        again.value.version !== existing.version
      ) {
        return { value: again.value, adopted: true, wrote: false, savedAt: '' }
      }
      throw new PlanConflictError()
    }
  }
  throw new Error('That did not save — the plan kept changing. Try again.')
}

/**
 * The couple's road into the plans store. A couple save MUST name the
 * version it was edited from: one that arrives without it (an older
 * open tab, a caller that never learned to stamp) is refused with
 * PlanConflictError, exactly like a stale one — the wedding store's
 * couple seam, mirrored.
 */
async function saveCouplePlan<T extends Versioned>(
  table: string,
  parse: (raw: unknown) => T,
  slug: string,
  opts: { baseVersion?: number; saveId?: string },
  build: (existing: T) => T | null,
): Promise<PlanSaveResult<T>> {
  if (opts.baseVersion === undefined) throw new PlanConflictError()
  return savePlan(table, parse, slug, opts, build)
}

export function saveCoupleSeating(
  slug: string,
  opts: { baseVersion?: number; saveId?: string },
  build: (existing: SeatingPlan) => SeatingPlan | null,
): Promise<PlanSaveResult<SeatingPlan>> {
  return saveCouplePlan('rsvp_seating', parseSeating, slug, opts, build)
}

/** A system write to the seating record (the load-time prune): re-read, re-apply, land. */
export function updateSeating(
  slug: string,
  build: (existing: SeatingPlan) => SeatingPlan | null,
): Promise<PlanSaveResult<SeatingPlan>> {
  return savePlan('rsvp_seating', parseSeating, slug, {}, build)
}

export function saveCoupleTimeline(
  slug: string,
  opts: { baseVersion?: number; saveId?: string },
  build: (existing: Timeline) => Timeline | null,
): Promise<PlanSaveResult<Timeline>> {
  return saveCouplePlan('rsvp_timeline', parseTimeline, slug, opts, build)
}

/** A system write to the timeline record: re-read, re-apply, land. */
export function updateTimeline(
  slug: string,
  build: (existing: Timeline) => Timeline | null,
): Promise<PlanSaveResult<Timeline>> {
  return savePlan('rsvp_timeline', parseTimeline, slug, {}, build)
}

/**
 * Creation only: a brand-new record landing for the first time (a
 * fixture, a demo). Every write to a record that already exists goes
 * through the guarded roads above.
 */
export async function writeSeating(
  slug: string,
  plan: SeatingPlan,
): Promise<string> {
  return writeBody('rsvp_seating', slug, plan)
}

/** Creation only — see writeSeating. */
export async function writeTimeline(
  slug: string,
  timeline: Timeline,
): Promise<string> {
  return writeBody('rsvp_timeline', slug, timeline)
}

// --- the floor-plan picture ---------------------------------------------------

type FloorImageRow = { data: string; version: number; lastSaveId: string }

async function readFloorImageRow(
  slug: string,
): Promise<FloorImageRow | null> {
  await ensure()
  const rows = await query<{
    data: string
    version: number
    last_save_id: string
  }>('SELECT data, version, last_save_id FROM rsvp_floor_image WHERE slug = $1', [
    slug,
  ])
  const row = rows[0]
  if (!row) return null
  return {
    data: row.data,
    version: Number(row.version) || 0,
    lastSaveId: row.last_save_id ?? '',
  }
}

export async function readFloorImage(
  slug: string,
): Promise<{ data: string; version: number }> {
  const row = await readFloorImageRow(slug)
  return { data: row?.data ?? '', version: row?.version ?? 0 }
}

/**
 * The couple's guarded save of their venue-layout picture: the same
 * contract as the plan records, on the picture's own version column.
 * `data` of "" removes the picture. An unstamped or stale save is
 * refused with PlanConflictError; a retry of a landed save (same save
 * id) is adopted.
 */
export async function saveCoupleFloorImage(
  slug: string,
  opts: { baseVersion?: number; saveId?: string },
  data: string,
): Promise<{ version: number; adopted: boolean }> {
  if (opts.baseVersion === undefined) throw new PlanConflictError()
  await ensure()
  const existing = await readFloorImageRow(slug)
  const existingVersion = existing?.version ?? 0
  if (opts.baseVersion !== existingVersion) {
    if (
      opts.saveId &&
      existing &&
      existing.lastSaveId === opts.saveId &&
      existing.data === data
    ) {
      return { version: existing.version, adopted: true }
    }
    throw new PlanConflictError()
  }
  // Removing the picture is a write like any other: the row stays,
  // holding an empty data URL, so the version and save id survive for
  // the next save's check (and a lost response can still be adopted).
  if (!existing && data === '') return { version: 0, adopted: false }
  const version = existingVersion + 1
  const savedAt = new Date().toISOString()
  const saveId = opts.saveId ?? ''
  const [, after] = await queryBatch<{
    data: string
    version: number
    last_save_id: string
  }>([
    {
      sql: `INSERT INTO rsvp_floor_image (slug, data, updated_at, version, last_save_id)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (slug) DO UPDATE SET
              data = EXCLUDED.data,
              updated_at = EXCLUDED.updated_at,
              version = EXCLUDED.version,
              last_save_id = EXCLUDED.last_save_id
            WHERE rsvp_floor_image.version = $6`,
      params: [slug, data, savedAt, version, saveId, existingVersion],
    },
    {
      sql: 'SELECT data, version, last_save_id FROM rsvp_floor_image WHERE slug = $1',
      params: [slug],
    },
  ])
  const landed = after?.at(0)
  if (landed && landed.data === data && Number(landed.version) === version) {
    return { version, adopted: false }
  }
  // The swap lost a race. If the write that beat it was this same save
  // arriving twice at once, its id is now the stored one: adopt it.
  if (
    landed &&
    opts.saveId &&
    landed.last_save_id === opts.saveId &&
    landed.data === data
  ) {
    return { version: Number(landed.version) || 0, adopted: true }
  }
  throw new PlanConflictError()
}

/** Creation only: a brand-new picture landing for the first time. */
export async function writeFloorImage(slug: string, data: string) {
  await ensure()
  await query(
    `INSERT INTO rsvp_floor_image (slug, data, updated_at) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO UPDATE SET
       data = EXCLUDED.data,
       updated_at = EXCLUDED.updated_at`,
    [slug, data, new Date().toISOString()],
  )
}

export async function deleteFloorImage(slug: string) {
  await ensure()
  await query('DELETE FROM rsvp_floor_image WHERE slug = $1', [slug])
}

/** Every couple's timeline in one call, for the owner desk. */
export async function listTimelines(): Promise<Map<string, Timeline>> {
  await ensure()
  const rows = await query<Row>('SELECT slug, body FROM rsvp_timeline')
  return new Map(rows.map((row) => [row.slug, parsed(row.body, parseTimeline)]))
}

/** Clears both when a couple's RSVP is deleted. */
export async function deletePlans(slug: string): Promise<void> {
  await ensure()
  await query('DELETE FROM rsvp_seating WHERE slug = $1', [slug])
  await query('DELETE FROM rsvp_timeline WHERE slug = $1', [slug])
  await query('DELETE FROM rsvp_floor_image WHERE slug = $1', [slug])
}
