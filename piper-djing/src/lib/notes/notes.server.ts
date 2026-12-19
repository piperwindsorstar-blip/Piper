import { query, queryBatch } from '../db.server.ts'
import { STARTING_NOTES, cleanNote } from './notes.ts'
import type { NoteDraft, NoteItem } from './notes.ts'

/**
 * The notes table. Desk only: read and changed from the Desk page and the
 * Bots API, never shown on a public page. The starting set is added once;
 * after that only the Desk changes it, so a deleted note stays deleted
 * and Martin's edits keep his wording.
 */

const TABLES = [
  `CREATE TABLE IF NOT EXISTS notes (
    id integer PRIMARY KEY,
    title text NOT NULL,
    body text NOT NULL DEFAULT '',
    category text NOT NULL DEFAULT 'Business',
    updated_at text NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS notes_setup (key text PRIMARY KEY)`,
]

let ready = false

async function ensureNotes(): Promise<void> {
  if (ready) return
  await setUp()
  ready = true
}

async function setUp(): Promise<void> {
  const results = await queryBatch([
    ...TABLES.map((sql) => ({ sql })),
    { sql: `SELECT key FROM notes_setup WHERE key = 'seeded'` },
  ])
  if ((results[TABLES.length] ?? []).length > 0) return
  const now = new Date().toISOString()
  await queryBatch([
    ...STARTING_NOTES.map((row, index) => ({
      sql: `INSERT INTO notes (id, title, body, category, updated_at)
            VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
      params: [index + 1, row.title, row.body, row.category, now],
    })),
    { sql: `INSERT INTO notes_setup (key) VALUES ('seeded') ON CONFLICT (key) DO NOTHING` },
  ])
}

type NoteRow = {
  id: unknown
  title: string
  body: string
  category: string
  updated_at: string
}

function toNote(row: NoteRow): NoteItem {
  return {
    id: Number(row.id),
    title: row.title,
    body: row.body,
    category: row.category,
    updatedAt: row.updated_at,
  }
}

export async function listNotes(): Promise<NoteItem[]> {
  await ensureNotes()
  const rows = await query<NoteRow>(
    'SELECT id, title, body, category, updated_at FROM notes ORDER BY updated_at DESC, id DESC',
  )
  return rows.map(toNote)
}

export async function getNote(id: number): Promise<NoteItem | null> {
  await ensureNotes()
  if (!Number.isInteger(id) || id < 1) return null
  const rows = await query<NoteRow>(
    'SELECT id, title, body, category, updated_at FROM notes WHERE id = $1',
    [id],
  )
  const row = rows[0]
  return row ? toNote(row) : null
}

export async function addNote(draft: NoteDraft): Promise<NoteItem> {
  await ensureNotes()
  const next = cleanNote(draft)
  const ids = await query<{ next: unknown }>('SELECT COALESCE(MAX(id), 0) + 1 AS next FROM notes')
  const id = Number(ids[0]?.next) || 1
  const now = new Date().toISOString()
  await query(
    `INSERT INTO notes (id, title, body, category, updated_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, next.title, next.body, next.category, now],
  )
  return { id, ...next, updatedAt: now }
}

export async function updateNote(id: number, draft: NoteDraft): Promise<NoteItem> {
  await ensureNotes()
  if (!(await getNote(id))) throw new Error('That note is no longer on the desk.')
  const next = cleanNote(draft)
  const now = new Date().toISOString()
  await query(
    `UPDATE notes SET title = $1, body = $2, category = $3, updated_at = $4
     WHERE id = $5`,
    [next.title, next.body, next.category, now, id],
  )
  return { id, ...next, updatedAt: now }
}

export async function removeNote(id: number): Promise<void> {
  await ensureNotes()
  if (!Number.isInteger(id) || id < 1) throw new Error('That note is no longer on the desk.')
  await query('DELETE FROM notes WHERE id = $1', [id])
}
