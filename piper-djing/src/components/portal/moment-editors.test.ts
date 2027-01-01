import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Martin's ruling (Dec 17, 2026, from the Jessica & Brett test
 * portal): a moment a couple legitimately has more than one song
 * for — the couple's processional above all — takes extra songs the
 * way the grand entrance takes entries, so a second song never
 * replaces the first or has to live in the moment's Notes. The
 * extras ride the row's entries (the same list the party moments
 * use) inside SingleSong, the one editor every song moment shares —
 * the couple portal timeline and the Desk editor wizard both render
 * it, so the affordance exists in both by construction.
 */
describe('moment editors: extra songs on a song moment', () => {
  const source = readFileSync(
    new URL('./moment-editors.tsx', import.meta.url),
    'utf8',
  )
  const single = source.slice(source.indexOf('function SingleSong'))
  const extras = source.slice(
    source.indexOf('function ExtraSongs'),
    source.indexOf('function SingleSong'),
  )

  it('SingleSong renders the extras block', () => {
    assert.ok(single.includes('<ExtraSongs'))
  })

  it('adding an extra rides the shared entries helpers', () => {
    assert.ok(extras.includes('addCustomEntry(entries)'))
    assert.ok(extras.includes('patchEntry(entries, entry.id, change)'))
    assert.ok(extras.includes('removeEntry(entries, entry.id)'))
  })

  it('the add control is labelled for songs, not people', () => {
    assert.ok(extras.includes('+ Add another song'))
    assert.ok(!extras.includes('Who is this'))
  })

  it('each extra is numbered after the main song', () => {
    assert.ok(extras.includes('Song ${index + 2}'))
  })
})
