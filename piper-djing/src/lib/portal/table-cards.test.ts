import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CARD_SIZES,
  CARD_STYLES,
  MAX_TABLES,
  cardColourwayOf,
  cardSizeOf,
  cardStyleOf,
  printRun,
  qrShare,
  sheetsOf,
} from './table-cards.ts'

describe('the B-Sides table-card styles and sizes', () => {
  it('offers five styles, one of them with colourways', () => {
    assert.deepEqual(
      CARD_STYLES.map((style) => style.id),
      ['classic', 'after-dark', 'heirloom', 'big-code', 'tracklist'],
    )
    assert.deepEqual(
      CARD_STYLES.filter((style) => style.colourways).map((style) => style.id),
      ['heirloom'],
    )
  })

  it('keeps the printed QR at or above the readable floor per size', () => {
    const byId = Object.fromEntries(CARD_SIZES.map((size) => [size.id, size]))
    assert.ok(byId['4x6'].qrIn >= 1.25)
    assert.ok(byId['5x7'].qrIn >= 1.5)
    assert.ok(byId['full'].qrIn >= 4)
    // The preview never shows a smaller share than the paper gets.
    for (const size of CARD_SIZES) {
      assert.equal(qrShare(size), size.qrIn / size.widthIn)
    }
  })

  it('falls back to the defaults for unknown picks', () => {
    assert.equal(cardStyleOf('heirloom'), 'heirloom')
    assert.equal(cardStyleOf('nonsense'), 'classic')
    assert.equal(cardStyleOf(undefined), 'classic')
    assert.equal(cardColourwayOf('sage'), 'sage')
    assert.equal(cardColourwayOf('purple'), 'gold')
    assert.equal(cardSizeOf('4x6').id, '4x6')
    assert.equal(cardSizeOf('poster').id, '5x7')
  })

  it('prints a sheet of plain cards when table numbers are off', () => {
    assert.deepEqual(printRun(cardSizeOf('5x7'), false, 10), [
      { table: null },
      { table: null },
    ])
    assert.deepEqual(printRun(cardSizeOf('full'), false, 10), [
      { table: null },
    ])
  })

  it('prints one numbered card per table, capped', () => {
    assert.deepEqual(printRun(cardSizeOf('4x6'), true, 3), [
      { table: 1 },
      { table: 2 },
      { table: 3 },
    ])
    assert.equal(printRun(cardSizeOf('4x6'), true, 500).length, MAX_TABLES)
    assert.deepEqual(printRun(cardSizeOf('4x6'), true, 0), [{ table: 1 }])
  })

  it('groups a run into sheets of the size’s per-sheet count', () => {
    const run = printRun(cardSizeOf('5x7'), true, 5)
    const sheets = sheetsOf(run, 2)
    assert.deepEqual(
      sheets.map((sheet) => sheet.map((card) => card.table)),
      [[1, 2], [3, 4], [5]],
    )
  })
})
