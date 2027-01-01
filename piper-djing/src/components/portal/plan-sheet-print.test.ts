import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * The plan sheet on paper (Dec 15, 2026): with Songs moved to the
 * bottom, its heading is the one most likely to strand at a page
 * foot with the lists on the next page. The print rules in
 * styles.css are the only thing standing between the sheet and
 * that split, and they are invisible to every other test — these
 * pins hold them in place. Rows and cards already refused to split;
 * headings now keep with what they head.
 */
describe('plan sheet print rules', () => {
  const css = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8')
  const print = css.slice(css.indexOf('@media print'))

  it('the print block exists and is scoped to the sheet', () => {
    assert.ok(print.length > 0)
    assert.ok(print.includes('.plan-sheet'))
  })

  it('section headings keep with the lines that follow them', () => {
    assert.ok(print.includes('.plan-sheet section > h2'))
    assert.ok(print.includes('break-after: avoid'))
  })

  it('column and phase headings keep with their lists and tables', () => {
    assert.ok(print.includes('.plan-sheet h3'))
    assert.ok(print.includes('.plan-phase h3'))
  })

  it('rows and cards still refuse to split across pages', () => {
    assert.ok(print.includes('.plan-row'))
    assert.ok(print.includes('break-inside: avoid'))
  })
})
