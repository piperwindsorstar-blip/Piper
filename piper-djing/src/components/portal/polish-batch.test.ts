import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { MOMENTS } from '../../lib/crm/planning.ts'
import { songTitle } from '../../lib/portal/questions.ts'

/**
 * Source pins for the polish batch (Martin's ruling, Dec 17, 2026,
 * from the imported-plan sweep; designed with Claude's input). The
 * lib behaviour is pinned in lib/portal/progress.test.ts (the Music
 * step status) and in plan-sheet-playlists.test.ts (the skipped
 * playlist rows); these pin the wording and the wiring the same way
 * the other component tests do.
 */

const sheet = readFileSync(new URL('./plan-sheet.tsx', import.meta.url), 'utf8')
const overview = readFileSync(
  new URL('./overview-screen.tsx', import.meta.url),
  'utf8',
)
const playlistsEditor = readFileSync(
  new URL('./playlist-rows-editor.tsx', import.meta.url),
  'utf8',
)

describe('polish batch: the plan sheet drops its bare dashes', () => {
  it('the header line joins only the parts the couple set', () => {
    assert.ok(sheet.includes("headerParts.join(' · ')"))
    assert.ok(!sheet.includes("'— guests'"), 'no dash stands in for a count')
    assert.ok(!sheet.includes("venue || '—'"), 'no dash stands in for a venue')
  })

  it('a Key detail the couple has not set leaves no row behind', () => {
    const pair = sheet.slice(
      sheet.indexOf('function Pair'),
      sheet.indexOf('function Pill'),
    )
    assert.ok(pair.includes('if (!value.trim()) return null'))
  })

  it('a pair of answers joins only the sides that are set', () => {
    const joinPair = sheet.slice(sheet.indexOf('function joinPair'))
    assert.ok(joinPair.includes("[left.trim(), right.trim()].filter(Boolean)"))
    assert.ok(!joinPair.includes('shown(left)'), 'no dash on an unset side')
  })

  it('the uplights line prints only when colours were picked', () => {
    assert.ok(sheet.includes('planning.uplightColours.trim() ?'))
    assert.ok(!sheet.includes('Uplights · ${shown('))
  })

  it('the Music lines print only when they carry a value', () => {
    assert.ok(!sheet.includes('Vibe: ${shown('), 'no "Vibe: —" line')
    assert.ok(!sheet.includes('Requests: ${shown('), 'no "Requests: —" line')
    assert.ok(sheet.includes('planning.genreChips.length > 0'))
  })

  it('the Notes section prints nothing when there are no notes', () => {
    const noteCopy = sheet.slice(
      sheet.indexOf('function noteCopy'),
      sheet.indexOf('function planDate'),
    )
    assert.ok(!noteCopy.includes("return '—'"))
    assert.ok(sheet.includes('{notes ? <p className="text-sm">{notes}</p> : null}'))
  })

  it('a moment card leaves no trailing dash lines behind', () => {
    const card = sheet.slice(
      sheet.indexOf('function MomentCard'),
      sheet.indexOf('function SongColumn'),
    )
    assert.ok(!card.includes('shown(row.notes)'), 'no dash for empty notes')
    assert.ok(card.includes('row.notes.trim() ?'))
    assert.ok(card.includes('lines.length > 0'), 'no dash for an empty moment')
  })
})

describe('polish batch: Playlists count as activity, not essentials', () => {
  it('the home step status follows sectionStarted, not the count', () => {
    // Both home surfaces (the step cards and the rail) gate their
    // "Not started" on the activity check, never on the count.
    assert.ok(overview.includes('sectionStarted(planning, section, master, ceremonyOnly)'))
    assert.ok(overview.includes(": !step.started\n                  ? 'Not started'"))
    assert.ok(overview.includes("!started\n              ? 'Not started'"))
    // The essentials wording itself is untouched.
    assert.ok(overview.includes('essentials'))
  })
})

describe('polish batch: the preset field is a vibe or a link', () => {
  it('the preset placeholder invites words or a link', () => {
    assert.ok(
      playlistsEditor.includes(
        'placeholder="acoustic, no vocals — or paste a playlist link"',
      ),
    )
    assert.ok(playlistsEditor.includes('aria-label={`${label} vibe or link`}'))
  })

  it('the Special rows keep their own label and link fields', () => {
    // A Special row carries its own Label field, so its link input
    // is honestly a link — the rename touched the presets only.
    assert.ok(playlistsEditor.includes('placeholder="Label"'))
    assert.equal(
      playlistsEditor.match(/placeholder="Link"/g)?.length,
      1,
      'only the Special link input still reads "Link"',
    )
  })
})

describe('polish batch: the parent dances are First and Second', () => {
  it('the moment labels carry no fixed mother/son or father/daughter framing', () => {
    const byKey = new Map(MOMENTS.map((moment) => [moment.key, moment.activity]))
    assert.equal(byKey.get('mother-son'), 'First parent dance')
    assert.equal(byKey.get('father-daughter'), 'Second parent dance')
  })

  it('the editor title keeps a parent dance its own name', () => {
    // "First parent dance" contains "first dance" — it must not be
    // titled as the couple's first dance song.
    assert.equal(songTitle('First parent dance'), 'First parent dance')
    assert.equal(songTitle('Second parent dance'), 'Second parent dance')
    assert.equal(songTitle('First dance'), 'Your first dance song')
  })

  it("the sheet prints who's dancing with the parent dance's song", () => {
    assert.ok(sheet.includes('function parentDancePeople'))
    assert.ok(sheet.includes("row.presetKey !== 'mother-son'"))
    assert.ok(sheet.includes("row.presetKey !== 'father-daughter'"))
    assert.ok(sheet.includes('return row.people.trim()'))
    // The names ride in the song cell, ahead of the song lines —
    // Martin announces the dancers, then the song (Dec 17, 2026).
    const row = sheet.slice(
      sheet.indexOf('function MomentRow'),
      sheet.indexOf('function MomentCard'),
    )
    const peopleAt = row.indexOf('{people ? (')
    const linesAt = row.indexOf('<MomentLines row={row} />')
    assert.ok(peopleAt > 0 && linesAt > peopleAt)
  })

  it("the editor asks a parent dance \"Who's dancing?\"", () => {
    const editors = readFileSync(
      new URL('./moment-editors.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(editors.includes('peopleLabel = \'People\''))
    assert.ok(
      editors.includes('peopleLabel={parentDance ? "Who\'s dancing?" : undefined}'),
    )
    assert.ok(
      editors.includes(
        "row.presetKey === 'mother-son' || row.presetKey === 'father-daughter'",
      ),
    )
  })
})
