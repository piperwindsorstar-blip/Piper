import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  CONFIRM_GUARD_MS,
  confirmStart,
  confirmStep,
  type ConfirmEvent,
  type ConfirmOptions,
  type ConfirmState,
} from './action-confirm.ts'

/**
 * The live finding (Dec 15, 2026): the RSVP reminder button asked its
 * question through the native window.confirm. An unanswered dialog came
 * back false and the click died with no feedback at all — the send was
 * never attempted and the button looked broken. The ask now happens in
 * the page, driven by this state machine: a click opens the question,
 * Cancel runs nothing and leaves a visible note, and Confirm runs the
 * work exactly once.
 */

const ASK: ConfirmOptions = { needsConfirm: true, busy: false }
const NO_ASK: ConfirmOptions = { needsConfirm: false, busy: false }

function play(
  events: Array<ConfirmEvent>,
  opts: ConfirmOptions,
): { state: ConfirmState; runs: number } {
  let state = confirmStart
  let runs = 0
  for (const event of events) {
    const step = confirmStep(state, event, opts)
    state = step.state
    if (step.run) runs += 1
  }
  return { state, runs }
}

describe('the in-page confirm behind ActionButton', () => {
  it('a click on a confirm-gated button opens the question instead of running', () => {
    const { state, runs } = play(['press'], ASK)
    assert.equal(state.stage, 'asking')
    assert.equal(runs, 0)
  })

  it('Cancel sends nothing, restores the button, and leaves the note up', () => {
    const { state, runs } = play(['press', 'cancel'], ASK)
    assert.equal(runs, 0)
    assert.equal(state.stage, 'idle')
    assert.equal(state.note, true)
    // …and the note clears on its timer without touching anything else.
    const cleared = confirmStep(state, 'noteDone', ASK)
    assert.equal(cleared.state.note, false)
    assert.equal(cleared.run, false)
  })

  it('Confirm runs the work exactly once', () => {
    const { state, runs } = play(['press', 'confirm', 'confirm'], ASK)
    assert.equal(runs, 1)
    assert.equal(state.stage, 'idle')
    assert.equal(state.note, false)
  })

  it('a button with no question to ask still runs on the first click', () => {
    const { state, runs } = play(['press'], NO_ASK)
    assert.equal(runs, 1)
    assert.equal(state.stage, 'idle')
  })

  it('clicks during busy work never run and never open the question', () => {
    const busyAsk = play(['press'], { needsConfirm: true, busy: true })
    assert.equal(busyAsk.runs, 0)
    assert.equal(busyAsk.state.stage, 'idle')
    const busyConfirm = play(['press', 'confirm'], ASK)
    assert.equal(busyConfirm.runs, 1)
    const midBusy = confirmStep(
      { ...confirmStart, stage: 'asking' },
      'confirm',
      { needsConfirm: true, busy: true },
    )
    assert.equal(midBusy.run, false)
    assert.equal(midBusy.state.stage, 'asking')
  })

  it('stray Cancel or Confirm presses with no question open are no-ops', () => {
    const { state, runs } = play(['cancel', 'confirm'], ASK)
    assert.equal(runs, 0)
    assert.equal(state.stage, 'idle')
    assert.equal(state.note, false)
  })

  it('a question opens with the safe focus policy unless a site opts out', () => {
    const safe = play(['press'], { ...ASK, now: 1000 })
    assert.equal(safe.state.focus, 'cancel')
    assert.equal(safe.state.openedAt, 1000)
    const eager = play(['press'], { ...ASK, focus: 'confirm', now: 1000 })
    assert.equal(eager.state.focus, 'confirm')
    assert.equal(eager.state.openedAt, 1000)
  })

  it('a safe-policy question ignores a confirm inside the guard window', () => {
    // The press and an instant chained confirm (a held Enter key) share
    // nearly the same timestamp: the confirm must not run, and the
    // question must still be open for a deliberate second act.
    let state = confirmStep(confirmStart, 'press', {
      ...ASK,
      guardMs: CONFIRM_GUARD_MS,
      now: 1000,
    }).state
    const chained = confirmStep(state, 'confirm', {
      ...ASK,
      guardMs: CONFIRM_GUARD_MS,
      now: 1000 + CONFIRM_GUARD_MS - 1,
    })
    assert.equal(chained.run, false)
    assert.equal(chained.state.stage, 'asking')
    state = chained.state
    const deliberate = confirmStep(state, 'confirm', {
      ...ASK,
      guardMs: CONFIRM_GUARD_MS,
      now: 1000 + CONFIRM_GUARD_MS,
    })
    assert.equal(deliberate.run, true)
    assert.equal(deliberate.state.stage, 'idle')
  })

  it('a confirm-policy question takes its confirm at once, guard or not', () => {
    const opened = confirmStep(confirmStart, 'press', {
      ...ASK,
      focus: 'confirm',
      guardMs: CONFIRM_GUARD_MS,
      now: 1000,
    }).state
    const confirmed = confirmStep(opened, 'confirm', {
      ...ASK,
      focus: 'confirm',
      guardMs: CONFIRM_GUARD_MS,
      now: 1001,
    })
    assert.equal(confirmed.run, true)
  })

  it('closing a question hands the focus back to the button that asked', () => {
    const cancelled = play(['press', 'cancel'], ASK)
    assert.equal(cancelled.state.returnFocus, true)
    const restored = confirmStep(cancelled.state, 'focusRestored', ASK)
    assert.equal(restored.state.returnFocus, false)
    assert.equal(restored.run, false)
    const confirmed = play(['press', 'confirm'], ASK)
    assert.equal(confirmed.state.returnFocus, true)
  })
})

describe('the wiring in the components', () => {
  const actionButton = readFileSync(
    new URL('./action-button.tsx', import.meta.url),
    'utf8',
  )
  const guestPaste = readFileSync(
    new URL('./rsvp/guest-paste.tsx', import.meta.url),
    'utf8',
  )
  const manage = readFileSync(
    new URL('./rsvp/manage.tsx', import.meta.url),
    'utf8',
  )

  it('ActionButton no longer hides behind the native dialog', () => {
    assert.doesNotMatch(actionButton, /window\.confirm/)
    assert.match(actionButton, /confirmStep/)
    assert.match(actionButton, /stage === 'asking'/)
  })

  it('the reminder button still asks, in the page, before sending', () => {
    // Pass B: the question now counts who the round can reach — all
    // the waiting parties when every one has an email, the reachable
    // subset (named as such) when some do not.
    assert.match(
      guestPaste,
      /`Email the reminder to \$\{waitingCount\}/,
    )
    assert.match(
      guestPaste,
      /`Email the reminder to \$\{reachableCount\} of the \$\{waitingCount\} parties still waiting/,
    )
    assert.match(guestPaste, /confirmLabel="Send reminder"/)
  })

  it('the other two confirm-gated actions keep their questions', () => {
    assert.match(manage, /confirmMessage="Lock the final count\?/)
    assert.match(manage, /confirmLabel="Lock the count"/)
    assert.match(manage, /confirmMessage={`Email the invitation to \$\{label\}\?`}/)
    assert.match(manage, /confirmLabel="Send invitations"/)
  })

  it('the safe focus policy is the component default, the reminder opts out', () => {
    // The default in the props is 'cancel' (safe); only the reminder —
    // cheap and once-a-day gated — asks for confirm-focus by name.
    assert.match(actionButton, /confirmFocus = 'cancel'/)
    assert.match(actionButton, /CONFIRM_GUARD_MS/)
    assert.match(guestPaste, /confirmFocus="confirm"/)
    assert.doesNotMatch(manage, /confirmFocus/)
  })

  it('focus follows the policy while asking and returns on close', () => {
    assert.match(actionButton, /flow\.focus === 'confirm'/)
    assert.match(actionButton, /cancelRef\.current\?\.focus\(\)/)
    assert.match(actionButton, /mainRef\.current\?\.focus\(\)/)
    assert.match(actionButton, /'focusRestored'/)
  })

  it('the cancel note is announced, not just shown', () => {
    // role="status" is an aria-live="polite" region: a screen reader
    // speaks "Not sent." even though it fades in three seconds.
    assert.match(actionButton, /<span role="status"[^>]*>\s*\{confirmNote\}/)
  })

  it('the question can wrap inside a phone-width card', () => {
    assert.match(actionButton, /max-w-full flex-col items-start gap-2/)
    assert.match(actionButton, /break-words/)
    assert.match(actionButton, /max-w-full flex-wrap items-center gap-2/)
  })
})
