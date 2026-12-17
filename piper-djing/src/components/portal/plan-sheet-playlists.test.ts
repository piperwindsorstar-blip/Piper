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
    // Only the filled presets reach the list (Dec 17, 2026, sweep
    // ruling): the shared preset list is filtered on a stored value
    // before it is mapped.
    assert.ok(source.includes('playlistPresetsFor(ceremonyOnly).filter('))
    assert.ok(songs.includes('filledPresets.map'))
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

/**
 * Martin's ruling (Dec 17, 2026, from the Jessica & Brett test
 * portal): the sheet prints each playlist's VALUE beside its label,
 * the way Music → Playlists shows it. Before this, a link printed
 * as the bare label (the address lived only in the href, invisible
 * on paper) and a typed value — "See shared apple music playlist" —
 * printed nothing at all.
 *
 * The sweep ruling later the same day supersedes that morning's
 * empty-row clause: an empty row no longer keeps a bare "Label —" —
 * it does not print at all, and when no preset is filled the whole
 * Playlists block stays off the sheet.
 */
describe('plan sheet playlists: the value prints beside the label', () => {
  const source = readFileSync(
    new URL('./plan-sheet.tsx', import.meta.url),
    'utf8',
  )
  const playlist = source.slice(source.indexOf('function Playlist('))

  it('renders the stored value next to the label', () => {
    assert.ok(playlist.includes('`${label} — ${value}`'))
    assert.ok(playlist.includes('{value}'))
  })

  it('skips an empty row instead of printing its name beside a dash', () => {
    assert.ok(!playlist.includes('if (!value) return'))
    assert.ok(!source.includes('{label} —</span>'))
    assert.ok(
      source.includes('playlistGroups.presets[field].trim()'),
      'the caller filters the presets on a stored value',
    )
    assert.ok(
      source.includes('filledPresets.length > 0'),
      'the Playlists block renders only when a preset is filled',
    )
  })

  it('no longer swaps the value for a platform name', () => {
    assert.ok(!playlist.includes('linkPlatform'))
    assert.ok(!playlist.includes('(${platform})'))
  })
})
