import { TRAVEL_FAR_CENTS, TRAVEL_NEAR_CENTS } from '../../lib/piper/rules.ts'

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
  | '/kitchener-waterloo-wedding-dj'
  | '/niagara-wedding-dj'

export type TownAccent = 'pink' | 'violet' | 'yellow'

/**
 * One town's colours and motif for the town page design (Dec 25, 2026):
 * every town page shares the ivory wedding family, and the theme is what
 * makes a page feel like its town. `panel` is the deep colour of the local
 * section, the date card and the closing call to action; `accent` reads on
 * ivory; `accentBright` reads on the panel; `accentSoft` tints the travel
 * card. Every town carries its own palette and motif: Hamilton's steel
 * graphite and escarpment ridge, Paris's river green, Cambridge's stone
 * and ochre, Woodstock's barn red, Burlington's lake navy, Guelph's
 * limestone and wine, Oakville's harbour plum, Kitchener-Waterloo's slate
 * and Oktoberfest gold, Niagara's deep wine and vineyard rows.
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
  motif: 'escarpment' | 'river' | 'arch' | 'barn' | 'shore' | 'limestone' | 'waves' | 'skyline' | 'vines' | 'none'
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

/** Paris: Grand River green, the river bend motif. */
const PARIS_THEME: TownTheme = {
  panel: '#1d2b24',
  panelSoft: '#28382f',
  panelLine: '#44584c',
  accent: '#2e7d5b',
  accentBright: '#8ec9a7',
  accentSoft: '#e6f0e9',
  accentSoftInk: '#33503f',
  accentSoftEyebrow: '#256b4c',
  onPanel: '#eef3ec',
  onPanelSoft: '#cfdccf',
  onPanelMuted: '#93a894',
  motif: 'river',
}

/** Cambridge: old stone and ochre, the stone arch motif. */
const CAMBRIDGE_THEME: TownTheme = {
  panel: '#28231d',
  panelSoft: '#383128',
  panelLine: '#574c3e',
  accent: '#a5762a',
  accentBright: '#e3ac54',
  accentSoft: '#f5ecd7',
  accentSoftInk: '#5c4a26',
  accentSoftEyebrow: '#8f6414',
  onPanel: '#f5efe2',
  onPanelSoft: '#ddd3bc',
  onPanelMuted: '#a79b7f',
  motif: 'arch',
}

/** Woodstock: barn red, the barn roofline motif. */
const WOODSTOCK_THEME: TownTheme = {
  panel: '#2e1b17',
  panelSoft: '#40251f',
  panelLine: '#5f3d33',
  accent: '#b0402c',
  accentBright: '#e58a68',
  accentSoft: '#faeae3',
  accentSoftInk: '#63382c',
  accentSoftEyebrow: '#99381f',
  onPanel: '#f8ede5',
  onPanelSoft: '#e6cfc0',
  onPanelMuted: '#b08d7d',
  motif: 'barn',
}

/** Burlington: lake navy and teal, the shoreline motif. */
const BURLINGTON_THEME: TownTheme = {
  panel: '#152630',
  panelSoft: '#203642',
  panelLine: '#3a5566',
  accent: '#1e6f8a',
  accentBright: '#6fb6d1',
  accentSoft: '#e2eef4',
  accentSoftInk: '#2c4a56',
  accentSoftEyebrow: '#155e75',
  onPanel: '#ecf3f5',
  onPanelSoft: '#c9dae0',
  onPanelMuted: '#8ba3ad',
  motif: 'shore',
}

/** Guelph: limestone charcoal and wine red, the limestone course motif. */
const GUELPH_THEME: TownTheme = {
  panel: '#241f22',
  panelSoft: '#332b2f',
  panelLine: '#504449',
  accent: '#8f2d33',
  accentBright: '#d97b84',
  accentSoft: '#f7e8e9',
  accentSoftInk: '#5f3338',
  accentSoftEyebrow: '#7c242b',
  onPanel: '#f5edef',
  onPanelSoft: '#decfd2',
  onPanelMuted: '#ab969c',
  motif: 'limestone',
}

/** Oakville: harbour plum, the harbour waves motif. */
const OAKVILLE_THEME: TownTheme = {
  panel: '#231a26',
  panelSoft: '#312334',
  panelLine: '#4e3a52',
  accent: '#7a3a63',
  accentBright: '#c08bb2',
  accentSoft: '#f3e8f0',
  accentSoftInk: '#553348',
  accentSoftEyebrow: '#66294f',
  onPanel: '#f6eef4',
  onPanelSoft: '#ddcbda',
  onPanelMuted: '#a98ba1',
  motif: 'waves',
}

/** Kitchener-Waterloo: deep slate and Oktoberfest gold, the skyline motif. */
const KITCHENER_WATERLOO_THEME: TownTheme = {
  panel: '#1f2733',
  panelSoft: '#2c3644',
  panelLine: '#48566b',
  accent: '#b07d10',
  accentBright: '#ecb84e',
  accentSoft: '#f7ecd2',
  accentSoftInk: '#5c4a26',
  accentSoftEyebrow: '#96600a',
  onPanel: '#f2efe6',
  onPanelSoft: '#d6dae0',
  onPanelMuted: '#99a3b1',
  motif: 'skyline',
}

/** Niagara: deep wine and harvest gold, the vineyard rows motif. */
const NIAGARA_THEME: TownTheme = {
  panel: '#2c1720',
  panelSoft: '#3d212d',
  panelLine: '#5b3a47',
  accent: '#a87c14',
  accentBright: '#e8b64c',
  accentSoft: '#f6ecda',
  accentSoftInk: '#5f4a24',
  accentSoftEyebrow: '#8a6410',
  onPanel: '#f7efe4',
  onPanelSoft: '#e0d2c2',
  onPanelMuted: '#b39aa4',
  motif: 'vines',
}

/** One real Google review for the evidence band, verbatim from the record. */
export type EvidenceReview = { quote: string; byline: string }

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
   * sections, and the town's own questions only. Hamilton ran it first;
   * every town runs it after the Dec 25 styling passes.
   */
  shortPage?: boolean
  /**
   * The evidence band (Dec 25, 2026): Martin himself and one real review,
   * carried by the towns with no played venues to list. The venue towns
   * carry their rooms instead.
   */
  evidence?: boolean
  /**
   * The band's review for this town: one real Google review, verbatim
   * from the Desk review record, under the byline the band runs. Each
   * band town carries a different review (rotation, Dec 25, 2026).
   */
  evidenceReview?: EvidenceReview
  faq: (readonly [string, string])[]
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
  'Wedding DJ for Woodstock and Oxford County couples. Barns, farms and halls, one planning meeting, and travel included for most venues, from DJ Piper P.'
const BURLINGTON_DESCRIPTION =
  'Wedding DJ for Burlington couples: lakefront venues, golf clubs and banquet halls, planned with you by DJ Piper P, just down the highway in Brantford.'
const GUELPH_DESCRIPTION =
  'Wedding DJ for Guelph couples. Stone buildings, university town venues and barns just outside the city, with your own planning meeting, from DJ Piper P.'
const OAKVILLE_DESCRIPTION =
  'Wedding DJ for Oakville couples. Lakeside settings, golf and country clubs and elegant halls, clear pricing and a planning meeting from DJ Piper P.'

const WOODSTOCK_TRAVEL = `Woodstock is about 46 km from Piper’s home base in Brantford, so for most Woodstock weddings travel is included. From 50 km to 100 km is ${NEAR_FEE}, and the booking form works out the exact fee from your venue address.`

const BURLINGTON_TRAVEL = `Burlington is about 56 km from Brantford, which puts it in the 50 to 100 km travel band: ${NEAR_FEE}, one flat fee. The booking form confirms it from your venue address.`

const GUELPH_TRAVEL = `Guelph is about 54 km from Brantford, so travel is ${NEAR_FEE} (the 50 to 100 km band). Add your venue address in the booking form for the exact figure.`

const OAKVILLE_TRAVEL = `Oakville is about 72 km from Brantford along the 403, inside the 50 to 100 km band, so travel is a flat ${NEAR_FEE}. The booking form checks your exact venue address.`

const KITCHENER_WATERLOO_DESCRIPTION =
  'Wedding DJ for Kitchener-Waterloo couples: banquet halls, university venues and Grand River settings, planned with you by DJ Piper P of Brantford.'

const KITCHENER_WATERLOO_TRAVEL = `Kitchener-Waterloo is about 55 to 65 km from Piper's home base in Brantford, so travel is ${NEAR_FEE} (the 50 to 100 km band). The booking form works out the exact fee from your venue address.`

/** The over 100 km fee, from the terms. */
const FAR_FEE = `$${TRAVEL_FAR_CENTS / 100}`

const NIAGARA_DESCRIPTION =
  'Wedding DJ for Niagara couples: winery and estate weddings from the Bench to Niagara-on-the-Lake, planned with you by DJ Piper P of Brantford.'

const NIAGARA_TRAVEL = `Piper is based in Brantford, and Niagara spreads out along the QEW, so travel depends on which end of the region your venue sits in. Travel is the one-way driving distance from Brantford: under 50 km is included, 50 to 100 km is ${NEAR_FEE}, and past 100 km is ${FAR_FEE}. The Bench country (Beamsville and Vineland), St. Catharines and Wainfleet land in the ${NEAR_FEE} band, roughly 75 to 95 km out. Niagara Falls and Niagara-on-the-Lake run past 100 km, so they land in the ${FAR_FEE} band. Put your venue address in the booking form and it works out the exact fee.`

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
    title: 'Hamilton wedding DJ | Piper P Wedding DJ',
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
    theme: CAMBRIDGE_THEME,
    shortPage: true,
    title: 'Cambridge wedding DJ | Piper P Wedding DJ',
    description:
      'Wedding DJ for Cambridge couples, from Galt to Hespeler. Custom playlists, dancefloor lighting and a real planning meeting from DJ Piper P.',
    intro:
      "Cambridge is three towns in one: Galt on the Grand River, Preston and Hespeler. Stone mills, old churches and halls full of character, about 40 km from Piper's base in Brantford. Check your date in 30 seconds.",
    body: [
      'Every Cambridge wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Piper arrives early, sound checks before guests walk in, and keeps the floor full from the first dance on.',
      "Galt's stone buildings have made Cambridge a favourite filming location, and its wedding rooms carry the same look: mill conversions, stone halls and riverside terraces. Old rooms can echo, so Piper places his speakers for the room and checks the sound before anyone arrives.",
    ],
    travel: CAMBRIDGE_TRAVEL,
    nearby:
      'Weddings in Cambridge spread across Galt, Preston and Hespeler, from riverside terraces on the Grand to converted mills and stone halls. The old Galt core is all limestone and church spires, and it photographs like a film set because it often is one.',
    nearbyNote:
      'Where your venue sits in Cambridge changes the drive and the load-in, and Piper plans for both before the day.',
    venues: ['Cambridge Mill', 'Tapestry Hall'],
    venueLine:
      'Rooms he has played in Cambridge. If your venue is one of those, he already knows the layout and the load-in. If it is new to him, he arrives early and sound checks before your first guest walks in.',
    faq: [
      [
        'Have you played our Cambridge venue?',
        'He has played Cambridge Mill and Tapestry Hall. If your venue is new to him, he arrives early, sound checks before guests arrive, and plans the load-in with you at the planning meeting.',
      ],
      [
        'Do old stone halls need anything special for sound?',
        'Stone and high ceilings can echo. Piper sets up early, places his speakers for the room instead of just the dance floor, and sound checks the whole space before your first guest arrives.',
      ],
    ],
  },
  '/paris-wedding-dj': {
    path: '/paris-wedding-dj',
    name: 'Paris',
    photo: '/photos/spotlight-2.jpg',
    photoAlt:
      'A couple stands close under a beam of light in a barn while guests watch from the sides',
    accent: 'yellow',
    theme: PARIS_THEME,
    shortPage: true,
    title: 'Paris, Ontario wedding DJ | Piper P Wedding DJ',
    description:
      'Wedding DJ for Paris, Ontario couples, 15 minutes from Brantford. Custom playlists, dancefloor lighting and travel included, from DJ Piper P.',
    intro:
      "Paris is up the Grand River from Piper's home in Brantford, close enough that travel is included. Cobblestone streets, a river running through town, and rooms he knows well. Check your date in 30 seconds.",
    body: [
      'Every Paris wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Piper sets up early, sound checks before guests arrive, and runs the night from the first dance to the last song.',
      "Weddings here gather along the Grand River, at River's Edge and on farms around Brant County. Piper reads the room and keeps the floor moving.",
    ],
    travel: PARIS_TRAVEL,
    nearby:
      'Paris sits on the Grand River about 15 km from Brantford, all cobblestone, church spires and riverside patios. It is often called the prettiest town in Canada, and on a wedding day it earns it.',
    nearbyNote:
      "Most Paris weddings land at River's Edge at the Arlington or on farms just outside town. Either way it is a short drive for Piper, and travel is included.",
    venues: ["River's Edge at the Arlington", 'Baily Farm'],
    venueLine:
      "Over 50 weddings at River's Edge at the Arlington, right on the Grand River in Paris, with more booked into 2027. He knows the room, the load-in and how the night flows there.",
    venueLink: {
      href: '/rivers-edge-wedding-dj',
      label: 'A night at River’s Edge, from the booth',
    },
    faq: [
      [
        "Have you played River's Edge?",
        'Yes, over 50 weddings there, with more booked into 2027. He knows the room, the load-in and how a night flows there, and he still arrives early to sound check before your first guest walks in.',
      ],
      [
        'Can you cover our ceremony too?',
        'Yes. Ceremony sound is its own package, The Aisle, with one speaker and a wireless handheld mic, and a sound check 30 minutes before guests arrive. Plenty of Paris ceremonies happen outside by the river, and that setup is built for it.',
      ],
    ],
  },
  '/woodstock-wedding-dj': {
    path: '/woodstock-wedding-dj',
    name: 'Woodstock',
    photo: '/photos/uplighting/uplighting-dinner-setup.jpg',
    photoAlt: 'Blue and purple uplighting at a set dinner reception',
    accent: 'pink',
    theme: WOODSTOCK_THEME,
    shortPage: true,
    evidence: true,
    evidenceReview: {
      quote:
        "Absolutely fantastic service. He does ALL the music for my running event. The crowd just loves him. We were so impressed we have now hired him to do our daughter's wedding next year. Can't wait! Very talented.",
      byline: 'Tamara Bull, reviewed Oct 26, 2026 · Google review',
    },
    title: 'Woodstock wedding DJ | Piper P Wedding DJ',
    description: WOODSTOCK_DESCRIPTION,
    intro:
      'Woodstock is the Dairy Capital of Canada: barns, tents and halls across Oxford County. Piper is just down the 403 in Brantford. Check your date in 30 seconds.',
    body: [
      'Every Woodstock wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. On the day, Piper sets up early and sound checks before guests arrive.',
      'Barn and farm venues ask a few extra questions: where the power runs, how much floor the dancers get, and what happens if the weather turns. Piper asks all of it at the planning meeting, so the night runs the same whatever the sky does.',
    ],
    travel: WOODSTOCK_TRAVEL,
    nearby:
      'Woodstock anchors Oxford County, with barns and farms on the concession roads around it and halls in town. It is dairy country, flat and open, about 46 km from Brantford down the 403.',
    nearbyNote:
      'Piper covers Woodstock and the Oxford County towns around it, from Ingersoll and Tillsonburg to Tavistock and Innerkip. From 50 km to 100 km is $110, and the booking form works out the exact fee from your venue address.',
    faq: [
      [
        'Do you play barn weddings around Woodstock?',
        'Yes, barns and farms are most of what Oxford County weddings look like. Piper checks the power, the floor space and the rain plan with you at the planning meeting, then sets up early on the day.',
      ],
      [
        'Which parts of Oxford County do you cover?',
        'Woodstock and the towns around it, including Ingersoll, Tillsonburg, Tavistock and the farm country between them. From 50 km to 100 km is $110, and the booking form works out the exact fee from your venue address.',
      ],
    ],
  },
  '/burlington-wedding-dj': {
    path: '/burlington-wedding-dj',
    name: 'Burlington',
    photo: '/photos/dance-2.jpg',
    photoAlt:
      'Wedding guests dance together under string lights in an open-sided tent at dusk',
    accent: 'violet',
    theme: BURLINGTON_THEME,
    shortPage: true,
    evidence: true,
    evidenceReview: {
      quote:
        'Piper Dj! was incredible! They kept the party going all night and played the best track after track. Excellent communication, great music selection, and fantastic energy. If you need a DJ for your event, look no further!',
      byline: 'Nicky blogger, reviewed Oct 26, 2026 · Google review',
    },
    title: 'Burlington wedding DJ | Piper P Wedding DJ',
    description: BURLINGTON_DESCRIPTION,
    intro:
      "Burlington sits on Lake Ontario with the escarpment at its back, about 56 km from Piper's home in Brantford. Lakefront ceremonies, garden parties and big banquet halls, all in one city. Check your date in 30 seconds.",
    body: [
      'Every Burlington wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Piper builds the music around your crowd and keeps every entrance and speech on cue.',
      'Lakeside venues mean outdoor ceremonies and cocktail hours that move inside for dinner. Piper plans those moves with you ahead of time, sets up early, and sound checks each space before guests reach it.',
    ],
    travel: BURLINGTON_TRAVEL,
    nearby:
      'Burlington weddings spread from the downtown lakefront and the Royal Botanical Gardens up to golf clubs and halls in Aldershot, Tyandaga and the north end below the escarpment.',
    nearbyNote:
      'The lakefront loads differently than the north end halls, and Piper plans the drive and the load-in for your venue before the day.',
    faq: [
      [
        'Which parts of Burlington do you cover?',
        'All of it, from Aldershot and the downtown lakefront to Tyandaga and the north end. Travel is one flat fee in the 50 to 100 km band, and the booking form confirms it from your venue address.',
      ],
      [
        'Can you cover a lakefront ceremony and an indoor reception?',
        'Yes. Piper can run sound for an outdoor ceremony by the lake, then move the party inside for dinner and dancing. The moves are planned at your planning meeting, so nothing is improvised on the day.',
      ],
    ],
  },
  '/guelph-wedding-dj': {
    path: '/guelph-wedding-dj',
    name: 'Guelph',
    photo: '/photos/uplighting/uplighting-brick-wall.jpg',
    photoAlt: 'Blue and pink uplighting on a brick venue wall',
    accent: 'yellow',
    theme: GUELPH_THEME,
    shortPage: true,
    evidence: true,
    evidenceReview: {
      quote:
        'DJ Martin did an absolutely fantastic job at our wedding! He was so easy to work with from start to finish and always quick to respond to any questions we had. He made the whole process stress-free and helped make our special day even more memorable. We couldn’t have been happier with his service and would highly recommend him to anyone looking for a great DJ!',
      byline: 'Brittany Shantz, reviewed Oct 26, 2026 · Google review',
    },
    title: 'Guelph wedding DJ | Piper P Wedding DJ',
    description: GUELPH_DESCRIPTION,
    intro:
      'Guelph is the Royal City: limestone churches and civic buildings, and the Speed River running through downtown. Piper makes the trip from Brantford, about 54 km. Check your date in 30 seconds.',
    body: [
      'Every Guelph wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Piper sets up early, sound checks before guests arrive, and keeps the floor full to the last song.',
      'Guelph rooms range from stone halls downtown to barns in the farmland minutes outside the city. Piper asks about the room, the load-in and the power at the planning meeting, so the night runs clean in either one.',
    ],
    travel: GUELPH_TRAVEL,
    nearby:
      'Weddings in Guelph gather downtown in limestone halls, around the university, and on farms and barns in Puslinch and the countryside just past the city limits.',
    nearbyNote:
      'Piper covers Guelph and the Wellington County roads around it. Where your venue sits changes the drive and the load-in, and he plans for both before the day.',
    faq: [
      [
        'Which parts of Guelph do you cover?',
        'Downtown, the university area and the south end, plus barns and farms in Puslinch and the countryside around the city. Travel is one flat fee in the 50 to 100 km band, confirmed from your venue address.',
      ],
      [
        'Our ceremony and reception are in two different places. Can you cover both?',
        'Yes. Piper runs ceremony sound and the reception as one day, with the move between them planned at your planning meeting. He sets up and sound checks each space before guests reach it. A second venue is a $75 setup fee.',
      ],
    ],
  },
  '/oakville-wedding-dj': {
    path: '/oakville-wedding-dj',
    name: 'Oakville',
    photo: '/photos/uplighting/uplighting-reception-room.jpg',
    photoAlt: 'Red and blue uplighting in a reception room',
    accent: 'pink',
    theme: OAKVILLE_THEME,
    shortPage: true,
    evidence: true,
    evidenceReview: {
      quote:
        'Martin was an amazing day from start to finish. Great timing on the entrance, great crowd involvement, amazing music selection. We got married in 2024 and would definitely have Martin back for future events.',
      byline: 'Todd Munroe, reviewed Oct 13, 2026 · Google review',
    },
    title: 'Oakville wedding DJ | Piper P Wedding DJ',
    description: OAKVILLE_DESCRIPTION,
    intro:
      'Oakville is harbours and lakefront: Bronte and Oakville Harbour, tree lined streets, and wedding rooms all along the lake. Piper travels in from Brantford, about 72 km along the 403. Check your date in 30 seconds.',
    body: [
      'Every Oakville wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Clear pricing from the start, and a night that runs on schedule.',
      'Most Oakville weddings sit in golf and country clubs, estates and halls, with ceremonies on lawns by the lake. Piper arrives early, sets up for the room he is in, and sound checks before your first guest walks in.',
    ],
    travel: OAKVILLE_TRAVEL,
    nearby:
      'Weddings in Oakville spread from the Bronte and downtown harbours to Glen Abbey and the country clubs and estates in the north end, most of them a short walk or a short drive from the lake.',
    nearbyNote:
      'Piper covers all of Oakville, from Bronte Village to Glenorchy. Where your venue sits changes the drive and the load-in, and he plans for both before the day.',
    faq: [
      [
        'Which parts of Oakville do you cover?',
        'All of it, from Bronte and the downtown harbours to Glen Abbey, Glenorchy and the north end. Travel is one flat fee in the 50 to 100 km band, confirmed from your venue address.',
      ],
      [
        'Do you play golf club and estate weddings?',
        'Yes, they are most of what Oakville weddings look like. Piper plans the load-in and the room setup with you at the planning meeting, and arrives early on the day.',
      ],
    ],
  },
  '/kitchener-waterloo-wedding-dj': {
    path: '/kitchener-waterloo-wedding-dj',
    name: 'Kitchener-Waterloo',
    photo: '/photos/wedding-reception-dance.jpg',
    photoAlt:
      'A bride in a white gown dances with her guests on a floor washed in blue light',
    accent: 'violet',
    theme: KITCHENER_WATERLOO_THEME,
    shortPage: true,
    evidence: true,
    evidenceReview: {
      quote:
        'I had DJ Piper P for my 40th birthday party, DJing in between a live band. He was amazing! He brought his own booth and equipment, set up no problem, and played exactly the music I wanted (90s rock/pop punk). He was super easy to work with and arrived on time. I would highly recommend DJ Piper P for any event!',
      byline: 'Stephanie Smith, reviewed Oct 26, 2026 · Google review',
    },
    title: 'Kitchener-Waterloo wedding DJ | Piper P Wedding DJ',
    description: KITCHENER_WATERLOO_DESCRIPTION,
    intro:
      "Kitchener-Waterloo is two cities with one wedding scene: tech town energy and Canada's biggest Oktoberfest. Piper travels in from Brantford. Check your date in 30 seconds.",
    body: [
      'Every Kitchener-Waterloo wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Piper sets up early, sound checks before guests arrive, and keeps the floor full to the last song.',
      'The twin cities mix big rooms of every kind: banquet halls and event centres in Kitchener, uptown rooms and university venues in Waterloo, and barns out toward St. Jacobs and Conestoga. Piper asks about the room, the load-in and the power at the planning meeting, so the night runs clean in any of them.',
    ],
    travel: KITCHENER_WATERLOO_TRAVEL,
    nearby:
      'Weddings in Kitchener-Waterloo spread from downtown Kitchener and the Grand River to uptown Waterloo and the two campuses, with farm venues out in Woolwich and Conestoga country.',
    nearbyNote:
      'Kitchener and Waterloo run into each other, but where your venue sits still changes the drive and the load-in, and Piper plans for both before the day.',
    faq: [
      [
        'Which parts of Kitchener-Waterloo do you cover?',
        'Both cities end to end, from downtown Kitchener and the Grand River to uptown Waterloo and the campuses, plus farm venues out toward St. Jacobs and Conestoga. Travel is one flat fee in the 50 to 100 km band, confirmed from your venue address.',
      ],
      [
        'Our wedding lands on an Oktoberfest weekend. Anything we should know?',
        'Oktoberfest season is one of the busiest stretches of the year in Kitchener-Waterloo, and rooms across both cities book out early for it. Dates around it go fast, so check yours sooner rather than later.',
      ],
    ],
  },
  '/niagara-wedding-dj': {
    path: '/niagara-wedding-dj',
    name: 'Niagara',
    photo: '/photos/dance.jpg',
    photoAlt:
      'Guests in evening dress dance across a parquet floor in a candlelit ballroom',
    accent: 'yellow',
    theme: NIAGARA_THEME,
    shortPage: true,
    title: 'Niagara wedding DJ | Piper P Wedding DJ',
    description: NIAGARA_DESCRIPTION,
    intro:
      'Niagara is wine country: vineyards under the escarpment, winery barns and patios, and the historic hotels of Niagara-on-the-Lake, with the Falls down the road. Piper travels in from Brantford and has played rooms across the region. Check your date in 30 seconds.',
    body: [
      'Every Niagara wedding starts with one planning meeting, your must-play and do-not-play lists, and a timeline confirmed in writing. Piper sets up early, sound checks before guests arrive, and keeps the floor full to the last song.',
      'Niagara rooms run from a restored stone church on a brewery estate to ballrooms in Niagara-on-the-Lake and big halls in the Falls. Ceremonies often sit outside among the vines, with dinner and dancing inside. Piper plans those moves with you at the planning meeting, and asks about power, load-in and the rain plan before the day.',
    ],
    travel: NIAGARA_TRAVEL,
    nearby:
      'Weddings in Niagara spread from the Benchlands under the escarpment, through Beamsville, Vineland and Jordan, to St. Catharines, Wainfleet, Niagara Falls and Niagara-on-the-Lake. Winery barns, estates and hotel ballrooms sit all through wine country.',
    nearbyNote:
      'Niagara is a wide region, and where your venue sits changes the drive more than anywhere else Piper plays. He plans the route and the load-in for your venue before the day.',
    venues: ['Kehoe & Kin', 'Fieldstone at Bench', 'White Oaks Resort & Spa'],
    venueLine:
      'Rooms he has played in Niagara. If your venue is one of those, he already knows the layout and the load-in. If it is new to him, he arrives early and sound checks before your first guest walks in.',
    faq: [
      [
        'Have you played our Niagara venue?',
        'He has played Kehoe & Kin in Wainfleet, Fieldstone at Bench in Beamsville and White Oaks Resort & Spa in Niagara-on-the-Lake. If your venue is new to him, he arrives early, sound checks before guests arrive, and plans the load-in with you at the planning meeting.',
      ],
      [
        'Our ceremony is outside at a winery. Can you cover it?',
        'Yes. Piper can run sound for an outdoor ceremony among the vines, then move the party inside for dinner and dancing. The moves are planned at your planning meeting, so nothing is improvised on the day.',
      ],
    ],
  },
}

export const TOWN_LIST: Town[] = Object.values(TOWNS)
