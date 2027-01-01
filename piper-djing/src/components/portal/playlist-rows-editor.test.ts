import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Martin's simplification (Dec 15, 2026): ONE Playlists question —
 * preset rows plus a Special group couples can add to. The preset
 * rows are per package (his ruling, later the same day): a full day
 * shows Pre-ceremony, Cocktail, Dinner and Dance; The Aisle shows
 * Pre-ceremony and Ceremony. These pins hold the wiring: the
 * question routes to the combined editor, the editor works through
 * the shared playlistModel (the same fold the plan sheet renders),
 * a save writes the canonical fields in one editTexts touch, and
 * every text input keeps the clipboard paste wiring.
 */
describe('the one Playlists question renders the combined editor', () => {
  const controls = readFileSync(
    new URL('./question-controls.tsx', import.meta.url),
    'utf8',
  )
  const editor = readFileSync(
    new URL('./playlist-rows-editor.tsx', import.meta.url),
    'utf8',
  )
  const questions = readFileSync(
    new URL('../../lib/portal/questions.ts', import.meta.url),
    'utf8',
  )

  it('the Playlists question routes to the combined editor', () => {
    assert.ok(controls.includes("question.id === 'playlists'"))
    assert.ok(controls.includes('<PlaylistsEditor'))
    assert.ok(!controls.includes("question.id === 'playlistLinks'"))
    assert.ok(!controls.includes("question.id === 'specialPlaylists'"))
  })

  it('the editor reads the combined model and writes the canonical fields in one touch', () => {
    assert.ok(editor.includes('playlistModel(planning, ceremonyOnly)'))
    assert.ok(editor.includes('playlistFields(next)'))
    assert.ok(editor.includes('editTexts(fields)'))
  })

  it("the presets render from the package's preset list, with fixed labels", () => {
    assert.ok(editor.includes('playlistPresetsFor(ceremonyOnly).map'))
    assert.ok(editor.includes('model.presets[field]'))
    assert.ok(editor.includes('ceremonyOnly'))
  })

  it('the Special group is headed and its rows can be added and removed', () => {
    assert.ok(editor.includes('>Special</p>'))
    assert.ok(editor.includes('Add a playlist'))
    assert.ok(editor.includes('Remove'))
    assert.ok(editor.includes("defaultSeparator('specialPlaylists')"))
  })

  it('a multi-line paste is intercepted at the clipboard on the preset and Special fields alike', () => {
    // The fields are single-line inputs, which strip line breaks out
    // of pasted text before the page sees it — so the paste is read
    // off the clipboard itself: into Special rows through applyPaste,
    // into a preset through pasteIntoPreset.
    assert.ok(editor.includes("event.clipboardData.getData('text')"))
    assert.ok(editor.includes('event.preventDefault()'))
    assert.ok(editor.includes('applyPaste(row, field, text)'))
    assert.ok(editor.includes('pasteIntoPreset(model, field, text)'))
    assert.ok(editor.includes('expandRowLines(row)'))
  })

  it('the two retired boxes exist as storage only, never as questions', () => {
    assert.ok(!questions.includes("id: 'playlistLinks'"))
    assert.ok(!questions.includes("id: 'specialPlaylists'"))
    const at = questions.indexOf("id: 'playlists'")
    assert.ok(at >= 0, 'the combined question exists')
    const block = questions.slice(at, at + 400)
    assert.ok(block.includes("group: 'Playlists'"))
    assert.ok(block.includes("label: 'Playlists'"))
    assert.ok(
      block.includes(
        'One link for each part of the day — plus room for special ones.',
      ),
    )
  })
})
