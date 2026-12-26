import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Source pins for the fix batch (Martin's ruling, Dec 17, 2026, from
 * the imported-plan sweep; designed with Claude's input). The lib
 * behaviour is pinned in lib/portal/arrival-songs.test.ts; these pin
 * the editor wiring the same way the other component tests do —
 * the couple portal timeline and the Desk editor wizard render the
 * same MomentEditor, so the affordances exist in both by
 * construction.
 */

const editors = readFileSync(
  new URL('./moment-editors.tsx', import.meta.url),
  'utf8',
)
const controls = readFileSync(
  new URL('./question-controls.tsx', import.meta.url),
  'utf8',
)

describe('fix batch: arrival and cocktail songs get a home', () => {
  const optional = editors.slice(
    editors.indexOf('function OptionalSongs'),
    editors.indexOf('function Speakers'),
  )

  it('the optional-songs block carries the adopted prompt', () => {
    assert.ok(optional.includes("Any songs you'd love to hear?"))
  })

  it('the block reuses the one song box and the extras list', () => {
    assert.ok(optional.includes('<SongBox'))
    assert.ok(optional.includes('<ExtraSongs'))
    assert.ok(optional.includes('<CouplePicks'))
  })

  it('both timed editors render the block', () => {
    const timeOnly = editors.slice(
      editors.indexOf('function TimeOnly'),
      editors.indexOf('function TimeNotesMoment'),
    )
    const timeNotes = editors.slice(
      editors.indexOf('function TimeNotesMoment'),
      editors.indexOf('function OptionalSongs'),
    )
    assert.ok(timeOnly.includes('<OptionalSongs'))
    assert.ok(timeNotes.includes('<OptionalSongs'))
  })
})

describe('fix batch: the duplicate note on a moment', () => {
  it('the song box renders the note only when told the pick repeats', () => {
    const box = editors.slice(
      editors.indexOf('function SongBox'),
      editors.indexOf('function EntrySong'),
    )
    assert.ok(box.includes('Already on this moment'))
    assert.ok(box.includes('duplicate ?'))
  })

  it('the main song, the extras and the entry lists all ask the helper', () => {
    assert.ok(
      editors.split('songRepeatedOnMoment(').length - 1 >= 4,
      'expected the repeat check at the main song, extras, and both entry-list rows',
    )
    assert.ok(editors.includes('duplicate={songRepeatedOnMoment(row, row)}'))
    assert.ok(
      editors.includes(
        'duplicate={songRepeatedOnMoment(row, entry, entry.id)}',
      ),
    )
  })

  it('the note is a plain status line, with no refusal wording attached', () => {
    const box = editors.slice(
      editors.indexOf('function SongBox'),
      editors.indexOf('function EntrySong'),
    )
    const at = box.indexOf('Already on this moment')
    const note = box.slice(at - 200, at + 'Already on this moment'.length)
    assert.ok(note.includes('role="status"'))
    assert.ok(!note.includes('disabled'))
  })
})

describe('fix batch: the "Artist" placeholder leak', () => {
  it('the collapsed song-list row never falls back to the word "Artist"', () => {
    assert.ok(!controls.includes("|| 'Artist'"))
    assert.ok(!controls.includes('|| "Artist"'))
  })

  it('the artist line renders only when the couple named one', () => {
    assert.ok(controls.includes('item.artist.trim() ?'))
  })

  it('no substitute filler was put in its place', () => {
    assert.ok(!controls.includes('Artist not specified'))
    assert.ok(!controls.includes('Artist not given'))
    assert.ok(!editors.includes('Artist not specified'))
  })
})
