import { DEFAULT_WORDING } from './invite-words.ts'
import type { RsvpWedding } from './model.ts'

const SAMPLE: RsvpWedding = {
  slug: 'sarah-and-michael',
  previousSlugs: [],
  partnerOne: 'Sarah',
  partnerTwo: 'Michael',
  email: 'sarah.m@example.com',
  partnerEmail: '',
  eventDate: '2027-06-12',
  venue: 'The Glenhyrst Gardens, Brantford ON',
  address: '20 Ava Rd, Brantford ON',
  deadline: '2027-05-08',
  catererDeadline: '2027-05-15',
  accessMode: 'code',
  inviteCode: 'SM2027',
  showContact: true,
  contactPhone: '519-555-0142',
  autoRemind: true,
  priceCents: 0,
  priceKind: 'piper',
  paid: true,
  theme: 'dark',
  template: 'ivory',
  photo: null,
  tint: 0,
  emailTheme: 'ivory',
  emailBorder: 'none',
  wording: { ...DEFAULT_WORDING },
  monogram: true,
  envelope: true,
  bookingSlug: '',
  photoAlbumUrl: '',
  registryUrl: '',
  replyEmail: 'sarah.m@example.com',
  sample: true,
  rescue: false,
  notes: [
    'Step-free route from parking to every space; seating on request',
    'Lawn ceremony — block heels recommended',
    'Room block at the Best Western until May 1',
    'Registry · Travel · FAQ',
  ],
  schedule: [
    {
      name: 'Ceremony',
      time: '4:00 PM',
      place: 'Rose Garden',
      note: 'Outdoor',
    },
    { name: 'Cocktails', time: '5:00 PM', place: 'Terrace', note: '' },
    {
      name: 'Reception & dancing',
      time: '6:30 PM – 1:00 AM',
      place: 'Coach House',
      note: '',
    },
  ],
  events: [
    {
      id: 'ceremony',
      name: 'Ceremony & reception',
      dateLabel: 'Saturday, June 12, 2027',
      time: '4:00 PM',
      location: 'Rose Garden',
      note: 'Outdoor',
      enabled: true,
      asksMeal: true,
      hidden: false,
    },
    {
      id: 'brunch',
      name: 'Sunday brunch',
      dateLabel: 'Sunday, June 13, 2027',
      time: '11:00 AM',
      location: 'The Glenhyrst Gardens',
      note: '',
      enabled: true,
      asksMeal: false,
      hidden: false,
    },
    {
      id: 'rehearsal',
      name: 'Rehearsal dinner',
      dateLabel: 'Friday, June 11, 2027',
      time: '7:00 PM',
      location: 'Coach House',
      note: 'Hidden from other guests',
      enabled: true,
      asksMeal: true,
      hidden: true,
    },
  ],
  parties: [
    {
      id: 'miller',
      name: 'The Miller Family',
      email: 'liz.miller@example.com',
      note: "Can't wait to celebrate you two!",
      token: 'miller',
      lastRepliedAt: '2026-10-11T22:00:00.000Z',
      phoneReply: false,
      isTest: false,
      replyOverwroteHandMarkAt: '',
      handMarkSnapshot: null,
      lateReplyAt: '',
      replyRevision: 0,
      draftReply: null,
      seatingNote: '',
      gettingHome: '',
      plusOneAllowed: true,
      eventIds: ['ceremony', 'brunch'],
      guests: [
        {
          id: 'liz',
          firstName: 'Elizabeth',
          lastName: 'Miller',
          altNames: ['Liz'],
          isChild: false,
          isPlusOne: false,
          plusOneAllowed: true,
          plusOneOf: '',
          replies: { ceremony: 'attending', brunch: 'attending' },
          meal: 'Wild salmon',
          dietary: ['Gluten-free'],
          dietaryNote: '',
          songTitle: 'September',
          songArtist: 'Earth, Wind & Fire',
        },
        {
          id: 'david',
          firstName: 'David',
          lastName: 'Miller',
          altNames: [],
          isChild: false,
          isPlusOne: false,
          plusOneAllowed: false,
          plusOneOf: '',
          replies: { ceremony: 'attending', brunch: 'declined' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          songTitle: '',
          songArtist: '',
        },
        {
          id: 'nora',
          firstName: 'Nora',
          lastName: 'Miller',
          altNames: [],
          isChild: true,
          isPlusOne: false,
          plusOneAllowed: false,
          plusOneOf: '',
          replies: { ceremony: 'declined', brunch: 'pending' },
          meal: '',
          dietary: [],
          dietaryNote: '',
          songTitle: '',
          songArtist: '',
        },
        {
          id: 'jordan',
          firstName: 'Jordan',
          lastName: 'Lee',
          altNames: [],
          isChild: false,
          isPlusOne: true,
          plusOneAllowed: false,
          plusOneOf: 'liz',
          replies: { ceremony: 'attending', brunch: 'pending' },
          meal: 'Vegetarian risotto',
          dietary: ['Vegetarian'],
          dietaryNote: '',
          songTitle: 'Dancing Queen',
          songArtist: 'ABBA',
        },
      ],
    },
    {
      id: 'okafor',
      name: 'Okafor, Chidi & Ada',
      email: 'ada@example.com',
      note: '',
      token: 'okafor',
      lastRepliedAt: '2026-10-11T20:00:00.000Z',
      phoneReply: false,
      isTest: false,
      replyOverwroteHandMarkAt: '',
      handMarkSnapshot: null,
      lateReplyAt: '',
      replyRevision: 0,
      draftReply: null,
      seatingNote: '',
      gettingHome: '',
      plusOneAllowed: false,
      eventIds: ['ceremony'],
      guests: [
        {
          id: 'chidi',
          firstName: 'Chidi',
          lastName: 'Okafor',
          altNames: [],
          isChild: false,
          isPlusOne: false,
          plusOneAllowed: false,
          plusOneOf: '',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          songTitle: '',
          songArtist: '',
        },
        {
          id: 'ada',
          firstName: 'Ada',
          lastName: 'Okafor',
          altNames: [],
          isChild: false,
          isPlusOne: false,
          plusOneAllowed: false,
          plusOneOf: '',
          replies: { ceremony: 'attending' },
          meal: 'Wild salmon',
          dietary: [],
          dietaryNote: '',
          songTitle: 'September',
          songArtist: 'Earth, Wind & Fire',
        },
      ],
    },
    {
      id: 'thompson',
      name: 'Thompson, William',
      email: 'william@example.com',
      note: '',
      token: 'thompson',
      lastRepliedAt: '',
      phoneReply: false,
      isTest: false,
      replyOverwroteHandMarkAt: '',
      handMarkSnapshot: null,
      lateReplyAt: '',
      replyRevision: 0,
      draftReply: null,
      seatingNote: '',
      gettingHome: '',
      plusOneAllowed: true,
      eventIds: ['ceremony'],
      guests: [
        {
          id: 'william',
          firstName: 'William',
          lastName: 'Thompson',
          altNames: ['Bill', 'Will'],
          isChild: false,
          isPlusOne: false,
          plusOneAllowed: false,
          plusOneOf: '',
          replies: {},
          meal: '',
          dietary: [],
          dietaryNote: '',
          songTitle: '',
          songArtist: '',
        },
      ],
    },
    {
      id: 'rose',
      name: 'Rose Harrington',
      email: '',
      note: '',
      token: 'rose',
      lastRepliedAt: '2026-10-10T15:00:00.000Z',
      phoneReply: true,
      isTest: false,
      replyOverwroteHandMarkAt: '',
      handMarkSnapshot: null,
      lateReplyAt: '',
      replyRevision: 0,
      draftReply: null,
      seatingNote: '',
      gettingHome: '',
      plusOneAllowed: false,
      eventIds: ['ceremony'],
      guests: [
        {
          id: 'grandma',
          firstName: 'Rose',
          lastName: 'Harrington',
          altNames: ['Grandma Rose'],
          isChild: false,
          isPlusOne: false,
          plusOneAllowed: false,
          plusOneOf: '',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          songTitle: 'Wagon Wheel',
          songArtist: 'Darius Rucker',
        },
      ],
    },
  ],
  questions: [
    {
      id: 'dinner',
      eventId: 'ceremony',
      label: 'Dinner',
      type: 'choice',
      audience: 'adults',
      required: true,
      options: ['Prime rib', 'Wild salmon', 'Vegetarian risotto'],
    },
    {
      id: 'dietary',
      eventId: 'ceremony',
      label: 'Dietary needs',
      type: 'pills',
      audience: 'attending',
      required: false,
      options: ['Gluten-free', 'Vegetarian', 'Nut allergy', 'Dairy-free'],
    },
    {
      id: 'song',
      eventId: 'ceremony',
      label: 'What song gets you on the dance floor?',
      type: 'song',
      audience: 'attending',
      required: false,
      options: [],
    },
  ],
  songStatus: {
    'september|earth wind fire': 'must',
    'dancing queen|abba': 'must',
  },
  signInToken: '',
  signInExpires: '',
  remindedOn: '',
  remindedIds: [],
  remindedManualAt: '',
  invitedAllAt: '',
  lastCatererExportAt: '',
  countsLockedAt: '',
  deadlineSummaryOn: '',
  guestListDeletedOn: '',
  guestListReminderOn: '',
  version: 1,
  lastSaveId: '',
}

export function sampleWedding(): RsvpWedding {
  return structuredClone(SAMPLE)
}

/**
 * Review fixtures: states the live sample cannot show, with their dates
 * pinned so the state holds on any day the local build is opened after
 * October 2026. Each is a separate wedding the desk can create on demand
 * (see ensureFixtureRsvp), so the review screenshots can be taken from the
 * real portal: sign in as the fixture couple from the desk list.
 */

/** (a) Guests added, almost nobody has replied — the waiting state. */
export function waitingWedding(): RsvpWedding {
  const wedding = sampleWedding()
  wedding.slug = 'alex-and-jordan-waiting'
  wedding.partnerOne = 'Alex'
  wedding.partnerTwo = 'Jordan'
  for (const party of wedding.parties) {
    if (party.id === 'miller') continue // one reply in, the rest waiting
    party.lastRepliedAt = ''
    party.phoneReply = false
    for (const guest of party.guests) guest.replies = {}
  }
  return wedding
}

/** (b) The RSVP deadline (Oct 1, 2026) has passed; one party never replied. */
export function pastDeadlineWedding(): RsvpWedding {
  const wedding = sampleWedding()
  wedding.slug = 'alex-and-jordan-deadline'
  wedding.partnerOne = 'Alex'
  wedding.partnerTwo = 'Jordan'
  wedding.eventDate = '2026-11-14'
  wedding.deadline = '2026-10-01'
  wedding.catererDeadline = '2026-10-29'
  return wedding
}

/**
 * (c) The day after the wedding (Oct 10, 2026): the portal is read-only
 * and the guest page has closed. The pinned date is the date override —
 * every screen works out its state from today against these dates.
 */
export function dayAfterWedding(): RsvpWedding {
  const wedding = sampleWedding()
  wedding.slug = 'alex-and-jordan-after'
  wedding.partnerOne = 'Alex'
  wedding.partnerTwo = 'Jordan'
  wedding.eventDate = '2026-10-10'
  wedding.deadline = '2026-09-19'
  wedding.catererDeadline = '2026-09-26'
  return wedding
}

export const FIXTURE_SLUGS = {
  waiting: 'alex-and-jordan-waiting',
  deadline: 'alex-and-jordan-deadline',
  after: 'alex-and-jordan-after',
} as const

export type RsvpFixtureKind = keyof typeof FIXTURE_SLUGS

export function fixtureWedding(kind: RsvpFixtureKind): RsvpWedding {
  if (kind === 'waiting') return waitingWedding()
  if (kind === 'deadline') return pastDeadlineWedding()
  return dayAfterWedding()
}
