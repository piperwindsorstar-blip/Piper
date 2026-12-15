/**
 * The ask-before-it-runs flow behind ActionButton's confirmMessage, as a
 * pure state machine so the click behaviour is testable without a browser.
 *
 * It replaces the native window.confirm the button used to hide behind:
 * a dismissed native dialog came back false and the click died in silence,
 * indistinguishable from a broken button. Here asking, confirming and
 * cancelling are explicit outcomes — and a cancel carries a visible note,
 * so "I changed my mind" never looks like "nothing happened".
 */

export type ConfirmStage = 'idle' | 'asking'

export type ConfirmState = {
  stage: ConfirmStage
  /** Show the brief "Not sent" note under the button. */
  note: boolean
}

export type ConfirmEvent = 'press' | 'confirm' | 'cancel' | 'noteDone'

export const confirmStart: ConfirmState = { stage: 'idle', note: false }

export function confirmStep(
  state: ConfirmState,
  event: ConfirmEvent,
  opts: { needsConfirm: boolean; busy: boolean },
): { state: ConfirmState; run: boolean } {
  switch (event) {
    case 'press': {
      // The button was clicked. Busy work and an open question both swallow
      // it; a question to ask means ask, not run; otherwise run at once.
      if (opts.busy) return { state, run: false }
      if (state.stage === 'asking') return { state, run: false }
      if (opts.needsConfirm) {
        return { state: { stage: 'asking', note: false }, run: false }
      }
      return { state: { stage: 'idle', note: false }, run: true }
    }
    case 'confirm': {
      // The inline "go ahead" was clicked. Only an open question can be
      // confirmed, and confirming closes it — so it can run at most once.
      if (state.stage !== 'asking' || opts.busy) return { state, run: false }
      return { state: { stage: 'idle', note: false }, run: true }
    }
    case 'cancel': {
      // Cancel (or Esc) on an open question: back to the button, nothing
      // runs, and the note goes up so the cancel is visible.
      if (state.stage !== 'asking') return { state, run: false }
      return { state: { stage: 'idle', note: true }, run: false }
    }
    case 'noteDone': {
      if (!state.note) return { state, run: false }
      return { state: { ...state, note: false }, run: false }
    }
  }
}
