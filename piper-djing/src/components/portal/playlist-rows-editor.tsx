import { useEffect, useRef, useState } from 'react'
import { textValue } from '../../lib/portal/questions.ts'
import type { Question } from '../../lib/portal/questions.ts'
import {
  defaultSeparator,
  expandRowLines,
  parsePlaylistRows,
  serializePlaylistRows,
} from '../../lib/portal/playlist-rows.ts'
import type { PlaylistRow } from '../../lib/portal/playlist-rows.ts'
import { usePortal } from './portal-state.tsx'

/**
 * The playlist questions as one row per playlist instead of a
 * free-text box (Martin's ruling, Dec 15, 2026). A row is a label and
 * a link, or a single line for the playlists that were written that
 * way. Rows save back to the same line-based text the plan sheet
 * splits on — storage never changes shape.
 */
export function PlaylistRows({
  question,
  disabled,
}: {
  question: Question
  disabled: boolean
}) {
  const { planning, editText } = usePortal()
  const stored = textValue(planning, question.id)
  const [rows, setRows] = useState<PlaylistRow[]>(() =>
    parsePlaylistRows(stored),
  )
  // The text this editor last wrote. A different stored value means
  // someone else (the other partner, the Desk) changed it: re-read.
  const written = useRef(stored)
  useEffect(() => {
    if (stored === written.current) return
    written.current = stored
    setRows(parsePlaylistRows(stored))
  }, [stored])

  function commit(next: PlaylistRow[]) {
    setRows(next)
    const text = serializePlaylistRows(next)
    written.current = text
    editText(question.id, text)
  }

  function update(index: number, row: PlaylistRow) {
    // A paste carrying line breaks becomes one row per line, right
    // here — never a field that secretly holds two playlists.
    commit([
      ...rows.slice(0, index),
      ...expandRowLines(row),
      ...rows.slice(index + 1),
    ])
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No playlists yet.</p>
      ) : null}
      {rows.map((row, index) => (
        <article key={index} className="rounded-[18px] bg-[var(--field)] p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-[var(--pink)] text-sm font-bold text-[#0d0d0d]">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              {row.kind === 'link' ? (
                <>
                  <input
                    className="w-full bg-transparent font-bold outline-none"
                    aria-label={`Playlist ${index + 1} label`}
                    value={row.label}
                    disabled={disabled}
                    placeholder="Label"
                    onChange={(event) =>
                      update(index, { ...row, label: event.target.value })
                    }
                  />
                  <input
                    className="mt-1 w-full bg-transparent text-sm text-[var(--text-muted)] outline-none"
                    aria-label={`Playlist ${index + 1} link`}
                    value={row.link}
                    disabled={disabled}
                    placeholder="Link"
                    onChange={(event) =>
                      update(index, { ...row, link: event.target.value })
                    }
                  />
                </>
              ) : (
                <input
                  className="w-full bg-transparent font-bold outline-none"
                  aria-label={`Playlist ${index + 1}`}
                  value={row.text}
                  disabled={disabled}
                  placeholder="Playlist"
                  onChange={(event) =>
                    update(index, { ...row, text: event.target.value })
                  }
                />
              )}
            </div>
          </div>
          {disabled ? null : (
            <div className="mt-2 flex justify-end pl-[46px]">
              <button
                type="button"
                className="min-h-11 text-sm text-[var(--text-muted)] underline"
                aria-label={`Remove playlist ${index + 1}`}
                onClick={() =>
                  commit(rows.filter((_, rowIndex) => rowIndex !== index))
                }
              >
                Remove
              </button>
            </div>
          )}
        </article>
      ))}
      {disabled ? null : (
        <button
          type="button"
          className="min-h-11 text-left text-sm text-[var(--text-muted)] underline"
          onClick={() =>
            commit([
              ...rows,
              {
                kind: 'link',
                label: '',
                link: '',
                sep: defaultSeparator(question.id),
              },
            ])
          }
        >
          Add a playlist
        </button>
      )}
    </div>
  )
}
