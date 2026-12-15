/**
 * The ask-before-it-runs flow behind ActionButton's confirmMessage, as a
 * pure state machine so the click behaviour is testable without a browser.
 *
 * It replaces the native window.confirm the button used to hide behind:
 * a dismissed native dialog came back false and the click died in silence,
 * indistinguishable from a broken button. Here asking, confirming and
 * cancelling are explicit outcomes — and a cancel carries a visible note,
 * so "I changed my mind" never looks like "nothing happened".
 *
 * Focus is part of the machine, per Claude's push (Dec 15, 2026): a
 * question that opens with the focus on its own confirm button lets one
 * held-down Enter key walk straight from the press into the confirm.
 * So each question carries a focus policy — 'confirm' only where a
 * mistaken send is cheap and gated (the RSVP reminder, once a day);
 * the safe default 'cancel' parks the focus on Cancel and swallows a
 * confirm that arrives inside the guard window, so an instant
 * ask→confirm chain can't fire an irreversible send. Either way, when
 * the question closes the focus goes back to the button that asked.
 */

export type ConfirmStage = 'idle' | 'asking'

/** Where the focus lands while the question is up. */
export type ConfirmFocus = 'confirm' | 'cancel'

export type ConfirmState = {
  stage: ConfirmStage
  /** Show the brief "Not sent" note under the button. */
  note: boolean
  /** The open question's focus policy ('cancel' until one opens). */
  focus: ConfirmFocus
  /** When the question opened, in the caller's clock; 0 while idle. */
  openedAt: number
  /** The question closed: the original button takes the focus back. */
  returnFocus: boolean
}

export type ConfirmEvent =
  | 'press'
  | 'confirm'
  | 'cancel'
  | 'noteDone'
  | 'focusRestored'

export type ConfirmOptions = {
  needsConfirm: boolean
  busy: boolean
  /** Focus policy for a question this press opens. Default 'cancel'. */
  focus?: ConfirmFocus
  /**
   * How long (ms) a safe-policy question ignores a confirm. Only applies
   * when the open question's policy is 'cancel'; a 'confirm'-policy
   * question is deliberately one-tap-after-ask. Default 0 (no guard).
   */
  guardMs?: number
  /** The caller's clock (ms), injected so the guard is testable. */
  now?: number
}

/** The guard window for safe-policy questions: an instant chain dies here. */
export const CONFIRM_GUARD_MS = 300

export const confirmStart: ConfirmState = {
  stage: 'idle',
  note: false,
  focus: 'cancel',
  openedAt: 0,
  returnFocus: false,
}

export function confirmStep(
  state: ConfirmState,
  event: ConfirmEvent,
  opts: ConfirmOptions,
): { state: ConfirmState; run: boolean } {
  switch (event) {
    case 'press': {
      // The button was clicked. Busy work and an open question both swallow
      // it; a question to ask means ask, not run; otherwise run at once.
      if (opts.busy) return { state, run: false }
      if (state.stage === 'asking') return { state, run: false }
      if (opts.needsConfirm) {
        return {
          state: {
            stage: 'asking',
            note: false,
            focus: opts.focus ?? 'cancel',
            openedAt: opts.now ?? 0,
            returnFocus: false,
          },
          run: false,
        }
      }
      return {
        state: { ...confirmStart, focus: state.focus },
        run: true,
      }
    }
    case 'confirm': {
      // The inline "go ahead" was clicked. Only an open question can be
      // confirmed, and confirming closes it — so it can run at most once.
      // A safe-policy question also ignores a confirm inside the guard
      // window: the press that opened it must not chain straight through.
      if (state.stage !== 'asking' || opts.busy) return { state, run: false }
      const guard = state.focus === 'cancel' ? (opts.guardMs ?? 0) : 0
      if (
        guard > 0 &&
        state.openedAt > 0 &&
        (opts.now ?? 0) - state.openedAt < guard
      ) {
        return { state, run: false }
      }
      return {
        state: {
          stage: 'idle',
          note: false,
          focus: state.focus,
          openedAt: 0,
          returnFocus: true,
        },
        run: true,
      }
    }
    case 'cancel': {
      // Cancel (or Esc) on an open question: back to the button, nothing
      // runs, the note goes up so the cancel is visible, and the focus
      // goes back to the button that asked.
      if (state.stage !== 'asking') return { state, run: false }
      return {
        state: {
          stage: 'idle',
          note: true,
          focus: state.focus,
          openedAt: 0,
          returnFocus: true,
        },
        run: false,
      }
    }
    case 'noteDone': {
      if (!state.note) return { state, run: false }
      return { state: { ...state, note: false }, run: false }
    }
    case 'focusRestored': {
      if (!state.returnFocus) return { state, run: false }
      return { state: { ...state, returnFocus: false }, run: false }
    }
  }
}
