import { MOMENTS, TIMELINE, dayChapters, momentKind } from '../crm/planning.ts'
import type { Planning, SongItem } from '../crm/planning.ts'
import { playlistsText } from './playlists.ts'

export type SectionId = 'details' | 'music' | 'timeline'

export type QuestionType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'email'
  | 'phone'
  | 'url'
  | 'choice'
  | 'chips'
  | 'song'
  | 'list'

export type ChoiceOption = { value: string; hint: string }

export type Question = {
  id: string
  section: SectionId
  subsection: string
  group: string
  type: QuestionType
  label: string
  helper?: string
  /**
   * A url question whose link is a music link: its input carries the
   * platform note ("Paste a Spotify, YouTube… link") under the field.
   * Url questions without it (the gift registry) show only their own
   * helper — the note would name the wrong thing entirely.
   */
  musicLink?: boolean
  rail: string
  options?: ChoiceOption[]
  chips?: string[]
  djNote?: string
  djReplies?: Record<string, string>
  timelineIndex?: number
  hiddenByMaster?: boolean
}

export type MasterPatch = {
  label?: string
  helper?: string
  rail?: string
  djNote?: string
  hidden?: boolean
  chips?: string[]
  options?: ChoiceOption[]
  replies?: Record<string, string>
}

export type MasterMap = Record<string, MasterPatch>

/** A closed question: a plain Yes or No, nothing else to read. */
const YES_NO: ChoiceOption[] = [
  { value: 'Yes', hint: '' },
  { value: 'No', hint: '' },
]

/** True when a question's choices are exactly Yes and No. */
export function isYesNo(options: ChoiceOption[] | undefined): boolean {
  if (!options || options.length !== 2) return false
  const values = options.map((option) => option.value.trim().toLowerCase())
  return values.includes('yes') && values.includes('no')
}

/**
 * Answers couples gave before these questions became Yes/No ("Yes, they
 * know", "Not yet", "Not sure") read as Yes or No, so nothing is lost.
 */
export function yesNoAnswer(value: string): 'Yes' | 'No' | '' {
  const clean = value.trim().toLowerCase()
  if (!clean) return ''
  if (clean === 'yes' || clean.startsWith('yes,') || clean.startsWith('yes '))
    return 'Yes'
  if (clean === 'no' || clean.startsWith('not ') || clean.startsWith('no,'))
    return 'No'
  return ''
}

const GENRE_CHIPS = [
  'Throwbacks',
  'Country',
  'Top 40',
  'R&B',
  'Motown',
  'Rock',
  'Latin',
  'Hip hop',
  'Chill dinner',
  'Full party',
]

const DETAIL_QUESTIONS: Question[] = [
  {
    id: 'weddingDate',
    section: 'details',
    subsection: 'The basics',
    group: 'The basics',
    type: 'date',
    label: 'When is the wedding?',
    rail: 'Date of wedding',
  },
  {
    id: 'coupleNames',
    section: 'details',
    subsection: 'The basics',
    group: 'The basics',
    type: 'text',
    label: 'What names should I use?',
    helper: 'The names you want said out loud.',
    rail: "Couple's names",
  },
  {
    id: 'lastName',
    section: 'details',
    subsection: 'The basics',
    group: 'The basics',
    type: 'text',
    label: 'What last name should I use for introductions?',
    helper: 'For introductions.',
    rail: 'Last name',
  },
  {
    id: 'email',
    section: 'details',
    subsection: 'The basics',
    group: 'The basics',
    type: 'email',
    label: 'What email should I use?',
    rail: 'Email',
  },
  {
    id: 'phone',
    section: 'details',
    subsection: 'The basics',
    group: 'The basics',
    type: 'phone',
    label: 'What phone number should I use?',
    rail: 'Phone',
  },
  {
    id: 'guestCount',
    section: 'details',
    subsection: 'The basics',
    group: 'The basics',
    type: 'number',
    label: 'How many guests are you expecting?',
    djNote: 'A rough number is fine — it helps me size the sound for the room.',
    rail: 'Guest count',
  },
  {
    id: 'registryUrl',
    section: 'details',
    subsection: 'The basics',
    group: 'The basics',
    type: 'url',
    label: 'Have a gift registry?',
    helper: 'Paste the link and guests will find it on your RSVP page.',
    rail: 'Gift registry',
  },
  {
    id: 'venueName',
    section: 'details',
    subsection: 'Venue',
    group: 'Venue',
    type: 'text',
    label: 'What is the venue called?',
    rail: 'Venue name',
  },
  {
    id: 'ceremonyAddress',
    section: 'details',
    subsection: 'Venue',
    group: 'Venue',
    type: 'textarea',
    label: 'What is the ceremony address?',
    rail: 'Ceremony address',
  },
  {
    id: 'receptionSame',
    section: 'details',
    subsection: 'Venue',
    group: 'Venue',
    type: 'choice',
    label: 'Reception in the same place?',
    options: [
      { value: 'Same place', hint: 'One spot for the whole day' },
      { value: 'Different place', hint: "They're at different addresses" },
    ],
    rail: 'Reception place',
  },
  {
    id: 'receptionAddress',
    section: 'details',
    subsection: 'Venue',
    group: 'Venue',
    type: 'textarea',
    label: 'What is the reception address?',
    rail: 'Reception address',
  },
  {
    id: 'hasPlanner',
    section: 'details',
    subsection: 'Venue',
    group: 'Venue',
    type: 'choice',
    label: 'Do you have a planner or day-of coordinator?',
    helper: "Most couples don't — that's normal.",
    options: YES_NO,
    rail: 'Planner?',
  },
  {
    id: 'plannerEmail',
    section: 'details',
    subsection: 'Venue',
    group: 'Venue',
    type: 'email',
    label: 'What is your planner or coordinator email?',
    rail: 'Planner',
  },
  {
    id: 'bridesmaids',
    section: 'details',
    subsection: 'Wedding party',
    group: 'Wedding party',
    type: 'number',
    label: 'How many bridesmaids?',
    rail: 'Bridesmaids',
  },
  {
    id: 'groomsmen',
    section: 'details',
    subsection: 'Wedding party',
    group: 'Wedding party',
    type: 'number',
    label: 'How many groomsmen?',
    rail: 'Groomsmen',
  },
  {
    id: 'mc',
    section: 'details',
    subsection: 'Wedding party',
    group: 'Wedding party',
    type: 'text',
    label: 'Who is your MC?',
    djNote:
      "Every night needs a great voice on the mic. I'll reach out before the wedding to sync on names and announcements. One thing to tell your MC: come find me at cocktail hour. Two minutes then — names and timing — saves twenty later.",
    rail: 'MC',
  },
  {
    id: 'boothSpace',
    section: 'details',
    subsection: 'DJ setup',
    group: 'DJ setup',
    type: 'choice',
    label:
      "Room for the booth: a 10' × 10' spot near the dance floor, plus a 6 ft table",
    helper:
      'If the venue can set that aside, everything else about setup is on me.',
    options: [
      { value: 'Sorted with the venue', hint: '' },
      { value: 'Not yet', hint: '' },
    ],
    djReplies: {
      'Sorted with the venue': "Perfect — that's one less thing on your plate.",
      'Not yet':
        "No rush. Ask your venue when you get a chance — a 10' × 10' spot near the dance floor and a 6 ft table is all I need.",
    },
    rail: 'Booth space',
  },
  {
    id: 'outside',
    section: 'details',
    subsection: 'DJ setup',
    group: 'DJ setup',
    type: 'choice',
    label: 'Is any part of the day outside?',
    options: YES_NO,
    djReplies: {
      Yes: "Noted — I'll plan the setup for the weather and keep the gear covered.",
      No: 'All indoors, then. Straightforward setup.',
    },
    rail: 'Any part outside',
  },
  {
    id: 'uplightColours',
    section: 'details',
    subsection: 'DJ setup',
    group: 'DJ setup',
    type: 'text',
    label: 'What uplight colours would you like?',
    helper: 'If you would like them.',
    rail: 'Uplights',
  },
  {
    id: 'requests',
    section: 'details',
    subsection: 'DJ setup',
    group: 'DJ setup',
    type: 'textarea',
    label: 'Anything else I should know?',
    rail: 'Requests & notes',
  },
]

const MUSIC_QUESTIONS: Question[] = [
  {
    id: 'genres',
    section: 'music',
    subsection: 'Your vibe',
    group: 'Your vibe',
    type: 'chips',
    label: "What's the vibe — how should the room feel?",
    helper:
      'Pick as many as you like, then add anything in your own words — the sound, the energy, how you want the room to feel.',
    chips: GENRE_CHIPS,
    rail: 'Vibe',
  },
  {
    id: 'guestRequests',
    section: 'music',
    subsection: 'Your vibe',
    group: 'Your vibe',
    type: 'choice',
    label: 'What should I do with guest requests?',
    options: [
      { value: 'Play what fits', hint: 'If it matches the night' },
      { value: 'Our lists only', hint: 'Stick to what we send' },
      { value: 'No requests', hint: 'Please decline them' },
    ],
    djReplies: {
      'Play what fits':
        "Good call. If a request fits the night, it plays. If it doesn't, it quietly doesn't.",
      'Our lists only':
        "Done — your lists run the night. If a guest asks, I'll point them your way.",
      'No requests':
        "Understood. I'll turn requests down politely and keep the floor moving.",
    },
    rail: 'Guest requests',
  },
  {
    id: 'dedications',
    section: 'music',
    subsection: 'Your vibe',
    group: 'Your vibe',
    type: 'textarea',
    label: 'Any dedications?',
    helper: 'If you want any.',
    djNote: "Tell me who it's for and I'll introduce it before it plays.",
    rail: 'Dedications',
  },
  {
    id: 'mustPlay',
    section: 'music',
    subsection: 'Lists',
    group: 'Lists',
    type: 'list',
    label: 'What has to play?',
    djNote: "These are in, no matter what. I'll time them so they land right.",
    rail: 'Must play',
  },
  {
    id: 'doNotPlay',
    section: 'music',
    subsection: 'Lists',
    group: 'Lists',
    type: 'list',
    label: 'What should I never play?',
    helper: 'Even if a guest asks.',
    djNote:
      "These never play — not even if a guest asks. That's the rule all night.",
    rail: 'Do not play',
  },
  {
    id: 'playlists',
    section: 'music',
    subsection: 'Playlists',
    group: 'Playlists',
    type: 'textarea',
    label: 'Playlists',
    helper: 'One link for each part of the day — plus room for special ones.',
    rail: 'Playlists',
  },
  {
    id: 'anniversaryPlaylist',
    section: 'music',
    subsection: 'After the wedding',
    group: 'After the wedding',
    type: 'choice',
    label: 'Want your playlist sent back to you on your first anniversary?',
    helper:
      "Say yes and, a year after the wedding, I'll email you the songs from your night — your first dance and the ones that filled the floor. Just a keepsake, nothing else.",
    options: YES_NO,
    djReplies: {
      Yes: "Done — it's on the list. A year after the wedding, your songs land in your inbox.",
      No: 'No problem at all.',
    },
    rail: 'Anniversary playlist',
  },
]

export const SONG_HELPER =
  'Search for the song, or paste a YouTube, Spotify or SoundCloud link.'

/** The line under a moment's title, which depends on what it asks for. */
export function momentHelper(presetKey: string): string {
  switch (momentKind(presetKey)) {
    case 'time':
      return 'Just the time is enough here.'
    case 'time-notes':
      return 'When it starts, and anything I should know.'
    case 'speakers':
      return 'Who is speaking, and about when.'
    case 'party':
      return 'Search for each song, or paste a YouTube, Spotify or SoundCloud link.'
    case 'entrance-party':
      return 'Pick how everyone comes in, then a song for each.'
    default:
      return SONG_HELPER
  }
}

const TIMELINE_QUESTIONS: Question[] = TIMELINE.map((row, index) => ({
  id: `moment-${MOMENTS[index]?.key ?? index}`,
  section: 'timeline' as const,
  subsection: row.section,
  group: row.section,
  type: 'song' as const,
  label: songTitle(row.activity),
  helper: momentHelper(MOMENTS[index]?.key ?? ''),
  rail: row.activity,
  timelineIndex: index,
}))

export const QUESTIONS: Question[] = [
  ...DETAIL_QUESTIONS,
  ...MUSIC_QUESTIONS,
  ...TIMELINE_QUESTIONS,
]

/**
 * Nice-to-haves. They are still asked in order, but they do not count
 * toward a couple's progress and Continue does not stop on them.
 */
export const OPTIONAL_QUESTIONS = new Set([
  'registryUrl',
  'plannerEmail',
  'uplightColours',
  'requests',
  'dedications',
  'playlists',
  'anniversaryPlaylist',
  // Retired playlist boxes: no longer asked, still never counted.
  // Their fields live on as the combined Playlists question's storage.
  'preCeremony',
  'cocktail',
  'dinner',
  'dance',
  'playlistLinks',
  'specialPlaylists',
])

export function isOptional(question: Pick<Question, 'id'>): boolean {
  return OPTIONAL_QUESTIONS.has(question.id)
}

/**
 * Details and Music questions a ceremony-only couple (The Aisle) is
 * never shown, because they ask about a reception Martin is not
 * playing: where it is, what the guests may request, dedications he
 * would introduce at the reception, and uplight colours. Everything
 * else stays — the basics, the venue and ceremony address, the
 * wedding party, setup logistics, the all-day lists (must play /
 * never play), the one Playlists question (its pre-ceremony preset
 * is ceremony music; the rest covers the whole day) and the
 * anniversary keepsake all cover
 * the ceremony or the whole day. The MC question stays too: it is the
 * closest call (the ceremony package itself has no MC — the officiant
 * conducts), but an MC can still make ceremony announcements, and
 * hiding it would make a stored answer invisible everywhere.
 *
 * Same view-level rule as the timeline's chapter filtering: this only
 * shapes which questions are built, never the stored plan, so an
 * answer given before a downgrade survives in storage (and a package
 * upgrade brings the questions back).
 */
export const CEREMONY_HIDDEN_QUESTIONS = new Set([
  'receptionSame',
  'receptionAddress',
  'guestRequests',
  'dedications',
  'uplightColours',
])

/**
 * The questions whose answers come over from the inquiry / booking when a
 * couple's plan is created (the PlanningSeed fields). When one of them
 * already holds a value, the portal shows it in a "From your inquiry"
 * strip instead of asking it again, and it leaves the progress count.
 */
export const INQUIRY_QUESTION_IDS = [
  'weddingDate',
  'coupleNames',
  'email',
  'phone',
  'venueName',
  'ceremonyAddress',
  'receptionAddress',
]

export const SECTION_ORDER: SectionId[] = ['details', 'music', 'timeline']

export const SECTION_LABEL: Record<SectionId, string> = {
  details: 'Event details',
  music: 'Music',
  timeline: 'Timeline',
}

export function sectionPath(
  section: SectionId,
): '/portal/details' | '/portal/music' | '/portal/timeline' {
  if (section === 'details') return '/portal/details'
  if (section === 'music') return '/portal/music'
  return '/portal/timeline'
}

export { questionSearch } from './question-search.ts'

export function applyMaster(question: Question, master: MasterMap): Question {
  if (!Object.hasOwn(master, question.id)) return question
  const patch = master[question.id]
  const next: Question = { ...question }
  if (patch.hidden) next.hiddenByMaster = true
  if (patch.label) next.label = patch.label
  if (patch.helper !== undefined) next.helper = patch.helper || undefined
  if (patch.rail) next.rail = patch.rail
  if (patch.djNote !== undefined) next.djNote = patch.djNote || undefined
  if (patch.chips) next.chips = patch.chips
  if (patch.options) next.options = patch.options
  if (patch.replies)
    next.djReplies = { ...question.djReplies, ...patch.replies }
  return next
}

export function timelineQuestions(
  planning: Planning,
  master: MasterMap = {},
  ceremonyOnly = false,
): Question[] {
  // A ceremony-only couple (The Aisle) is shown the Ceremony chapter
  // and nothing after it, so only ceremony moments become questions —
  // the same exclusion shape as the anchors below. The rest of the
  // plan stays in storage untouched; this only shapes the view, so a
  // couple who upgrades packages gets their answers back.
  const chapters = ceremonyOnly ? dayChapters(planning.timeline) : null
  return planning.timeline.flatMap((row, index) => {
    // The Photos and dinner-playlist markers are not questions: no
    // editor, and they never count toward progress.
    if (momentKind(row.presetKey) === 'anchor') return []
    if (chapters && chapters[index] !== 'Ceremony') return []
    const renamed = row.label.trim()
    const base = applyMaster(
      {
        id: `moment-${row.presetKey || row.id}`,
        section: 'timeline' as const,
        subsection: row.section,
        group: row.section,
        type: 'song' as const,
        label: songTitle(row.label.trim() || row.activity),
        helper: momentHelper(row.presetKey),
        rail: row.label.trim() || row.activity,
        timelineIndex: index,
      },
      master,
    )
    if (!renamed) return [base]
    return [{ ...base, label: songTitle(renamed), rail: renamed }]
  })
}

export function sectionQuestions(
  planning: Planning,
  section: SectionId,
  master: MasterMap = {},
  ceremonyOnly = false,
): Question[] {
  if (section === 'timeline')
    return timelineQuestions(planning, master, ceremonyOnly)
  return QUESTIONS.filter((question) => question.section === section)
    .filter(
      (question) =>
        !ceremonyOnly || !CEREMONY_HIDDEN_QUESTIONS.has(question.id),
    )
    .map((question) => applyMaster(question, master))
}

export function allQuestions(
  planning: Planning,
  master: MasterMap = {},
  ceremonyOnly = false,
): Question[] {
  return [
    ...sectionQuestions(planning, 'details', master, ceremonyOnly),
    ...sectionQuestions(planning, 'music', master, ceremonyOnly),
    ...sectionQuestions(planning, 'timeline', master, ceremonyOnly),
  ]
}

export function questionById(id: string): Question | undefined {
  return QUESTIONS.find((question) => question.id === id)
}

export function songTitle(activity: string): string {
  const lower = activity.toLowerCase()
  if (lower.includes('first dance')) return 'Your first dance song'
  if (lower.includes('cocktail')) return 'Cocktail hour'
  return activity
}

export function songsOf(items: SongItem[], legacy: string): SongItem[] {
  if (items.some((item) => item.song || item.artist || item.link)) return items
  if (!legacy.trim()) return []
  return [{ song: legacy.trim(), artist: '', link: '' }]
}

export function textValue(planning: Planning, id: string): string {
  switch (id) {
    case 'weddingDate':
      return planning.weddingDate
    case 'coupleNames':
      return planning.coupleNames
    case 'lastName':
      return planning.lastName
    case 'email':
      return planning.email
    case 'phone':
      return planning.phone
    case 'guestCount':
      return planning.guestCount
    case 'registryUrl':
      return planning.registryUrl
    case 'venueName':
      return planning.venueName
    case 'venuePhone':
      return planning.venuePhone
    case 'ceremonyAddress':
      return planning.ceremonyAddress
    case 'receptionAddress':
      return planning.receptionAddress
    case 'plannerEmail':
      return planning.plannerEmail
    case 'bridesmaids':
      return planning.bridesmaids
    case 'groomsmen':
      return planning.groomsmen
    case 'mc':
      return planning.mc
    case 'mcToldFindDj':
      return planning.mcToldFindDj
    case 'tableForDj':
      return planning.tableForDj
    case 'spaceForDj':
      return planning.spaceForDj
    case 'boothSpace':
      return boothSpaceAnswer(planning)
    case 'hasPlanner':
      return planning.hasPlanner
    case 'receptionSame':
      return receptionPlaceAnswer(planning)
    case 'playlists':
      // The combined question's value is the folded model: presets
      // and Special rows together, so a link in any of the stored
      // fields marks the one question answered.
      return playlistsText(planning)
    case 'playlistLinks':
      return planning.playlistLinks
    case 'anniversaryPlaylist':
      return planning.anniversaryPlaylist
    case 'outside':
      return planning.outside
    case 'power':
      return planning.power
    case 'uplightColours':
      return planning.uplightColours
    case 'requests':
      return planning.requests
    case 'mood':
      return planning.mood
    case 'guestRequests':
      return planning.guestRequests
    case 'dedications':
      return planning.dedications
    case 'preCeremony':
      return planning.preCeremony
    case 'cocktail':
      return planning.cocktail
    case 'dinner':
      return planning.dinner
    case 'dance':
      return planning.dance
    case 'specialPlaylists':
      return planning.specialPlaylists
    case 'genres':
      return planning.genres
    default:
      return ''
  }
}

export function itemAt<TItem>(
  items: readonly TItem[],
  index: number,
): TItem | undefined {
  if (index < 0 || index >= items.length) return undefined
  return items[index]
}

export function momentLabel(planning: Planning, index: number): string {
  const row = itemAt(planning.timeline, index)
  if (!row) return ''
  return row.label.trim() || row.activity
}

/**
 * The booth question replaced the old table and space questions. A couple
 * who answered either of the old ones keeps the credit: both sorted reads
 * as sorted, any other old answer reads as not yet.
 */
export function boothSpaceAnswer(planning: Planning): string {
  if (planning.boothSpace) return planning.boothSpace
  const table = yesNoAnswer(planning.tableForDj)
  const space = yesNoAnswer(planning.spaceForDj)
  if (table === 'Yes' && space === 'Yes') return 'Sorted with the venue'
  if (table || space) return 'Not yet'
  return ''
}

/**
 * "Reception in the same place?" — the stored answer wins; otherwise it is
 * worked out from what is already on the plan, so a reception address that
 * came over from the inquiry and differs from the ceremony address lands
 * on "Different place" without the couple touching anything.
 */
export function receptionPlaceAnswer(planning: Planning): string {
  if (planning.receptionChoice) return planning.receptionChoice
  if (planning.receptionSame) return 'Same place'
  const reception = planning.receptionAddress.trim()
  const ceremony = planning.ceremonyAddress.trim()
  if (reception && ceremony) {
    return reception === ceremony ? 'Same place' : 'Different place'
  }
  return ''
}

/** Booking facts a question's visibility can depend on. */
export type VisibilityContext = { uplights?: number }

/** Questions that only appear once another answer calls for them. */
const CONDITIONAL_VISIBILITY: Record<string, (planning: Planning) => boolean> =
  {
    plannerEmail: (planning) =>
      planning.hasPlanner === 'Yes' ||
      // A planner email already on the plan never disappears behind the gate.
      (planning.hasPlanner === '' && planning.plannerEmail.trim() !== ''),
    receptionAddress: (planning) =>
      receptionPlaceAnswer(planning) === 'Different place',
  }

export function isVisible(
  planning: Planning,
  question: Question,
  context?: VisibilityContext,
): boolean {
  if (question.hiddenByMaster) return false
  const gate = CONDITIONAL_VISIBILITY[question.id]
  if (gate && !gate(planning)) return false
  if (question.id === 'uplightColours') {
    // Colours already picked stay on the page; a booking without
    // uplighting never sees the question.
    if (planning.uplightColours.trim() !== '') return true
    if (context?.uplights !== undefined) return context.uplights > 0
    return false
  }
  if (question.timelineIndex === undefined) return true
  const row = itemAt(planning.timeline, question.timelineIndex)
  return row?.hidden !== true
}

export function linkPlatform(value: string): string {
  const link = value.trim()
  if (!link) return ''
  if (/spotify\.com/i.test(link)) return 'Spotify'
  if (/youtu\.?be|youtube\.com/i.test(link)) return 'YouTube'
  if (/music\.apple\.com|apple\.com\/.*music/i.test(link)) return 'Apple Music'
  if (/soundcloud\.com/i.test(link)) return 'SoundCloud'
  return ''
}
