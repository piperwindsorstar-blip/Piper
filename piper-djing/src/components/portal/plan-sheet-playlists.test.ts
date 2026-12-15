import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Martin's rulings (Dec 15, 2026): on the plan sheet, every playlist
 * gets its own line — and the sheet renders the groups of the one
 * Playlists question from the same combined playlistModel the portal
 * editor folds, so the sheet and the question can never disagree and
 * no playlist ever prints twice. The groups shown are the package's
 * own: a full day shows Pre-ceremony, Cocktail, Dinner, Dance and
 * Special; The Aisle shows Pre-ceremony, Ceremony and Special.
 * PlanSheet is shared by the couple page, the planner share view and
 * the Desk plan sheet, so these pins hold all of them.
 */
describe('plan sheet playlists: the combined model, one per line', () => {
  const source = readFileSync(
    new URL('./plan-sheet.tsx', import.meta.url),
    'utf8',
  )
  const songs = source.slice(source.indexOf('<Section title="Songs">'))

  it('no longer joins the named playlists onto one line', () => {
    assert.ok(
      !songs.includes('plan-playlist-sep'),
      'the separator spans are gone',
    )
    assert.ok(
      !songs.includes("{' · '}"),
      'no middot join remains in the Songs section',
    )
  })

  it('renders the presets from the shared model, in order', () => {
    assert.ok(source.includes('playlistModel(planning, ceremonyOnly)'))
    assert.ok(songs.includes('playlistPresetsFor(ceremonyOnly).map'))
    assert.ok(songs.includes('playlistGroups.presets[field]'))
    assert.equal(
      songs.match(/<li key={field} className="plan-playlist-item">/g)?.length,
      1,
      'one list item per preset, mapped from the shared preset list',
    )
  })

  it('renders the Special group line by line, under its own lead-in', () => {
    assert.ok(songs.includes('<p>Special:</p>'))
    assert.ok(songs.includes('playlistGroups.special.map'))
    assert.ok(songs.includes('playlistRowText(row)'))
  })

  it('the folded legacy box no longer renders as its own block', () => {
    assert.ok(!songs.includes('<p>Playlist links:</p>'))
    assert.ok(!songs.includes('playlistLines(planning.playlistLinks)'))
    assert.ok(!songs.includes('playlistLines(planning.specialPlaylists)'))
  })

  it('keeps the Playlists lead-in label', () => {
    assert.ok(songs.includes('<p>Playlists:</p>'))
  })
})
