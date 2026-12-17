import { useEffect, useRef, useState } from 'react'
import { SPECIAL_PLAYLISTS_MAX } from '../../lib/crm/planning.ts'
import {
  applyPaste,
  defaultSeparator,
  expandRowLines,
  serializePlaylistRows,
} from '../../lib/portal/playlist-rows.ts'
import type {
  PlaylistField,
  PlaylistRow,
} from '../../lib/portal/playlist-rows.ts'
import {
  pasteIntoPreset,
  playlistFields,
  playlistModel,
  playlistPresetsFor,
  playlistSource,
} from '../../lib/portal/playlists.ts'
import type {
  PlaylistModel,
  PlaylistPresetField,
} from '../../lib/portal/playlists.ts'
import { usePortal } from './portal-state.tsx'

/**
 * The one Playlists question (Martin's simplification, Dec 15, 2026):
 * preset rows with fixed labels, each holding one link, plus a
 * Special group of label + link rows a couple can add to freely.
 * The presets are the package's own (Martin's ruling, later the
 * same day): a full day shows Pre-ceremony, Cocktail, Dinner and
 * Dance; The Aisle shows Pre-ceremony and Ceremony, the rest hidden
 * at view level only — the model still carries their stored links,
 * and a save writes them back untouched. It reads and writes
 * through the combined playlistModel, the same fold the plan sheet
 * renders, and a save writes the canonical fields in one touch: the
 * presets to their fields, the Special rows to specialPlaylists,
 * and the legacy playlistLinks box cleared — absorbed, never
 * dropped, never counted twice.
 */
export function PlaylistsEditor({ disabled }: { disabled: boolean }) {
  const { planning, editTexts, ceremonyOnly } = usePortal()
  const signature = JSON.stringify(playlistSource(planning))
  const [model, setModel] = useState<PlaylistModel>(() =>
    playlistModel(planning, ceremonyOnly),
  )
  // The stored values this editor last wrote. A different signature
  // means someone else (the other partner, the Desk) changed them:
  // re-read the model from the plan.
  const written = useRef(signature)
  useEffect(() => {
    if (signature === written.current) return
    written.current = signature
    setModel(playlistModel(planning, ceremonyOnly))
  }, [signature, planning, ceremonyOnly])

  // Set when a change was refused because the Special rows are at
  // the stored field's limit — the refusal shows its reason below.
  const [specialFull, setSpecialFull] = useState(false)

  function commit(next: PlaylistModel) {
    // The Special rows serialize into one stored field with a hard
    // length. Growth past it is refused HERE, where the couple can
    // see why, instead of landing in the plan and being clipped away
    // on save. Shrinking or rearranging a full list still goes
    // through, and the preset fields are never blocked by it.
    const nextLength = serializePlaylistRows(next.special).length
    const heldLength = serializePlaylistRows(model.special).length
    if (nextLength > SPECIAL_PLAYLISTS_MAX && nextLength > heldLength) {
      setSpecialFull(true)
      return
    }
    setSpecialFull(false)
    setModel(next)
    const fields = playlistFields(next)
    written.current = JSON.stringify(fields)
    editTexts(fields)
  }

  function setPreset(field: PlaylistPresetField, value: string) {
    commit({ ...model, presets: { ...model.presets, [field]: value } })
  }

  // These fields are single-line inputs, and a single-line input
  // strips the line breaks out of pasted text before the page sees
  // the value — so a paste carrying line breaks is read from the
  // clipboard itself and split here; one without falls through to
  // the ordinary paste, exactly as before. Returns whether it
  // intercepted.
  function pastePreset(field: PlaylistPresetField, text: string) {
    if (!/[\r\n]/.test(text)) return false
    commit(pasteIntoPreset(model, field, text))
    return true
  }

  function commitSpecial(next: PlaylistRow[]) {
    commit({ ...model, special: next })
  }

  function updateSpecial(index: number, row: PlaylistRow) {
    // A paste carrying line breaks becomes one row per line, right
    // here — never a field that secretly holds two playlists.
    commitSpecial([
      ...model.special.slice(0, index),
      ...expandRowLines(row),
      ...model.special.slice(index + 1),
    ])
  }

  function pasteSpecial(index: number, field: PlaylistField, text: string) {
    if (!/[\r\n]/.test(text)) return false
    const row = model.special[index]
    if (!row) return false
    commitSpecial([
      ...model.special.slice(0, index),
      ...applyPaste(row, field, text),
      ...model.special.slice(index + 1),
    ])
    return true
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {playlistPresetsFor(ceremonyOnly).map(({ field, label }) => (
        <article key={field} className="rounded-[18px] bg-[var(--field)] p-4">
          <p className="font-bold">{label}</p>
          <input
            className="mt-1 w-full bg-transparent text-sm text-[var(--text-muted)] outline-none"
            aria-label={`${label} vibe or link`}
            value={model.presets[field]}
            disabled={disabled}
            placeholder="acoustic, no vocals — or paste a playlist link"
            onChange={(event) => setPreset(field, event.target.value)}
            onPaste={(event) => {
              if (pastePreset(field, event.clipboardData.getData('text')))
                event.preventDefault()
            }}
          />
        </article>
      ))}
      <p className="mt-2 font-bold">Special</p>
      {model.special.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">
          No special playlists yet.
        </p>
      ) : null}
      {model.special.map((row, index) => (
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
                    aria-label={`Special playlist ${index + 1} label`}
                    value={row.label}
                    disabled={disabled}
                    placeholder="Label"
                    onChange={(event) =>
                      updateSpecial(index, {
                        ...row,
                        label: event.target.value,
                      })
                    }
                    onPaste={(event) => {
                      if (
                        pasteSpecial(
                          index,
                          'label',
                          event.clipboardData.getData('text'),
                        )
                      )
                        event.preventDefault()
                    }}
                  />
                  <input
                    className="mt-1 w-full bg-transparent text-sm text-[var(--text-muted)] outline-none"
                    aria-label={`Special playlist ${index + 1} link`}
                    value={row.link}
                    disabled={disabled}
                    placeholder="Link"
                    onChange={(event) =>
                      updateSpecial(index, {
                        ...row,
                        link: event.target.value,
                      })
                    }
                    onPaste={(event) => {
                      if (
                        pasteSpecial(
                          index,
                          'link',
                          event.clipboardData.getData('text'),
                        )
                      )
                        event.preventDefault()
                    }}
                  />
                </>
              ) : (
                <input
                  className="w-full bg-transparent font-bold outline-none"
                  aria-label={`Special playlist ${index + 1}`}
                  value={row.text}
                  disabled={disabled}
                  placeholder="Playlist"
                  onChange={(event) =>
                    updateSpecial(index, {
                      ...row,
                      text: event.target.value,
                    })
                  }
                  onPaste={(event) => {
                    if (
                      pasteSpecial(
                        index,
                        'text',
                        event.clipboardData.getData('text'),
                      )
                    )
                      event.preventDefault()
                  }}
                />
              )}
            </div>
          </div>
          {disabled ? null : (
            <div className="mt-2 flex justify-end pl-[46px]">
              <button
                type="button"
                className="min-h-11 text-sm text-[var(--text-muted)] underline"
                aria-label={`Remove special playlist ${index + 1}`}
                onClick={() =>
                  commitSpecial(
                    model.special.filter((_, rowIndex) => rowIndex !== index),
                  )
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
          disabled={
            serializePlaylistRows(model.special).length >= SPECIAL_PLAYLISTS_MAX
          }
          onClick={() =>
            commitSpecial([
              ...model.special,
              {
                kind: 'link',
                label: '',
                link: '',
                sep: defaultSeparator('specialPlaylists'),
              },
            ])
          }
        >
          Add a playlist
        </button>
      )}
      {specialFull ? (
        <p className="text-sm text-[var(--text-muted)]" role="status">
          Your special playlists are full — that&apos;s the most this list
          holds. Take one off to add another.
        </p>
      ) : null}
    </div>
  )
}
