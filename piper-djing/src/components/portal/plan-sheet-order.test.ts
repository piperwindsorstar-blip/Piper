import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Martin's ruling (Dec 15, 2026): on the wedding plan sheet, Must
 * play and Do not play go at the BOTTOM of the page — the Songs
 * section renders last, after Key details, DJ setup, Run of show,
 * Music and Notes. The order lives in PlanSheet's JSX, and PlanSheet
 * is shared by the couple page, the planner share view and the Desk
 * plan sheet, so one pin here holds all three surfaces to it.
 */
describe('plan sheet section order', () => {
  const source = readFileSync(
    new URL('./plan-sheet.tsx', import.meta.url),
    'utf8',
  )
  const at = (needle: string) => {
    const index = source.indexOf(needle)
    assert.ok(index >= 0, `missing: ${needle}`)
    return index
  }

  it('renders the Songs section last, after every other section', () => {
    const songs = at('<Section title="Songs">')
    for (const title of [
      'Key details',
      'DJ setup',
      'Run of show',
      'Music',
      'Notes',
    ]) {
      assert.ok(
        at(`<Section title="${title}">`) < songs,
        `${title} must render above Songs`,
      )
    }
    assert.ok(
      songs < at('<footer'),
      'Songs renders before the sheet footer, as the last section',
    )
  })

  it('has exactly one Songs section', () => {
    assert.equal(source.split('<Section title="Songs">').length - 1, 1)
  })

  it('keeps Must play before Do not play inside Songs', () => {
    const songs = source.slice(at('<Section title="Songs">'))
    const must = songs.indexOf('title="Must play"')
    const never = songs.indexOf('title="Do not play"')
    assert.ok(must >= 0 && never >= 0, 'both song columns render')
    assert.ok(must < never, 'Must play comes before Do not play')
  })
})
