import type { Planning } from '../crm/planning.ts'
import {
  parsePlaylistRows,
  playlistRowText,
  serializePlaylistRows,
} from './playlist-rows.ts'
import type { PlaylistRow } from './playlist-rows.ts'

/**
 * The one Playlists question (Martin's simplification, Dec 15, 2026):
 * the two playlist boxes and the retired per-part fields became a
 * single question — preset rows with fixed labels, each holding one
 * link, plus a Special group of label + link rows a couple can add
 * to freely. Which presets a couple sees follows their package
 * (Martin's ruling, later the same day): a full day shows
 * Pre-ceremony, Cocktail, Dinner and Dance; The Aisle — ceremony
 * only — shows Pre-ceremony and Ceremony instead, the rest of the
 * day's presets hidden at view level only, their stored links kept.
 *
 * This module is the combined model the editor and the plan sheet
 * BOTH read, so the two can never disagree about what a couple's
 * playlists are. Storage stays the fields that already exist: the
 * presets write to their own fields, the Special rows write to
 * specialPlaylists, and the legacy playlistLinks box is folded in on
 * load and cleared on the first save through the new editor — its
 * content absorbed into the canonical fields, nothing dropped.
 */

export const PLAYLIST_PRESETS = [
  { field: 'preCeremony', label: 'Pre-ceremony' },
  { field: 'ceremony', label: 'Ceremony' },
  { field: 'cocktail', label: 'Cocktail' },
  { field: 'dinner', label: 'Dinner' },
  { field: 'dance', label: 'Dance' },
] as const

export type PlaylistPresetField = (typeof PLAYLIST_PRESETS)[number]['field']

/**
 * The preset rows a couple is shown, in display order: the full day
 * gets every part of it except the Ceremony preset, which belongs to
 * The Aisle alone; a ceremony-only couple gets Pre-ceremony and
 * Ceremony, and never sees Cocktail, Dinner or Dance. Filtering is
 * view-level — the model always carries every field, so a hidden
 * preset's stored link survives untouched.
 */
export function playlistPresetsFor(
  ceremonyOnly: boolean,
): readonly (typeof PLAYLIST_PRESETS)[number][] {
  return PLAYLIST_PRESETS.filter(({ field }) =>
    ceremonyOnly
      ? field === 'preCeremony' || field === 'ceremony'
      : field !== 'ceremony',
  )
}

export type PlaylistModel = {
  presets: Record<PlaylistPresetField, string>
  special: PlaylistRow[]
}

/** The stored fields the combined question reads and writes. */
export type PlaylistFields = Record<PlaylistPresetField, string> & {
  specialPlaylists: string
  playlistLinks: string
}

/**
 * The spellings of a preset's name that count as that preset when a
 * legacy playlist-links line is folded in: the label itself, its
 * unhyphenated and run-together forms, a longer house name where
 * one exists ("Cocktail hour" is the chapter's name for the cocktail
 * preset), and close kin a couple would plausibly write ("Cocktails",
 * "Dance floor"). Matching is case-insensitive and indifferent to
 * punctuation: the label is normalised (case-folded, every run of
 * non-alphanumerics treated as one space, whitespace collapsed)
 * before it is compared against this table, whose entries are
 * written in that same normalised form. Anything that matches
 * nothing falls to Special — the safe side, where the line keeps
 * its label and loses nothing (Claude's confirmation pass, Dec 15,
 * 2026).
 */
const PRESET_ALIASES: Record<PlaylistPresetField, string[]> = {
  preCeremony: ['pre ceremony', 'preceremony'],
  ceremony: ['ceremony'],
  cocktail: ['cocktail', 'cocktails', 'cocktail hour'],
  dinner: ['dinner'],
  dance: ['dance', 'dancing', 'dance floor', 'dancefloor'],
}

function normalizeLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The preset a folded line's label names, or null when it names none. */
export function presetFieldForLabel(label: string): PlaylistPresetField | null {
  const wanted = normalizeLabel(label)
  if (!wanted) return null
  for (const { field } of PLAYLIST_PRESETS) {
    if (PRESET_ALIASES[field].includes(wanted)) return field
  }
  return null
}

/**
 * A stored plan → the combined model. The preset fields fill their
 * preset rows. Each legacy playlistLinks line is parsed with the
 * playlist-rows parser: a line whose label names a preset fills that
 * preset row when the preset's own field is still empty (and no
 * earlier folded line took it); every other line becomes a Special
 * row, keeping its label. specialPlaylists lines are Special rows as
 * they always were, after the folded-in leftovers.
 *
 * One fold is package-aware: a line naming Ceremony folds into the
 * Ceremony preset only for a ceremony-only couple whose preset is
 * still empty — for a full-day couple (who is never shown that
 * preset), or once the preset is filled, the line becomes a Special
 * row keeping its label, like any other collision.
 */
export function playlistModel(
  planning: Planning,
  ceremonyOnly = false,
): PlaylistModel {
  const presets: Record<PlaylistPresetField, string> = {
    preCeremony: planning.preCeremony,
    ceremony: planning.ceremony,
    cocktail: planning.cocktail,
    dinner: planning.dinner,
    dance: planning.dance,
  }
  const special: PlaylistRow[] = []
  const folded = new Set<PlaylistPresetField>()
  for (const row of parsePlaylistRows(planning.playlistLinks)) {
    if (row.kind === 'link') {
      const field = presetFieldForLabel(row.label)
      if (
        field &&
        (field !== 'ceremony' || ceremonyOnly) &&
        !presets[field].trim() &&
        !folded.has(field)
      ) {
        presets[field] = row.link
        folded.add(field)
        continue
      }
    }
    special.push(row)
  }
  special.push(...parsePlaylistRows(planning.specialPlaylists))
  return { presets, special }
}

/**
 * The model → the stored fields a save writes. Presets go to their
 * own fields, Special rows serialize into specialPlaylists, and
 * playlistLinks is cleared: by the time a save happens its content
 * has been absorbed into the canonical fields, so keeping it would
 * print (and fold) everything twice.
 */
export function playlistFields(model: PlaylistModel): PlaylistFields {
  return {
    preCeremony: model.presets.preCeremony,
    ceremony: model.presets.ceremony,
    cocktail: model.presets.cocktail,
    dinner: model.presets.dinner,
    dance: model.presets.dance,
    specialPlaylists: serializePlaylistRows(model.special),
    playlistLinks: '',
  }
}

/** The seven stored values the combined question is built from. */
export function playlistSource(planning: Planning): PlaylistFields {
  return {
    preCeremony: planning.preCeremony,
    ceremony: planning.ceremony,
    cocktail: planning.cocktail,
    dinner: planning.dinner,
    dance: planning.dance,
    specialPlaylists: planning.specialPlaylists,
    playlistLinks: planning.playlistLinks,
  }
}

/**
 * A multi-line paste into a preset's link field (the paste wiring
 * from the row editor, carried over): the pasted lines parse by the
 * usual rules. Into a still-empty preset, a first line that is the
 * preset's own — a bare link, or a label + link line naming this
 * preset — sets the preset's link; every other line, and every line
 * pasted into a preset that already holds a link, becomes a Special
 * row instead. A typed link is never overwritten by a paste, and no
 * pasted line is ever dropped.
 */
export function pasteIntoPreset(
  model: PlaylistModel,
  field: PlaylistPresetField,
  pastedText: string,
): PlaylistModel {
  const rows = parsePlaylistRows(pastedText)
  if (rows.length === 0) return model
  const special = [...model.special]
  let presets = model.presets
  let rest = rows
  if (!presets[field].trim()) {
    const [first, ...others] = rows
    if (first) {
      if (first.kind === 'text') {
        presets = { ...presets, [field]: first.text }
        rest = others
      } else if (presetFieldForLabel(first.label) === field) {
        presets = { ...presets, [field]: first.link }
        rest = others
      }
    }
  }
  special.push(...rest)
  return { presets, special }
}

/**
 * The model's printable lines, in sheet order: each filled preset
 * the couple is shown as "Label - link", then each Special row as
 * written. This is the combined question's text value — what marks
 * it answered — so a ceremony-only couple's progress counts only the
 * groups they can see: a link sitting in a hidden preset (filled
 * before a downgrade, say) does not mark their question answered.
 */
export function playlistsText(
  planning: Planning,
  ceremonyOnly = false,
): string {
  const model = playlistModel(planning, ceremonyOnly)
  const lines: string[] = []
  for (const { field, label } of playlistPresetsFor(ceremonyOnly)) {
    const link = model.presets[field].trim()
    if (link) lines.push(`${label} - ${link}`)
  }
  for (const row of model.special) lines.push(playlistRowText(row))
  return lines.filter(Boolean).join('\n')
}

/** The names of what a couple has added, for the rail summary. */
export function playlistLabels(
  planning: Planning,
  ceremonyOnly = false,
): string[] {
  const model = playlistModel(planning, ceremonyOnly)
  const labels: string[] = []
  for (const { field, label } of playlistPresetsFor(ceremonyOnly)) {
    if (model.presets[field].trim()) labels.push(label)
  }
  for (const row of model.special) {
    labels.push(row.kind === 'link' ? row.label || row.link : row.text)
  }
  return labels.filter(Boolean)
}
