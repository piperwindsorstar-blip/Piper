import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * The mobile portal navigation (Dec 15, 2026): below the desktop
 * breakpoint the portal used to have NO top header at all — the
 * only menu was a bottom sheet that appeared on rail screens only.
 * Martin approved the mockup that mirrors the web view instead: a
 * top header with a Menu button, the four sections as a tab row
 * under it, and the full menu dropping from the top — with the
 * bottom sheet gone and its question list rehoused in the panel.
 * These pins hold that shape, plus the wedding-week quiet rule:
 * inside the last seven days the mobile chrome shows no progress
 * (no "% planned", no tab tracks), like the wedding-week home.
 */
const read = (url: string) =>
  readFileSync(new URL(url, import.meta.url), 'utf8')

const chrome = read('./portal-chrome.tsx')
const panel = chrome.slice(chrome.indexOf('function MobileMenuPanel'))
const tabs = chrome.slice(
  chrome.indexOf('function MobileTabs'),
  chrome.indexOf('function menuCurrentFor'),
)
const steps = chrome.slice(
  chrome.indexOf('const STEPS'),
  chrome.indexOf('type StepId'),
)

describe('mobile portal menu', () => {
  it('the four steps keep their web order and full labels', () => {
    const labels = ['Overview', 'Event details', 'Music', 'Timeline']
    let at = -1
    for (const label of labels) {
      const next = steps.indexOf(`label: '${label}'`)
      assert.ok(next > at, `STEPS is missing or misorders ${label}`)
      at = next
    }
    assert.ok(
      tabs.includes('{step.label}'),
      'the tab row renders the full step labels',
    )
    assert.ok(
      !tabs.includes('SHORT_LABEL'),
      'the tab row does not use the segmented bar short labels',
    )
  })

  it('the panel lists every page in the web view order', () => {
    const order = [
      '{step.label}',
      'Review &amp; send',
      'Our plan',
      'Tutorial',
      'Payments',
      'Invoice',
      'Say hello',
      'SignOutButton',
    ]
    let at = -1
    for (const item of order) {
      const next = panel.indexOf(item)
      assert.ok(next > at, `menu panel is missing or misorders ${item}`)
      at = next
    }
    assert.ok(
      panel.includes('You&rsquo;re here'),
      'the current page is marked in the panel',
    )
  })

  it('the Invoice row stays conditional on an invoice existing', () => {
    const gate = panel.indexOf('page.invoiceSlug ?')
    assert.ok(gate > 0, 'the panel lost the invoice condition')
    assert.ok(
      panel.indexOf('Invoice', gate) > gate,
      'the Invoice row renders inside the invoice condition',
    )
  })

  it('the header carries a Menu button, and the panel the one Close', () => {
    assert.ok(chrome.includes('aria-expanded={menuOpen}'))
    // Batch D (F7, Dec 17, 2026): the toggle used to become a second
    // "Close" while the menu was open, duplicating the panel's own
    // Close button — a tap on the first was covered by the other.
    // The toggle now always reads Menu; the panel's Close is the
    // only Close control (the backdrop and Escape still close too).
    assert.ok(!chrome.includes("{menuOpen ? 'Close' : 'Menu'}"))
    assert.equal(
      chrome.split('<CloseIcon />').length - 1,
      1,
      'exactly one Close button renders in the chrome',
    )
    assert.ok(
      panel.includes('<CloseIcon />'),
      'the one Close button lives in the menu panel',
    )
  })

  it('the phone top bar sticks while the page scrolls (F8)', () => {
    const bar = chrome.slice(
      chrome.indexOf('sticky top-0'),
      chrome.indexOf('<MobileTabs'),
    )
    assert.ok(
      bar.includes('min-[1024px]:hidden'),
      'the sticky bar is the phone bar',
    )
    assert.ok(
      bar.includes('bg-[var(--bg)]'),
      'the stuck bar carries the portal background',
    )
    const styles = read('../../styles.css')
    const portalRule = styles.slice(
      styles.indexOf('.portal {'),
      styles.indexOf('.portal.light'),
    )
    assert.ok(
      portalRule.includes('overflow-x: clip'),
      'overflow-x: hidden would make .portal a scroll container and sticky would never engage',
    )
  })

  it('the bottom sheet bar is gone from the chrome', () => {
    assert.ok(!chrome.includes('All questions'))
    assert.ok(!chrome.includes('MobileSheet'))
    assert.ok(!chrome.includes('SectionJump'))
    assert.ok(!chrome.includes('inset-x-0 bottom-0'))
  })

  it('the question list lives inside the menu panel', () => {
    assert.ok(
      chrome.includes('menu.registerRail({'),
      'PortalColumns no longer registers its rail with the chrome',
    )
    assert.ok(
      panel.includes('{rail.node}'),
      'the panel does not render the registered question list',
    )
    assert.ok(
      panel.indexOf('{rail.node}') < panel.lastIndexOf('<FillingInAs />'),
      'Filling in as stays at the panel foot, below the question list',
    )
  })

  it('wedding week quiets the mobile header and tabs', () => {
    assert.ok(
      chrome.includes(
        "portalPhase(page.today, page.eventDate) === 'wedding-week'",
      ),
      'the chrome does not derive its quiet state from the portal phase',
    )
    const planned = chrome.slice(
      chrome.indexOf('function PlannedFragment'),
      chrome.indexOf('function MobileTabs'),
    )
    assert.ok(
      planned.includes('if (quiet) return null'),
      'the "% planned" fragment does not drop out in wedding week',
    )
    assert.ok(
      tabs.includes('quiet ? null'),
      'the tab progress tracks do not drop out in wedding week',
    )
    assert.ok(chrome.includes('quiet={quiet}'), 'quiet is not passed down')
  })

  it('the in-screen segmented progress bar survives as it was', () => {
    assert.ok(chrome.includes('export function MobileQuestionBar'))
    assert.ok(chrome.includes('role="progressbar"'))
  })
})
