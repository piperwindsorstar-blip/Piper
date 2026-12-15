import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Martin's ruling (Dec 15, 2026): the playlist questions collect one
 * row per playlist — the separations are built into the question,
 * not left to a couple pressing Enter in a free-text box. These pins
 * hold the wiring: both playlist questions render the row editor,
 * and the editor saves through the same editText line-based storage
 * the textarea used.
 */
describe('playlist questions render as structured rows', () => {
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

  it('both playlist questions route to the row editor', () => {
    assert.ok(
      controls.includes(
        "question.id === 'playlistLinks' || question.id === 'specialPlaylists'",
      ),
    )
    assert.ok(controls.includes('<PlaylistRows'))
  })

  it('the editor reads and writes the stored line-based text', () => {
    assert.ok(editor.includes('parsePlaylistRows(stored)'))
    assert.ok(editor.includes('serializePlaylistRows(next)'))
    assert.ok(editor.includes('editText(question.id, text)'))
  })

  it('a paste carrying line breaks is split into rows at edit time', () => {
    assert.ok(editor.includes('expandRowLines(row)'))
  })

  it('a multi-line paste is intercepted at the clipboard on all three fields', () => {
    // The fields are single-line inputs, which strip line breaks out
    // of pasted text before the page sees it — so the paste has to be
    // read off the clipboard itself, on the label, link and text
    // inputs alike, and run through applyPaste.
    assert.equal(editor.match(/onPaste=/g)?.length, 3)
    assert.ok(editor.includes("event.clipboardData.getData('text')"))
    assert.ok(editor.includes('event.preventDefault()'))
    assert.ok(editor.includes('applyPaste(row, field, text)'))
    const flat = editor.replace(/\s+/g, '')
    for (const field of ['label', 'link', 'text']) {
      assert.ok(
        flat.includes(`pasteText(index,'${field}',`),
        `the paste handler is wired for the ${field} field`,
      )
    }
  })

  it('rows can be added and removed', () => {
    assert.ok(editor.includes('Add a playlist'))
    assert.ok(editor.includes('Remove'))
    assert.ok(editor.includes('defaultSeparator(question.id)'))
  })

  it('the special playlists question is asked in the Playlists group', () => {
    const at = questions.indexOf("id: 'specialPlaylists'")
    assert.ok(at >= 0, 'the question exists')
    const block = questions.slice(at, at + 400)
    assert.ok(block.includes("group: 'Playlists'"))
    assert.ok(block.includes("label: 'Any special playlists?'"))
    assert.ok(
      questions.indexOf("id: 'playlistLinks'") < at,
      'special playlists follow playlist links, as they did before',
    )
  })
})
