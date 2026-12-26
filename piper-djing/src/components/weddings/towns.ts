import { TRAVEL_NEAR_CENTS } from '../../lib/piper/rules.ts'
import { FAQ } from './content.ts'

/**
 * One page per town Piper serves outside Brantford, so a couple searching
 * "wedding DJ Hamilton" finds a page about Hamilton. Every claim here is
 * true of the business: distances are approximate driving distances from
 * Brantford, the travel bands are the ones in the terms, and venues named
 * are ones on Piper's own book.
 */
export type TownPath =
  | '/hamilton-wedding-dj'
  | '/cambridge-wedding-dj'
  | '/paris-wedding-dj'
  | '/woodstock-wedding-dj'
  | '/burlington-wedding-dj'
  | '/guelph-wedding-dj'
  | '/oakville-wedding-dj'

export type TownAccent = 'pink' | 'violet' | 'yellow'

/**
 * One town's colours and motif for the town page design (Dec 25, 2026):
 * every town page shares the ivory wedding family, and the theme is what
 * makes a page feel like its town. `panel` is the deep colour of the local
 * section, the date card and the closing call to action; `accent` reads on
 * ivory; `accentBright` reads on the panel; `accentSoft` tints the travel
 * card. Hamilton's theme is the full treatment (steel graphite, forge
 * amber, the escarpment motif); the other towns carry their accent family
 * in the same roles until their own styling pass.
 */
export type TownTheme = {
  panel: string
  panelSoft: string
  panelLine: string
  accent: string
  accentBright: string
  accentSoft: string
  accentSoftInk: string
  accentSoftEyebrow: string
  onPanel: string
  onPanelSoft: string
  onPanelMuted: string
  /** The divider art above the local section. */
  motif: 'escarpment' | 'none'
}

const HAMILTON_THEME: TownTheme = {
  panel: '#20242a',
  panelSoft: '#2b3038',
  panelLine: '#454c56',
  accent: '#c47b12',
  accentBright: '#f0ac3e',
  accentSoft: '#f7e8cd',
  accentSoftInk: '#5c4a26',
  accentSoftEyebrow: '#96600a',
  onPanel: '#f3eee1',
  onPanelSoft: '#d8d3c4',
  onPanelMuted: '#9aa1a9',
  motif: 'escarpment',
}

const PINK_THEME: TownTheme = {
  panel: '#2e1220',
  panelSoft: '#3d1a2c',
  panelLine: '#57304a',
  accent: '#d1006b',
  accentBright: '#ff5fae',
  accentSoft: '#fdeef5',
  accentSoftInk: '#5f4351',
  accentSoftEyebrow: '#a11054',
  onPanel: '#f9eef3',
  onPanelSoft: '#e3ccd8',
  onPanelMuted: '#b08ba0',
  motif: 'none',
}

const VIOLET_THEME: TownTheme = {
  panel: '#1e1836',
  panelSoft: '#2a2148',
  panelLine: '#453a6e',
  accent: '#7c3aed',
  accentBright: '#a78bfa',
  accentSoft: '#eee8ff',
  accentSoftInk: '#463d63',
  accentSoftEyebrow: '#5b21b6',
  onPanel: '#f0edfa',
  onPanelSoft: '#d5cfec',
  onPanelMuted: '#9d94c4',
  motif: 'none',
}

const GOLD_THEME: TownTheme = {
  panel: '#2e2a14',
  panelSoft: '#3d3820',
  panelLine: '#5a5433',
  accent: '#96600a',
  accentBright: '#e8b93c',
  accentSoft: '#faf0cd',
  accentSoftInk: '#5c4a26',
  accentSoftEyebrow: '#96600a',
  onPanel: '#f7f2df',
  onPanelSoft: '#e0d9ba',
  onPanelMuted: '#aaa27e',
  motif: 'none',
}

export type Town = {
  path: TownPath
  name: string
  title: string
  description: string
  intro: string
  body: string[]
  travel: string
  /** A short section near the top, written only for this town. */
  nearby?: string
  /** A plainer second paragraph in the local section, under the lead. */
  nearbyNote?: string
  /** Rooms Piper has played in this town, listed in the local section. */
  venues?: string[]
  /** A venue line under the town section, only for venues Piper has played. */
  venueLine?: string
  /** A link under the venue line, to a page about that venue. */
  venueLink?: { href: '/rivers-edge-wedding-dj'; label: string }
  /** A body paragraph set apart as a pull quote, after the plain ones. */
  pullQuote?: string
  /** The photo behind this town's heading. */
  photo: string
  /** What that photo shows. The same photos serve several towns, so this
   * describes the photo itself, never the town. */
  photoAlt: string
  /** The colour of this town's local block, so the pages are not identical. */
  accent: TownAccent
  /** This town's colours and motif in the town page design. */
  theme: TownTheme
  /**
   * The short page structure (Dec 25, 2026): no process or reviews
   * sections, and the town's own questions only. Hamilton runs it first;
   * the other towns keep the full structure until their own pass.
   */
  shortPage?: boolean
  faq: (readonly [string, string])[]
}

/** The general questions every town page also answers (not the travel one). */
const SHARED_FAQ = FAQ.filter(([question]) => !/travel/i.test(question))

function townFaq(name: string, travel: string): (readonly [string, string])[] {
  return [[`Do you charge travel to ${name}?`, travel], ...SHARED_FAQ]
}

const HAMILTON_TRAVEL =
  'Piper is based in Brantford, about 40 km from downtown Hamilton. Travel is the one-way driving distance from Brantford: under 50 km is included, and 50 to 100 km is $110. Ancaster, Dundas and most of the Mountain fall inside the included range; Stoney Creek and the far east side land in the $110 band. Put your venue address in the booking form and it works out the exact fee.'

const CAMBRIDGE_TRAVEL =
  'Piper is based in Brantford, about 40 km from Cambridge. Travel is the one-way driving distance from Brantford: under 50 km is included, and 50 to 100 km is $110. Put your venue address in the booking form and it works out the exact fee.'

const PARIS_TRAVEL =
  'Paris is about 15 km from Piper’s home base in Brantford, well under 50 km, so travel is included.'

/** The 50 to 100 km fee, from the terms. */
const NEAR_FEE = `$${TRAVEL_NEAR_CENTS / 100}`

/** Each newer town page's own description, from facts on its own page. */
const WOODSTOCK_DESCRIPTION =
  'Wedding DJ for Woodstock and Oxford County couples. Barns, farms and halls, one planning meeting, and travel included for most venues — DJ Piper P.'
const BURLINGTON_DESCRIPTION =
  'Wedding DJ for Burlington couples — waterfront venues, golf clubs and banquet halls, planned with you by DJ Piper P, just down the highway in Brantford.'
const GUELPH_DESCRIPTION =
  'Wedding DJ for Guelph couples. Stone buildings, university-town venues and barns just outside the city, with your own planning meeting — DJ Piper P.'
const OAKVILLE_DESCRIPTION =
  'Wedding DJ for Oakville couples. Lakeside settings, golf and country clubs and elegant halls, clear pricing and a planning meeting from DJ Piper P.'

const WOODSTOCK_TRAVEL = `Woodstock is about 46 km from Piper’s home base in Brantford, so for most Woodstock weddings travel is included. Venues past 50 km are ${NEAR_FEE}, and the booking form works out the exact fee from your venue address.`

const BURLINGTON_TRAVEL = `Burlington is about 56 km from Brantford, which puts it in the 50 to 100 km travel band: ${NEAR_FEE}, one flat fee. The booking form confirms it from your venue address.`

const GUELPH_TRAVEL = `Guelph is about 54 km from Brantford, so travel is ${NEAR_FEE} (the 50 to 100 km band). Add your venue address in the booking form for the exact figure.`

const OAKVILLE_TRAVEL = `Oakville is about 72 km from Brantford along the 403, inside the 50 to 100 km band, so travel is a flat ${NEAR_FEE}. The booking form checks your exact venue address.`

export const TOWNS: Record<TownPath, Town> = {
  '/hamilton-wedding-dj': {
    path: '/hamilton-wedding-dj',
    name: 'Hamilton',
    photo: '/photos/wedding-reception-dance-2.jpg',
    photoAlt:
      'A bride dances with her arms up between two friends on a full floor, purple uplighting behind them',
    accent: 'pink',
    theme: HAMILTON_THEME,
    shortPage: true,
    title: 'Hamilton wedding DJ | DJ Piper P',
    description:
      'Wedding DJ for Hamilton couples: downtown halls, escarpment estates and farm venues from Ancaster to Stoney Creek, by DJ Piper P of Brantford.',
    intro:
      'Hamilton is second home turf for Piper. He is a Forge FC season ticket holder since 2019, and he has played rooms from downtown to the escarpment. Big energy, a written plan, and a floor that stays full. Check your date in 30 seconds.',
    body: [
      'Every Hamilton wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Entrances, speeches and the first dance land on cue, with dancefloor lighting and light MC duties included. Piper runs the night so you never watch the clock.',
      'The room shapes the night. Downtown halls can mean a tight load-in and paid parking. Escarpment estates can mean an outdoor ceremony. Flamborough barns mean checking power and floor space. Piper asks about all of it at the planning meeting, so nothing is a surprise on the night.',
    ],
    pullQuote:
      'Hamilton is not a far-off booking for Piper. It is the city where he watches his team. He has been in the stands for Forge FC since 2019, knows his way around the city, and treats a Hamilton wedding like a home game: early, prepared, and all-in until the last song.',
    travel: HAMILTON_TRAVEL,
    nearby:
      'Hamilton weddings spread across a big city: downtown ballrooms and halls, golf clubs up on the Mountain, estates along the escarpment, and barns and farms out in Ancaster, Dundas and Flamborough.',
    nearbyNote:
      'Where in Hamilton your venue sits changes two things for your DJ: the drive and the load-in. Piper plans for both before the day.',
    venues: [
      "Carmen's Banquet Centre",
      'Earth to Table: The Farm',
      'Germania Club of Hamilton',
      'Mills Hardware',
    ],
    venueLine:
      'Rooms he has played in Hamilton. If your venue is one of those, he already knows the layout and the load-in. If it is new to him, he arrives early and sound checks before your first guest walks in.',
    faq: [
      [
        'Have you played our Hamilton venue?',
        "He has played Carmen's Banquet Centre, Earth to Table: The Farm, the Germania Club of Hamilton and Mills Hardware. If your venue is new to him, he arrives early, sound checks before guests arrive, and plans the load-in with you at the planning meeting.",
      ],
      [
        'What about parking at downtown Hamilton venues?',
        'If your venue charges for parking, it is $25. That is the same flat rule everywhere. Downtown Hamilton halls are the spots where it comes up most.',
      ],
    ],
  },
  '/cambridge-wedding-dj': {
    path: '/cambridge-wedding-dj',
    name: 'Cambridge',
    photo: '/photos/spin-2.jpg',
    photoAlt:
      "A bride's dress swirls mid-spin beside the groom's feet on a wooden floor, sunlight through a tall window",
    accent: 'violet',
    theme: VIOLET_THEME,
    title: 'Cambridge wedding DJ | DJ Piper P',
    description:
      'Wedding DJ for Cambridge couples, from Galt to Hespeler. Custom playlists, dancefloor lighting and a real planning meeting from DJ Piper P.',
    intro:
      'A DJ who reads the room and cares how your night feels, for Cambridge couples from Galt to Hespeler. Check your date in 30 seconds.',
    body: [
      'Cambridge weddings happen everywhere from riverside spots along the Grand to halls in Preston and Hespeler and farms just outside town.',
      'Every wedding starts with one planning meeting, so the music fits your crowd and your story. On the day, Piper sets up early, sound checks before guests arrive, and keeps the floor full from the first dance to the last song.',
    ],
    travel: CAMBRIDGE_TRAVEL,
    nearby:
      'Cambridge is a quick 30 to 40 km drive from Brantford depending on the part of town, well under 50 km, so travel is included. Weddings around Cambridge lean toward riverside settings on the Grand and rustic barns on the farms just outside the city.',
    faq: townFaq('Cambridge', CAMBRIDGE_TRAVEL),
  },
  '/paris-wedding-dj': {
    path: '/paris-wedding-dj',
    name: 'Paris',
    photo: '/photos/spotlight-2.jpg',
    photoAlt:
      'A couple stands close under a beam of light in a barn while guests watch from the sides',
    accent: 'yellow',
    theme: GOLD_THEME,
    title: 'Paris, Ontario wedding DJ | DJ Piper P',
    description:
      'Wedding DJ for Paris, Ontario couples, 15 minutes from Brantford. Custom playlists, dancefloor lighting and travel included, from DJ Piper P.',
    intro:
      'Paris is right up the Grand River from Piper’s home in Brantford, so travel is included. Check your date in 30 seconds.',
    body: [
      'Paris is one of the busiest wedding towns in Brant County, with riverside venues in town and barns and farms all around it.',
      'Every wedding starts with one planning meeting and a timeline confirmed in writing. On the day, Piper arrives early, sound checks before guests walk in, and handles every transition so you can enjoy the night.',
    ],
    travel: PARIS_TRAVEL,
    nearby:
      'Paris is only about 15 km from Brantford, so there’s no travel charge at all. Weddings here have a small-town feel, often along the Grand River, with family and friends who all seem to know each other.',
    venueLine:
      'I’ve DJ’d weddings at River’s Edge at the Arlington, right on the Grand River in Paris, so I know the room, the load-in and how the night flows there.',
    venueLink: {
      href: '/rivers-edge-wedding-dj',
      label: 'A night at River’s Edge, from the booth',
    },
    faq: townFaq('Paris', PARIS_TRAVEL),
  },
  '/woodstock-wedding-dj': {
    path: '/woodstock-wedding-dj',
    name: 'Woodstock',
    photo: '/photos/uplighting/uplighting-dinner-setup.jpg',
    photoAlt: 'Blue and purple uplighting at a set dinner reception',
    accent: 'pink',
    theme: PINK_THEME,
    title: 'Woodstock wedding DJ | DJ Piper P',
    description: WOODSTOCK_DESCRIPTION,
    intro:
      'Relaxed, well-planned wedding music for Woodstock couples, from a DJ just down the 403. Check your date in 30 seconds.',
    body: [
      'Piper is based in Brantford and travels to Woodstock and the rest of Oxford County for weddings of every size. Your night starts with a planning meeting, so the music suits your families and friends, and the timeline is confirmed in writing well before the day.',
    ],
    travel: WOODSTOCK_TRAVEL,
    nearby: `Woodstock is about 46 km from Brantford, so travel is included for most Woodstock weddings, and venues past 50 km are ${NEAR_FEE}. Celebrations here often have a country feel, with barns, farms and halls spread across Oxford County.`,
    faq: townFaq('Woodstock', WOODSTOCK_TRAVEL),
  },
  '/burlington-wedding-dj': {
    path: '/burlington-wedding-dj',
    name: 'Burlington',
    photo: '/photos/dance-2.jpg',
    photoAlt:
      'Wedding guests dance together under string lights in an open-sided tent at dusk',
    accent: 'violet',
    theme: VIOLET_THEME,
    title: 'Burlington wedding DJ | DJ Piper P',
    description: BURLINGTON_DESCRIPTION,
    intro:
      'A full dance floor and a night that stays on schedule, for Burlington couples planning their wedding. Check your date in 30 seconds.',
    body: [
      'From his home base in Brantford, Piper travels to Burlington for ceremonies, receptions and full-day weddings. He learns your story at a planning meeting, builds the music around your must-play list, and keeps every entrance and speech on cue.',
    ],
    travel: BURLINGTON_TRAVEL,
    nearby: `Burlington sits about 56 km from Brantford, so travel comes to ${NEAR_FEE}. Couples here tend to choose waterfront and lakeside settings, golf clubs and banquet halls.`,
    faq: townFaq('Burlington', BURLINGTON_TRAVEL),
  },
  '/guelph-wedding-dj': {
    path: '/guelph-wedding-dj',
    name: 'Guelph',
    photo: '/photos/uplighting/uplighting-brick-wall.jpg',
    photoAlt: 'Blue and pink uplighting on a brick venue wall',
    accent: 'yellow',
    theme: GOLD_THEME,
    title: 'Guelph wedding DJ | DJ Piper P',
    description: GUELPH_DESCRIPTION,
    intro:
      'Warm, friendly DJing with a real plan behind it, for Guelph couples who want everyone dancing. Check your date in 30 seconds.',
    body: [
      'Piper lives in Brantford and makes the trip up to Guelph for weddings big and small. You get a planning meeting, your own do-not-play list, and a DJ who sets up and sound checks before your first guest arrives.',
    ],
    travel: GUELPH_TRAVEL,
    nearby: `From Brantford it’s about 54 km to Guelph, so travel is ${NEAR_FEE}. Guelph weddings mix university-town spots, historic stone buildings and rustic barns just outside the city.`,
    faq: townFaq('Guelph', GUELPH_TRAVEL),
  },
  '/oakville-wedding-dj': {
    path: '/oakville-wedding-dj',
    name: 'Oakville',
    photo: '/photos/uplighting/uplighting-reception-room.jpg',
    photoAlt: 'Red and blue uplighting in a reception room',
    accent: 'pink',
    theme: PINK_THEME,
    title: 'Oakville wedding DJ | DJ Piper P',
    description: OAKVILLE_DESCRIPTION,
    intro:
      'Polished, personal wedding entertainment for Oakville couples, with clear pricing from the start. Check your date in 30 seconds.',
    body: [
      'Piper is a Brantford-based wedding DJ who travels to Oakville to play ceremonies and receptions. Every booking includes one planning meeting and a written timeline, and on the day he arrives early so the evening flows.',
    ],
    travel: OAKVILLE_TRAVEL,
    nearby: `Oakville is about 72 km from Brantford along the 403, so travel is ${NEAR_FEE}. Weddings here lean toward lakeside settings, golf and country clubs, and elegant halls.`,
    faq: townFaq('Oakville', OAKVILLE_TRAVEL),
  },
}

export const TOWN_LIST: Town[] = Object.values(TOWNS)
