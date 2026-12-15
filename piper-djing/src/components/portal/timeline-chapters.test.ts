import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * The live finding (Dec 15, 2026): a fresh plan's accessibility
 * snapshot showed Ceremony, Cocktail hour and Reception, but no
 * Dancing — bouquet, open dance and last dance were all there,
 * grouped under Dancing by kind, yet the chapter heading sat inside
 * an aria-hidden container, so assistive tech and snapshots could
 * not see it. The stored-section blocks also wore region labels, so
 * the "Reception" landmark contained the Dancing chapter. These
 * tests pin both halves: chapter headings stay exposed, and the
 * stored-section wrapper claims no landmark name of its own.
 */
describe('timeline chapter headings', () => {
  const source = readFileSync(
    new URL('./timeline-screen.tsx', import.meta.url),
    'utf8',
  )

  it('does not hide the chapter heading from assistive tech', () => {
    const header = source.slice(
      source.indexOf('function ChapterHeader'),
      source.indexOf('type ChapterGroupData'),
    )
    assert.ok(header.includes('<h2'), 'ChapterHeader renders an h2')
    // aria-hidden may only sit on the decorative spacers, never on an
    // ancestor of the heading: the heading's own opening tag and the
    // container before it must not carry it.
    const beforeHeading = header.slice(0, header.indexOf('<h2'))
    const containers = beforeHeading.match(/<div[^>]*>/g) ?? []
    const [outer, ...spacers] = containers
    assert.ok(outer && !outer.includes('aria-hidden'), outer)
    for (const spacer of spacers) {
      if (spacer.includes('shrink-0') && spacer.includes('w-[')) {
        assert.ok(spacer.includes('aria-hidden="true"'), spacer)
      }
    }
  })

  it('gives the stored-section block no region label of its own', () => {
    assert.ok(
      !source.includes('aria-label={regionLabel}'),
      'a Reception block containing Dancing must not be a Reception region',
    )
  })
})
