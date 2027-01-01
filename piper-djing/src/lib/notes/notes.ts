/**
 * Desk notes: the standing facts Vows has learned about the business,
 * kept in Martin's own Desk so he can read, correct or delete any of it.
 * His edit wins. Nothing here is ever shown on a public page, and
 * passwords or sign-in codes never belong in a note.
 */

export type NoteItem = {
  id: number
  title: string
  body: string
  category: string
  /** ISO timestamp of the last change. */
  updatedAt: string
}

export type NoteDraft = {
  title: string
  body: string
  category: string
}

export const NOTE_CATEGORIES = [
  'Business',
  'Couples',
  'Money',
  'People',
  'Pynx',
  'Rules',
  'Website',
] as const

export function noteText(value: string, max: number, label: string, required = false): string {
  const text = value.trim().slice(0, max)
  if (required && !text) throw new Error(`${label} is required.`)
  return text
}

export function cleanNote(draft: NoteDraft): NoteDraft {
  return {
    title: noteText(draft.title, 200, 'The title', true),
    body: noteText(draft.body, 6000, 'The note', true),
    category: noteText(draft.category, 40, 'The category') || 'Business',
  }
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

/** "2026-12-09T..." → "Dec 9, 2026". */
export function noteDateLabel(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!match) return ''
  const month = MONTHS[Number(match[2]) - 1]
  if (!month) return ''
  return `${month} ${Number(match[3])}, ${match[1]}`
}

/**
 * The starting set, added once on first use (Dec 9, 2026). After that the
 * Desk is the record: a deleted note stays deleted, an edited note keeps
 * Martin's wording.
 */
export const STARTING_NOTES: NoteDraft[] = [
  {
    title: 'One offer per booking — offers never stack',
    category: 'Rules',
    body: 'A booking gets one offer, total. A Mon–Wed wedding takes the $400 weekday discount OR the $250 promo, never both, and promos never combine with preferred partner discounts. The /promos fine print states it: "One offer per booking — offers can\'t be combined, and promos don\'t combine with preferred partner discounts either." Ruled by Martin Nov 24 + Dec 8, 2026.',
  },
  {
    title: 'Nothing posts without Martin\'s approval',
    category: 'Rules',
    body: 'No Instagram or Facebook post goes out without Martin approving the exact post first. Two standing exceptions: the Pynx story rotation and the Piper P story rotation, both on Instagram only. Facebook Page stories always need his per-post approval tap.',
  },
  {
    title: 'Shift start = report time (Pencar or the shop)',
    category: 'Rules',
    body: 'A Pynx shift start time is when Martin must be at Pencar or the Pynx shop — a report time. It is not when music starts and not a venue arrival time. Martin corrected this Dec 9, 2026 after a gig-day heads-up got it wrong. The 3-hours-early arrival math applies to his own Piper P bookings only.',
  },
  {
    title: 'Packages and prices',
    category: 'Business',
    body: 'The Main Event $1,650 · After Party $1,550 · Pre-Party $700 · The Aisle $350. Uplighting $15 per light. Second venue $75. Overtime $250/hr after 1 a.m. Travel: under 50 km included, 50–100 km $110, 100–200 km $250, over 200 km $250 + hotel. No HST is charged on any payment. Balance due 14 days before the wedding; free 30-day date hold.',
  },
  {
    title: 'Weekday special — Mon to Wed, $400 off',
    category: 'Business',
    body: 'Monday-to-Wednesday weddings: The Main Event is $1,250 instead of $1,650, same full day, nothing cut. Live on the site at /weekday ("Your weekend is a Tuesday.") and as a card on /promos. One offer per booking — the weekday price is the offer.',
  },
  {
    title: 'Current promo — $250 off by Dec 31, 2026',
    category: 'Business',
    body: '$250 off The Main Event ($1,650 → $1,400) for weddings booked by December 31, 2026. Live at /promos. When it expires, the promo copy in llms.txt has to change too.',
  },
  {
    title: 'No insurance policy yet — never claim coverage',
    category: 'Business',
    body: 'Martin has no DJ liability policy in place, and CPDJA membership is not coverage. Never claim insurance in public copy. BrokerLink (Don Wales) quoted the CPDJA program at $325 + tax including $2M CGL and $5,000 property cover; the quote request is still unsent — it needs the gear list attached and property cover raised above $5,000 first. Gear list is complete: 29 items, $10,190.35 replacement value, in the Desk under Studio > Business > Gear.',
  },
  {
    title: 'Guest-List Rescue — pricing and promise',
    category: 'Website',
    body: 'Open to every couple, including couples who booked another DJ (Martin ruled Dec 8, 2026). $139 up to 150 guests including 2 reminder rounds · $189 for 151–250 · 250+ by quote · $99 for Martin\'s own booked couples. The promise is split: "list cleaned and reminders out within 1–2 business days" plus "final caterer sheet by a date we set before your caterer\'s deadline". Cleaned means duplicates merged, plus-ones sorted, missing meal choices chased — not addresses, not seating. Live at /guest-list-rescue.',
  },
  {
    title: 'RSVP service — $79, and no booking credit',
    category: 'Website',
    body: 'The RSVP website is $79 standalone and free with a paid Piper P booking. The $79 credit toward a later DJ booking was rejected by Martin on Dec 8, 2026 — do not re-pitch it. Every guest RSVP page carries the footer "RSVP by DJ Piper P · piperpweddingdj.services".',
  },
  {
    title: 'Guest photos (HitchPics) — booking-only, photos only',
    category: 'Website',
    body: 'Guest photo gathering through HitchPics is a perk included with a booking — it is never sold on its own. Photos only: HitchPics does not take video. Martin gives the QR code to the couple and they print it themselves; Vows does not print QR codes. Guests upload with just their name, no app or sign-up. The album stays up at least a year, and downloaded photos are the couple\'s to keep. Live at /guest-photos, bundled with RSVP as "The Guest Experience".',
  },
  {
    title: 'Website deploy rule — one source, verify live',
    category: 'Website',
    body: 'Before deploying piperpweddingdj.services, check the Cloudflare deployments: if the live version is not Vows\' last deploy, stop and reconcile first — Claude also deploys the site from his own tree, which has overwritten changes before. Every fix goes into GitHub the same turn, and a fix is not done until it is committed AND verified live on the site.',
  },
  {
    title: 'Website storage — 5 GB free, currently a few MB',
    category: 'Website',
    body: 'Everything in the Desk (bookings, leads, plans, RSVP weddings, these notes) lives in one SQLite database on Cloudflare. The free plan includes 5 GB of storage; current use is a few megabytes of text. Site photos are static files and are not billed by size. Storage will not be a paying issue unless photos or video ever get stored inside the database itself.',
  },
  {
    title: 'Booked couples and balances (as of Dec 9, 2026)',
    category: 'Couples',
    body: 'CJ & Laura — Mar 12, 2027, River\'s Edge — paid in full ($1,000). Kevin & Jasmine — Jun 5, 2027, Oakwood Resort — $1,200 owing. Lance & Diana — Jun 20, 2027, River\'s Edge — $1,000 owing. Cobi & Cameron — Jul 17, 2027, The Lavender Farm — $1,000 owing. Samantha & Blair — Oct 30, 2027, Southwood Estate — $900 owing. The Desk bookings are the live record; this note is a snapshot.',
  },
  {
    title: 'Review asks — Tuesdays, Piper P weddings only',
    category: 'Couples',
    body: 'The review ask goes out the Tuesday after the wedding, never the day after, as a draft Martin sends himself. Piper P weddings only — not Pynx weddings, not private or corporate events. The template closes with "all the love in the world and success on your future endeavours" and, since Dec 8, 2026, carries the line "And if you mention where your wedding was, that helps couples around there find me too." right after the review link.',
  },
  {
    title: 'Household money rhythm',
    category: 'Money',
    body: 'Rent is $1,681, due on the 1st. Martin is paid every other Thursday (a Pynx pay entry in Financials is his pay). Christine contributes $510 on the opposite Thursdays. $50 from each pay goes to a rent buffer — fixed amount, no target and no finish line. Fixed costs run about $2,514/month plus subscriptions.',
  },
  {
    title: 'Sonnet car insurance — catch-up and the combined payment',
    category: 'Money',
    body: 'A $158.61 catch-up withdrawal lands Dec 10, 2026 (Martin confirmed it is still happening). The Dec 21, 2026 and Jan 21, 2027 payments are combined into one $317.22 charge on Jan 21, 2027, replacing both regular withdrawals.',
  },
  {
    title: 'Martin\'s Pynx job — trucking, rentals, DJ scheduling',
    category: 'Pynx',
    body: 'Martin\'s Pynx work is trucking and rentals, and DJ scheduling — not warehouse work. Warehouse gear and repair reports are not his queue and should not be surfaced to him. A LASSO decline for a show he schedules IS his to fix. Pynx shop: 114 Easton Road, Brantford. Pencar (van rentals): 1112 Colborne St E, Brantford.',
  },
  {
    title: 'Copy voice — brief, human, whole-day service',
    category: 'Rules',
    body: 'Piper P copy is written the way Martin talks: short, plain, contractions, no brochure polish. His words: "I\'m very much a customer service DJ — it\'s about the entire day, not just the dancefloor." No package prices in social posts (a discount headline like SAVE $250 is the offer and stays). No couple names in public posts until the couple consents.',
  },
]
