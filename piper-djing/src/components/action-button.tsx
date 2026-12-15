import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  CONFIRM_GUARD_MS,
  confirmStart,
  confirmStep,
  type ConfirmFocus,
  type ConfirmState,
} from './action-confirm.ts'

/**
 * The one button that answers back. Every button on the site that sends, saves
 * or uploads goes through here, so a click always disables the button, shows a
 * spinner with what it is doing, and then lands on a clear result: a green
 * "✓ Sent" for three seconds, or a red message with the button ready to retry.
 *
 * A second click during a send does nothing, so nothing is ever sent twice.
 */

export type RunResult = {
  ok: boolean
  /** The line under the button: the success note or the reason it failed. */
  message?: string
}

/** Work that already reports its own errors may return nothing at all. */
export type MaybeResult = RunResult | undefined | void

export type ActionButtonProps = {
  /**
   * Does the work. Resolve with ok:false to show the error and allow a retry.
   * The form the button sits in arrives as FormData, so a saved form needs no
   * extra plumbing.
   */
  onRun: (
    form: FormData,
    element: HTMLFormElement | null,
  ) => MaybeResult | Promise<MaybeResult>
  /** The idle label. */
  children: ReactNode
  /** "Sending…", "Saving…", "Uploading…" */
  busy: string
  /** "Sent", "Saved", "Uploaded" — shown as "✓ Sent". */
  done: string
  /** The button's own classes. */
  className: string
  /** Which colours the success and error lines use. */
  surface?: 'dark' | 'light'
  /** Quiet line under the button, e.g. "Sent today 8:15 AM". */
  lastUsed?: string
  /**
   * Asked before the work starts, on the couple's own click — in the page,
   * never the browser's native dialog: the button swaps for the question
   * with a confirm and a Cancel, and a Cancel leaves a visible note, so
   * backing out never looks like a broken button.
   */
  confirmMessage?: string
  /** The confirm action's label while the question is up. */
  confirmLabel?: string
  /**
   * Where the focus lands while the question is up. The default,
   * 'cancel', is the safe one: the focus parks on Cancel and a confirm
   * inside the guard window is ignored, so one held-down Enter can
   * never walk from the press straight into an irreversible send.
   * Opt into 'confirm' only where a mistaken send is cheap and gated
   * (the RSVP reminder: one tap more, at most once a day).
   */
  confirmFocus?: ConfirmFocus
  /** The brief note shown when the question is cancelled. */
  confirmNote?: string
  disabled?: boolean
  /** Why the button is off, shown quietly beside it. */
  disabledHint?: string
  /** Leave the spinner off for work that is instant. */
  wrapperClassName?: string
  /** Check the surrounding form's required fields before running. */
  checkForm?: boolean
}

export function Spinner({ label }: { label?: string }) {
  return (
    <svg
      className="h-4 w-4 shrink-0 animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {label ? <title>{label}</title> : null}
    </svg>
  )
}

export function useAction(
  onRun: (
    form: FormData,
    element: HTMLFormElement | null,
  ) => MaybeResult | Promise<MaybeResult>,
) {
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const timer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [])

  const start = (form: FormData, element: HTMLFormElement | null) => {
    if (phase === 'busy') return
    setPhase('busy')
    setMessage('')
    void Promise.resolve(onRun(form, element))
      .then((result) => {
        const outcome: RunResult = result ?? {
          ok: false,
          message: 'That did not go through.',
        }
        setMessage(outcome.message ?? '')
        if (!outcome.ok) {
          setPhase('error')
          return
        }
        setPhase('done')
        timer.current = window.setTimeout(() => {
          setPhase('idle')
          setMessage('')
        }, 3000)
      })
      .catch(() => {
        setPhase('error')
        setMessage('That did not go through. Try again.')
      })
  }

  return { phase, message, start }
}

export function ActionButton({
  onRun,
  children,
  busy,
  done,
  className,
  surface = 'dark',
  lastUsed = '',
  confirmMessage,
  confirmLabel = 'Confirm',
  confirmFocus = 'cancel',
  confirmNote = 'Not sent.',
  disabled = false,
  disabledHint = '',
  wrapperClassName = 'inline-flex flex-col items-start gap-1',
  checkForm = false,
}: ActionButtonProps) {
  const { phase, message, start } = useAction(onRun)
  const [flow, setFlow] = useState<ConfirmState>(confirmStart)
  const mainRef = useRef<HTMLButtonElement | null>(null)
  const confirmRef = useRef<HTMLButtonElement | null>(null)
  const cancelRef = useRef<HTMLButtonElement | null>(null)
  const noteTimer = useRef<number | null>(null)

  // The question takes the focus when it opens — on the action its
  // policy names, so a keyboard or switch user lands on the choice
  // instead of losing their place — and when the question closes, the
  // focus goes back to the button that asked.
  useEffect(() => {
    if (flow.stage === 'asking') {
      if (flow.focus === 'confirm') confirmRef.current?.focus()
      else cancelRef.current?.focus()
      return
    }
    if (flow.returnFocus) {
      mainRef.current?.focus()
      setFlow((current) =>
        confirmStep(current, 'focusRestored', {
          needsConfirm: !!confirmMessage,
          busy: false,
        }).state,
      )
    }
  }, [flow, confirmMessage])

  useEffect(() => {
    return () => {
      if (noteTimer.current !== null) window.clearTimeout(noteTimer.current)
    }
  }, [])

  const good = surface === 'light' ? 'text-emerald-600' : 'text-emerald-400'
  const bad = surface === 'light' ? 'text-rose-600' : 'text-rose-400'
  const hint = surface === 'light' ? 'text-plum-muted' : 'text-[#a9a9b2]'

  const begin = (form: HTMLFormElement | null) => {
    start(form ? new FormData(form) : new FormData(), form)
  }

  const cancelAsk = () => {
    const step = confirmStep(flow, 'cancel', {
      needsConfirm: !!confirmMessage,
      busy: phase === 'busy',
    })
    setFlow(step.state)
    if (step.state.note) {
      if (noteTimer.current !== null) window.clearTimeout(noteTimer.current)
      noteTimer.current = window.setTimeout(() => {
        setFlow((current) =>
          confirmStep(current, 'noteDone', {
            needsConfirm: !!confirmMessage,
            busy: false,
          }).state,
        )
      }, 3000)
    }
  }

  const label =
    phase === 'busy' ? (
      <>
        <Spinner label={busy} />
        {busy}
      </>
    ) : phase === 'done' ? (
      <>{`✓ ${done ?? ''}`}</>
    ) : (
      children
    )

  return (
    <span className={wrapperClassName}>
      {flow.stage === 'asking' && confirmMessage ? (
        <span
          className="inline-flex max-w-full flex-col items-start gap-2"
          role="group"
          aria-label={confirmMessage}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              cancelAsk()
            }
          }}
        >
          <span className="min-w-0 text-sm font-semibold break-words">
            {confirmMessage}
          </span>
          <span className="inline-flex max-w-full flex-wrap items-center gap-2">
            <button
              ref={confirmRef}
              type="button"
              className={className}
              disabled={disabled}
              onClick={(event) => {
                const form = event.currentTarget.closest('form')
                const step = confirmStep(flow, 'confirm', {
                  needsConfirm: !!confirmMessage,
                  busy: phase === 'busy',
                  guardMs: CONFIRM_GUARD_MS,
                  now: Date.now(),
                })
                setFlow(step.state)
                if (step.run) begin(form)
              }}
            >
              {confirmLabel}
            </button>
            <button
              ref={cancelRef}
              type="button"
              className={`min-h-11 px-2 text-sm font-semibold underline ${hint}`}
              onClick={cancelAsk}
            >
              Cancel
            </button>
          </span>
        </span>
      ) : (
        <button
          ref={mainRef}
          type="button"
          className={className}
          disabled={disabled || phase === 'busy'}
          aria-busy={phase === 'busy'}
          onClick={(event) => {
            const wasBusy = phase === 'busy'
            if (phase === 'busy') return
            const form = event.currentTarget.closest('form')
            // Keeps the browser's own "please fill this in" for required fields.
            if (checkForm && form && !form.reportValidity()) return
            const step = confirmStep(flow, 'press', {
              needsConfirm: !!confirmMessage,
              busy: wasBusy,
              focus: confirmFocus,
              now: Date.now(),
            })
            setFlow(step.state)
            if (step.run) begin(form)
          }}
        >
          {label}
        </button>
      )}
      {message ? (
        <span
          role={phase === 'error' ? 'alert' : 'status'}
          className={`text-sm ${phase === 'error' ? bad : good}`}
        >
          {phase === 'error' ? `${message} Try again.` : message}
        </span>
      ) : null}
      {!message && flow.note ? (
        <span role="status" className={`text-sm ${hint}`}>
          {confirmNote}
        </span>
      ) : null}
      {!message && !flow.note && phase === 'idle' && lastUsed ? (
        <span className={`text-xs ${hint}`}>{lastUsed}</span>
      ) : null}
      {!message && !flow.note && disabled && disabledHint ? (
        <span className={`text-xs ${hint}`}>{disabledHint}</span>
      ) : null}
    </span>
  )
}
