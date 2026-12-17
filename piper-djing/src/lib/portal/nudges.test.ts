import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning, planningFromUnknown } from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import {
  anniversaryBlock,
  anniversaryDate,
  anniversaryDue,
  anniversaryLetter,
  anniversarySongs,
  daysBetween,
  finishDate,
  hasAnniversarySongs,
  midwayBlock,
  midwayDate,
  midwayDue,
  midwayLetter,
  nudgeBlock,
  nudgeDue,
  nudgeLetter,
} from './nudges.ts'
import type {
  AnniversaryCouple,
  AnniversarySongs,
  MidwayCouple,
  NudgeCouple,
  NudgeStep,
} from './nudges.ts'

const couple = (over: Partial<NudgeCouple> = {}): NudgeCouple => ({
  status: 'booked',
  sample: false,
  email: 'pat@example.com',
  eventDate: '2026-12-12',
  planning: { dueDate: '', planLocked: false },
  percent: 20,
  ...over,
})

const letterFor = (step: NudgeStep, over: { answered?: number } = {}) =>
  nudgeLetter({
    partnerOne: 'Pat',
    partnerTwo: 'Sam',
    eventDate: '2026-12-12',
    link: 'https://piperpweddingdj.services/c/abc',
    due: { step, finish: '2026-12-07', days: 10 },
    answered: over.answered ?? 10,
    total: 38,
    percent: 26,
    next: 'First dance',
  })

describe('plan reminders', () => {
  it('finish date is always 5 days before the wedding', () => {
    assert.equal(finishDate({ dueDate: '' }, '2026-12-12'), '2026-12-07')
    assert.equal(finishDate({ dueDate: '2026-11-30' }, '2026-12-12'), '2026-12-07')
    assert.equal(daysBetween('2026-10-15', '2026-10-14'), -1)
  })

  it('three steps, anchored to the wedding date, nothing past finish-by', () => {
    // Days are counted back from the finish-by date (wedding minus 5 days):
    // 9 weeks before the wedding is 58, 3 weeks before is 16, and 10 days
    // before the plan locks is 10. Each window runs to the next step's day.
    const due = (today: string) => nudgeDue(couple(), today)?.step ?? null
    assert.equal(due('2026-10-09'), null) // 59 days out: too early
    assert.equal(due('2026-10-10'), 'nine-weeks') // the wedding minus 63 days
    assert.equal(due('2026-11-01'), 'nine-weeks') // catch-up window
    assert.equal(due('2026-11-21'), 'three-weeks') // the wedding minus 21 days
    assert.equal(due('2026-11-26'), 'three-weeks') // catch-up window
    assert.equal(due('2026-11-27'), 'lock-warning') // the wedding minus 15 days
    assert.equal(due('2026-12-07'), 'lock-warning') // the finish-by day itself
    assert.equal(due('2026-12-08'), null) // past finish-by: nothing, ever
    assert.equal(due('2026-12-09'), null)
  })

  it('only booked, real, unfinished, unlocked couples with an email', () => {
    const today = '2026-11-01' // finish 2026-12-07 is 36 days out
    assert.deepEqual(nudgeDue(couple(), today), { step: 'nine-weeks', finish: '2026-12-07', days: 36 })
    assert.equal(nudgeBlock(couple({ sample: true }), today), 'Test booking')
    assert.equal(nudgeBlock(couple({ status: 'hold' }), today), 'Not booked yet')
    assert.equal(nudgeBlock(couple({ percent: 100 }), today), 'Plan finished')
    assert.equal(nudgeBlock(couple({ email: '' }), today), 'No email on file')
    assert.equal(nudgeBlock(couple({ planning: { dueDate: '', planLocked: true } }), today), 'Plan locked')
    assert.equal(nudgeBlock(couple(), '2026-09-01'), 'More than 9 weeks to go')
    assert.equal(nudgeBlock(couple(), '2026-12-12'), 'Wedding has passed')
  })

  it('the letters keep the guidance, the link and the wedding date', () => {
    const letter = letterFor('nine-weeks')
    assert.equal(letter.subject, 'A gentle reminder about your music plan')
    assert.match(letter.text, /^Hello Pat and Sam,/)
    assert.match(letter.text, /Please finish it by 7 December 2026/)
    assert.match(letter.text, /Next up: First dance\./)
    assert.match(letter.text, /Open your plan: https:\/\/piperpweddingdj\.services\/c\/abc/)
    assert.match(letter.text, /Wedding date: 12 December 2026/)
    const fresh = letterFor('nine-weeks', { answered: 0 })
    assert.match(fresh.text, /haven't started your music plan yet\./)
    assert.equal(fresh.subject, 'A gentle reminder about your music plan')
    const noNext = nudgeLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      eventDate: '2026-12-12',
      link: 'x',
      due: { step: 'three-weeks', finish: '2026-12-07', days: 16 },
      answered: 5,
      total: 38,
      percent: 13,
      next: '',
    })
    assert.doesNotMatch(noNext.text, /Next up/)
    assert.equal(noNext.subject, 'Your music plan: three weeks to go')
  })

  it('the lock-warning letter names the day the plan locks', () => {
    const letter = letterFor('lock-warning')
    assert.equal(letter.subject, 'Your music plan locks soon')
    assert.match(letter.text, /Your plan locks on 7 December 2026/)
    assert.match(letter.text, /five days before your wedding/)
  })

  it('no letter states progress or mentions money', () => {
    for (const step of ['nine-weeks', 'three-weeks', 'lock-warning'] as NudgeStep[]) {
      for (const answered of [0, 10]) {
        const letter = letterFor(step, { answered })
        assert.doesNotMatch(letter.text, /%/, `${step} letter has a percentage`)
        assert.doesNotMatch(letter.text, /answered/, `${step} letter counts answers`)
        assert.doesNotMatch(letter.text, /questions left/, `${step} letter counts questions`)
        assert.doesNotMatch(letter.subject, /questions left/, `${step} subject counts questions`)
        assert.doesNotMatch(
          `${letter.subject} ${letter.text}`,
          /\$|owing|invoice|balance|payment|money/i,
          `${step} letter mentions money`,
        )
      }
    }
  })
})

describe('mid-way touch', () => {
  // Booked 1 September 2026 for a 5 June 2027 wedding: halfway is
  // 17 January 2027, and the nine-weeks plan reminder window opens
  // 3 April 2027 (63 days before the wedding).
  const midwayCouple = (over: Partial<MidwayCouple> = {}): MidwayCouple => ({
    ...couple({ eventDate: '2027-06-05' }),
    bookedOn: '2026-09-01',
    ...over,
  })

  it('halfway is the middle day between booking and wedding', () => {
    assert.equal(midwayDate('2026-09-01', '2027-06-05'), '2027-01-17')
    assert.equal(midwayDate('2026-11-25', '2027-10-30'), '2027-05-13')
    assert.equal(midwayDate('', '2027-06-05'), null)
    assert.equal(midwayDate('not-a-date', '2027-06-05'), null)
    assert.equal(midwayDate('2027-06-05', '2027-06-05'), null)
    assert.equal(midwayDate('2027-06-06', '2027-06-05'), null)
  })

  it('fires at the halfway point and catches up until the plan reminders open', () => {
    const due = (today: string) => midwayDue(midwayCouple(), today)
    assert.equal(due('2027-01-16'), null) // the day before halfway
    assert.deepEqual(due('2027-01-17'), {
      step: 'midway',
      finish: '2027-01-17',
      days: 0,
    })
    // The claim key (the halfway date) never moves, so the step can only
    // ever be claimed once, however long the catch-up window runs.
    assert.equal(due('2027-03-15')?.finish, '2027-01-17')
    assert.equal(due('2027-04-02')?.step, 'midway') // last catch-up day
    assert.equal(due('2027-04-03'), null) // nine-weeks window has opened
    assert.equal(
      midwayBlock(midwayCouple(), '2027-01-16'),
      'Halfway point still to come',
    )
    assert.equal(
      midwayBlock(midwayCouple(), '2027-04-03'),
      'Plan reminders have started',
    )
  })

  it('targets the same couples as the plan reminders, plus a booked date', () => {
    const today = '2027-02-01' // inside the mid-way window
    assert.equal(midwayDue(midwayCouple(), today)?.step, 'midway')
    assert.equal(midwayBlock(midwayCouple({ bookedOn: '' }), today), 'No booked date on file')
    assert.equal(midwayBlock(midwayCouple({ sample: true }), today), 'Test booking')
    assert.equal(midwayBlock(midwayCouple({ status: 'hold' }), today), 'Not booked yet')
    assert.equal(midwayBlock(midwayCouple({ percent: 100 }), today), 'Plan finished')
    assert.equal(
      midwayBlock(midwayCouple({ planning: { dueDate: '', planLocked: true } }), today),
      'Plan locked',
    )
    assert.equal(midwayBlock(midwayCouple({ email: '' }), today), 'No email on file')
    assert.equal(midwayBlock(midwayCouple(), '2027-06-05'), 'Wedding has passed')
  })

  it('the letter is the approved check-in, with the automated line after the greeting', () => {
    const letter = midwayLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      venueName: "River's Edge",
      eventDate: '2027-06-05',
    })
    assert.equal(letter.subject, 'Just checking in')
    assert.match(
      letter.text,
      /^Hi Pat and Sam,\n\nThis is a gentle automated reminder\.\n\nJust checking in from my side/,
    )
    assert.match(
      letter.text,
      /your day at River's Edge on 5 June 2027 is getting closer, and I'm looking forward to it\./,
    )
    assert.match(letter.text, /No homework and nothing you need to do\./)
    assert.match(
      letter.text,
      /All the best,\nMartin\nDJ Piper P — Piper P Wedding DJ\nInstagram: @dj_piperp$/,
    )
    const noVenue = midwayLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      venueName: '',
      eventDate: '2027-06-05',
    })
    assert.match(noVenue.text, /your day on 5 June 2027 is getting closer/)
  })

  it('the letter never mentions money or plan progress', () => {
    const letter = midwayLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      venueName: "River's Edge",
      eventDate: '2027-06-05',
    })
    assert.doesNotMatch(
      `${letter.subject} ${letter.text}`,
      /\$|owing|invoice|balance|payment|money/i,
    )
    assert.doesNotMatch(letter.text, /%/)
    assert.doesNotMatch(letter.text, /answered/)
    assert.doesNotMatch(letter.text, /questions left/)
  })
})

describe('anniversary playlist', () => {
  const seed: PlanningSeed = {
    coupleNames: 'Pat and Sam',
    email: 'pat@example.com',
    phone: '',
    weddingDate: '2026-06-05',
    venueName: '',
  }
  const someSongs: AnniversarySongs = {
    firstDance: { song: 'At Last', artist: 'Etta James' },
    moments: [],
    dance: [{ song: 'September', artist: 'Earth, Wind & Fire' }],
  }
  const noSongs: AnniversarySongs = { firstDance: null, moments: [], dance: [] }
  // Married 5 June 2026; the first anniversary is 5 June 2027.
  const optedIn = (over: Partial<AnniversaryCouple> = {}): AnniversaryCouple => ({
    status: 'booked',
    sample: false,
    email: 'pat@example.com',
    eventDate: '2026-06-05',
    optedIn: true,
    songs: someSongs,
    ...over,
  })

  it('the opt-in defaults off and only a plain Yes or No is stored', () => {
    assert.equal(blankPlanning(seed).anniversaryPlaylist, '')
    assert.equal(planningFromUnknown({}, seed).anniversaryPlaylist, '')
    assert.equal(
      planningFromUnknown({ anniversaryPlaylist: 'Yes' }, seed)
        .anniversaryPlaylist,
      'Yes',
    )
    assert.equal(
      planningFromUnknown({ anniversaryPlaylist: 'No' }, seed)
        .anniversaryPlaylist,
      'No',
    )
    assert.equal(
      planningFromUnknown({ anniversaryPlaylist: 'Maybe' }, seed)
        .anniversaryPlaylist,
      '',
    )
    assert.equal(
      anniversaryBlock(optedIn({ optedIn: false }), '2027-06-05'),
      'Not opted in',
    )
  })

  it('the anniversary is the wedding date one year on; 29 February lands on 28 February', () => {
    assert.equal(anniversaryDate('2026-06-05'), '2027-06-05')
    assert.equal(anniversaryDate('2027-12-31'), '2028-12-31')
    // Leap-day weddings: the anniversary is 28 February, never 1 March.
    assert.equal(anniversaryDate('2028-02-29'), '2029-02-28')
    assert.equal(anniversaryDate('2024-02-29'), '2025-02-28')
    assert.equal(anniversaryDate(''), '')
    assert.equal(anniversaryDate('June 5, 2026'), '')
  })

  it('fires on the day and catches up for a week, with a claim key that never moves', () => {
    const due = (today: string) => anniversaryDue(optedIn(), today)
    assert.equal(due('2027-06-04'), null) // the day before
    assert.deepEqual(due('2027-06-05'), {
      step: 'anniversary',
      finish: '2027-06-05',
      days: 0,
    })
    // The finish (the claim key) is the anniversary date itself on every
    // day of the window, so the step can only ever be claimed once.
    assert.equal(due('2027-06-09')?.finish, '2027-06-05')
    assert.equal(due('2027-06-12')?.finish, '2027-06-05') // last catch-up day
    assert.equal(due('2027-06-13'), null) // a week on: too late
    assert.equal(
      anniversaryBlock(optedIn(), '2027-06-04'),
      'Anniversary still to come',
    )
    assert.equal(
      anniversaryBlock(optedIn(), '2027-06-13'),
      'Anniversary has passed',
    )
  })

  it('only booked, real, opted-in couples with an email and songs recorded', () => {
    const today = '2027-06-05' // the anniversary itself
    assert.equal(anniversaryDue(optedIn(), today)?.step, 'anniversary')
    assert.equal(anniversaryBlock(optedIn({ sample: true }), today), 'Test booking')
    assert.equal(anniversaryBlock(optedIn({ status: 'hold' }), today), 'Not booked yet')
    assert.equal(anniversaryBlock(optedIn({ email: '' }), today), 'No email on file')
    assert.equal(
      anniversaryBlock(optedIn({ songs: noSongs }), today),
      'No songs recorded',
    )
    assert.equal(hasAnniversarySongs(noSongs), false)
    assert.equal(hasAnniversarySongs(someSongs), true)
  })

  it('pulls the first dance, the moments and the dance songs from the plan', () => {
    const planning = blankPlanning(seed)
    const row = (key: string) =>
      planning.timeline.find((item) => item.presetKey === key)!
    row('first-dance').song = 'At Last'
    row('first-dance').artist = 'Etta James'
    row('entrance-couple').song = 'Signed, Sealed, Delivered'
    row('entrance-couple').artist = 'Stevie Wonder'
    row('open-dance').song = 'September'
    row('open-dance').artist = 'Earth, Wind & Fire'
    planning.mustPlayItems = [
      // The first dance again: it is not listed twice.
      { song: 'At Last', artist: 'Etta James', link: '' },
      { song: 'Shout', artist: 'The Isley Brothers', link: '' },
    ]
    const songs = anniversarySongs(planning)
    assert.deepEqual(songs.firstDance, { song: 'At Last', artist: 'Etta James' })
    assert.deepEqual(songs.moments, [
      {
        label: 'Grand entrance: the couple',
        song: 'Signed, Sealed, Delivered',
        artist: 'Stevie Wonder',
      },
    ])
    assert.deepEqual(songs.dance, [
      { song: 'September', artist: 'Earth, Wind & Fire' },
      { song: 'Shout', artist: 'The Isley Brothers' },
    ])
    assert.equal(hasAnniversarySongs(anniversarySongs(blankPlanning(seed))), false)
  })

  it('wishlist songs (guest arrival, cocktail hour) stay out', () => {
    const planning = blankPlanning(seed)
    const row = (key: string) =>
      planning.timeline.find((item) => item.presetKey === key)!
    row('guest-arrival').song = "You're Still the One"
    row('guest-arrival').artist = 'Shania Twain'
    row('cocktail-hour').song = 'Blue in Green'
    row('cocktail-hour').artist = 'Miles Davis'
    row('first-dance').song = 'At Last'
    row('first-dance').artist = 'Etta James'
    const songs = anniversarySongs(planning)
    assert.deepEqual(songs.moments, [])
    assert.deepEqual(songs.dance, [])
    assert.deepEqual(songs.firstDance, {
      song: 'At Last',
      artist: 'Etta James',
    })
  })

  it("parent dances print under First/Second with no dancers' names", () => {
    const planning = blankPlanning(seed)
    const row = (key: string) =>
      planning.timeline.find((item) => item.presetKey === key)!
    row('mother-son').song = 'My Wish'
    row('mother-son').artist = 'Rascal Flatts'
    row('mother-son').people = 'Bride & Dad'
    row('father-daughter').song = 'Have I Told You Lately'
    row('father-daughter').artist = 'Rod Stewart'
    row('father-daughter').people = 'Groom & Mum'
    const songs = anniversarySongs(planning)
    assert.deepEqual(
      songs.moments.map((moment) => moment.label),
      ['First parent dance', 'Second parent dance'],
    )
    const letter = anniversaryLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      eventDate: '2026-06-05',
      songs,
    })
    assert.doesNotMatch(letter.text, /Bride & Dad|Groom & Mum/)
    assert.doesNotMatch(letter.text, /mother\/son|father\/daughter/i)
  })

  it('the letter is the keepsake: their songs, no prices, no pitch', () => {
    const letter = anniversaryLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      eventDate: '2026-06-05',
      songs: someSongs,
    })
    assert.equal(
      letter.subject,
      'Happy anniversary — your playlist from the night',
    )
    assert.match(
      letter.text,
      /^Hi Pat and Sam,\n\nThis is a gentle automated reminder\.\n\nHappy anniversary/,
    )
    assert.match(letter.text, /Your first dance:\n"At Last" — Etta James/)
    assert.match(letter.text, /On the dance floor:\n"September" — Earth, Wind & Fire/)
    assert.doesNotMatch(letter.text, /The moments:/) // an empty section is omitted
    assert.match(
      letter.text,
      /If a friend of yours gets engaged, you know where to find me\./,
    )
    assert.match(
      letter.text,
      /All the best,\nMartin\nDJ Piper P — Piper P Wedding DJ\nInstagram: @dj_piperp$/,
    )
    assert.doesNotMatch(
      `${letter.subject} ${letter.text}`,
      /\$|invoice|balance|payment|book now|discount/i,
    )
    const momentsOnly = anniversaryLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      eventDate: '2026-06-05',
      songs: {
        firstDance: null,
        moments: [{ label: 'Last dance', song: 'Closing Time', artist: 'Semisonic' }],
        dance: [],
      },
    })
    assert.doesNotMatch(momentsOnly.text, /Your first dance:/)
    assert.match(momentsOnly.text, /The moments:\nLast dance: "Closing Time" — Semisonic/)
    assert.doesNotMatch(momentsOnly.text, /On the dance floor:/)
  })
})

describe('gentle automated line', () => {
  it('every letter says it is a gentle automated reminder, right after the greeting', () => {
    for (const step of ['nine-weeks', 'three-weeks', 'lock-warning'] as NudgeStep[]) {
      const letter = letterFor(step)
      assert.match(
        letter.text,
        /^Hello Pat and Sam,\n\nThis is a gentle automated reminder\.\n\n/,
        `${step} letter opens with the gentle automated line`,
      )
    }
  })
})
