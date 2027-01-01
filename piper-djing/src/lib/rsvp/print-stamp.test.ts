import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Pass A (Dec 16, 2026): printing the caterer sheet stamps the same
 * last-export moment the CSV download does. The handlers need the Start
 * request context, so — the send-targets pattern — the behaviour is
 * pinned at the shared helper both paths call, and the wiring is pinned
 * structurally: one stamp helper, two callers (download + print), and
 * the print dialog's button reaching it from the couple's screen.
 *
 * Checkpoint fix (Dec 16, 2026): the print half no longer stamps on
 * the Print click — a cancelled OS print flow stamped too, clearing
 * the changed count when nothing reached the caterer. Printing now
 * only records that the flow ran; the stamp waits for the couple's
 * "Mark as sent" confirmation in Hand-offs. The CSV half is unchanged.
 */

const functionsSource = readFileSync(
  new URL('./rsvp.functions.ts', import.meta.url),
  'utf8',
)
const printSource = readFileSync(
  new URL('../../components/rsvp/print.tsx', import.meta.url),
  'utf8',
)
const manageSource = readFileSync(
  new URL('../../components/rsvp/manage.tsx', import.meta.url),
  'utf8',
)

function handlerBlock(source: string, name: string): string {
  const start = source.indexOf(`export const ${name}`)
  assert.ok(start >= 0, `${name} exists`)
  const next = source.indexOf('\nexport const ', start + 1)
  return source.slice(start, next === -1 ? undefined : next)
}

describe('the caterer export stamp (Pass A)', () => {
  it('one helper writes the stamp, through the re-apply road', () => {
    const start = functionsSource.indexOf(
      'async function stampCatererExportAt',
    )
    assert.ok(start >= 0, 'stampCatererExportAt exists')
    const block = functionsSource.slice(start, start + 600)
    assert.match(block, /updateRsvpWedding\(slug,/)
    assert.match(block, /lastCatererExportAt: stamp/)
  })

  it('the CSV download stamps through the shared helper', () => {
    const block = handlerBlock(functionsSource, 'downloadRsvpCsv')
    assert.match(block, /await stampCatererExportAt\(wedding\.slug\)/)
    // …and builds the file BEFORE stamping, against the previous stamp.
    const buildAt = block.indexOf("csvFor(wedding, 'caterer')")
    const stampAt = block.indexOf('stampCatererExportAt(wedding.slug)')
    assert.ok(buildAt >= 0 && stampAt > buildAt)
  })

  it('the print stamp handler stamps the owned wedding the same way', () => {
    const block = handlerBlock(functionsSource, 'stampCatererExport')
    assert.match(block, /await ownedWedding\(\)/)
    assert.match(block, /await stampCatererExportAt\(wedding\.slug\)/)
  })

  it('the print dialog runs onPrint before it prints', () => {
    const clickAt = printSource.indexOf('onPrint?.()')
    const printAt = printSource.indexOf('window.print()', clickAt)
    assert.ok(clickAt >= 0, 'PrintDialog calls onPrint')
    assert.ok(printAt > clickAt, 'window.print follows onPrint')
    // The caterer dialog forwards its onPrint into the shared dialog.
    const start = printSource.indexOf('export function CatererPrintDialog')
    assert.ok(start >= 0, 'CatererPrintDialog exists')
    const dialog = printSource.slice(start, start + 700)
    assert.match(dialog, /onPrint=\{onPrint\}/)
  })

  it('Hand-offs shows the changed count and stamps only on "Mark as sent"', () => {
    assert.match(manageSource, /useServerFn\(stampCatererExport\)/)
    assert.match(
      manageSource,
      /partiesChangedSinceExport\(data\.wedding\)/,
    )
    assert.match(manageSource, /changed since your last caterer sheet/)
    // The print button records the attempt; it never stamps.
    const dialogAt = manageSource.indexOf('<CatererPrintDialog')
    assert.ok(dialogAt >= 0, 'the caterer print dialog is wired')
    const dialog = manageSource.slice(dialogAt, dialogAt + 800)
    assert.match(dialog, /onPrint=\{\(\) => setPrintAttempted\(true\)\}/)
    assert.doesNotMatch(dialog, /stampPrint/)
    // The stamp waits for the couple's confirmation in Hand-offs.
    assert.match(manageSource, /Did that go to your caterer\?/)
    assert.match(manageSource, /Mark as sent/)
    const confirmAt = manageSource.indexOf('async function confirmCatererSent')
    assert.ok(confirmAt >= 0, 'the confirm handler exists')
    assert.match(
      manageSource.slice(confirmAt, confirmAt + 400),
      /await stampPrint\(\)/,
    )
    // Download filenames carry the generation day AND time.
    assert.match(manageSource, /madeOnFileStamp\(new Date\(\)\)/)
  })
})
