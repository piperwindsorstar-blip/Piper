import { createServerFn } from '@tanstack/react-start'
import { requireDesk } from '../auth/session.server.ts'
import { addNote, listNotes, removeNote, updateNote } from './notes.server.ts'
import type { NoteDraft } from './notes.ts'

/** Desk only: every call checks the Desk sign-in first. */

type Result = { ok: true } | { ok: false; error: string }

async function run(step: () => Promise<unknown>): Promise<Result> {
  try {
    await step()
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'That did not save.' }
  }
}

function draft(data: Partial<NoteDraft>): NoteDraft {
  return {
    title: String(data.title ?? ''),
    body: String(data.body ?? ''),
    category: String(data.category ?? ''),
  }
}

export const getNotes = createServerFn({ method: 'GET' }).handler(async () => {
  await requireDesk()
  return listNotes()
})

export const saveNewNote = createServerFn({ method: 'POST' })
  .validator((data: NoteDraft) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    return run(() => addNote(draft(data)))
  })

export const saveNote = createServerFn({ method: 'POST' })
  .validator((data: NoteDraft & { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    return run(() => updateNote(Number(data.id), draft(data)))
  })

export const deleteNote = createServerFn({ method: 'POST' })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireDesk()
    return run(() => removeNote(Number(data.id)))
  })
