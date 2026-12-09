import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import {
  ConfirmDelete,
  DeskTitle,
  deskCard,
  deskDanger,
  deskGhost,
  deskH2,
  deskPrimary,
  deskSurface,
} from '../../components/desk-ui.tsx'
import { ActionButton } from '../../components/action-button.tsx'
import type { RunResult } from '../../components/action-button.tsx'
import { deleteNote, getNotes, saveNewNote, saveNote } from '../../lib/notes/notes.functions.ts'
import { NOTE_CATEGORIES, noteDateLabel } from '../../lib/notes/notes.ts'
import type { NoteDraft, NoteItem } from '../../lib/notes/notes.ts'
import { deskHead } from '../../lib/desk-head.ts'

/** Private: what Vows has learned, kept in the Desk. Never on the public site. */
export const Route = createFileRoute('/desk/notes')({
  codeSplitGroupings: [['loader', 'component']],
  head: () => deskHead('Notes · DJ Piper P'),
  loader: () => getNotes(),
  component: NotesPage,
})

type Result = { ok: true } | { ok: false; error: string }

function draftFrom(form: FormData): NoteDraft {
  return {
    title: String(form.get('title') ?? ''),
    body: String(form.get('body') ?? ''),
    category: String(form.get('category') ?? ''),
  }
}

function asRun(result: Result, done: string): RunResult {
  return result.ok ? { ok: true, message: done } : { ok: false, message: result.error }
}

function NoteFields({ note, categories }: { note?: NoteItem; categories: string[] }) {
  return (
    <>
      <label className="field">
        Title
        <input name="title" required maxLength={200} defaultValue={note?.title ?? ''} />
      </label>
      <label className="field">
        Category
        <select name="category" defaultValue={note?.category ?? 'Business'}>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Note
        <textarea name="body" required rows={5} maxLength={6000} defaultValue={note?.body ?? ''} />
      </label>
    </>
  )
}

function NotesPage() {
  const notes = Route.useLoaderData()
  const router = useRouter()
  const add = useServerFn(saveNewNote)
  const [search, setSearch] = useState('')

  const categories = Array.from(
    new Set([...NOTE_CATEGORIES, ...notes.map((note) => note.category)]),
  )
  const term = search.trim().toLowerCase()
  const shown = term
    ? notes.filter((note) =>
        `${note.title} ${note.category} ${note.body}`.toLowerCase().includes(term),
      )
    : notes

  return (
    <div className="grid gap-5">
      <DeskTitle kicker="Business" title="Notes">
        <p>
          What Vows has learned about the business, kept in your Desk. Edit anything —
          your version wins. Passwords and sign-in codes never go here.
        </p>
      </DeskTitle>

      <section className={`${deskCard} flex flex-wrap items-end justify-between gap-3`}>
        <div>
          <p className="text-sm font-semibold text-plum-soft">Standing notes</p>
          <p className="font-display text-4xl font-extrabold">{notes.length}</p>
        </div>
        <label className="field min-w-56 flex-1 sm:max-w-xs">
          Search the notes
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Try “weekday” or “Sonnet”"
          />
        </label>
      </section>

      <form className={`${deskCard} grid gap-3`} onSubmit={(event) => event.preventDefault()}>
        <h2 className={deskH2}>Add a note</h2>
        <NoteFields categories={categories} />
        <ActionButton
          className={`${deskPrimary} w-fit`}
          checkForm
          busy="Saving…"
          done="Added"
          surface={deskSurface}
          onRun={async (form, element) => {
            const result = await add({ data: draftFrom(form) })
            if (result.ok) {
              element?.reset()
              await router.invalidate()
            }
            return asRun(result, 'Added.')
          }}
        >
          Add the note
        </ActionButton>
      </form>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#d6cce8] p-6 text-center text-sm text-plum-soft">
          {notes.length === 0 ? 'No notes yet.' : 'Nothing matches that search.'}
        </p>
      ) : (
        <ul className="grid gap-2" aria-label="Notes">
          {shown.map((note) => (
            <NoteRow key={note.id} note={note} categories={categories} />
          ))}
        </ul>
      )}
    </div>
  )
}

function NoteRow({ note, categories }: { note: NoteItem; categories: string[] }) {
  const router = useRouter()
  const save = useServerFn(saveNote)
  const remove = useServerFn(deleteNote)
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  return (
    <li className={`${deskCard} !p-4`} data-note-id={note.id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{note.title}</p>
          <p className="mt-1 text-sm whitespace-pre-wrap text-plum">{note.body}</p>
        </div>
        <div className="text-right">
          <p className="rounded-full bg-[#efeafd] px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-plum">
            {note.category}
          </p>
          <p className="mt-1 text-xs whitespace-nowrap text-plum-soft">
            {noteDateLabel(note.updatedAt)}
          </p>
        </div>
      </div>
      <div className="mt-3">
        <button type="button" className={deskGhost} onClick={() => setEditing(!editing)}>
          {editing ? 'Close' : 'Edit'}
        </button>
      </div>
      {notice ? <p className="mt-2 text-sm text-rose-700">{notice}</p> : null}
      {editing ? (
        <form className="mt-3 grid gap-3" onSubmit={(event) => event.preventDefault()}>
          <NoteFields note={note} categories={categories} />
          <div className="flex flex-wrap gap-3">
            <ActionButton
              className={deskPrimary}
              checkForm
              busy="Saving…"
              done="Saved"
              surface={deskSurface}
              onRun={async (form) => {
                const result = await save({ data: { id: note.id, ...draftFrom(form) } })
                if (result.ok) {
                  setEditing(false)
                  await router.invalidate()
                }
                return asRun(result, 'Saved.')
              }}
            >
              Save
            </ActionButton>
            <ConfirmDelete
              className={deskDanger}
              onConfirm={() => {
                void remove({ data: { id: note.id } }).then(async (result) => {
                  setNotice(result.ok ? null : result.error)
                  if (result.ok) await router.invalidate()
                })
              }}
            >
              Delete note
            </ConfirmDelete>
          </div>
        </form>
      ) : null}
    </li>
  )
}
