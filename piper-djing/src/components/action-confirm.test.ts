import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  confirmStart,
  confirmStep,
  type ConfirmEvent,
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

const ASK = { needsConfirm: true, busy: false }
const NO_ASK = { needsConfirm: false, busy: false }

function play(
  events: Array<ConfirmEvent>,
  opts: { needsConfirm: boolean; busy: boolean },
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
      { stage: 'asking', note: false },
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
    assert.match(
      guestPaste,
      /confirmMessage={`Email the reminder to \$\{waitingCount\}/,
    )
    assert.match(guestPaste, /confirmLabel="Send reminder"/)
  })

  it('the other two confirm-gated actions keep their questions', () => {
    assert.match(manage, /confirmMessage="Lock the final count\?/)
    assert.match(manage, /confirmLabel="Lock the count"/)
    assert.match(manage, /confirmMessage={`Email the invitation to \$\{label\}\?`}/)
    assert.match(manage, /confirmLabel="Send invitations"/)
  })
})
