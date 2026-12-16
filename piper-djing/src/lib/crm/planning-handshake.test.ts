import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { describe, it } from 'node:test'
import { longDate } from './dates.ts'
import {
  blankPlanning,
  handshakeFacts,
  handshakeFactsChangedByBooking,
  handshakeFactsFromUnknown,
  handshakeStateOf,
  mergeCoupleSave,
  planContentChanged,
  planningFromUnknown,
} from './planning.ts'
import type { Planning } from './planning.ts'

const seed = {
  coupleNames: 'Sam & Jo',
  email: '',
  phone: '',
  weddingDate: '2027-06-19',
  venueName: 'The Barn',
}

const CONFIRMED_AT = '2026-12-10T15:00:00.000Z'

/** The booking every state reading in this file is made against. */
const BOOKING = { eventDate: seed.weddingDate, venueName: seed.venueName }

function confirmedPlan(): Planning {
  return { ...blankPlanning(seed), planConfirmedAt: CONFIRMED_AT }
}

describe('handshake fields on the planning record', () => {
  it('start empty on a blank plan and survive a round trip', () => {
    const blank = blankPlanning(seed)
    assert.equal(blank.planConfirmedAt, '')
    assert.equal(blank.planConfirmStale, false)
    assert.equal(blank.planChangeFlaggedAt, '')
    assert.equal(blank.planUpdatedAt, '')
    const parsed = planningFromUnknown(
      JSON.parse(
        JSON.stringify({
          ...confirmedPlan(),
          planUpdatedAt: '2026-12-09T15:00:00.000Z',
        }),
      ),
      seed,
    )
    assert.equal(parsed.planConfirmedAt, CONFIRMED_AT)
    assert.equal(parsed.planUpdatedAt, '2026-12-09T15:00:00.000Z')
  })

  it('drops a stored value that is not a real timestamp', () => {
    const parsed = planningFromUnknown(
      { ...blankPlanning(seed), planConfirmedAt: 'yesterday-ish' },
      seed,
    )
    assert.equal(parsed.planConfirmedAt, '')
  })
})

describe('handshake state precedence', () => {
  it('reads open, confirmed, stale and flagged', () => {
    assert.deepEqual(handshakeStateOf(blankPlanning(seed), BOOKING), { kind: 'open' })
    assert.deepEqual(handshakeStateOf(confirmedPlan(), BOOKING), {
      kind: 'confirmed',
      at: CONFIRMED_AT,
    })
    assert.deepEqual(
      handshakeStateOf({ ...blankPlanning(seed), planConfirmStale: true }, BOOKING),
      { kind: 'stale' },
    )
    assert.deepEqual(
      handshakeStateOf({
        ...confirmedPlan(),
        planChangeFlaggedAt: '2026-12-11T15:00:00.000Z',
      }, BOOKING),
      { kind: 'flagged', at: '2026-12-11T15:00:00.000Z' },
    )
  })
})

describe('the confirmed-facts snapshot on the record', () => {
  const BOOKING = { eventDate: seed.weddingDate, venueName: seed.venueName }

  it('starts null, survives a round trip, and drops malformed values', () => {
    assert.equal(blankPlanning(seed).planConfirmedFacts, null)
    const facts = handshakeFacts(confirmedPlan(), BOOKING.eventDate, BOOKING.venueName)
    const parsed = planningFromUnknown(
      JSON.parse(
        JSON.stringify({ ...confirmedPlan(), planConfirmedFacts: facts }),
      ),
      seed,
    )
    assert.deepEqual(parsed.planConfirmedFacts, facts)
    // A snapshot missing a field, or not an object at all, is no
    // snapshot: the record falls back to the stored-flag reading.
    const partial = planningFromUnknown(
      { ...confirmedPlan(), planConfirmedFacts: { dateLabel: 'x' } },
      seed,
    )
    assert.equal(partial.planConfirmedFacts, null)
    assert.equal(
      handshakeFactsFromUnknown('not facts'),
      null,
    )
    assert.equal(handshakeFactsFromUnknown(facts)?.firstDance, facts.firstDance)
  })

  it('is bookkeeping: a snapshot difference alone is not a content change', () => {
    const plan = confirmedPlan()
    const facts = handshakeFacts(plan, BOOKING.eventDate, BOOKING.venueName)
    assert.equal(
      planContentChanged(plan, { ...plan, planConfirmedFacts: facts }),
      false,
    )
  })

  it('cannot be set by a couple snapshot, and a lapse clears it', () => {
    const facts = handshakeFacts(confirmedPlan(), BOOKING.eventDate, BOOKING.venueName)
    const existing: Planning = { ...confirmedPlan(), planConfirmedFacts: facts }
    const forged: Planning = {
      ...existing,
      planConfirmedFacts: { ...facts, ceremonyPlace: 'Forged Hall' },
    }
    const merged = mergeCoupleSave(existing, forged, BOOKING)
    assert.deepEqual(merged.planConfirmedFacts, facts)
    const lapsed = mergeCoupleSave(existing, {
      ...existing,
      ceremonyAddress: 'A different church',
    }, BOOKING)
    assert.equal(lapsed.planConfirmedAt, '')
    assert.equal(lapsed.planConfirmedFacts, null)
    assert.equal(lapsed.planConfirmStale, true)
  })
})

describe('read-time staleness: the snapshot against the current facts', () => {
  const BOOKING = { eventDate: seed.weddingDate, venueName: seed.venueName }

  function snapshottedPlan(): Planning {
    const plan = confirmedPlan()
    return {
      ...plan,
      planConfirmedFacts: handshakeFacts(
        plan,
        BOOKING.eventDate,
        BOOKING.venueName,
      ),
    }
  }

  it('reads confirmed while the facts still match the snapshot', () => {
    assert.deepEqual(handshakeStateOf(snapshottedPlan(), BOOKING), {
      kind: 'confirmed',
      at: CONFIRMED_AT,
    })
  })

  it('reads stale the moment a fact moves — no lapse write involved', () => {
    const moved = { ...snapshottedPlan(), ceremonyAddress: 'Elsewhere' }
    // The stored markers still claim a live confirmation; the
    // read is what catches the move.
    assert.equal(moved.planConfirmedAt, CONFIRMED_AT)
    assert.equal(moved.planConfirmStale, false)
    assert.deepEqual(handshakeStateOf(moved, BOOKING), { kind: 'stale' })
  })

  it('has no marker-only reading left: the booking is always supplied', () => {
    // The state function once took the booking optionally, and a
    // caller without one read the stored markers alone — a moved
    // plan like this one read "confirmed". The argument is
    // required now (the typecheck is the pin: no caller compiles
    // without it), so the snapshot governs every reading, and
    // the only fallback left is the legacy no-snapshot case
    // pinned below.
    const moved = { ...snapshottedPlan(), ceremonyAddress: 'Elsewhere' }
    assert.deepEqual(handshakeStateOf(moved, BOOKING), { kind: 'stale' })
  })

  it('a legacy confirmation without a snapshot follows its stored flag', () => {
    // Facts moved, no snapshot: the stored flag says standing,
    // so it stands — the pre-snapshot behaviour, kept.
    const legacy = { ...confirmedPlan(), ceremonyAddress: 'Elsewhere' }
    assert.equal(legacy.planConfirmedFacts, null)
    assert.deepEqual(handshakeStateOf(legacy, BOOKING), {
      kind: 'confirmed',
      at: CONFIRMED_AT,
    })
    // And the other way: no confirmation, stale flag set.
    assert.deepEqual(
      handshakeStateOf(
        { ...blankPlanning(seed), planConfirmStale: true },
        BOOKING,
      ),
      { kind: 'stale' },
    )
  })

  it('a snapshot without a standing confirmation is inert', () => {
    const plan = snapshottedPlan()
    const unconfirmed: Planning = {
      ...plan,
      planConfirmedAt: '',
      ceremonyAddress: 'Elsewhere',
    }
    assert.deepEqual(handshakeStateOf(unconfirmed, BOOKING), { kind: 'open' })
  })
})

describe('content comparison', () => {
  it('ignores the bookkeeping fields and catches a real change', () => {
    const plan = confirmedPlan()
    assert.equal(
      planContentChanged(plan, {
        ...plan,
        planVersion: 9,
        lastSaveId: 'abc',
        planUpdatedAt: '2026-12-12T15:00:00.000Z',
        planConfirmedAt: '',
      }),
      false,
    )
    assert.equal(
      planContentChanged(plan, { ...plan, ceremonyAddress: 'Elsewhere' }),
      true,
    )
  })
})

describe('a snapshot save against a confirmed plan', () => {
  it('keeps the confirmation when nothing changed', () => {
    const existing = confirmedPlan()
    const merged = mergeCoupleSave(existing, { ...existing }, BOOKING)
    assert.equal(merged.planConfirmedAt, CONFIRMED_AT)
    assert.equal(merged.planConfirmStale, false)
  })

  // The Dec 15 rule lapsed the confirmation on ANY content
  // change. Martin narrowed it the same evening (Claude's
  // critique): only a change to one of the facts on the handshake
  // card itself lapses it. The two pins below predate the
  // narrowing — both fixtures happen to move a card fact (the
  // ceremony place; the reception time, via the first dance's
  // time becoming the reception's earliest set time) — so they
  // still lapse, now for the stated reason.
  it('lapses the confirmation when the ceremony place changes', () => {
    const existing = confirmedPlan()
    const merged = mergeCoupleSave(existing, {
      ...existing,
      ceremonyAddress: 'A different church',
    }, BOOKING)
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('lapses it when a timeline change moves the reception time', () => {
    const existing = confirmedPlan()
    const incoming = {
      ...existing,
      timeline: existing.timeline.map((row) =>
        row.presetKey === 'first-dance'
          ? { ...row, time: '9:00 PM' }
          : row,
      ),
    }
    const merged = mergeCoupleSave(existing, incoming, BOOKING)
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('keeps the confirmation when an unrelated answer changes', () => {
    const existing = confirmedPlan()
    const merged = mergeCoupleSave(existing, {
      ...existing,
      dedications: 'One for Grandma',
      guestCount: '140',
      genres: 'New picks',
    }, BOOKING)
    assert.equal(merged.planConfirmedAt, CONFIRMED_AT)
    assert.equal(merged.planConfirmStale, false)
  })

  it('never lets a snapshot set the handshake fields itself', () => {
    const existing = blankPlanning(seed)
    const merged = mergeCoupleSave(existing, {
      ...existing,
      planConfirmedAt: CONFIRMED_AT,
      planChangeFlaggedAt: CONFIRMED_AT,
      planUpdatedAt: CONFIRMED_AT,
    }, BOOKING)
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planChangeFlaggedAt, '')
    assert.equal(merged.planUpdatedAt, '')
  })

  it('keeps a standing flag through a content save', () => {
    const existing = {
      ...blankPlanning(seed),
      planChangeFlaggedAt: '2026-12-11T15:00:00.000Z',
    }
    const merged = mergeCoupleSave(existing, {
      ...existing,
      phone: '519-555-0100',
    }, BOOKING)
    assert.equal(merged.planChangeFlaggedAt, '2026-12-11T15:00:00.000Z')
  })
})

describe('the narrowed lapse rule: only the card facts count', () => {
  /** A confirmed plan with the card's facts actually filled in. */
  function confirmedRichPlan(): Planning {
    const base = blankPlanning(seed)
    return {
      ...base,
      ceremonyAddress: 'St Mary Church',
      receptionAddress: 'The Barn Hall',
      planConfirmedAt: CONFIRMED_AT,
      timeline: base.timeline.map((row) => {
        if (row.presetKey === 'bride-processional') {
          return { ...row, time: '3:00 PM' }
        }
        if (row.presetKey === 'first-dance') {
          return { ...row, song: 'At Last', artist: 'Etta James' }
        }
        return row
      }),
    }
  }

  function withRow(
    plan: Planning,
    presetKey: string,
    patch: Partial<Planning['timeline'][number]>,
  ): Planning {
    return {
      ...plan,
      timeline: plan.timeline.map((row) =>
        row.presetKey === presetKey ? { ...row, ...patch } : row,
      ),
    }
  }

  it('lapses when the ceremony time changes', () => {
    const existing = confirmedRichPlan()
    const merged = mergeCoupleSave(
      existing,
      withRow(existing, 'bride-processional', { time: '3:30 PM' }),
      BOOKING,
    )
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('lapses when the reception place changes', () => {
    const existing = confirmedRichPlan()
    const merged = mergeCoupleSave(existing, {
      ...existing,
      receptionAddress: 'A different hall',
    }, BOOKING)
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('lapses when the first dance changes', () => {
    const existing = confirmedRichPlan()
    const merged = mergeCoupleSave(
      existing,
      withRow(existing, 'first-dance', { artist: 'Beyoncé' }),
      BOOKING,
    )
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('stands when the timeline is only reordered', () => {
    const existing = confirmedRichPlan()
    const merged = mergeCoupleSave(existing, {
      ...existing,
      timeline: [...existing.timeline].reverse(),
    }, BOOKING)
    assert.equal(merged.planConfirmedAt, CONFIRMED_AT)
    assert.equal(merged.planConfirmStale, false)
  })

  it('stands when the first dance is re-entered so it reads the same', () => {
    const existing = confirmedRichPlan()
    // Two fields ("At Last" / "Etta James") become one field
    // holding the whole line: the derived fact — the text the
    // card shows — is identical, so the confirmation stands.
    const merged = mergeCoupleSave(
      existing,
      withRow(existing, 'first-dance', {
        song: 'At Last — Etta James',
        artist: '',
      }),
      BOOKING,
    )
    assert.equal(merged.planConfirmedAt, CONFIRMED_AT)
    assert.equal(merged.planConfirmStale, false)
  })

  it('lapses when the ceremony moment is hidden ("Not part of our day")', () => {
    const existing = confirmedRichPlan()
    // The processional carries the ceremony time; hiding the
    // moment takes it out of the derivation, so the time the
    // couple confirmed is no longer the time on the card.
    const merged = mergeCoupleSave(
      existing,
      withRow(existing, 'bride-processional', { hidden: true }),
      BOOKING,
    )
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('lapses when the ceremony moment is deleted outright', () => {
    const existing = confirmedRichPlan()
    const merged = mergeCoupleSave(existing, {
      ...existing,
      timeline: existing.timeline.filter(
        (row) => row.presetKey !== 'bride-processional',
      ),
    }, BOOKING)
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, true)
  })

  it('a save on a plan nobody confirmed never goes stale', () => {
    const existing = blankPlanning(seed)
    const merged = mergeCoupleSave(existing, {
      ...existing,
      ceremonyAddress: 'A different church',
    }, BOOKING)
    assert.equal(merged.planConfirmedAt, '')
    assert.equal(merged.planConfirmStale, false)
  })
})

describe('a booking edit against a standing confirmation', () => {
  // The booking values the store threads, before the edit: the
  // seed's date (longDate of the booking's date) and venue name.
  const BEFORE = { eventDate: '2027-06-19', venueName: 'The Barn' }

  it('moves a fact when the booking date changes', () => {
    const plan = blankPlanning(seed)
    assert.equal(
      handshakeFactsChangedByBooking(plan, plan, BEFORE, {
        eventDate: '2027-06-26',
        venueName: 'The Barn',
      }),
      true,
    )
  })

  it('moves a fact when the venue changes and the plan has no place of its own', () => {
    const plan = {
      ...blankPlanning(seed),
      venueName: '',
      ceremonyAddress: '',
      receptionAddress: '',
    }
    assert.equal(
      handshakeFactsChangedByBooking(plan, plan, BEFORE, {
        eventDate: '2027-06-19',
        venueName: 'The Manor',
      }),
      true,
    )
  })

  it('moves nothing when the plan carries its own places', () => {
    const plan = {
      ...blankPlanning(seed),
      ceremonyAddress: 'St Mary Church',
      receptionAddress: 'The Barn Hall',
    }
    assert.equal(
      handshakeFactsChangedByBooking(plan, plan, BEFORE, {
        eventDate: '2027-06-19',
        venueName: 'The Manor',
      }),
      false,
    )
    // The plan's own venue name, baked in from the booking that
    // was current when the plan was made, also overrides the
    // booking's: a rename alone never reaches the card.
    assert.equal(
      handshakeFactsChangedByBooking(
        blankPlanning(seed),
        blankPlanning(seed),
        BEFORE,
        { eventDate: '2027-06-19', venueName: 'The Manor' },
      ),
      false,
    )
  })

  it('moves a fact when an inquiry place re-reads a new venue street', () => {
    // While the address answers still read "from your inquiry",
    // the plan is parsed against the booking on every load: the
    // same stored plan, read against the old street and the new.
    const read = (street: string) =>
      blankPlanning({
        ...seed,
        ceremonyAddress: street,
        receptionAddress: street,
      })
    assert.equal(
      handshakeFactsChangedByBooking(
        read('12 Chapel Lane'),
        read('99 Other Road'),
        BEFORE,
        BEFORE,
      ),
      true,
    )
  })

  it('moves nothing when the booking values are unchanged', () => {
    const plan = blankPlanning(seed)
    assert.equal(
      handshakeFactsChangedByBooking(plan, plan, BEFORE, BEFORE),
      false,
    )
  })
})

describe('the derivation does not depend on the ambient timezone or locale', () => {
  // A confirmation's snapshot is compared as strings: the
  // server's derivation against the facts the card echoed back.
  // If any step of the derivation read the process's own
  // timezone or locale, the same plan would derive different
  // strings on a differently-set machine, the two would never
  // agree, and every "Looks right" would bounce forever. The
  // children below run the REAL derivation (the stored-plan
  // parse included) under other timezones and other default
  // locales; each also reports the locale and offset it
  // resolved, so the test proves the environment really moved
  // and the facts really did not.
  function richPlan(): Planning {
    const base = blankPlanning(seed)
    return {
      ...base,
      ceremonyAddress: 'St Mary Church',
      receptionAddress: 'The Barn Hall',
      timeline: base.timeline.map((row) => {
        if (row.presetKey === 'bride-processional') {
          return { ...row, time: '3:00 PM' }
        }
        if (row.presetKey === 'entrance-couple') {
          return { ...row, time: '6:30 PM' }
        }
        if (row.presetKey === 'first-dance') {
          return { ...row, song: 'At Last', artist: 'Etta James' }
        }
        return row
      }),
    }
  }

  const planningUrl = new URL('./planning.ts', import.meta.url).href

  function deriveInChild(env: Record<string, string>) {
    const script = `
      const { planningFromUnknown, handshakeFacts } = await import(${JSON.stringify(planningUrl)})
      const input = JSON.parse(process.env.HANDSHAKE_FACTS_INPUT)
      const plan = planningFromUnknown(input.plan, input.seed)
      process.stdout.write(JSON.stringify({
        facts: handshakeFacts(plan, input.eventDate, input.venueName),
        locale: Intl.DateTimeFormat().resolvedOptions().locale,
        offset: new Date('2027-06-19T12:00:00Z').getTimezoneOffset(),
      }))
    `
    const out = execFileSync(
      process.execPath,
      ['--input-type=module', '--eval', script],
      {
        env: {
          ...process.env,
          ...env,
          HANDSHAKE_FACTS_INPUT: JSON.stringify({
            plan: richPlan(),
            seed,
            eventDate: seed.weddingDate,
            venueName: seed.venueName,
          }),
        },
        encoding: 'utf8',
      },
    )
    return JSON.parse(out) as {
      facts: ReturnType<typeof handshakeFacts>
      locale: string
      offset: number
    }
  }

  it('derives the identical facts under other timezones', () => {
    const expected = handshakeFacts(
      richPlan(),
      seed.weddingDate,
      seed.venueName,
    )
    const auckland = deriveInChild({ TZ: 'Pacific/Auckland' })
    const newYork = deriveInChild({ TZ: 'America/New_York' })
    // The environments really did move: June offsets on
    // opposite sides of the date line.
    assert.notEqual(auckland.offset, newYork.offset)
    assert.deepEqual(auckland.facts, expected)
    assert.deepEqual(newYork.facts, expected)
  })

  it('derives the identical facts under other default locales', () => {
    const expected = handshakeFacts(
      richPlan(),
      seed.weddingDate,
      seed.venueName,
    )
    const own = Intl.DateTimeFormat().resolvedOptions().locale
    for (const lang of ['fr_FR.UTF-8', 'de_DE.UTF-8']) {
      const child = deriveInChild({ LANG: lang, LC_ALL: lang })
      assert.notEqual(child.locale, own)
      assert.deepEqual(child.facts, expected)
    }
  })

  it('the date fact is an absolute date, never a relative one', () => {
    // A relative label ("in 11 days") would drift overnight and
    // stale every snapshot by morning; the fact is the wedding's
    // calendar date, spelled out in full.
    const facts = handshakeFacts(richPlan(), seed.weddingDate, seed.venueName)
    assert.equal(facts.dateLabel, longDate(seed.weddingDate))
    assert.equal(facts.dateLabel, '19 June 2027')
    assert.match(facts.dateLabel, /^\d{1,2} [A-Z][a-z]+ \d{4}$/)
    assert.doesNotMatch(
      facts.dateLabel,
      /in \d+ days|today|tomorrow|yesterday/i,
    )
  })
})
