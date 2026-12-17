import {
  countedParties,
  dietaryLine,
  foldName,
  emptyGuest,
  guestOutcome,
  overviewStats,
} from './model.ts'
import type {
  PillKind,
  RsvpGuest,
  RsvpParty,
  RsvpWedding,
} from './model.ts'

export type NamedGuest = {
  id: string
  name: string
}

export type GuestListRow = {
  id: string
  name: string
  partyId: string
  plusOneAllowed: boolean
  isChild: boolean
  /** Nicknames the find-by-name search also matches. Absent = keep as-is. */
  altNames?: string[]
}

/** Party-level edits that ride along with a guest-list save. */
export type PartyListEdit = {
  email?: string
  eventIds?: string[]
}

export type BotGuestRecord = {
  id: string
  name: string
  partyId: string
  attending: 'yes' | 'no' | 'no reply'
  meal: string
  dietaryNote: string
  isPlusOne: boolean
  plusOneOf: string | null
}

/**
 * The guest list's size limit: 500 is the TOTAL, not a per-paste
 * chunk (Martin's ruling, Dec 17, 2026, closing Claude's final-check
 * fix list — the old paste wording promised "save these, then paste
 * the rest" while the save refused past 500, which could not both be
 * true). The cap counts NAMED guests: every person the couple names
 * on the list, across every party — exactly the rows the guest editor
 * holds and confirmGuestList cleans. Two things do NOT count toward
 * it: plus-ones (a plus-one is a slot granted on a named guest, not a
 * list entry; the person only joins the record by replying, through
 * the reply path, and the save carries those records through outside
 * the row count) and the couple's test party (it never counts
 * anywhere, and the save carries it through untouched). The paste
 * parsers use the same number as their safety bound — one paste can
 * never legitimately hold more than the whole list — a paste that
 * runs into it says so (see splitPartyPasteDetailed), and a save that
 * runs into it refuses. Names are never dropped without a word.
 */
export const GUEST_LIST_MAX = 500

/** One guest per line. Commas also split. Blanks and duplicate names drop. */
export function splitGuestPaste(raw: string): string[] {
  return tidyGuestNames(raw.split(/[\r\n,]+/))
}

/**
 * One party per line. Commas split the people who share that party's RSVP.
 * Blank lines drop, and a name is only kept once within its own line.
 */
export function splitPartyPaste(raw: string): string[][] {
  return splitPartyPasteDetailed(raw).parties
}

/**
 * splitPartyPaste, plus whether the paste ran into GUEST_LIST_MAX
 * and left parties (or names, on one very long line) behind — so the
 * paste's result can say so instead of quietly keeping the first 500.
 */
export function splitPartyPasteDetailed(raw: string): {
  parties: string[][]
  truncated: boolean
} {
  const parties: string[][] = []
  let truncated = false
  for (const line of raw.split(/\r?\n/)) {
    const parts = line.split(',')
    const names = tidyGuestNames(parts)
    if (names.length === 0) continue
    if (
      names.length >= GUEST_LIST_MAX &&
      parts.filter((part) => part.trim() !== '').length > GUEST_LIST_MAX
    )
      truncated = true
    if (parties.length >= GUEST_LIST_MAX) {
      truncated = true
      break
    }
    parties.push(names)
  }
  return { parties, truncated }
}

/** Keeps each saved row as one guest. Still drops blanks and duplicates. */
export function tidyGuestNames(names: string[]): string[] {
  const seen = new Set<string>()
  const next: string[] = []
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, 80)
    if (!name) continue
    const key = foldName(name)
    if (!key || seen.has(key)) continue
    seen.add(key)
    next.push(name)
    if (next.length >= GUEST_LIST_MAX) break
  }
  return next
}

export function partyLabel(names: string[]): string {
  const clean = names.map((name) => name.trim()).filter((name) => name !== '')
  if (clean.length <= 1) return (clean[0] ?? 'Party').slice(0, 80)
  if (clean.length === 2) return `${clean[0]} & ${clean[1]}`.slice(0, 80)
  return `${clean.slice(0, -1).join(', ')} & ${clean[clean.length - 1]}`.slice(
    0,
    80,
  )
}

function splitFullName(full: string): { first: string; last: string } {
  const parts = full
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
  return {
    first: (parts[0] ?? '').slice(0, 40),
    last: parts.slice(1).join(' ').slice(0, 40),
  }
}

function fullName(guest: RsvpGuest): string {
  return `${guest.firstName} ${guest.lastName}`.trim()
}

export const MAX_MEALS = 12
export const MEAL_MAX_LENGTH = 40

/**
 * The meal boxes as the couple typed them: one meal per box, so a comma inside
 * a name ("Chicken, lemon herb") stays part of that meal. Blank boxes drop out,
 * spaces are trimmed, and the same meal twice is refused rather than merged.
 */
export function cleanMealList(
  raw: string[],
): { ok: true; meals: string[] } | { ok: false; error: string } {
  const meals: string[] = []
  const seen = new Map<string, string>()
  for (const item of raw) {
    const name = item.trim().replace(/\s+/g, ' ')
    if (!name) continue
    if (name.length > MEAL_MAX_LENGTH) {
      return {
        ok: false,
        error: `Keep each meal to ${MEAL_MAX_LENGTH} characters. "${name.slice(0, 24)}…" is longer.`,
      }
    }
    const key = name.toLowerCase()
    if (seen.has(key)) {
      return { ok: false, error: `"${name}" is listed twice. Remove one.` }
    }
    seen.set(key, name)
    meals.push(name)
  }
  if (meals.length > MAX_MEALS) {
    return { ok: false, error: `Up to ${MAX_MEALS} meals can be offered.` }
  }
  return { ok: true, meals }
}

export function setMealOptions(wedding: RsvpWedding, raw: string[]): void {
  const seen = new Set<string>()
  const options: string[] = []
  for (const item of raw) {
    const name = item.trim().replace(/\s+/g, ' ').slice(0, 40)
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    options.push(name)
    if (options.length >= 12) break
  }
  const question = wedding.questions.find((item) => item.type === 'choice')
  if (question) {
    question.options = options
    return
  }
  if (options.length === 0) return
  let eventId = 'ceremony'
  for (const item of wedding.events) {
    if (!item.asksMeal) continue
    eventId = item.id
    break
  }
  wedding.questions.unshift({
    id: 'dinner',
    eventId,
    label: 'Dinner',
    type: 'choice',
    audience: 'everyone',
    required: true,
    options,
  })
}

export const MAX_DIETARY_OPTIONS = 12
export const DIETARY_OPTION_MAX_LENGTH = 40

/**
 * One list of the couple's dietary editor — the preference boxes or
 * the allergy boxes — cleaned the way the meal boxes are: blanks drop
 * out, spaces are trimmed, and the same option twice in one list is
 * refused rather than merged. (The same option in BOTH lists is the
 * save handler's own refusal: a pill is one kind or the other.)
 */
export function cleanPillList(
  raw: string[],
): { ok: true; pills: string[] } | { ok: false; error: string } {
  const pills: string[] = []
  const seen = new Map<string, string>()
  for (const item of raw) {
    const name = item.trim().replace(/\s+/g, ' ')
    if (!name) continue
    if (name.length > DIETARY_OPTION_MAX_LENGTH) {
      return {
        ok: false,
        error: `Keep each dietary option to ${DIETARY_OPTION_MAX_LENGTH} characters. "${name.slice(0, 24)}…" is longer.`,
      }
    }
    const key = name.toLowerCase()
    if (seen.has(key)) {
      return { ok: false, error: `"${name}" is listed twice. Remove one.` }
    }
    seen.set(key, name)
    pills.push(name)
  }
  if (pills.length > MAX_DIETARY_OPTIONS) {
    return {
      ok: false,
      error: `Up to ${MAX_DIETARY_OPTIONS} dietary options can be offered in each list.`,
    }
  }
  return { ok: true, pills }
}

/**
 * The couple's dietary pill set, rewritten from the editor's two
 * lists: the preference pills and the allergy pills, each carrying
 * its kind on the question itself (see optionKinds) so no surface
 * ever classifies a pill by its name again. A label listed in both
 * is kept as an allergy only — the editor refuses that save before
 * it gets here, and serious wins if one ever slips through. Guest
 * answers are never touched: a pill renamed or removed here leaves
 * the answers that name it exactly as they were, resolving by the
 * default mapping (see pillKind).
 */
export function setDietaryOptions(
  wedding: RsvpWedding,
  preferences: string[],
  allergies: string[],
): void {
  // Kinds are settled before order: a label in both lists is an
  // allergy (the editor refuses that save; serious wins regardless),
  // while the options themselves keep preference-then-allergy order.
  const kinds = new Map<string, PillKind>()
  const settle = (raw: string[], kind: PillKind) => {
    for (const item of raw) {
      const name = item.trim().replace(/\s+/g, ' ')
      if (name) kinds.set(name.toLowerCase(), kind)
    }
  }
  settle(preferences, 'preference')
  settle(allergies, 'allergy')
  const options: string[] = []
  const seen = new Set<string>()
  const add = (raw: string[]) => {
    for (const item of raw) {
      const name = item.trim().replace(/\s+/g, ' ').slice(0, 40)
      const key = name.toLowerCase()
      if (!name || seen.has(key)) continue
      seen.add(key)
      options.push(name)
      if (options.length >= 24) return
    }
  }
  add(preferences)
  add(allergies)
  const optionKinds: Record<string, PillKind> = {}
  for (const option of options) {
    optionKinds[option] = kinds.get(option.toLowerCase()) ?? 'preference'
  }
  const question = wedding.questions.find((item) => item.type === 'pills')
  if (question) {
    question.options = options
    question.optionKinds = optionKinds
    return
  }
  if (options.length === 0) return
  wedding.questions.push({
    id: 'dietary',
    eventId: wedding.events[0]?.id ?? 'ceremony',
    label: 'Dietary needs',
    type: 'pills',
    audience: 'attending',
    required: false,
    options,
    optionKinds,
  })
}

/** Saves the pasted list as parties. Each group shares one RSVP link. */
export function confirmGuestList(
  wedding: RsvpWedding,
  rows: GuestListRow[],
  /** Null leaves the meal options exactly as they are. */
  meals: string[] | null,
  fresh: () => string,
  /** Party email / invited-to edits, keyed by party id (or draft group key). */
  partyEdits?: Record<string, PartyListEdit>,
): { ok: true; wedding: RsvpWedding } | { ok: false; error: string } {
  const cleaned: GuestListRow[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const name = row.name.trim().replace(/\s+/g, ' ').slice(0, 80)
    if (!name) continue
    const key = foldName(name)
    if (!key || seen.has(key)) continue
    if (cleaned.length >= GUEST_LIST_MAX) {
      // A real guest past the limit: refuse the save with the reason
      // rather than keep the first 500 and drop the rest silently.
      return {
        ok: false,
        error: `That's more than ${GUEST_LIST_MAX} guests, the most the guest list holds. Take some names off and save again.`,
      }
    }
    seen.add(key)
    cleaned.push({
      id: row.id.trim(),
      name,
      partyId: row.partyId.trim(),
      plusOneAllowed: row.plusOneAllowed,
      isChild: row.isChild === true,
      altNames: Array.isArray(row.altNames)
        ? row.altNames
            .map((alt) => alt.trim().replace(/\s+/g, ' ').slice(0, 40))
            .filter(Boolean)
            .slice(0, 6)
        : undefined,
    })
  }
  const next = structuredClone(wedding)
  const existingGuests = new Map<string, RsvpGuest>()
  const existingParties = new Map<string, RsvpParty>()
  const plusOnes: RsvpGuest[] = []
  for (const party of next.parties) {
    existingParties.set(party.id, party)
    for (const guest of party.guests) {
      if (guest.isPlusOne) plusOnes.push(guest)
      else existingGuests.set(guest.id, guest)
    }
  }
  const groups = new Map<string, GuestListRow[]>()
  for (const row of cleaned) {
    const partyId = row.partyId || fresh()
    const list = groups.get(partyId) ?? []
    list.push(row)
    groups.set(partyId, list)
  }
  const enabled = next.events
    .filter((event) => event.enabled)
    .map((event) => event.id)
  const parties: RsvpParty[] = []
  const used = new Set<string>()
  for (const [partyId, members] of groups) {
    const previous = existingParties.get(partyId)
    const guests: RsvpGuest[] = []
    for (const member of members) {
      const person = splitFullName(member.name)
      if (!person.first) continue
      const previousGuest = member.id
        ? existingGuests.get(member.id)
        : undefined
      const guestId = previousGuest ? previousGuest.id : fresh()
      if (used.has(guestId)) continue
      used.add(guestId)
      const guest = previousGuest
        ? structuredClone(previousGuest)
        : emptyGuest(guestId, person.first, person.last, false)
      guest.firstName = person.first
      guest.lastName = person.last
      guest.plusOneAllowed = member.plusOneAllowed
      guest.isChild = member.isChild
      if (member.altNames !== undefined) guest.altNames = member.altNames
      guest.isPlusOne = false
      guest.plusOneOf = ''
      guests.push(guest)
    }
    if (guests.length === 0) continue
    const edit = partyEdits?.[partyId]
    const knownEventIds = new Set(next.events.map((event) => event.id))
    const editedIds = edit?.eventIds?.filter((id) => knownEventIds.has(id))
    for (const extra of plusOnes) {
      if (!guests.some((guest) => guest.id === extra.plusOneOf)) continue
      if (used.has(extra.id)) continue
      used.add(extra.id)
      guests.push(structuredClone(extra))
    }
    parties.push({
      id: previous ? previous.id : fresh(),
      name: partyLabel(
        guests.filter((guest) => !guest.isPlusOne).map(fullName),
      ),
      email:
        edit?.email !== undefined
          ? edit.email.trim().slice(0, 120)
          : (previous?.email ?? ''),
      note: previous?.note ?? '',
      seatingNote: previous?.seatingNote ?? '',
      gettingHome: previous?.gettingHome ?? '',
      token: previous?.token || fresh(),
      lastRepliedAt: previous?.lastRepliedAt ?? '',
      phoneReply: Boolean(previous?.phoneReply),
      replyOverwroteHandMarkAt: previous?.replyOverwroteHandMarkAt ?? '',
      handMarkSnapshot: previous?.handMarkSnapshot ?? null,
      lateReplyAt: previous?.lateReplyAt ?? '',
      replyRevision: previous?.replyRevision ?? 0,
      draftReply: previous?.draftReply ?? null,
      isTest: previous?.isTest ?? false,
      plusOneAllowed: false,
      eventIds:
        editedIds && editedIds.length > 0
          ? editedIds
          : previous && previous.eventIds.length > 0
            ? previous.eventIds
            : enabled,
      guests,
    })
  }
  for (const extra of plusOnes) {
    if (extra.plusOneOf || used.has(extra.id)) continue
    const oldParty = next.parties.find((party) =>
      party.guests.some((guest) => guest.id === extra.id),
    )
    const kept = oldParty
      ? parties.find((party) => party.id === oldParty.id)
      : undefined
    if (!kept) continue
    used.add(extra.id)
    kept.guests.push(structuredClone(extra))
  }
  // The couple's test party is not part of the pasted list — it is
  // added and removed from its own card (Pass H) — so a list save
  // carries it through untouched rather than dropping it, and it can
  // never be un-flagged here either.
  for (const party of next.parties) {
    if (!party.isTest) continue
    if (parties.some((item) => item.id === party.id)) continue
    parties.push(structuredClone(party))
  }
  next.parties = parties
  if (meals) setMealOptions(next, meals)
  return { ok: true, wedding: next }
}

export function addGuestNames(
  wedding: RsvpWedding,
  names: string[],
  fresh: () => string,
): RsvpWedding {
  const next = structuredClone(wedding)
  const seen = new Set<string>()
  for (const party of next.parties) {
    for (const guest of party.guests) {
      if (!guest.isPlusOne) seen.add(foldName(fullName(guest)))
    }
  }
  const events = next.events
    .filter((event) => event.enabled)
    .map((event) => event.id)
  for (const name of splitGuestPaste(names.join('\n'))) {
    const key = foldName(name)
    if (!key || seen.has(key)) continue
    seen.add(key)
    const person = splitFullName(name)
    if (!person.first) continue
    next.parties.push({
      id: fresh(),
      name: name.slice(0, 80),
      email: '',
      note: '',
      seatingNote: '',
      gettingHome: '',
      token: fresh(),
      lastRepliedAt: '',
      phoneReply: false,
      replyOverwroteHandMarkAt: '',
      handMarkSnapshot: null,
      lateReplyAt: '',
      replyRevision: 0,
      draftReply: null,
      isTest: false,
      plusOneAllowed: false,
      eventIds: events,
      guests: [emptyGuest(fresh(), person.first, person.last, false)],
    })
  }
  return next
}

export function removeGuest(
  wedding: RsvpWedding,
  guestId: string,
): RsvpWedding | null {
  const next = structuredClone(wedding)
  const known = next.parties.some((party) =>
    party.guests.some((guest) => guest.id === guestId),
  )
  if (!known) return null
  const drop = new Set<string>([guestId])
  for (const party of next.parties) {
    for (const guest of party.guests) {
      if (guest.plusOneOf === guestId) drop.add(guest.id)
    }
  }
  for (const party of next.parties) {
    party.guests = party.guests.filter((guest) => !drop.has(guest.id))
  }
  next.parties = next.parties.filter((party) =>
    party.guests.some((guest) => !guest.isPlusOne),
  )
  return next
}

export function moveGuest(
  wedding: RsvpWedding,
  guestId: string,
  partyId: string,
): { ok: true; wedding: RsvpWedding } | { ok: false; error: string } {
  const next = structuredClone(wedding)
  const source = next.parties.find((party) =>
    party.guests.some((guest) => guest.id === guestId),
  )
  const guest = source?.guests.find((item) => item.id === guestId)
  if (!source || !guest) {
    return { ok: false, error: 'That guest is not on the desk.' }
  }
  const target = next.parties.find((party) => party.id === partyId)
  if (!target) return { ok: false, error: 'That party is not on this RSVP.' }
  if (source.id === target.id) return { ok: true, wedding: next }
  const moving = new Set<string>([guest.id])
  if (!guest.isPlusOne) {
    for (const extra of source.guests) {
      if (extra.plusOneOf === guest.id) moving.add(extra.id)
    }
  }
  const taken = source.guests.filter((item) => moving.has(item.id))
  source.guests = source.guests.filter((item) => !moving.has(item.id))
  target.guests.push(...taken)
  next.parties = next.parties.filter((party) => party.guests.length > 0)
  return { ok: true, wedding: next }
}

export function toBotGuests(wedding: RsvpWedding): BotGuestRecord[] {
  const guests: BotGuestRecord[] = []
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      const outcome = guestOutcome(guest, party)
      guests.push({
        id: guest.id,
        name: fullName(guest),
        partyId: party.id,
        attending:
          outcome === 'attending'
            ? 'yes'
            : outcome === 'declined'
              ? 'no'
              : 'no reply',
        meal: guest.meal,
        dietaryNote: dietaryLine(guest, wedding, ', '),
        isPlusOne: guest.isPlusOne,
        plusOneOf: guest.plusOneOf || null,
      })
    }
  }
  return guests
}

export function rsvpTotals(wedding: RsvpWedding, now: number) {
  const stats = overviewStats(wedding, now)
  let plusOnes = 0
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      if (guest.isPlusOne) plusOnes += 1
    }
  }
  return {
    yes: stats.attending,
    no: stats.declined,
    noReply: stats.waitingGuests,
    plusOnes,
    meals: stats.meals,
  }
}
