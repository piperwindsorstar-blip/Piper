import { useServerFn } from '@tanstack/react-start'
import { useEffect, useRef, useState } from 'react'
import { SaveStatus, useAutosave } from './autosave.tsx'
import { useWeddingSave } from './wedding-save.ts'
import {
  DIETARY_OPTION_MAX_LENGTH,
  MAX_DIETARY_OPTIONS,
  cleanPillList,
} from '../../lib/rsvp/guest-list.ts'
import { saveRsvpDietary } from '../../lib/rsvp/rsvp.functions.ts'
import { rsvpField, rsvpGhostFit } from './shell.tsx'

type Box = { key: string; value: string }

function boxesOf(values: string[], next: () => string): Box[] {
  return (values.length > 0 ? values : ['']).map((value) => ({
    key: next(),
    value,
  }))
}

function cleaned(values: string[]): string[] {
  return values.map((value) => value.trim().replace(/\s+/g, ' '))
}

/**
 * The dietary choices on the guest form, kept as the two fields the
 * form asks: dietary preferences in one list, allergies in the
 * other. A pill's kind is chosen here, where the pill is added — it
 * is stored on the question itself, so nothing downstream ever has
 * to guess a pill's kind from its name (checkpoint-2 fix,
 * Dec 17, 2026). Modelled on the meal boxes: one option per box,
 * saved a moment after typing stops.
 */
export function DietaryOptions({
  preferences,
  allergies,
}: {
  preferences: string[]
  allergies: string[]
}) {
  const save = useWeddingSave(useServerFn(saveRsvpDietary))
  const counter = useRef(0)
  const next = () => {
    counter.current += 1
    return `dietary-${counter.current}`
  }
  const [prefBoxes, setPrefBoxes] = useState<Box[]>(() =>
    boxesOf(preferences, next),
  )
  const [allergyBoxes, setAllergyBoxes] = useState<Box[]>(() =>
    boxesOf(allergies, next),
  )
  const [focusKey, setFocusKey] = useState('')

  const prefKeys = cleaned(prefBoxes.map((box) => box.value))
  const allergyKeys = cleaned(allergyBoxes.map((box) => box.value))
  const allKeys = [...prefKeys, ...allergyKeys]
  const repeated = new Set(
    allKeys.filter(
      (key, index) =>
        key !== '' &&
        allKeys.findIndex(
          (other) => other.toLowerCase() === key.toLowerCase(),
        ) !== index,
    ),
  )
  const filled =
    prefKeys.filter(Boolean).length + allergyKeys.filter(Boolean).length

  const autosave = useAutosave<{
    preferences: string[]
    allergies: string[]
  }>(async (values) => {
    const prefs = cleanPillList(values.preferences)
    if (!prefs.ok) return { ok: false, error: prefs.error }
    const alls = cleanPillList(values.allergies)
    if (!alls.ok) return { ok: false, error: alls.error }
    try {
      const result = await save({
        preferences: prefs.pills,
        allergies: alls.pills,
      })
      return result.ok
        ? { ok: true }
        : {
            ok: false,
            error: result.error,
            conflict:
              'conflict' in result ? Boolean(result.conflict) : undefined,
          }
    } catch {
      return { ok: false, error: 'The dietary options did not save.' }
    }
  }, 1000)
  const first = useRef(true)
  const listKey = allKeys.join('\u0000')
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (repeated.size > 0) {
      autosave.hold(
        `${[...repeated][0]} is listed twice — an option is a preference or an allergy, not both. Remove one to save.`,
      )
      return
    }
    autosave.schedule({
      preferences: prefBoxes.map((box) => box.value),
      allergies: allergyBoxes.map((box) => box.value),
    })
    // Saves when either list changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey])
  useEffect(() => () => autosave.flush(), [autosave.flush])

  const group = (
    label: string,
    boxes: Box[],
    setBoxes: (update: (current: Box[]) => Box[]) => void,
    addLabel: string,
    firstPlaceholder: string,
  ) => (
    <div className="mt-4">
      <h3 className="text-sm font-semibold">{label}</h3>
      <ul className="mt-2 grid gap-2" aria-label={label}>
        {boxes.map((box, index) => {
          const twice = repeated.has(
            box.value.trim().replace(/\s+/g, ' '),
          )
          return (
            <li key={box.key} className="flex items-center gap-2">
              <input
                className={`${rsvpField} min-w-0 flex-1 ${twice ? 'border-[var(--pink)]' : ''}`}
                aria-label={`${label} ${index + 1}`}
                aria-invalid={twice ? true : undefined}
                maxLength={DIETARY_OPTION_MAX_LENGTH}
                placeholder={index === 0 ? firstPlaceholder : 'Another one'}
                value={box.value}
                autoFocus={box.key === focusKey}
                onChange={(event) => {
                  const value = event.target.value
                  setBoxes((current) =>
                    current.map((item) =>
                      item.key === box.key ? { ...item, value } : item,
                    ),
                  )
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  if (boxes.length >= MAX_DIETARY_OPTIONS) return
                  const key = next()
                  setFocusKey(key)
                  setBoxes((current) => {
                    const at = current.findIndex(
                      (item) => item.key === box.key,
                    )
                    const copy = current.slice()
                    copy.splice(at + 1, 0, { key, value: '' })
                    return copy
                  })
                }}
              />
              <button
                type="button"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] text-lg text-[var(--text-muted)] hover:border-[var(--pink)] hover:text-[var(--text)]"
                aria-label={`Remove ${box.value.trim() || `${label.toLowerCase()} ${index + 1}`}`}
                onClick={() =>
                  setBoxes((current) => {
                    const left = current.filter(
                      (item) => item.key !== box.key,
                    )
                    return left.length > 0
                      ? left
                      : [{ key: next(), value: '' }]
                  })
                }
              >
                ×
              </button>
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        className={`${rsvpGhostFit} mt-2`}
        disabled={boxes.length >= MAX_DIETARY_OPTIONS}
        onClick={() => {
          const key = next()
          setFocusKey(key)
          setBoxes((current) => [...current, { key, value: '' }])
        }}
      >
        {addLabel}
      </button>
    </div>
  )

  return (
    <section
      aria-label="Dietary options"
      className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4"
    >
      <h2 className="font-semibold">Dietary options</h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        The choices on the guest form&apos;s two dietary questions, one
        option per box. Guests pick preferences from the first list.
        Anything in the second list is an allergy — and every allergy
        is treated as serious, marked for the caterer wherever it
        appears. Guests can always write in an allergy of their own as
        well.
      </p>
      {group(
        'Dietary preference',
        prefBoxes,
        setPrefBoxes,
        '+ Add preference',
        'Gluten-free',
      )}
      {group(
        'Allergies',
        allergyBoxes,
        setAllergyBoxes,
        '+ Add allergy',
        'Nut allergy',
      )}
      <div className="mt-3 flex flex-wrap items-start gap-3">
        <SaveStatus phase={autosave.phase} error={autosave.error} />
      </div>
      <p className="mt-2 text-xs text-[var(--text-faint)]">
        {`${filled} options · up to ${MAX_DIETARY_OPTIONS} in each list · empty boxes are left out · changes save on their own`}
      </p>
    </section>
  )
}
