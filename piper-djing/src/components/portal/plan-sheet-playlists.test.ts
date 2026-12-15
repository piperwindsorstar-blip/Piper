import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Martin's ruling (Dec 15, 2026): on the plan sheet, every playlist
 * gets its own line. The four named playlists used to share one line
 * joined by " · " (they only stacked on paper, via a print rule),
 * and the special-playlists and playlist-links boxes printed as one
 * run-on paragraph even when the couple had typed one playlist per
 * line. PlanSheet is shared by the couple page, the planner share
 * view and the Desk plan sheet, so these pins hold all of them.
 */
describe('plan sheet playlists, one per line', () => {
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

  it('renders each named playlist as its own list item, in order', () => {
    const items = songs.match(/<li className="plan-playlist-item">/g) ?? []
    assert.equal(items.length, 4)
    const labels = ['Pre-ceremony', 'Cocktail', 'Dinner', 'Dance']
    const positions = labels.map((label) => songs.indexOf(`label="${label}"`))
    assert.ok(
      positions.every((position) => position >= 0),
      'all four named playlists render',
    )
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions,
      'named playlists keep their order',
    )
  })

  it('renders the special playlists and playlist links line by line', () => {
    assert.ok(source.includes('playlistLines(planning.specialPlaylists)'))
    assert.ok(source.includes('playlistLines(planning.playlistLinks)'))
    assert.ok(
      songs.includes('specialPlaylistLines.map'),
      'special playlists map line entries to their own elements',
    )
    assert.ok(
      songs.includes('playlistLinkLines.map'),
      'playlist links map line entries to their own elements',
    )
  })

  it('keeps the same lead-in labels as before', () => {
    assert.ok(songs.includes('<p>Playlists:</p>'))
    assert.ok(songs.includes('<p>Playlist links:</p>'))
  })
})
