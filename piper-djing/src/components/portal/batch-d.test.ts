import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Source pins for Batch D (Martin's rulings, Dec 17, 2026, from the
 * Claude-directed live test): the portal-polish set. The lib
 * behaviour is pinned where it lives — sheet-lines.test.ts (the
 * "Not set yet" lines), progress.test.ts (the person-first moment
 * summaries), refusals.test.ts (the aligned meal refusal) — these
 * pin the chrome, overview and sheet wiring the same way the other
 * component tests do.
 */

const read = (url: string) =>
  readFileSync(new URL(url, import.meta.url), 'utf8')

const chrome = read('./portal-chrome.tsx')
const overview = read('./overview-screen.tsx')
const sheet = read('./plan-sheet.tsx')
const styles = read('../../styles.css')
const model = read('../../lib/rsvp/model.ts')
const paste = read('../rsvp/guest-paste.tsx')

describe('batch D: the phone top bar sticks (F8)', () => {
  it('the mobile header bar is sticky with the portal background', () => {
    const bar = chrome.slice(
      chrome.indexOf('sticky top-0'),
      chrome.indexOf('<MobileTabs'),
    )
    assert.ok(bar.includes('z-30'))
    assert.ok(bar.includes('bg-[var(--bg)]'))
    assert.ok(
      bar.includes('min-[1024px]:hidden'),
      'the sticky bar is the phone bar, not the desktop header',
    )
  })

  it('the portal wrapper clips sideways overflow without a scroll container', () => {
    // overflow-x: hidden computes overflow-y to auto, making .portal
    // a scroll container its sticky children can never engage with —
    // verified in a headless browser before this change landed.
    const rule = styles.slice(
      styles.indexOf('.portal {'),
      styles.indexOf('.portal.light'),
    )
    assert.ok(rule.includes('overflow-x: hidden'))
    assert.ok(rule.indexOf('overflow-x: clip') > rule.indexOf('overflow-x: hidden'))
  })
})

describe('batch D: one Close control on the mobile menu (F7)', () => {
  it('the header toggle never becomes a second Close', () => {
    assert.ok(!chrome.includes("{menuOpen ? 'Close' : 'Menu'}"))
    assert.ok(!chrome.includes('{menuOpen ? <CloseIcon /> : <BurgerIcon />}'))
  })

  it('the panel carries the only Close button', () => {
    assert.equal(chrome.split('<CloseIcon />').length - 1, 1)
    const panel = chrome.slice(chrome.indexOf('function MobileMenuPanel'))
    assert.ok(panel.includes('<CloseIcon />'))
    assert.ok(panel.includes('aria-label="Close menu"'))
  })
})

describe('batch D: no VENUE placeholder on the portal home (F3)', () => {
  it('the eyebrow omits the venue segment when none is recorded', () => {
    assert.ok(!overview.includes("|| 'Venue'"), 'no placeholder venue')
    assert.ok(overview.includes('? `${longDate(page.eventDate) ??'))
    assert.ok(overview.includes(': (longDate(page.eventDate) ??'))
  })
})

describe('batch D: the DJ setup section drops its bare dashes (F13)', () => {
  it('each setup pill renders only when its answer is recorded', () => {
    assert.ok(sheet.includes('{boothSpace ? ('))
    const gate = sheet.indexOf('{planning.outside.trim() ? (')
    assert.ok(gate >= 0, 'the Outdoors pill is gated on a recorded answer')
    assert.ok(
      sheet.slice(gate, gate + 140).includes('label="Outdoors"'),
      'the gate wraps the Outdoors pill itself',
    )
    assert.ok(
      !sheet.includes('value={boothSpaceAnswer(planning)}'),
      'no pill reads the raw booth answer unconditionally',
    )
  })

  it('the whole section steps aside when nothing is recorded', () => {
    assert.ok(sheet.includes('const hasSetup = Boolean('))
    assert.ok(sheet.includes('{hasSetup ? ('))
  })
})

describe('batch D: one word for the meal choice (G9 alignment)', () => {
  it("the server's named-guest refusal says meal, not dinner", () => {
    assert.ok(model.includes('Choose a meal for ${guest.firstName'))
    assert.ok(!model.includes('Choose a dinner for'))
  })

  it("the couple-side guest editor's meal legend reads Meal", () => {
    const legend = paste.slice(
      paste.indexOf('wantsMeal ? ('),
      paste.indexOf('wantsMeal ? (') + 400,
    )
    assert.ok(legend.includes('Meal'))
    assert.ok(!legend.includes('Dinner'))
  })
})
