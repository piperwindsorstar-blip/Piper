import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Wiring pins for the portal autosaver (Dec 15, 2026 batch). The
 * saver's behaviour is unit-tested in plan-autosave.test.ts; these
 * pin the parts only the component tree can promise:
 *  - the saver is created once, in the provider that wraps every
 *    portal screen, so it outlives switching between chapters —
 *    a saver mounted per screen would lose its version thread and
 *    its pending edits at every navigation;
 *  - leaving the page warns while edits are unsaved (the pending
 *    flag behind beforeunload);
 *  - a stuck saver is re-asked on the browser's own signals: back
 *    online, tab visible, window focused.
 */
describe('portal autosaver wiring', () => {
  const state = readFileSync(
    new URL('./portal-state.tsx', import.meta.url),
    'utf8',
  )
  const route = readFileSync(
    new URL('../../routes/portal/route.tsx', import.meta.url),
    'utf8',
  )

  it('the provider wraps every portal screen, so one saver serves them all', () => {
    assert.ok(route.includes('<PortalProvider'))
    assert.ok(route.includes('<Outlet />'))
    // Created once, behind a ref — never re-created per render or
    // per screen.
    assert.ok(state.includes('autosaverRef.current = createPlanAutosaver'))
  })

  it('leaving warns while a save is pending or in flight', () => {
    assert.ok(state.includes("window.addEventListener('beforeunload', warn)"))
    assert.ok(state.includes('if (!pending.current) return'))
  })

  it('a stuck saver retries on online, focus, and visibility', () => {
    assert.ok(state.includes("window.addEventListener('online', nudge)"))
    assert.ok(state.includes("window.addEventListener('focus', nudge)"))
    assert.ok(state.includes("document.addEventListener('visibilitychange'"))
  })

  it('a lock landing with edits pending says they were not saved', () => {
    assert.ok(
      state.includes(
        "Your last changes weren't saved — the plan is locked now.",
      ),
    )
  })
})
