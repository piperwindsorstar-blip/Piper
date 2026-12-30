/**
 * Each couple's copy of the Default Planning form.
 * The shared Google sheet stays the blank original.
 */
import { longDate } from './dates.ts'

export const PLANNING_CHOICES = ['Yes', 'No', 'Not yet'] as const

export const MOMENTS: ReadonlyArray<{
  key: string
  section: string
  activity: string
  sortable: boolean
}> = [
  {
    key: 'guest-arrival',
    section: 'Ceremony',
    activity: 'Guest arrival & seating',
    sortable: true,
  },
  {
    key: 'bridal-party',
    section: 'Ceremony',
    activity: 'Wedding party processional',
    sortable: true,
  },
  {
    key: 'bride-processional',
    section: 'Ceremony',
    activity: "Couple's processional",
    sortable: true,
  },
  {
    key: 'registry',
    section: 'Ceremony',
    activity: 'Signing of the registry',
    sortable: true,
  },
  {
    key: 'recessional',
    section: 'Ceremony',
    activity: 'Recessional',
    sortable: true,
  },
  {
    key: 'cocktail-hour',
    section: 'Cocktail time',
    activity: 'Cocktail hour',
    sortable: false,
  },
  {
    key: 'entrance-party',
    section: 'Reception',
    activity: 'Grand entrance: wedding party',
    sortable: true,
  },
  {
    key: 'entrance-couple',
    section: 'Reception',
    activity: 'Grand entrance: the couple',
    sortable: true,
  },
  {
    key: 'first-dance',
    section: 'Reception',
    activity: 'First dance',
    sortable: true,
  },
  {
    key: 'speeches',
    section: 'Reception',
    activity: 'Speeches',
    sortable: true,
  },
  {
    key: 'mother-son',
    section: 'Reception',
    activity: 'First parent dance',
    sortable: true,
  },
  {
    key: 'father-daughter',
    section: 'Reception',
    activity: 'Second parent dance',
    sortable: true,
  },
  {
    key: 'bouquet',
    section: 'Reception',
    activity: 'Bouquet toss',
    sortable: true,
  },
  {
    key: 'open-dance',
    section: 'Reception',
    activity: 'Open dance floor',
    sortable: true,
  },
  {
    key: 'last-dance',
    section: 'Reception',
    activity: 'Last dance',
    sortable: true,
  },
]

export const TIMELINE: ReadonlyArray<{ section: string; activity: string }> =
  MOMENTS.map((moment) => ({
    section: moment.section,
    activity: moment.activity,
  }))

export type TimelineRow = {
  id: string
  presetKey: string
  time: string
  section: string
  activity: string
  song: string
  artist: string
  notes: string
  link: string
  hidden: boolean
  label: string
  people: string
  /** Who is in this moment, each with a song (or a time, for speeches). */
  entries: MomentEntry[]
  /** How the grand entrance of the wedding party is split up. */
  mode: EntranceMode | ''
  /** The couple go straight from their entrance into the first dance. */
  direct: boolean
}

export type MomentEntry = {
  id: string
  name: string
  time: string
  song: string
  artist: string
  link: string
}

export type EntranceMode = 'pairs' | 'split' | 'whole'

/**
 * Time-only markers on the day line — Photos while the guests are at
 * cocktail hour, and the dinner playlist (the music while everyone
 * eats — a playlist label, not a meal moment). They are NOT the retired
 * 'cake' and 'dinner' moments: brand-new keys, no questions, no editor,
 * and they never count toward a couple's progress. A couple can set
 * their time and nothing else.
 */
export const ANCHOR_MOMENTS: ReadonlyArray<{
  key: string
  section: string
  activity: string
}> = [
  { key: 'photos-anchor', section: 'Cocktail time', activity: 'Photos' },
  { key: 'dinner-anchor', section: 'Reception', activity: 'Dinner playlist' },
]

export type MomentKind =
  | 'song'
  | 'time'
  | 'time-notes'
  | 'speakers'
  | 'party'
  | 'entrance-party'
  | 'entrance-couple'
  | 'anchor'

export function momentKind(presetKey: string): MomentKind {
  if (presetKey === 'photos-anchor' || presetKey === 'dinner-anchor')
    return 'anchor'
  if (presetKey === 'guest-arrival') return 'time'
  if (presetKey === 'cocktail-hour') return 'time-notes'
  if (presetKey === 'speeches') return 'speakers'
  if (presetKey === 'bridal-party') return 'party'
  if (presetKey === 'entrance-party') return 'entrance-party'
  if (presetKey === 'entrance-couple') return 'entrance-couple'
  return 'song'
}

export const PARTY_OPTIONS: ReadonlyArray<{ id: string; name: string }> = [
  { id: 'partner', name: 'Partner' },
  { id: 'attendants', name: 'Attendants' },
  { id: 'groom', name: 'Groom' },
  { id: 'groomsmen', name: 'Groomsmen' },
  { id: 'bridesmaids', name: 'Bridesmaids' },
]

/**
 * The plan's list limits. Sized so no real couple hits them — the
 * biggest real list on file ran 84 must-plays and 74 songs on one
 * moment — and every one is enforced loudly in the editors (the add
 * control stops, with wording) long before the parse layer's
 * defensive slice at the same number could ever bite. Until Dec 17,
 * 2026 the song-list slice was a bare 40 with no editor enforcement:
 * a 41st song rendered, autosaved, and silently vanished.
 */
export const SONG_LIST_MAX = 200
export const ENTRY_MAX = 100
export const PAIR_MAX = 24
export const CUSTOM_MOMENT_MAX = 24
/** The Special playlist rows serialize into one stored text field. */
export const SPECIAL_PLAYLISTS_MAX = 10_000

export type SongItem = {
  song: string
  artist: string
  link: string
}

/** One stored change request from the finalized window (Pass 4). */
export type PlanChangeRequest = {
  /** What the couple asked to change, in their words. */
  note: string
  /** When the request was stored (ISO). Its identity in the Desk. */
  at: string
  /** Martin has handled it. The couple is not notified. */
  done: boolean
}

export type Planning = {
  coupleNames: string
  email: string
  phone: string
  weddingDate: string
  venueName: string
  arrivalTime: string
  ceremonyAddress: string
  receptionAddress: string
  venuePhone: string
  plannerEmail: string
  lastName: string
  bridesmaids: string
  groomsmen: string
  tableForDj: string
  spaceForDj: string
  outside: string
  power: string
  mc: string
  requests: string
  guestCount: string
  /**
   * The couple's own gift registry link (Zola, Amazon, wherever they
   * registered), pasted by the couple into the planning portal on
   * Dec 16, 2026 — the same day Martin moved the registry to RSVP
   * Manage. No portal question asks for it and the plan sheet no
   * longer shows it, but the stored value is kept: the RSVP guest
   * page still falls back to it for a couple who set it here and has
   * not set one on their wedding record yet. Never delete the field
   * or its parsing — that fallback is the carry-over.
   */
  registryUrl: string
  uplightColours: string
  genres: string
  dedications: string
  mood: string
  guestRequests: string
  mustPlay: string
  doNotPlay: string
  preCeremony: string
  /**
   * The Ceremony playlist link — a preset only ceremony-only (The
   * Aisle) couples are shown, alongside Pre-ceremony (Martin's
   * ruling, Dec 15, 2026). Full-day plans keep the field too; it is
   * simply never rendered for them.
   */
  ceremony: string
  cocktail: string
  dinner: string
  dance: string
  specialPlaylists: string
  timeline: TimelineRow[]
  mcContact: string
  mcToldFindDj: string
  /** The merged booth question that replaced tableForDj + spaceForDj. */
  boothSpace: string
  /** "Yes" opens the planner email question; blank until asked. */
  hasPlanner: string
  /**
   * The couple's answer to "Reception in the same place?" — blank until
   * they pick; the older boolean below stays in step with it.
   */
  receptionChoice: string
  /** Every playlist link in one box, replacing the four per-part links. */
  playlistLinks: string
  /**
   * Retired: the first-anniversary playlist opt-in was removed on
   * Dec 20, 2026 (Martin's ruling) — nothing asks this any more and
   * nothing sends. The field stays so a stored answer ("Yes" / "No" /
   * blank) survives in the couple's plan untouched.
   */
  anniversaryPlaylist: string
  /** Who filled in an answer, when the couple said: question id → name + time. */
  answerMeta: Record<string, { by: string; at: string }>
  /**
   * The overwrite guard's counter: the server bumps it on every save
   * of the plan, and a couple save carries the version it loaded as
   * its base — a mismatch means another phone saved first, and the
   * stale save is refused instead of silently winning. Plans stored
   * before the counter existed read as 0.
   */
  planVersion: number
  /**
   * The id of the last client save the server applied, stamped by the
   * autosaver that sent it and owned by the server once it lands. A
   * save whose response never reached the couple retries with the
   * same id; when the stored id matches, the server knows that save
   * already landed and adopts it instead of refusing the retry as a
   * conflict. Any other writer clears it, so an id can only ever
   * match the save that wrote it. Plans stored before the field
   * existed read as ''.
   */
  lastSaveId: string
  /**
   * When the couple last tapped "Looks right" on the final-weeks
   * handshake ("Here's your day as Martin has it"). '' while the
   * plan stands unconfirmed. Server-owned: the couple's own saves
   * can only lapse it (see mergeCoupleSave), never set it — the
   * handshake buttons write through their own store path.
   */
  planConfirmedAt: string
  /**
   * The facts the standing confirmation covers: the six derived
   * card facts exactly as the server derived them at the moment
   * the couple tapped "Looks right" (which only lands when the
   * facts the couple was shown match that derivation — see
   * confirmCouplePlan). Server-owned, like the other handshake
   * fields: a snapshot can only echo it, never set it. Read-time
   * staleness compares it against the current derivation, so a
   * confirmation reads stale whenever the facts have moved —
   * even if a write-time lapse was bypassed or failed. Null while
   * no snapshot stands: confirmations recorded before snapshots
   * existed carry none, and their stored stale flag governs.
   *
   * The snapshot stores the DISPLAY strings on purpose: a couple
   * confirms the facts exactly as the card showed them, words
   * and all, so the comparison is against what they saw — not a
   * normalized value that might read differently on the card.
   * The cost, chosen knowingly: changing any fact's display
   * formatting (the date's shape, a time's casing, copy wording)
   * makes every standing snapshot differ from the new derivation
   * and re-asks every confirmed couple at once. It fails safe —
   * nobody stays confirmed on words they never saw — but a
   * formatting change must be made knowing it does this.
   */
  planConfirmedFacts: HandshakeFacts | null
  /**
   * The couple confirmed once, then changed the plan: the
   * confirmation lapsed and the handshake card asks them to look
   * again. Cleared by a fresh "Looks right".
   */
  planConfirmStale: boolean
  /**
   * When the couple last tapped "Something's changed" on the
   * handshake. Martin sees the flag in the Desk and clears it once
   * handled; a later "Looks right" clears it too. '' while clear.
   */
  planChangeFlaggedAt: string
  /**
   * When the plan's content last actually changed, stamped by the
   * store on the snapshot saves (couple and Desk editor) whose
   * content differs from what was stored. Marker writes — the
   * handshake buttons, the lock, the unlock — do not move it: it
   * answers "when did the facts last change", nothing else. Plans
   * saved before the stamp existed read ''.
   */
  planUpdatedAt: string
  fromInquiry: string[]
  genreChips: string[]
  mustPlayItems: SongItem[]
  doNotPlayItems: SongItem[]
  receptionSame: boolean
  planLocked: boolean
  /**
   * Piper's Desk override: he reopened this plan after it finalized.
   * While it stands, the plan is editable whatever the flag or the
   * calendar says; Finalize now clears it. The couple can neither set
   * nor clear it — mergeCoupleSave keeps the stored value.
   */
  planReopened: boolean
  /**
   * When the couple's most recent plan send actually delivered to
   * Martin ('' while they have never sent). Server-owned: the send
   * writes it through its own store path once the letter lands, and
   * the couple's own saves can neither set nor clear it —
   * mergeCoupleSave keeps the stored value. It drives the review
   * page's standing "Sent" state and marks a later send's letter as
   * an update. Deliberately separate from the handshake's
   * planConfirmedAt: sending and "Looks right" are different acts.
   */
  planSentAt: string
  /**
   * The couple's change requests from the finalized window (Pass 4).
   * In the final 5 days the plan is read-only, so a request is the
   * couple's one edit path — and unlike the email it used to ride
   * on, it is KEPT: appended here by the request endpoint alone,
   * closed (done) by the Desk alone. A couple's plan save can
   * neither create nor clear an entry — mergeCoupleSave keeps the
   * stored list. The owner email stays the immediate alert beside
   * the record; a request counts as submitted when it is stored
   * here, so a mail outage can no longer lose one.
   */
  planChangeRequests: PlanChangeRequest[]
  dueDate: string
  djName: string
  /** Questions the couple chose to skip for now, so Continue moves past them. */
  skipped: string[]
}

const SHORT = 200
const LONG = 2000

export const INQUIRY_FIELDS = [
  'email',
  'phone',
  'venueName',
  'ceremonyAddress',
  'receptionAddress',
] as const

export type PlanningSeed = {
  coupleNames: string
  email: string
  phone: string
  weddingDate: string
  venueName: string
  ceremonyAddress?: string
  receptionAddress?: string
}

export function blankPlanning(seed: PlanningSeed): Planning {
  return {
    coupleNames: clip(seed.coupleNames, SHORT),
    email: clip(seed.email, SHORT),
    phone: clip(seed.phone, 40),
    weddingDate: clip(seed.weddingDate, SHORT),
    venueName: clip(seed.venueName, SHORT),
    arrivalTime: '',
    ceremonyAddress: clip(seed.ceremonyAddress, LONG),
    receptionAddress: clip(seed.receptionAddress, LONG),
    venuePhone: '',
    plannerEmail: '',
    lastName: '',
    bridesmaids: '',
    groomsmen: '',
    tableForDj: '',
    spaceForDj: '',
    outside: '',
    power: '',
    mc: '',
    requests: '',
    guestCount: '',
    registryUrl: '',
    uplightColours: '',
    genres: '',
    dedications: '',
    mood: '',
    guestRequests: '',
    mustPlay: '',
    doNotPlay: '',
    preCeremony: '',
    ceremony: '',
    cocktail: '',
    dinner: '',
    dance: '',
    specialPlaylists: '',
    timeline: withAnchors(MOMENTS.map(blankMoment)),
    mcContact: '',
    mcToldFindDj: '',
    boothSpace: '',
    hasPlanner: '',
    receptionChoice: '',
    playlistLinks: '',
    anniversaryPlaylist: '',
    answerMeta: {},
    planVersion: 0,
    lastSaveId: '',
    planConfirmedAt: '',
    planConfirmedFacts: null,
    planConfirmStale: false,
    planChangeFlaggedAt: '',
    planUpdatedAt: '',
    fromInquiry: [...INQUIRY_FIELDS],
    genreChips: [],
    mustPlayItems: [],
    doNotPlayItems: [],
    receptionSame: false,
    planLocked: false,
    planReopened: false,
    planSentAt: '',
    planChangeRequests: [],
    dueDate: '',
    djName: '',
    skipped: [],
  }
}

function blankAnchor(anchor: (typeof ANCHOR_MOMENTS)[number]): TimelineRow {
  return {
    id: anchor.key,
    presetKey: anchor.key,
    time: '',
    section: anchor.section,
    activity: anchor.activity,
    song: '',
    artist: '',
    notes: '',
    link: '',
    hidden: false,
    label: '',
    people: '',
    entries: [],
    mode: '',
    direct: false,
  }
}

/**
 * The two time markers, in their places on the day: Photos right before
 * cocktail hour, the dinner playlist right before the speeches. Existing markers
 * keep the time the couple set; missing ones arrive blank. Pure: it
 * only shapes the list a load produces — nothing here saves anything.
 */
export function withAnchors(rows: TimelineRow[]): TimelineRow[] {
  const found = new Map<string, TimelineRow>()
  for (const row of rows) {
    if (momentKind(row.presetKey) === 'anchor' && !found.has(row.presetKey)) {
      found.set(row.presetKey, row)
    }
  }
  const rest = rows.filter((row) => momentKind(row.presetKey) !== 'anchor')
  const out: TimelineRow[] = []
  let photosPlaced = false
  let dinnerPlaced = false
  for (const row of rest) {
    if (!photosPlaced && row.presetKey === 'cocktail-hour') {
      out.push(found.get('photos-anchor') ?? blankAnchor(ANCHOR_MOMENTS[0]))
      photosPlaced = true
    }
    if (!dinnerPlaced && row.presetKey === 'speeches') {
      out.push(found.get('dinner-anchor') ?? blankAnchor(ANCHOR_MOMENTS[1]))
      dinnerPlaced = true
    }
    out.push(row)
  }
  if (!photosPlaced) {
    out.push(found.get('photos-anchor') ?? blankAnchor(ANCHOR_MOMENTS[0]))
  }
  if (!dinnerPlaced) {
    out.push(found.get('dinner-anchor') ?? blankAnchor(ANCHOR_MOMENTS[1]))
  }
  return out
}

function blankMoment(moment: (typeof MOMENTS)[number]): TimelineRow {
  return {
    id: moment.key,
    presetKey: moment.key,
    time: '',
    section: moment.section,
    activity: moment.activity,
    song: '',
    artist: '',
    notes: '',
    link: '',
    hidden: false,
    label: '',
    people: '',
    entries: [],
    mode: '',
    direct: false,
  }
}

function inquiryValue(seed: PlanningSeed, id: string): string {
  if (id === 'email') return seed.email
  if (id === 'phone') return seed.phone
  if (id === 'venueName') return seed.venueName
  if (id === 'ceremonyAddress') return seed.ceremonyAddress ?? ''
  if (id === 'receptionAddress') return seed.receptionAddress ?? ''
  return ''
}

function field(
  raw: Record<string, unknown>,
  key: string,
  max: number,
  fallback: string,
): string {
  if (!(key in raw)) return clip(fallback, max)
  return clip(raw[key], max)
}

function clip(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

const CHOICE_VALUES = new Set<string>([
  ...PLANNING_CHOICES,
  'Not sure',
  'Play what fits',
  'Our lists only',
  'No requests',
  'Sorted with the venue',
])

function choice(value: unknown): string {
  const next = clip(value, 40)
  return CHOICE_VALUES.has(next) ? next : ''
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

const MONTH_NUMBER: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
}

/** A stored date answer as a YYYY-MM-DD day, or null when unreadable. */
function dayOf(value: string): string | null {
  const text = value.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const gb = /^(\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(text)
  if (gb) {
    const month = MONTH_NUMBER[gb[2].toLowerCase()]
    if (month)
      return `${gb[3]}-${String(month).padStart(2, '0')}-${gb[1].padStart(2, '0')}`
  }
  const us = /^([A-Za-z]+) (\d{1,2}), (\d{4})$/.exec(text)
  if (us) {
    const month = MONTH_NUMBER[us[1].toLowerCase()]
    if (month)
      return `${us[3]}-${String(month).padStart(2, '0')}-${us[2].padStart(2, '0')}`
  }
  return null
}

function nameTokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .split(/[^a-zà-ÿ']+/)
      .map((token) => token.replace(/^'+|'+$/g, ''))
      .filter((token) => token !== '' && token !== 'and'),
  )
}

/**
 * The booking is the record of who a plan belongs to and when their
 * wedding is. The plan's own copies of those two answers are only
 * ever a restyle of them — a fuller name the couple wants said out
 * loud — never a different couple or a different day. A stored value
 * that cannot be this couple at all (names sharing not one token
 * with the booking's partners, or a date that parses to a different
 * day) is another couple's data sitting in this plan: a bad seed
 * from the transfer era put Cobi & Cameron's names and wedding date
 * into CJ & Laura's stored plan, and every read trusted them. Such a
 * value never survives a read — the booking's own value takes its
 * place, the same protection applyLiveInquiry gives the inquiry
 * fields. Legitimate restyles keep at least one partner's name and
 * pass untouched, as does everything when the seed carries no
 * identity (the suggestion reader's empty seed).
 */
export function guardPlanIdentity(
  planning: Planning,
  seed: PlanningSeed,
): Planning {
  const next = { ...planning }
  const seedNames = nameTokens(seed.coupleNames)
  if (seedNames.size > 0 && next.coupleNames.trim() !== '') {
    const stored = nameTokens(next.coupleNames)
    if (![...stored].some((token) => seedNames.has(token))) {
      next.coupleNames = seed.coupleNames
    }
  }
  const seedDay = dayOf(seed.weddingDate)
  const storedDay = dayOf(next.weddingDate)
  if (seedDay && storedDay && storedDay !== seedDay) {
    next.weddingDate = seed.weddingDate
  }
  return next
}

export function planningFromUnknown(
  value: unknown,
  seed: PlanningSeed,
): Planning {
  const raw = asRecord(value)
  const timeline = Array.isArray(raw.timeline) ? raw.timeline : []
  const base = blankPlanning(seed)
  // "What's the vibe?" and "How should the room feel?" are one question
  // now: words saved under the old mood question fold into the vibe text
  // so nothing a couple wrote is lost.
  const vibe = [clip(raw.genres, LONG).trim(), clip(raw.mood, LONG).trim()]
    .filter(Boolean)
    .join(' — ')
  const built: Planning = {
    ...base,
    coupleNames: field(raw, 'coupleNames', SHORT, seed.coupleNames),
    email: field(raw, 'email', SHORT, seed.email),
    phone: field(raw, 'phone', 40, seed.phone),
    weddingDate: field(raw, 'weddingDate', SHORT, seed.weddingDate),
    venueName: field(raw, 'venueName', SHORT, seed.venueName),
    arrivalTime: clip(raw.arrivalTime, SHORT),
    ceremonyAddress: field(raw, 'ceremonyAddress', LONG, ''),
    receptionAddress: field(raw, 'receptionAddress', LONG, ''),
    venuePhone: clip(raw.venuePhone, 40),
    plannerEmail: clip(raw.plannerEmail, SHORT),
    lastName: clip(raw.lastName, SHORT),
    bridesmaids: clip(raw.bridesmaids, SHORT),
    groomsmen: clip(raw.groomsmen, SHORT),
    tableForDj: choice(raw.tableForDj),
    spaceForDj: choice(raw.spaceForDj),
    outside: choice(raw.outside),
    power: choice(raw.power),
    mc: clip(raw.mc, SHORT),
    requests: clip(raw.requests, LONG),
    guestCount: clip(raw.guestCount, 40),
    registryUrl: clip(raw.registryUrl, LONG),
    uplightColours: clip(raw.uplightColours, SHORT),
    genres: vibe,
    dedications: clip(raw.dedications, LONG),
    mood: '',
    guestRequests: clip(raw.guestRequests, LONG),
    mustPlay: clip(raw.mustPlay, LONG),
    doNotPlay: clip(raw.doNotPlay, LONG),
    preCeremony: clip(raw.preCeremony, LONG),
    ceremony: clip(raw.ceremony, LONG),
    cocktail: clip(raw.cocktail, LONG),
    dinner: clip(raw.dinner, LONG),
    dance: clip(raw.dance, LONG),
    specialPlaylists: clip(raw.specialPlaylists, SPECIAL_PLAYLISTS_MAX),
    timeline: normalizeTimeline(timeline.map((row) => asRecord(row))),
    mcContact: clip(raw.mcContact, SHORT),
    mcToldFindDj: mcTold(raw.mcToldFindDj),
    boothSpace: choice(raw.boothSpace),
    hasPlanner: choice(raw.hasPlanner),
    receptionChoice: receptionChoiceValue(raw.receptionChoice),
    playlistLinks: clip(raw.playlistLinks, LONG),
    anniversaryPlaylist: choice(raw.anniversaryPlaylist),
    answerMeta: answerMetaMap(raw.answerMeta),
    planVersion: planVersionOf(raw.planVersion),
    lastSaveId: saveIdOf(raw.lastSaveId),
    planConfirmedAt: isoTimeOf(raw.planConfirmedAt),
    planConfirmedFacts: handshakeFactsFromUnknown(raw.planConfirmedFacts),
    planConfirmStale: raw.planConfirmStale === true,
    planChangeFlaggedAt: isoTimeOf(raw.planChangeFlaggedAt),
    planUpdatedAt: isoTimeOf(raw.planUpdatedAt),
    fromInquiry: inquiryList(raw.fromInquiry),
    genreChips: stringList(raw.genreChips, 24),
    mustPlayItems: songList(raw.mustPlayItems),
    doNotPlayItems: songList(raw.doNotPlayItems),
    receptionSame: raw.receptionSame === true,
    planLocked: raw.planLocked === true,
    planReopened: raw.planReopened === true,
    planSentAt: isoTimeOf(raw.planSentAt),
    planChangeRequests: changeRequestList(raw.planChangeRequests),
    dueDate: isoDate(raw.dueDate),
    djName: clip(raw.djName, SHORT),
    skipped: stringList(raw.skipped, 80).filter((id) =>
      /^[\w-]{1,80}$/.test(id),
    ),
  }
  return guardPlanIdentity(built, seed)
}

const CHANGE_REQUEST_MAX = 50

/**
 * The stored change requests, read tolerantly: anything that is not
 * a list of note-carrying rows reads as no requests, a row without a
 * note is not a request, and the list is capped so a corrupt record
 * cannot grow it without bound.
 */
function changeRequestList(value: unknown): PlanChangeRequest[] {
  if (!Array.isArray(value)) return []
  return value
    .slice(0, CHANGE_REQUEST_MAX)
    .map((row) => {
      const item = asRecord(row)
      return {
        note: clip(item.note, LONG),
        at: isoTimeOf(item.at),
        done: item.done === true,
      }
    })
    .filter((item) => item.note !== '')
}

/** The requests Martin still has to handle, oldest first. */
export function openChangeRequests(planning: Planning): PlanChangeRequest[] {
  return planning.planChangeRequests.filter((request) => !request.done)
}

function stringList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .slice(0, max)
    .map((item) => clip(item, SHORT))
    .filter((item) => item !== '')
}

function songList(value: unknown): SongItem[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, SONG_LIST_MAX).map((row) => {
    const item = asRecord(row)
    return {
      song: clip(item.song, SHORT),
      artist: clip(item.artist, SHORT),
      link: clip(item.link, LONG),
    }
  })
}

function timelineSong(item: Record<string, unknown>): {
  notes: string
  link: string
} {
  const notes = clip(item.notes, LONG)
  const link = clip(item.link, LONG)
  if (link) return { notes, link }
  if (isSongLink(notes)) return { notes: '', link: notes }
  return { notes, link: '' }
}

function isSongLink(value: string): boolean {
  return (
    /^https?:\/\//i.test(value) ||
    /spotify\.com|youtu\.?be|youtube\.com|music\.apple\.com|soundcloud\.com/i.test(
      value,
    )
  )
}

function isoDate(value: unknown): string {
  const next = clip(value, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(next) ? next : ''
}

/** A stored plan version: a non-negative whole number, else 0. */
function planVersionOf(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

/** A client save id: word characters and dashes, else no id at all. */
function saveIdOf(value: unknown): string {
  const next = clip(value, 80)
  return /^[\w-]{1,80}$/.test(next) ? next : ''
}

/** A stored ISO timestamp: kept only when it really parses as a time. */
function isoTimeOf(value: unknown): string {
  const next = clip(value, 40)
  if (!next) return ''
  return Number.isFinite(Date.parse(next)) ? next : ''
}

const HANDSHAKE_FACT_KEYS = [
  'dateLabel',
  'ceremonyTime',
  'ceremonyPlace',
  'receptionTime',
  'receptionPlace',
  'firstDance',
] as const

/**
 * A set of handshake facts read from untrusted data — a stored
 * snapshot, or the facts a couple's browser says its card showed.
 * All six fields must be present as strings (each clipped to a
 * sane length); anything else is not a fact set at all and reads
 * as null, so a malformed snapshot falls back to the stored-flag
 * behaviour instead of comparing against half a set.
 */
export function handshakeFactsFromUnknown(
  value: unknown,
): HandshakeFacts | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const raw = value as Record<string, unknown>
  const facts: Partial<HandshakeFacts> = {}
  for (const key of HANDSHAKE_FACT_KEYS) {
    if (typeof raw[key] !== 'string') return null
    facts[key] = clip(raw[key], SHORT)
  }
  return facts as HandshakeFacts
}

/** The couple cannot change the DJ's fields or unlock a sent plan. */
export function mergeCoupleSave(
  existing: Planning,
  incoming: Planning,
  booking: { eventDate: string; venueName: string },
): Planning {
  const merged: Planning = {
    ...incoming,
    planLocked: existing.planLocked,
    planReopened: existing.planReopened,
    planSentAt: existing.planSentAt,
    // The request list is the server's too: the request endpoint
    // appends and the Desk closes; a save can do neither.
    planChangeRequests: existing.planChangeRequests,
    dueDate: existing.dueDate,
    djName: existing.djName,
    arrivalTime: existing.arrivalTime,
    // The version is the server's counter, never the client's echo:
    // the store compares the echo before merging, then bumps this.
    planVersion: existing.planVersion,
    // The save id is likewise the server's record of the last save it
    // applied; the store stamps the incoming save's id when it lands.
    lastSaveId: existing.lastSaveId,
    // The handshake fields are the server's too: a snapshot can only
    // ever echo them back, and the buttons that move them write
    // through their own store path.
    planConfirmedAt: existing.planConfirmedAt,
    planConfirmedFacts: existing.planConfirmedFacts,
    planConfirmStale: existing.planConfirmStale,
    planChangeFlaggedAt: existing.planChangeFlaggedAt,
    planUpdatedAt: existing.planUpdatedAt,
  }
  // A confirmation covers the facts on the handshake card as
  // they stood when the couple tapped "Looks right". A save —
  // the couple's or the Desk editor's — lapses it only when one
  // of those facts actually changes value (handshakeFactsChanged
  // compares the derived facts, not the raw rows): fixing a typo
  // in an unrelated answer, or reordering the day, leaves the
  // couple confirmed, and a save that changes nothing never
  // lapses it. planUpdatedAt still stamps on any real content
  // change (see stampPlanSave) — the plan moved; the confirmed
  // facts just didn't.
  if (
    existing.planConfirmedAt !== '' &&
    handshakeFactsChanged(existing, merged, booking)
  ) {
    merged.planConfirmedAt = ''
    merged.planConfirmedFacts = null
    merged.planConfirmStale = true
  }
  return merged
}

/**
 * The fields a save's bookkeeping owns — the version counter, the
 * save id, the content stamp and the handshake markers. Everything
 * else on the record is content: the couple's answers and the day
 * itself.
 */
const BOOKKEEPING_KEYS: ReadonlySet<string> = new Set([
  'planVersion',
  'lastSaveId',
  'planUpdatedAt',
  'planConfirmedAt',
  'planConfirmedFacts',
  'planConfirmStale',
  'planChangeFlaggedAt',
  'planSentAt',
  'planChangeRequests',
])

/**
 * Whether two readings of a plan differ in content — every field
 * except the bookkeeping above. Compared key by key so the answer
 * never depends on how the two objects were assembled.
 */
export function planContentChanged(a: Planning, b: Planning): boolean {
  const left = a as unknown as Record<string, unknown>
  const right = b as unknown as Record<string, unknown>
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  for (const key of keys) {
    if (BOOKKEEPING_KEYS.has(key)) continue
    if (JSON.stringify(left[key]) !== JSON.stringify(right[key])) return true
  }
  return false
}

/**
 * A moment's time as the couple reads it on their plan sheet, or
 * '' when they never set one.
 */
function setTime(row: TimelineRow): string {
  if (!row.time.trim()) return ''
  const label = momentChipTime(row)
  return label === 'add time' ? '' : label
}

export type HandshakeFacts = {
  dateLabel: string
  ceremonyTime: string
  ceremonyPlace: string
  receptionTime: string
  receptionPlace: string
  firstDance: string
}

/**
 * The headline facts the handshake asks the couple to confirm —
 * derived from the plan and booking as stored, nothing newly
 * asked. A fact the couple never filled in reads '' and the card
 * simply leaves that line off; a hidden moment ("Not part of our
 * day") never contributes. Ceremony and reception times come from
 * the day's own moments: the processional first for the ceremony,
 * the couple's entrance first for the reception, then the
 * chapter's earliest set time in the order of the day.
 *
 * The derivation lives here, beside the merge that lapses a
 * confirmation, so the card and the lapse rule can never drift
 * into reading two different sets of facts; the portal's phase
 * module re-exports it for the card and the wedding-week home.
 * Its output is display text, and a confirmation's snapshot
 * stores that text verbatim — see the note on planConfirmedFacts
 * for why, and for what a formatting change here therefore does
 * to every standing confirmation.
 */
export function handshakeFacts(
  planning: Planning,
  eventDate: string,
  venueName: string,
): HandshakeFacts {
  const venue = planning.venueName.trim() || venueName.trim()
  const ceremonyPlace = planning.ceremonyAddress.trim() || venue
  const receptionPlace = planning.receptionSame
    ? ceremonyPlace
    : planning.receptionAddress.trim() || venue
  const chapters = dayChapters(planning.timeline)
  const visible = planning.timeline
    .map((row, index) => ({ row, chapter: chapters[index] ?? '' }))
    .filter(({ row }) => !row.hidden)
  const chapterTime = (
    chapter: string,
    preferred: string[],
  ): string => {
    const rows = visible.filter((item) => item.chapter === chapter)
    for (const key of preferred) {
      const hit = rows.find((item) => item.row.presetKey === key)
      if (hit) {
        const time = setTime(hit.row)
        if (time) return time
      }
    }
    for (const item of rows) {
      const time = setTime(item.row)
      if (time) return time
    }
    return ''
  }
  const dance = visible.find((item) => item.row.presetKey === 'first-dance')
  let firstDance = ''
  if (dance) {
    const title = dance.row.song.trim()
    const artist = dance.row.artist.trim()
    if (title && artist) firstDance = `${title} — ${artist}`
    else firstDance = title || artist
  }
  return {
    dateLabel: longDate(eventDate),
    ceremonyTime: chapterTime('Ceremony', [
      'bride-processional',
      'guest-arrival',
    ]),
    ceremonyPlace,
    receptionTime: chapterTime('Reception', [
      'entrance-couple',
      'entrance-party',
      'dinner-anchor',
    ]),
    receptionPlace,
    firstDance,
  }
}

/**
 * Whether a save moved any of the facts the handshake card shows —
 * the only changes that lapse a confirmation. The comparison runs
 * the card's own derivation on both sides, so it is the DERIVED
 * facts that are compared, never the raw rows: a moment reordered,
 * or a first dance re-entered in a shape that reads the same,
 * leaves every fact identical and the confirmation standing.
 *
 * The booking arguments are the booking's own, threaded through
 * by the store from the plan's seed, so both sides derive the
 * card's facts exactly as the card renders them. (The seed's
 * weddingDate is already the booking date run through longDate,
 * and longDate passes its own output through unchanged, so the
 * date label derives identically.) The booking is a required
 * argument, here and in every sibling entry point: a comparison
 * run without it silently drops the booking's venue-name
 * fallback — used when a plan's own venue name is blank — and
 * can read a moved fact as standing, so no caller gets to opt
 * out by having none on hand.
 */
/** Whether two readings of the card's facts differ at all. */
export function handshakeFactsDiffer(
  before: HandshakeFacts,
  after: HandshakeFacts,
): boolean {
  return (
    before.dateLabel !== after.dateLabel ||
    before.ceremonyTime !== after.ceremonyTime ||
    before.ceremonyPlace !== after.ceremonyPlace ||
    before.receptionTime !== after.receptionTime ||
    before.receptionPlace !== after.receptionPlace ||
    before.firstDance !== after.firstDance
  )
}

export function handshakeFactsChanged(
  a: Planning,
  b: Planning,
  booking: { eventDate: string; venueName: string },
): boolean {
  return handshakeFactsDiffer(
    handshakeFacts(a, booking.eventDate, booking.venueName),
    handshakeFacts(b, booking.eventDate, booking.venueName),
  )
}

/**
 * Whether a BOOKING edit — the date or venue on the booking
 * itself changing, no plan save involved — moves any of the
 * facts the handshake card shows. The card reads two of its
 * facts off the booking: the date always (it is the booking
 * argument, never the plan's own copy), and the places while
 * the plan's venue and address answers still read "from your
 * inquiry", which re-reads them from the booking every time the
 * plan is parsed. So a Desk edit to the booking can move the
 * card out from under a standing confirmation without any plan
 * save ever running the check above. The store runs this on a
 * booking write: the stored plan parsed against the old booking
 * and against the new (the parse is half the comparison — an
 * inquiry place changes in the reading, not the writing), each
 * side's facts derived with its own booking values. It lapses
 * the confirmation when this answers yes, through the same
 * marker write a plan save uses. An edit whose facts all read
 * the same (the plan carries its own ceremony place, so a venue
 * rename never reaches the card) leaves the confirmation
 * standing.
 */
export function handshakeFactsChangedByBooking(
  before: Planning,
  after: Planning,
  beforeBooking: { eventDate: string; venueName: string },
  afterBooking: { eventDate: string; venueName: string },
): boolean {
  return handshakeFactsDiffer(
    handshakeFacts(before, beforeBooking.eventDate, beforeBooking.venueName),
    handshakeFacts(after, afterBooking.eventDate, afterBooking.venueName),
  )
}

export type HandshakeState =
  | { kind: 'flagged'; at: string }
  | { kind: 'confirmed'; at: string }
  | { kind: 'stale' }
  | { kind: 'open' }

/**
 * The handshake as one state, read the same way by the couple's
 * card and the Desk: a standing flag outranks everything (the
 * couple is waiting on Martin), then a live confirmation, then a
 * lapsed one, then a plan nobody has confirmed yet.
 *
 * Staleness is judged HERE, at read time: a confirmation
 * carrying a facts snapshot (every confirmation recorded since
 * snapshots existed) reads stale the moment the current
 * derivation differs from the snapshot — whatever any write path
 * did or failed to do. The write-time lapses (mergeCoupleSave,
 * the booking-edit hook) still run and keep the stored markers
 * tidy, but no surface can contradict this reading. The booking
 * is a required argument precisely so no surface can forget it
 * and fall back to a marker-only reading by accident; the one
 * fallback left is a legacy confirmation with no snapshot, whose
 * stored stale flag governs, exactly as before snapshots.
 */
export function handshakeStateOf(
  planning: Planning,
  booking: { eventDate: string; venueName: string },
): HandshakeState {
  if (planning.planChangeFlaggedAt !== '') {
    return { kind: 'flagged', at: planning.planChangeFlaggedAt }
  }
  if (planning.planConfirmedAt !== '') {
    if (planning.planConfirmedFacts) {
      const current = handshakeFacts(
        planning,
        booking.eventDate,
        booking.venueName,
      )
      if (handshakeFactsDiffer(planning.planConfirmedFacts, current)) {
        return { kind: 'stale' }
      }
    }
    return { kind: 'confirmed', at: planning.planConfirmedAt }
  }
  if (planning.planConfirmStale) return { kind: 'stale' }
  return { kind: 'open' }
}

/** The couple's finish-by date: always 5 days before the wedding. */
export function planFinishBy(eventDate: string): string {
  const day = new Date(`${eventDate}T00:00:00Z`)
  if (!Number.isFinite(day.getTime())) return ''
  day.setUTCDate(day.getUTCDate() - 5)
  return day.toISOString().slice(0, 10)
}

export function isPlanLocked(planning: Planning): boolean {
  return planning.planLocked
}

/**
 * The lock the couple actually lives under: Piper's reopen override
 * first, then the stored flag, then the calendar. A plan finalizes
 * on its finish-by date (5 days before the wedding) whether or not
 * it was ever sent; a date-locked plan reopens on its own if the
 * wedding moves later, because the flag is never set by the
 * calendar. A reopened plan stays open until Piper finalizes it —
 * clearing the flag alone could never reopen a date-finalized plan,
 * which is why the override is its own stored field. The portal's
 * page state, the couple save gate and every Desk reading share
 * this one derivation, so what Martin sees and what the couple
 * lives under can never disagree. `today` is a Toronto calendar
 * date (torontoToday), the portal's standing convention.
 */
export function isPlanLockedAt(
  planning: Planning,
  eventDate: string,
  today: string,
): boolean {
  if (planning.planReopened) return false
  if (planning.planLocked) return true
  const finishBy = planFinishBy(eventDate)
  return finishBy !== '' && today >= finishBy
}

/**
 * Booked inside the final five days (Martin's ruling, Dec 30, 2026):
 * a couple who books that late never had an open plan — the calendar
 * finalized it before they ever saw it. Instead of a finalized empty
 * plan, they get the short essentials plan: entrances, first dance,
 * key names, must-play/do-not-play and a rough timeline stay
 * editable until they send it. The exemption ends the moment the
 * plan is confirmed, Martin finalizes it himself, or he reopens it
 * (a reopen is the full plan, not the short one). `bookedOn` is the
 * booking's booked_on day (YYYY-MM-DD), null when not on file.
 */
export function essentialsPlanApplies(
  planning: Planning,
  eventDate: string,
  bookedOn: string | null,
  today: string,
): boolean {
  if (!bookedOn) return false
  if (planning.planLocked || planning.planReopened) return false
  if (planning.planConfirmedAt !== '') return false
  const finishBy = planFinishBy(eventDate)
  if (finishBy === '') return false
  // Booked on or after the finish-by day: inside the final window
  // from the very first look. (today >= finishBy follows from
  // bookedOn <= today, but the check costs nothing and keeps the
  // derivation honest if a booked_on ever lands in the future.)
  return bookedOn >= finishBy && today >= finishBy
}

/**
 * The lock state in words, for the Desk: why a plan is open or
 * finalized, so Martin's panel can say which kind of finalized it
 * is. A reopen only counts as one while it is overriding a lock —
 * an override standing over an open plan reads as plain open.
 */
export type PlanLockState =
  | 'open'
  | 'finalized-date'
  | 'finalized-manual'
  | 'reopened'
  | 'essentials'

export function planLockState(
  planning: Planning,
  eventDate: string,
  today: string,
  bookedOn: string | null = null,
): PlanLockState {
  const finishBy = planFinishBy(eventDate)
  const byDate = finishBy !== '' && today >= finishBy
  if (planning.planReopened && (planning.planLocked || byDate)) {
    return 'reopened'
  }
  if (planning.planLocked) return 'finalized-manual'
  if (byDate && essentialsPlanApplies(planning, eventDate, bookedOn, today)) {
    return 'essentials'
  }
  if (byDate) return 'finalized-date'
  return 'open'
}

/** Tolerant clock reading: "4", "4:30", "4pm", "4:30 PM" and "16:30" all parse. */
function timeToMinutes(raw: string): number | null {
  const text = raw.trim().toLowerCase().replace(/\./g, '')
  const match = text.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2] ?? '0')
  const half = match[3]
  if (minute > 59) return null
  if (half) {
    if (hour < 1 || hour > 12) return null
    if (half === 'am') hour = hour === 12 ? 0 : hour
    else hour = hour === 12 ? 12 : hour + 12
  } else if (hour > 23) {
    return null
  }
  return hour * 60 + minute
}

function minutesLabel(total: number): string {
  const hour24 = Math.floor(total / 60)
  const minute = total % 60
  const half = hour24 < 12 ? 'AM' : 'PM'
  const twelve = hour24 % 12 === 0 ? 12 : hour24 % 12
  return `${twelve}:${String(minute).padStart(2, '0')} ${half}`
}

/**
 * The tidy label for a moment's time chip on the day line, or null when
 * tidying would mean guessing. A time only tidies when the couple's own
 * text settles the half of the day: an am/pm they typed, or a 24-hour
 * time past noon. A bare "4:15" stays exactly as typed — showing it back
 * as "4:15 AM" would be a guess. Anything that does not parse at all
 * ("after speeches", "6:30 PM – 1:00 AM", "TBD") also stays as typed.
 */
export function timeChipLabel(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  const minutes = timeToMinutes(text)
  if (minutes === null) return null
  const hasHalf = /(am|pm)\.?$/i.test(text.replace(/\s+/g, ' '))
  const hour24 = Math.floor(minutes / 60)
  if (!hasHalf && hour24 >= 1 && hour24 <= 12) return null
  return minutesLabel(minutes).toLowerCase()
}

/**
 * What a moment's time chip on the day line says. The chip and the
 * editor read the one same source — the row's own `time` — so the two
 * can never disagree: an unset time reads "add time", a set time reads
 * tidied when tidying is safe (timeChipLabel), and anything else reads
 * exactly as the couple typed it.
 */
export function momentChipTime(row: TimelineRow): string {
  const raw = row.time.trim()
  if (!raw) return 'add time'
  return timeChipLabel(raw) ?? raw
}

/**
 * The Aisle is the ceremony-only package: its couples plan a ceremony
 * and nothing after it. The booking's packageId is the only reliable
 * signal — packageName is display copy the desk can edit, so nothing
 * keys off it.
 *
 * Intentionally keyed to The Aisle alone: a ceremony-only package of
 * any other shape was dropped as a product decision (Dec 8, 2026), so
 * no other packageId needs to trigger the ceremony-only filtering.
 * Revisit this key if that decision ever changes.
 */
export function isCeremonyPackage(
  packageId: string | null | undefined,
): boolean {
  return packageId === 'ceremony'
}

/** The chapters the timeline day line groups moments into, in day order. */
export const DAY_CHAPTERS = [
  'Ceremony',
  'Cocktail hour',
  'Reception',
  'Dancing',
] as const

export type DayChapter = (typeof DAY_CHAPTERS)[number]

/**
 * The chapter each preset moment belongs to, by what the moment IS —
 * never by where it sits in the couple's stored order. The reception is
 * the whole middle of the night: the grand entrances, the first dance,
 * the parent dances and the speeches all happen while dinner is on,
 * and dancing only starts once dinner is done (Martin's structure,
 * Dec 14, 2026).
 */
const CHAPTER_OF: Record<string, DayChapter> = {
  'guest-arrival': 'Ceremony',
  'bridal-party': 'Ceremony',
  'bride-processional': 'Ceremony',
  registry: 'Ceremony',
  recessional: 'Ceremony',
  'photos-anchor': 'Cocktail hour',
  'cocktail-hour': 'Cocktail hour',
  'entrance-party': 'Reception',
  'entrance-couple': 'Reception',
  'first-dance': 'Reception',
  'dinner-anchor': 'Reception',
  speeches: 'Reception',
  'mother-son': 'Reception',
  'father-daughter': 'Reception',
  bouquet: 'Dancing',
  'open-dance': 'Dancing',
  'last-dance': 'Dancing',
}

/**
 * The chapter each row displays under on the day line. A preset moment's
 * chapter comes from its kind (CHAPTER_OF), full stop: dragging a moment
 * earlier or later in the stored order changes the order moments show
 * in inside their chapter, never which chapter they belong to — speeches
 * stored after the bouquet toss still display under Reception. A
 * couple's own moment has no kind, so it joins the chapter of the
 * moment above it in stored order. Chapters render in DAY_CHAPTERS
 * order; the screen groups by this map rather than reading chapters off
 * the stored sequence.
 */
export function dayChapters(timeline: TimelineRow[]): DayChapter[] {
  let above: DayChapter = 'Ceremony'
  return timeline.map((row) => {
    const natural =
      row.presetKey === '' ? null : (CHAPTER_OF[row.presetKey] ?? null)
    if (natural) above = natural
    return natural ?? above
  })
}

/**
 * The DJ's arrival: always 3 hours before the ceremony. The ceremony start
 * is the earliest time the couple set on a ceremony moment in their
 * timeline. Empty until they set one.
 */
export function djArrivalTime(planning: Planning): string {
  const starts = planning.timeline
    .filter((row) => !row.hidden && row.section === 'Ceremony')
    .map((row) => timeToMinutes(row.time))
    .filter((value): value is number => value !== null)
  if (starts.length === 0) return ''
  return minutesLabel(Math.max(0, Math.min(...starts) - 180))
}

const LEGACY_MOMENT: Record<string, string> = {
  'guest arrival & seating': 'guest-arrival',
  'bridal party processional': 'bridal-party',
  "bride's processional": 'bride-processional',
  'signing of the registry': 'registry',
  recessional: 'recessional',
  'cocktail hour': 'cocktail-hour',
  'grand entrance (whole wedding party)': 'entrance-party',
  'grand entrance: whole wedding party': 'entrance-party',
  'grand entrance: wedding party': 'entrance-party',
  'grand entrance (bride and groom)': 'entrance-couple',
  'grand entrance: the couple': 'entrance-couple',
  'first dance': 'first-dance',
  speeches: 'speeches',
  'mother/son dance': 'mother-son',
  'father/daughter dance': 'father-daughter',
  'bouquet toss': 'bouquet',
  'open dance floor': 'open-dance',
  'last dance': 'last-dance',
  // The neutral names (Oct 2026). Couples can still rename any moment.
  'wedding party processional': 'bridal-party',
  "couple's processional": 'bride-processional',
  'parent dance': 'mother-son',
  'second parent dance': 'father-daughter',
  // The First/Second names (Dec 2026): the slots dropped their fixed
  // mother/son and father/daughter framing — the who's-dancing field
  // on the moment says who the dance is with.
  'first parent dance': 'mother-son',
}

function momentContent(row: Record<string, unknown>): boolean {
  return Boolean(
    clip(row.time, 40) ||
    clip(row.song, SHORT) ||
    clip(row.artist, SHORT) ||
    clip(row.notes, LONG) ||
    clip(row.link, LONG) ||
    clip(row.label, SHORT) ||
    clip(row.people, SHORT) ||
    (Array.isArray(row.entries) && row.entries.length > 0),
  )
}

type MomentFields = Omit<
  TimelineRow,
  'id' | 'presetKey' | 'section' | 'activity'
>

/**
 * Plans saved before the bridal party and the wedding party entrance held
 * several songs kept one song on the row. It becomes the first entry, so
 * nothing the couple already picked is lost.
 */
function carryLegacySong(fields: MomentFields, key: string): MomentFields {
  const kind = momentKind(key)
  const hasSong = entryHasSong(fields)
  if (kind === 'party' && fields.entries.length === 0 && hasSong) {
    return {
      ...fields,
      song: '',
      artist: '',
      link: '',
      entries: [
        {
          id: 'custom-1',
          name: 'Bridal party',
          time: '',
          song: fields.song,
          artist: fields.artist,
          link: fields.link,
        },
      ],
    }
  }
  if (kind === 'entrance-party' && fields.entries.length === 0 && hasSong) {
    return {
      ...fields,
      song: '',
      artist: '',
      link: '',
      mode: 'whole',
      entries: [
        {
          id: 'whole',
          name: 'Wedding party',
          time: '',
          song: fields.song,
          artist: fields.artist,
          link: fields.link,
        },
      ],
    }
  }
  return fields
}

function readMoment(
  row: Record<string, unknown>,
  index: number,
): TimelineRow | null {
  const activity = clip(row.activity, SHORT)
  const presetKey =
    clip(row.presetKey, 80) || LEGACY_MOMENT[activity.toLowerCase()] || ''
  const preset = MOMENTS.find((moment) => moment.key === presetKey)
  const songBits = timelineSong(row)
  const shared = {
    time: clip(row.time, 40),
    song: clip(row.song, SHORT),
    artist: clip(row.artist, SHORT),
    notes: songBits.notes,
    link: songBits.link,
    hidden: row.hidden === true,
    label: clip(row.label, SHORT),
    people: clip(row.people, SHORT),
    entries: readEntries(row.entries),
    mode: entranceMode(row.mode),
    direct: row.direct === true,
  }
  // The retired 'cake' and 'dinner' moments drop on read — but only
  // while they are empty. One carrying anything a couple typed (a
  // time, a song, a note) is preserved as their own moment with its
  // content intact, so a later save can never silently erase it.
  const retired =
    presetKey === 'cake' ||
    presetKey === 'dinner' ||
    /^(cake cutting|dinner music)$/i.test(activity)
  if (retired) {
    if (!momentContent(row)) return null
    const cake = presetKey === 'cake' || /^cake cutting$/i.test(activity)
    const name =
      clip(row.label, SHORT) || (cake ? 'Cake cutting' : 'Dinner')
    return {
      ...shared,
      id:
        clip(row.id, 80) ||
        `legacy-${cake ? 'cake' : 'dinner'}-${index + 1}`,
      presetKey: '',
      section: clip(row.section, SHORT) || 'Reception',
      activity: name,
    }
  }
  const anchor = ANCHOR_MOMENTS.find((item) => item.key === presetKey)
  if (anchor) {
    return {
      ...shared,
      id: anchor.key,
      presetKey: anchor.key,
      section: anchor.section,
      activity: anchor.activity,
    }
  }
  if (preset) {
    return {
      ...carryLegacySong(shared, preset.key),
      id: preset.key,
      presetKey: preset.key,
      section: preset.section,
      activity: preset.activity,
    }
  }
  const indexed =
    !activity && index >= 0 && index < MOMENTS.length
      ? MOMENTS[index]
      : undefined
  if (indexed && momentContent(row)) {
    return {
      ...carryLegacySong(shared, indexed.key),
      id: indexed.key,
      presetKey: indexed.key,
      section: indexed.section,
      activity: indexed.activity,
    }
  }
  if (/^other\b/i.test(activity) && !momentContent(row)) return null
  if (!momentContent(row) && !activity) return null
  const name = clip(row.label, SHORT) || activity || 'Added moment'
  return {
    ...shared,
    id: clip(row.id, 80) || `custom-${index + 1}`,
    presetKey: '',
    section: clip(row.section, SHORT) || 'Reception',
    activity: name,
    label: clip(row.label, SHORT),
  }
}

function normalizeTimeline(rows: Record<string, unknown>[]): TimelineRow[] {
  const legacy = !rows.some((row) =>
    MOMENTS.some((moment) => moment.key === row.presetKey),
  )
  const readAll = rows.flatMap((row, index) => {
    const moment = readMoment(row, index)
    return moment ? [moment] : []
  })
  // The anchors are re-placed by withAnchors at the end; the copies read
  // here ride along so a saved anchor time survives the load.
  const read = readAll.filter((row) => momentKind(row.presetKey) !== 'anchor')
  const anchors = readAll.filter(
    (row) => momentKind(row.presetKey) === 'anchor',
  )
  const result: TimelineRow[] = []
  for (const section of ['Ceremony', 'Cocktail time', 'Reception']) {
    const presets = MOMENTS.filter((moment) => moment.section === section)
    const saved = read.filter(
      (row) =>
        row.section === section ||
        presets.some((moment) => moment.key === row.presetKey),
    )
    if (legacy || !presets.some((moment) => moment.sortable)) {
      for (const preset of presets) {
        result.push(
          saved.find((row) => row.presetKey === preset.key) ??
            blankMoment(preset),
        )
      }
      for (const custom of saved.filter((row) => row.presetKey === '')) {
        result.push(custom)
      }
      continue
    }
    const seen = new Set<string>()
    for (const row of saved) {
      if (row.presetKey) {
        if (seen.has(row.presetKey)) continue
        seen.add(row.presetKey)
      }
      result.push(row)
    }
    for (const preset of presets) {
      if (seen.has(preset.key)) continue
      const blank = blankMoment(preset)
      const later = presets
        .slice(presets.indexOf(preset) + 1)
        .map((item) => item.key)
      const at = result.findIndex(
        (row) => row.section === section && later.includes(row.presetKey),
      )
      if (at < 0) result.push(blank)
      else result.splice(at, 0, blank)
    }
  }
  const kept = new Set(
    result
      .filter((row) => row.presetKey === '')
      .slice(0, CUSTOM_MOMENT_MAX)
      .map((row) => row.id),
  )
  return withAnchors([
    ...anchors,
    ...result.filter((row) => row.presetKey !== '' || kept.has(row.id)),
  ])
}

export function reorderMoments(
  timeline: TimelineRow[],
  section: string,
  fromId: string,
  toId: string,
): TimelineRow[] {
  if (!fromId || fromId === toId) return timeline
  const block = timeline.filter(
    (row) => row.section === section && row.presetKey !== 'cocktail-hour',
  )
  const from = block.findIndex((row) => row.id === fromId)
  const to = block.findIndex((row) => row.id === toId)
  if (from < 0 || to < 0) return timeline
  const nextBlock = block.slice()
  const [moved] = nextBlock.splice(from, 1)
  nextBlock.splice(to, 0, moved)
  let cursor = 0
  return timeline.map((row) => {
    if (row.section !== section || row.presetKey === 'cocktail-hour') return row
    const replacement = nextBlock[cursor]
    cursor += 1
    return replacement
  })
}

export function addCustomMoment(
  timeline: TimelineRow[],
  section: string,
  name: string,
): TimelineRow[] {
  const label = name.trim().slice(0, SHORT)
  if (!label) return timeline
  const customs = timeline.filter((row) => row.presetKey === '').length
  if (customs >= CUSTOM_MOMENT_MAX) return timeline
  const moment: TimelineRow = {
    id: freshCustomId(),
    presetKey: '',
    time: '',
    section,
    activity: label,
    song: '',
    artist: '',
    notes: '',
    link: '',
    hidden: false,
    label,
    people: '',
    entries: [],
    mode: '',
    direct: false,
  }
  const bouquet =
    section === 'Reception'
      ? timeline.findIndex((row) => row.presetKey === 'bouquet')
      : -1
  const last =
    bouquet >= 0
      ? bouquet
      : timeline.reduce(
          (found, row, index) => (row.section === section ? index : found),
          -1,
        )
  const next = timeline.slice()
  next.splice(last + 1, 0, moment)
  return next
}

/**
 * Add a couple's own moment right after the moment they picked — the
 * one add button on the day line asks "after what?", so nobody has to
 * drag a new moment up a phone screen full of rows. The new moment
 * takes the picked moment's part of the day.
 */
export function addCustomMomentAfter(
  timeline: TimelineRow[],
  afterId: string,
  name: string,
): TimelineRow[] {
  const label = name.trim().slice(0, SHORT)
  if (!label) return timeline
  const customs = timeline.filter((row) => row.presetKey === '').length
  if (customs >= CUSTOM_MOMENT_MAX) return timeline
  const at = timeline.findIndex((row) => row.id === afterId)
  if (at < 0) return timeline
  const anchor = timeline[at]
  if (!anchor) return timeline
  const moment: TimelineRow = {
    id: freshCustomId(),
    presetKey: '',
    time: '',
    section: anchor.section,
    activity: label,
    song: '',
    artist: '',
    notes: '',
    link: '',
    hidden: false,
    label,
    people: '',
    entries: [],
    mode: '',
    direct: false,
  }
  const next = timeline.slice()
  next.splice(at + 1, 0, moment)
  return next
}

/**
 * Add a couple's own moment at the very start of the day — before the
 * first moment there is. The "After:" picker offers it as "Start of
 * the day" for the things that happen before everything else (guest
 * arrival is a preset, but a pre-ceremony photo stop is theirs). It
 * takes the first moment's part of the day, and the chapter model
 * shows it under Ceremony, where the day begins.
 */
export function addCustomMomentFirst(
  timeline: TimelineRow[],
  name: string,
): TimelineRow[] {
  const label = name.trim().slice(0, SHORT)
  if (!label) return timeline
  const customs = timeline.filter((row) => row.presetKey === '').length
  if (customs >= CUSTOM_MOMENT_MAX) return timeline
  const moment: TimelineRow = {
    id: freshCustomId(),
    presetKey: '',
    time: '',
    section: timeline[0]?.section ?? 'Ceremony',
    activity: label,
    song: '',
    artist: '',
    notes: '',
    link: '',
    hidden: false,
    label,
    people: '',
    entries: [],
    mode: '',
    direct: false,
  }
  return [moment, ...timeline]
}

/**
 * A fresh id for a couple-added moment or entry. The old date-based
 * ids (`custom-<timestamp><count>`) collided whenever two phones added
 * at the same moment with the same list length — the collision the
 * readEntries rules below then had to clean up. A UUID fragment does
 * not collide; the fallback keeps the same shape where randomUUID is
 * unavailable. Ids stay within the 40-char, word-char limit readEntries
 * enforces, and keep the `custom-` prefix isCustomEntry looks for.
 */
export function freshCustomId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `custom-${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`
  }
  return `custom-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 12)}`
}

function entryId(value: unknown, index: number): string {
  const id = clip(value, 40)
  return /^[\w-]{1,40}$/.test(id) ? id : `custom-${index + 1}`
}

const ENTRY_FIELDS = ['name', 'time', 'song', 'artist', 'link'] as const

/**
 * Two entries under one id are the SAME entry echoed back when they
 * never disagree: every field is equal, or blank on one side. A field
 * filled differently on both sides is something an echo cannot
 * produce — those are two distinct entries that happen to share an id.
 */
function entriesConflict(a: MomentEntry, b: MomentEntry): boolean {
  return ENTRY_FIELDS.some((field) => {
    const left = a[field].trim()
    const right = b[field].trim()
    return left !== '' && right !== '' && left !== right
  })
}

/** A suffix variant of a colliding id that is free in this list. */
function rehomeId(base: string, taken: Map<string, MomentEntry>): string {
  for (let n = 2; ; n += 1) {
    const candidate = `${base.slice(0, 36)}-${n}`
    if (!taken.has(candidate)) return candidate
  }
}

function readEntries(value: unknown): MomentEntry[] {
  if (!Array.isArray(value)) return []
  const seen = new Map<string, MomentEntry>()
  const entries: MomentEntry[] = []
  for (const [index, raw] of value.slice(0, ENTRY_MAX).entries()) {
    const item = asRecord(raw)
    const id = entryId(item.id, index)
    const entry: MomentEntry = {
      id,
      name: renamedEntry(clip(item.name, SHORT)),
      time: clip(item.time, 40),
      song: clip(item.song, SHORT),
      artist: clip(item.artist, SHORT),
      link: clip(item.link, LONG),
    }
    const kept = seen.get(id)
    if (!kept) {
      seen.set(id, entry)
      entries.push(entry)
      continue
    }
    if (entriesConflict(kept, entry)) {
      // Two DISTINCT entries sharing an id (the old date-based ids let
      // two phones mint the same one). Merging would throw the second
      // entry's words away wherever the first already had that field
      // filled, so keep both: the later entry moves to a fresh id of
      // its own, and nothing either entry carried is lost.
      const moved: MomentEntry = { ...entry, id: rehomeId(id, seen) }
      seen.set(moved.id, moved)
      entries.push(moved)
      continue
    }
    // The same entry echoed back (or a partial copy of it — a filled
    // entry shadowed by a blank twin): fill the kept entry's blanks
    // from the later one, so everything either copy carried survives
    // and the moment never silently un-fills on the next save.
    kept.name = kept.name || entry.name
    kept.time = kept.time || entry.time
    kept.song = kept.song || entry.song
    kept.artist = kept.artist || entry.artist
    kept.link = kept.link || entry.link
  }
  return entries
}

/** Entries saved as "Whole wedding party" now read "Wedding party". */
function renamedEntry(name: string): string {
  return name === 'Whole wedding party' ? 'Wedding party' : name
}

function blankEntry(id: string, name = ''): MomentEntry {
  return { id, name, time: '', song: '', artist: '', link: '' }
}

function entranceMode(value: unknown): EntranceMode | '' {
  return value === 'pairs' || value === 'split' || value === 'whole'
    ? value
    : ''
}

export function isCustomEntry(entry: MomentEntry): boolean {
  return entry.id.startsWith('custom-')
}

/** The name a person sees for an entry, with a fallback when it is blank. */
export function entryName(entry: MomentEntry, fallback: string): string {
  return entry.name.trim() || fallback
}

export function entryHasSong(entry: {
  song: string
  artist: string
  link: string
}): boolean {
  return Boolean(entry.song.trim() || entry.artist.trim() || entry.link.trim())
}

/**
 * The identity of a picked song for spotting a repeat on the same
 * moment: title and artist, case- and whitespace-insensitive. A
 * title-less pick (a pasted link on its own) has no identity — two
 * link-only picks are never called repeats of each other.
 */
export function pickedSongKey(item: { song: string; artist: string }): string {
  const norm = (value: string) =>
    value.trim().toLowerCase().replace(/\s+/g, ' ')
  const title = norm(item.song)
  return title ? `${title} | ${norm(item.artist)}` : ''
}

/**
 * True when a moment already holds the candidate song somewhere
 * other than the slot being edited: the main song is checked against
 * its extra songs, an extra (pass its entry id) against the main
 * song and its sibling extras. Powers the soft "Already on this
 * moment" note in the editors — a repeat is the couple's call, so
 * this never blocks, dedupes, or removes anything.
 */
export function songRepeatedOnMoment(
  moment: {
    song: string
    artist: string
    entries: readonly MomentEntry[]
  },
  candidate: { song: string; artist: string },
  selfEntryId = '',
): boolean {
  const key = pickedSongKey(candidate)
  if (!key) return false
  if (selfEntryId === '') {
    // The candidate is the moment's main song: only extras repeat it.
    return moment.entries.some((entry) => pickedSongKey(entry) === key)
  }
  if (pickedSongKey(moment) === key) return true
  return moment.entries.some(
    (entry) => entry.id !== selfEntryId && pickedSongKey(entry) === key,
  )
}

export function patchEntry(
  entries: MomentEntry[],
  id: string,
  patch: Partial<Omit<MomentEntry, 'id'>>,
): MomentEntry[] {
  return entries.map((entry) =>
    entry.id === id ? { ...entry, ...patch } : entry,
  )
}

/** Tick or untick one of the processional choices. The couple can rename it after. */
export function togglePartyEntry(
  entries: MomentEntry[],
  id: string,
  on: boolean,
): MomentEntry[] {
  const option = PARTY_OPTIONS.find((item) => item.id === id)
  if (!option) return entries
  const has = entries.some((entry) => entry.id === id)
  if (!on) return entries.filter((entry) => entry.id !== id)
  if (has) return entries
  return [...entries, blankEntry(id, option.name)].slice(0, ENTRY_MAX)
}

/** A manual entry the couple types in themselves. */
export function addCustomEntry(
  entries: MomentEntry[],
  name = '',
): MomentEntry[] {
  if (entries.length >= ENTRY_MAX) return entries
  const id = freshCustomId()
  return [...entries, blankEntry(id, name.trim().slice(0, SHORT))]
}

export function removeEntry(entries: MomentEntry[], id: string): MomentEntry[] {
  return entries.filter((entry) => entry.id !== id)
}

function pairEntries(entries: MomentEntry[], count: number): MomentEntry[] {
  const total = Math.max(1, Math.min(PAIR_MAX, Math.floor(count) || 1))
  const pairs: MomentEntry[] = []
  for (let n = 1; n <= total; n += 1) {
    const found = entries.find((entry) => entry.id === `pair-${n}`)
    pairs.push(found ?? blankEntry(`pair-${n}`))
  }
  return pairs
}

/**
 * Choose how the wedding party comes in: in pairs (with how many), the
 * bridesmaids and groomsmen separately, or everyone together. Custom entries
 * the couple added stay; songs on entries that survive the switch stay too.
 */
export function setEntranceMode(
  entries: MomentEntry[],
  mode: EntranceMode,
  pairs = 2,
): MomentEntry[] {
  const customs = entries.filter(isCustomEntry)
  let standard: MomentEntry[]
  if (mode === 'pairs') standard = pairEntries(entries, pairs)
  else if (mode === 'split')
    standard = [
      // The ids stay for saved plans. New groups start neutral; couples name them.
      entries.find((entry) => entry.id === 'bridesmaids') ??
        blankEntry('bridesmaids', 'First group'),
      entries.find((entry) => entry.id === 'groomsmen') ??
        blankEntry('groomsmen', 'Second group'),
    ]
  else
    standard = [
      entries.find((entry) => entry.id === 'whole') ??
        blankEntry('whole', 'Wedding party'),
    ]
  return [...standard, ...customs].slice(0, ENTRY_MAX)
}

export function setPairCount(
  entries: MomentEntry[],
  count: number,
): MomentEntry[] {
  return setEntranceMode(entries, 'pairs', count)
}

export function pairCount(entries: MomentEntry[]): number {
  return entries.filter((entry) => entry.id.startsWith('pair-')).length
}

/** True when a moment has something filled in, whatever kind it is. */
export function momentFilled(row: TimelineRow): boolean {
  const kind = momentKind(row.presetKey)
  if (kind === 'anchor') return false
  if (kind === 'time' || kind === 'time-notes') return row.time.trim() !== ''
  if (kind === 'speakers')
    return row.entries.some((entry) => entry.name.trim() !== '')
  if (kind === 'party' || kind === 'entrance-party')
    return row.entries.some(entryHasSong)
  // A song moment is filled by its main song or by any extra song the
  // couple added under it (a second processional song, say).
  return entryHasSong(row) || row.entries.some(entryHasSong)
}

export function applyLiveInquiry(
  planning: Planning,
  seed: PlanningSeed,
): Planning {
  const next = { ...planning }
  for (const id of planning.fromInquiry) {
    const value = inquiryValue(seed, id)
    if (id === 'email') next.email = clip(value, SHORT)
    if (id === 'phone') next.phone = clip(value, 40)
    if (id === 'venueName') next.venueName = clip(value, SHORT)
    if (id === 'ceremonyAddress') next.ceremonyAddress = clip(value, LONG)
    if (id === 'receptionAddress') next.receptionAddress = clip(value, LONG)
  }
  return next
}

function receptionChoiceValue(value: unknown): string {
  const next = clip(value, 40)
  return next === 'Same place' || next === 'Different place' ? next : ''
}

/** Who filled in an answer: question id → the name they picked and when. */
function answerMetaMap(
  value: unknown,
): Record<string, { by: string; at: string }> {
  const raw = asRecord(value)
  const meta: Record<string, { by: string; at: string }> = {}
  for (const [id, entry] of Object.entries(raw).slice(0, 80)) {
    if (!/^[\w-]{1,80}$/.test(id)) continue
    const row = asRecord(entry)
    const by = clip(row.by, 40)
    if (!by) continue
    meta[id] = { by, at: clip(row.at, 40) }
  }
  return meta
}

function mcTold(value: unknown): string {
  const next = clip(value, 40)
  // Yes/No now; the older wordings stay readable for plans saved before.
  if (
    next === 'Yes' ||
    next === 'No' ||
    next === 'Yes, they know' ||
    next === "Not yet, I'll tell them"
  )
    return next
  return ''
}

function inquiryList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return INQUIRY_FIELDS.filter((id) => value.includes(id))
}

export function parsePlanning(
  stored: string | null | undefined,
  seed: PlanningSeed,
): { planning: Planning; saved: boolean } {
  if (!stored?.trim()) return { planning: blankPlanning(seed), saved: false }
  try {
    return {
      planning: applyLiveInquiry(
        planningFromUnknown(JSON.parse(stored) as unknown, seed),
        seed,
      ),
      saved: true,
    }
  } catch {
    return { planning: blankPlanning(seed), saved: false }
  }
}

export type PlanAnomaly = {
  kind: 'filled-count-drift'
  /** Moments that read as filled in the plan exactly as stored. */
  storedFilled: number
  /** Moments still filled after the stored plan is normalized. */
  normalizedFilled: number
}

/**
 * One stored moment read leniently: the filled test applied to the row
 * exactly as stored, its entries counted one by one — no dedupe, no
 * merge, no row dropped. This is the "before" side of the drift check:
 * what the couple's saved data says, before the reader tidies it.
 */
function storedRowFilled(row: Record<string, unknown>): boolean {
  if (row.hidden === true) return false
  const activity = clip(row.activity, SHORT)
  const presetKey =
    clip(row.presetKey, 80) || LEGACY_MOMENT[activity.toLowerCase()] || ''
  const rawEntries = Array.isArray(row.entries) ? row.entries : []
  const entries = rawEntries.map((raw) => {
    const item = asRecord(raw)
    return {
      id: '',
      name: clip(item.name, SHORT),
      time: clip(item.time, 40),
      song: clip(item.song, SHORT),
      artist: clip(item.artist, SHORT),
      link: clip(item.link, LONG),
    }
  })
  const songBits = timelineSong(row)
  const lenient = {
    presetKey,
    time: clip(row.time, 40),
    song: clip(row.song, SHORT),
    artist: clip(row.artist, SHORT),
    link: songBits.link,
    entries,
  } as TimelineRow
  if (momentFilled(lenient)) return true
  // Plans saved before the party moments held several songs kept the
  // song on the row itself; the reader carries it into an entry, so
  // the lenient side counts it too rather than flagging a false drift.
  const kind = momentKind(presetKey)
  if (kind === 'party' || kind === 'entrance-party') {
    return entryHasSong(lenient)
  }
  return false
}

/**
 * The Roxana tripwire (Dec 15, 2026). Her portal count dropped by one
 * moment across a save and the cause was never proven — the class of
 * event is a stored plan whose filled moments do not all survive the
 * reader's normalization (duplicate rows collapsing, entries merging,
 * rows dropping). This compares the filled-moment count of the plan
 * exactly as stored against the count after a full parse, so a repeat
 * is a recorded fact in the planning export instead of a debate. A
 * clean plan — the overwhelming norm — reports nothing.
 */
export function planAnomalies(
  stored: string | null | undefined,
  seed: PlanningSeed,
): PlanAnomaly[] {
  if (!stored?.trim()) return []
  let raw: unknown
  try {
    raw = JSON.parse(stored) as unknown
  } catch {
    return []
  }
  const { planning, saved } = parsePlanning(stored, seed)
  if (!saved) return []
  const rows = asRecord(raw).timeline
  const storedFilled = (Array.isArray(rows) ? rows : []).reduce(
    (count, row) => count + (storedRowFilled(asRecord(row)) ? 1 : 0),
    0,
  )
  const normalizedFilled = planning.timeline.filter(
    (row) => !row.hidden && momentFilled(row),
  ).length
  if (storedFilled === normalizedFilled) return []
  return [{ kind: 'filled-count-drift', storedFilled, normalizedFilled }]
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Contact details the couple typed in the portal that the booking is missing.
 * Only fills blanks: a booking email or phone Piper already has is never
 * replaced from the portal.
 */
export function contactToFill(
  booking: { email: string; phone: string },
  planning: { email: string; phone: string },
): { email?: string; phone?: string } {
  const fill: { email?: string; phone?: string } = {}
  const email = planning.email.trim()
  if (!booking.email.trim() && EMAIL_SHAPE.test(email))
    fill.email = email.slice(0, 200)
  const phone = planning.phone.trim()
  if (!booking.phone.trim() && phone.replace(/\D/g, '').length >= 7)
    fill.phone = phone.slice(0, 40)
  return fill
}
