import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import { confirmationEmail } from './emails.ts'
import type { LookupResult, RsvpParty } from './model.ts'
import {
  PIPER_RSVP_CENTS,
  STANDALONE_RSVP_CENTS,
  applyHousehold,
  bookingForWedding,
  autoRemindToggle,
  applyPartyDraft,
  calendarIcs,
  catererCsv,
  codesMatch,
  csvCell,
  coupleReplyAddress,
  coupleSlug,
  findParty,
  foldName,
  guestPhotosIncluded,
  invitedEvents,
  isPastDeadline,
  noteLookup,
  overviewStats,
  partiesToRemind,
  partiesWaiting,
  parseWedding,
  photoAlbumHref,
  portalSlugForWedding,
  quoteRsvp,
  registryHref,
  renameSlugProblem,
  rsvpPath,
  songRows,
  splitSong,
} from './model.ts'

function found(result: LookupResult): RsvpParty {
  if (!result.ok) throw new Error(result.reason)
  return result.party
}

function missed(result: LookupResult): string {
  if (result.ok) throw new Error('expected no match')
  return result.reason
}

describe('rsvp price and link', () => {
  it('is free for a paid Piper couple and $40 for everyone else', () => {
    const bookings = [
      {
        email: 'Cobi@example.com',
        sample: false,
        status: 'booked',
        receivedCents: 40000,
      },
      {
        email: 'open@example.com',
        sample: false,
        status: 'open',
        receivedCents: 0,
      },
      {
        email: 'sample@example.com',
        sample: true,
        status: 'booked',
        receivedCents: 40000,
      },
    ]
    assert.deepEqual(quoteRsvp('cobi@example.com', bookings), {
      cents: PIPER_RSVP_CENTS,
      kind: 'piper',
    })
    assert.equal(
      quoteRsvp('open@example.com', bookings).cents,
      STANDALONE_RSVP_CENTS,
    )
    assert.equal(
      quoteRsvp('sample@example.com', bookings).cents,
      STANDALONE_RSVP_CENTS,
    )
    assert.equal(quoteRsvp('new@example.com', bookings).kind, 'standalone')
  })

  it('emails a confirmed RSVP to the couple, not the sign-in address', () => {
    const wedding = sampleWedding()
    wedding.replyEmail = ''
    wedding.email = 'piperpweddingdj@gmail.com'
    assert.equal(coupleReplyAddress(wedding, []), '')
    const saved = parseWedding(
      JSON.parse(JSON.stringify({ ...sampleWedding(), replyEmail: undefined })),
      wedding.slug,
    )
    assert.equal(saved?.replyEmail, '')
    wedding.replyEmail = 'mark@example.com'
    assert.equal(coupleReplyAddress(wedding, []), 'mark@example.com')
    wedding.replyEmail = ''
    assert.equal(
      coupleReplyAddress(wedding, [
        {
          partnerOne: 'Michael',
          partnerTwo: 'Sarah',
          eventDate: wedding.eventDate,
          email: 'couple@example.com',
          sample: false,
          slug: 'a-booking',
        },
      ]),
      'couple@example.com',
    )
    assert.equal(
      coupleReplyAddress(wedding, [
        {
          partnerOne: 'Sarah',
          partnerTwo: 'Michael',
          eventDate: '2020-01-01',
          email: 'other@example.com',
          sample: false,
          slug: 'a-booking',
        },
        {
          partnerOne: 'Sarah',
          partnerTwo: 'Michael',
          eventDate: wedding.eventDate,
          email: 'sample@example.com',
          sample: true,
          slug: 'a-booking',
        },
      ]),
      '',
    )
  })

  it('starts the public link with RSVP', () => {
    const slug = coupleSlug('Sarah', 'Michael')
    assert.equal(slug, 'sarah-and-michael')
    assert.equal(rsvpPath(slug), '/rsvp/sarah-and-michael')
    assert.equal(rsvpPath(slug).startsWith('/rsvp'), true)
    assert.equal(rsvpPath(slug).includes('/w/'), false)
  })
})

describe('rsvp lookup', () => {
  it('returns one party for an exact or alternate name and never a list', () => {
    const wedding = sampleWedding()
    const liz = found(findParty(wedding, 'liz', 'miller'))
    assert.equal(liz.name, 'The Miller Family')
    const bill = found(findParty(wedding, 'Bill', 'Thompson'))
    assert.equal(bill.id, 'thompson')
    assert.equal(findParty(wedding, 'Bill', 'Thomson').ok, false)
    assert.equal(missed(findParty(wedding, 'L', 'Miller')), 'short')
    assert.equal(findParty(wedding, 'Willi', 'Thompson').ok, false)
    const grandma = findParty(wedding, 'Grandma', 'Rose')
    assert.equal(grandma.ok, true)
    const jose = sampleWedding()
    const first = jose.parties[0]
    assert.ok(first)
    first.guests[0].firstName = 'José'
    first.guests[0].lastName = 'García'
    assert.equal(findParty(jose, 'Jose', 'Garcia').ok, true)
    const copy = sampleWedding()
    copy.parties.push({
      ...structuredClone(copy.parties[1]),
      id: 'other',
      token: 'other',
      name: 'Other',
    })
    assert.equal(findParty(copy, 'Ada', 'Okafor').ok, false)
  })

  it('ignores punctuation but never a wrong or missing letter', () => {
    const wedding = sampleWedding()
    const party = wedding.parties[0]
    assert.ok(party)
    party.guests[0].firstName = 'Mary-Kate'
    party.guests[0].lastName = "O'Brien-Smith"
    assert.equal(findParty(wedding, 'Mary Kate', 'OBrien Smith').ok, true)
    assert.equal(findParty(wedding, 'marykate', "o'brien-smith").ok, true)
    assert.equal(findParty(wedding, 'Mary.Kate', 'O Brien-Smith').ok, true)
    assert.equal(findParty(wedding, 'Mary Kate', 'OBrian Smith').ok, false)
    assert.equal(findParty(wedding, 'Mary', "O'Brien-Smith").ok, false)
    assert.equal(findParty(wedding, 'Bill', 'Thomson').ok, false)
  })

  it('limits lookups and ignores accents in the folded name', () => {
    assert.equal(foldName('José'), 'jose')
    let stamps: number[] = []
    for (let count = 0; count < 8; count += 1) {
      const next = noteLookup(stamps, 1_000)
      assert.equal(next.ok, true)
      stamps = next.stamps
    }
    assert.equal(noteLookup(stamps, 1_000).ok, false)
    assert.equal(codesMatch('sm 2027', 'SM2027'), true)
    assert.equal(codesMatch('NOPE', 'SM2027'), false)
  })
})

describe('rsvp household', () => {
  it('keeps rehearsal details off a party that was not invited', () => {
    const wedding = sampleWedding()
    const party = wedding.parties[0]
    assert.ok(party)
    const names = invitedEvents(wedding, party).map((event) => event.name)
    assert.deepEqual(names, ['Ceremony & reception', 'Sunday brunch'])
  })

  it('saves one household, drops a plus-one, and stays open after the deadline', () => {
    const wedding = sampleWedding()
    const removed = applyHousehold(wedding, 'miller', {
      email: 'liz.miller@example.com',
      note: 'See you there',
      final: true,
      today: '2026-10-11',
      now: '2026-10-11T23:00:00.000Z',
      guests: wedding.parties[0].guests.map((guest) => ({
        id: guest.id,
        replies: guest.replies,
        meal: guest.meal,
        dietary: guest.dietary,
        dietaryNote: '',
        song: guest.songTitle ? `${guest.songTitle} – ${guest.songArtist}` : '',
        plusOneName: '',
      })),
      removePlusOneIds: ['jordan'],
      addPlusOne: null,
    })
    if (!removed.ok) throw new Error(removed.error)
    assert.equal(
      removed.party.guests.some((guest) => guest.id === 'jordan'),
      false,
    )
    assert.equal(removed.party.note, 'See you there')
    // After the deadline the form stays open: a late save is accepted, and
    // isPastDeadline still reports the date state for the screens that ask.
    const late = applyHousehold(wedding, 'miller', {
      email: '',
      note: '',
      final: false,
      today: '2027-05-09',
      now: '2027-05-09T12:00:00.000Z',
      guests: [],
      removePlusOneIds: [],
      addPlusOne: null,
    })
    assert.equal(late.ok, true)
    assert.equal(isPastDeadline(wedding, '2027-05-09'), true)
  })

  it('asks for dinner before a final reply', () => {
    const wedding = sampleWedding()
    const saved = applyHousehold(wedding, 'thompson', {
      email: 'william@example.com',
      note: '',
      final: true,
      today: '2026-10-11',
      now: '2026-10-11T23:00:00.000Z',
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: '',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
    })
    assert.equal(saved.ok, false)
  })

  it('keeps a separate meal for each guest', () => {
    const wedding = sampleWedding()
    const saved = applyHousehold(wedding, 'okafor', {
      email: 'ada@example.com',
      note: '',
      final: true,
      today: '2026-10-11',
      now: '2026-10-11T23:00:00.000Z',
      guests: [
        {
          id: 'chidi',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: 'Shellfish',
          song: '',
          plusOneName: '',
        },
        {
          id: 'ada',
          replies: { ceremony: 'attending' },
          meal: 'Wild salmon',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
    })
    if (!saved.ok) throw new Error(saved.error)
    const meals = saved.party.guests.map((guest) => guest.meal)
    assert.deepEqual(meals, ['Prime rib', 'Wild salmon'])
    assert.equal(saved.party.guests[0]?.dietaryNote, 'Shellfish')
  })

  it('requires a meal before a plus-one reply can be sent', () => {
    const wedding = sampleWedding()
    const blocked = applyHousehold(wedding, 'thompson', {
      email: 'william@example.com',
      note: '',
      final: true,
      today: '2026-10-11',
      now: '2026-10-11T23:00:00.000Z',
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
      plusOnes: [
        {
          id: 'alex',
          hostId: 'william',
          name: 'Alex Kim',
          meal: '',
          dietaryNote: 'Peanuts',
        },
      ],
    })
    assert.equal(blocked.ok, false)
    const saved = applyHousehold(wedding, 'thompson', {
      email: 'william@example.com',
      note: '',
      final: true,
      today: '2026-10-11',
      now: '2026-10-11T23:00:00.000Z',
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
      plusOnes: [
        {
          id: 'alex',
          hostId: 'william',
          name: 'Alex Kim',
          meal: 'Wild salmon',
          dietaryNote: 'Peanuts',
        },
      ],
    })
    if (!saved.ok) throw new Error(saved.error)
    const plus = saved.party.guests.find((guest) => guest.id === 'alex')
    assert.ok(plus)
    assert.equal(plus.isPlusOne, true)
    assert.equal(plus.plusOneOf, 'william')
    assert.equal(plus.meal, 'Wild salmon')
    assert.equal(plus.dietaryNote, 'Peanuts')
    assert.equal(
      overviewStats(saved.wedding, Date.parse('2026-10-11T23:00:00.000Z'))
        .guests,
      sampleWedding().parties.reduce(
        (sum, party) => sum + party.guests.length,
        0,
      ) + 1,
    )
  })

  it('saves seating and getting-home answers, and only the listed choices', () => {
    const wedding = sampleWedding()
    const saved = applyHousehold(wedding, 'thompson', {
      email: 'william@example.com',
      note: '',
      seatingNote: '  Away from the speakers, please. ',
      gettingHome: 'Shuttle',
      final: true,
      today: '2026-10-11',
      now: '2026-10-11T23:00:00.000Z',
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
    })
    if (!saved.ok) throw new Error(saved.error)
    assert.equal(saved.party.seatingNote, 'Away from the speakers, please.')
    assert.equal(saved.party.gettingHome, 'Shuttle')
    const stats = overviewStats(
      saved.wedding,
      Date.parse('2026-10-11T23:00:00.000Z'),
    )
    assert.deepEqual(stats.gettingHome, [{ label: 'Shuttle', count: 1 }])
    // The answers survive a save/load round trip.
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(saved.wedding)),
      saved.wedding.slug,
    )
    const party = parsed?.parties.find((item) => item.id === 'thompson')
    assert.equal(party?.seatingNote, 'Away from the speakers, please.')
    assert.equal(party?.gettingHome, 'Shuttle')
    // An answer outside the list is stored as no answer, and a patch that
    // leaves the fields out keeps what was saved before.
    const odd = applyHousehold(saved.wedding, 'thompson', {
      email: 'william@example.com',
      note: '',
      gettingHome: 'Helicopter',
      final: false,
      today: '2026-10-11',
      now: '2026-10-11T23:05:00.000Z',
      guests: [],
      removePlusOneIds: [],
      addPlusOne: null,
    })
    if (!odd.ok) throw new Error(odd.error)
    assert.equal(odd.party.gettingHome, '')
    assert.equal(odd.party.seatingNote, 'Away from the speakers, please.')
    // Weddings saved before these questions existed read back with blanks.
    const legacy = JSON.parse(JSON.stringify(sampleWedding()))
    for (const old of legacy.parties) {
      delete old.seatingNote
      delete old.gettingHome
    }
    const oldParsed = parseWedding(legacy, legacy.slug)
    assert.equal(oldParsed?.parties[0]?.seatingNote, '')
    assert.equal(oldParsed?.parties[0]?.gettingHome, '')
  })
})

describe('rsvp songs, mail, and csv', () => {
  it('dedupes songs and skips people who have not replied', () => {
    const rows = songRows(sampleWedding())
    const september = rows.find((row) => row.title === 'September')
    assert.ok(september)
    assert.equal(september.count, 2)
    assert.equal(september.status, 'must')
    assert.equal(
      rows.some((row) => row.title === 'Wagon Wheel'),
      true,
    )
    assert.equal(
      splitSong('September – Earth, Wind & Fire').artist,
      'Earth, Wind & Fire',
    )
  })

  it('reminds unanswered parties from seven days out until the deadline', () => {
    const names = partiesToRemind(sampleWedding(), '2027-05-01').map(
      (party) => party.id,
    )
    assert.deepEqual(names, ['thompson'])
    // A missed day is caught up later in the week.
    assert.deepEqual(
      partiesToRemind(sampleWedding(), '2027-05-07').map((party) => party.id),
      ['thompson'],
    )
    assert.deepEqual(partiesToRemind(sampleWedding(), '2027-04-30'), [])
    assert.deepEqual(partiesToRemind(sampleWedding(), '2027-05-08'), [])
    assert.deepEqual(
      partiesWaiting(sampleWedding()).map((party) => party.id),
      ['thompson'],
    )
  })

  it('builds a confirmation that names the couple and stays inside the party', () => {
    const wedding = sampleWedding()
    const party = wedding.parties[0]
    assert.ok(party)
    const letter = confirmationEmail(
      wedding,
      party,
      'https://piperpweddingdj.services/rsvp/sarah-and-michael/p/miller',
    )
    assert.equal(letter.subject, 'Your RSVP for Sarah & Michael is in')
    assert.match(letter.text, /Elizabeth Miller/)
    assert.match(letter.text, /Sarah & Michael/)
    assert.match(letter.text, /\/rsvp\/sarah-and-michael/)
    assert.match(letter.text, /Wild salmon/)
    assert.doesNotMatch(letter.text, /Okafor/)
    assert.doesNotMatch(letter.text, /the Piper/i)
  })

  it('prefixes formula cells and round-trips the saved wedding', () => {
    assert.equal(csvCell('=1+1'), "'=1+1")
    assert.equal(csvCell('hello, there'), '"hello, there"')
    const csv = catererCsv(sampleWedding())
    assert.equal(csv.charCodeAt(0), 0xfeff)
    assert.match(csv, /Wild salmon/)
    assert.doesNotMatch(csv, /Rehearsal/)
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(sampleWedding())),
      'sarah-and-michael',
    )
    assert.equal(parsed?.parties.length, 4)
    const renamed = applyPartyDraft(
      sampleWedding(),
      {
        id: 'thompson',
        name: 'Thompson, William',
        email: 'william@example.com',
        plusOneAllowed: true,
        eventIds: ['ceremony', 'nope'],
        guests: [
          {
            id: 'william',
            firstName: 'William',
            lastName: 'Thompson',
            altNames: ['Bill'],
            isChild: false,
            isPlusOne: false,
          },
        ],
      },
      'thompson',
    )
    if (!renamed.ok) throw new Error(renamed.error)
    const party = renamed.wedding.parties.find((item) => item.id === 'thompson')
    assert.ok(party)
    assert.deepEqual(party.eventIds, ['ceremony'])
    const stats = overviewStats(
      sampleWedding(),
      Date.parse('2026-10-11T22:02:00.000Z'),
    )
    assert.equal(stats.attending, 6)
    assert.equal(stats.declined, 1)
    assert.equal(stats.waitingGuests, 1)
  })
})

describe('rsvp guest photos', () => {
  it('comes with a Piper booking and never with a standalone RSVP', () => {
    const booked = sampleWedding()
    assert.equal(booked.priceKind, 'piper')
    assert.equal(guestPhotosIncluded(booked), true)
    assert.equal(
      guestPhotosIncluded({ ...booked, priceKind: 'standalone' }),
      false,
    )
  })

  it('keeps the album link through a save/load round trip', () => {
    const wedding = sampleWedding()
    wedding.photoAlbumUrl = 'https://hitchpics.example/album/sarah-michael'
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(wedding)),
      wedding.slug,
    )
    assert.equal(
      parsed?.photoAlbumUrl,
      'https://hitchpics.example/album/sarah-michael',
    )
    // Weddings saved before the field existed read back with no link.
    const legacy = JSON.parse(JSON.stringify(sampleWedding()))
    delete legacy.photoAlbumUrl
    assert.equal(parseWedding(legacy, legacy.slug)?.photoAlbumUrl, '')
  })

  it('only offers a real web address as the album link', () => {
    const wedding = sampleWedding()
    assert.equal(photoAlbumHref(wedding), '')
    wedding.photoAlbumUrl = '  https://hitchpics.example/album  '
    assert.equal(photoAlbumHref(wedding), 'https://hitchpics.example/album')
    wedding.photoAlbumUrl = 'not a link'
    assert.equal(photoAlbumHref(wedding), '')
    wedding.photoAlbumUrl = 'javascript:alert(1)'
    assert.equal(photoAlbumHref(wedding), '')
  })
})

describe('rsvp auto-reminder switch', () => {
  // The sample wedding: event 2027-06-12, reply deadline 2027-05-08.
  it('before the deadline the switch is the stored setting, live', () => {
    const wedding = sampleWedding()
    assert.deepEqual(
      autoRemindToggle({ ...wedding, autoRemind: true }, '2027-05-01'),
      { checked: true, disabled: false },
    )
    assert.deepEqual(
      autoRemindToggle({ ...wedding, autoRemind: false }, '2027-05-01'),
      { checked: false, disabled: false },
    )
    // The deadline day itself still counts as open (the phase flips
    // the day after; late replies are accepted regardless).
    assert.deepEqual(
      autoRemindToggle({ ...wedding, autoRemind: true }, '2027-05-08'),
      { checked: true, disabled: false },
    )
  })

  it('once the deadline has passed the switch shows unticked and disabled, whatever is stored', () => {
    const wedding = sampleWedding()
    assert.deepEqual(
      autoRemindToggle({ ...wedding, autoRemind: true }, '2027-05-09'),
      { checked: false, disabled: true },
    )
    assert.deepEqual(
      autoRemindToggle({ ...wedding, autoRemind: false }, '2027-05-09'),
      { checked: false, disabled: true },
    )
    // After the wedding day itself, the same.
    assert.deepEqual(
      autoRemindToggle({ ...wedding, autoRemind: true }, '2027-06-13'),
      { checked: false, disabled: true },
    )
  })

  it('moving the deadline back into the future revives the stored setting', () => {
    const wedding = sampleWedding()
    const moved = { ...wedding, autoRemind: true, deadline: '2027-06-01' }
    assert.deepEqual(autoRemindToggle(moved, '2027-05-20'), {
      checked: true,
      disabled: false,
    })
  })
})

describe('calendarIcs', () => {
  it('runs from the stored start to the last moment of the day, in Toronto time', () => {
    // Sample: ceremony 4:00 PM, reception ends 1:00 AM (EDT, UTC-4).
    const ics = calendarIcs(sampleWedding())
    assert.match(ics, /DTSTART:20270612T200000Z/)
    assert.match(ics, /DTEND:20270613T050000Z/)
    assert.match(ics, /SUMMARY:Sarah & Michael/)
    assert.match(
      ics,
      /LOCATION:The Glenhyrst Gardens\\, Brantford ON\\, 20 Ava Rd\\, Brantford ON/,
    )
    assert.match(ics, /UID:sarah-and-michael@piperpweddingdj\.services/)
    assert.match(ics, /DTSTAMP:\d{8}T\d{6}Z/)
  })

  it('converts a winter date on Eastern Standard Time', () => {
    const wedding = sampleWedding()
    wedding.eventDate = '2027-01-13'
    wedding.events = wedding.events.map((event) => ({ ...event, time: '' }))
    wedding.schedule = [
      { name: 'Ceremony', time: '4:00 PM', place: '', note: '' },
    ]
    const ics = calendarIcs(wedding)
    // 4:00 PM EST is 21:00 UTC; with nothing later stored, the block
    // runs five hours, to 2:00 AM UTC.
    assert.match(ics, /DTSTART:20270113T210000Z/)
    assert.match(ics, /DTEND:20270114T020000Z/)
  })

  it('stays an all-day entry when no time is stored', () => {
    const wedding = sampleWedding()
    wedding.events = wedding.events.map((event) => ({ ...event, time: '' }))
    wedding.schedule = wedding.schedule.map((item) => ({ ...item, time: '' }))
    const ics = calendarIcs(wedding)
    assert.match(ics, /DTSTART;VALUE=DATE:20270612/)
    assert.doesNotMatch(ics, /DTEND/)
  })

  it('stays an all-day entry when the stored time cannot be read', () => {
    const wedding = sampleWedding()
    wedding.events = wedding.events.map((event) => ({ ...event, time: 'TBD' }))
    wedding.schedule = wedding.schedule.map((item) => ({
      ...item,
      time: 'after dinner',
    }))
    const ics = calendarIcs(wedding)
    assert.match(ics, /DTSTART;VALUE=DATE:20270612/)
    assert.doesNotMatch(ics, /DTEND/)
  })

  it('a morning item on the schedule does not stretch the day', () => {
    const wedding = sampleWedding()
    wedding.schedule = [
      { name: 'Hair & makeup', time: '9:00 AM', place: '', note: '' },
      ...wedding.schedule,
    ]
    const ics = calendarIcs(wedding)
    assert.match(ics, /DTSTART:20270612T200000Z/)
    assert.match(ics, /DTEND:20270613T050000Z/)
  })
})

describe('rsvp registry link', () => {
  it('accepts only http/https addresses as a registry link', () => {
    assert.equal(
      registryHref('https://www.zola.com/registry/sarahandmichael'),
      'https://www.zola.com/registry/sarahandmichael',
    )
    assert.equal(
      registryHref('  http://www.amazon.ca/wedding/registry/ABC  '),
      'http://www.amazon.ca/wedding/registry/ABC',
    )
    assert.equal(registryHref(''), '')
    assert.equal(registryHref('zola.com/registry/us'), '')
    assert.equal(registryHref('javascript:alert(1)'), '')
    assert.equal(registryHref('ftp://example.com/list'), '')
    assert.equal(registryHref('https://example.com/a b'), '')
  })

  it('the wedding record carries its own registry link (RSVP Manage)', () => {
    // The registry moved from the planning portal to the wedding's
    // own record (Dec 16, 2026): blank until the couple pastes one,
    // and a stored record round-trips through parseWedding — the
    // Manage settings save path spreads the form payload through it.
    const wedding = sampleWedding()
    assert.equal(wedding.registryUrl, '')
    const saved = parseWedding(
      {
        ...wedding,
        registryUrl: 'https://www.zola.com/registry/sarahandmichael',
      },
      wedding.slug,
    )
    assert.equal(
      saved?.registryUrl,
      'https://www.zola.com/registry/sarahandmichael',
    )
    // A record stored before the field existed reads it as blank.
    const legacy = { ...wedding } as Record<string, unknown>
    delete legacy.registryUrl
    assert.equal(parseWedding(legacy, wedding.slug)?.registryUrl, '')
    // Clearing the field in Manage stores blank again — the guest
    // page then falls back to any portal-plan link, or shows none.
    const cleared = parseWedding({ ...wedding, registryUrl: '' }, wedding.slug)
    assert.equal(cleared?.registryUrl, '')
  })

  it("the wedding record carries the partner's email (RSVP Manage)", () => {
    // Partner access (Dec 17, 2026): the couple adds the other
    // partner's email in Settings, and sign-in requests match it as
    // well as the address the site was set up with. Blank until
    // they add one; a record stored before the field existed reads
    // it as blank, and the Settings save path spreads the form
    // payload through parseWedding like every other field.
    const wedding = sampleWedding()
    assert.equal(wedding.partnerEmail, '')
    const saved = parseWedding(
      { ...wedding, partnerEmail: 'michael@example.com' },
      wedding.slug,
    )
    assert.equal(saved?.partnerEmail, 'michael@example.com')
    const legacy = { ...wedding } as Record<string, unknown>
    delete legacy.partnerEmail
    assert.equal(parseWedding(legacy, wedding.slug)?.partnerEmail, '')
    // Clearing the field in Settings stores blank again — the
    // partner road closes with it.
    const cleared = parseWedding(
      { ...wedding, partnerEmail: '' },
      wedding.slug,
    )
    assert.equal(cleared?.partnerEmail, '')
  })

  it('matches a wedding to its booking by folded names and date', () => {
    const wedding = sampleWedding()
    const plan = (slug: string, sample = false) => ({
      slug,
      partnerOne: wedding.partnerTwo,
      partnerTwo: wedding.partnerOne,
      eventDate: wedding.eventDate,
      sample,
      planning: '{}',
    })
    // Partner order does not matter.
    assert.equal(bookingForWedding(wedding, [plan('b-slug')])?.slug, 'b-slug')
    // A sample booking never matches a public guest page.
    assert.equal(bookingForWedding(wedding, [plan('b-slug', true)]), null)
    // A different date never matches.
    assert.equal(
      bookingForWedding(wedding, [
        { ...plan('b-slug'), eventDate: '2020-01-01' },
      ]),
      null,
    )
    // Two matches: the lowest slug wins, whatever the read order.
    assert.equal(
      bookingForWedding(wedding, [plan('z-slug'), plan('a-slug')])?.slug,
      'a-slug',
    )
    assert.equal(bookingForWedding(wedding, []), null)
  })

  it('points a wedding back at its portal only on an exact link', () => {
    const wedding = sampleWedding()
    const booking = (slug: string) => ({
      slug,
      partnerOne: wedding.partnerTwo,
      partnerTwo: wedding.partnerOne,
      eventDate: wedding.eventDate,
    })
    // No booking on the book: no link.
    assert.equal(portalSlugForWedding(wedding, []), '')
    // The exact-one name-and-date match links, either partner order.
    assert.equal(portalSlugForWedding(wedding, [booking('b-slug')]), 'b-slug')
    // Two matches is a guess, and a guess shows nothing.
    assert.equal(
      portalSlugForWedding(wedding, [booking('b-slug'), booking('c-slug')]),
      '',
    )
    // A different date never matches.
    assert.equal(
      portalSlugForWedding(wedding, [
        { ...booking('b-slug'), eventDate: '2020-01-01' },
      ]),
      '',
    )
    // The stored link wins over the name match…
    const linked = { ...wedding, bookingSlug: 'z-slug' }
    assert.equal(
      portalSlugForWedding(linked, [booking('b-slug'), booking('z-slug')]),
      'z-slug',
    )
    // …but only while that booking is still on the book.
    assert.equal(portalSlugForWedding(linked, [booking('b-slug')]), 'b-slug')
    assert.equal(portalSlugForWedding(linked, []), '')
  })
})

describe('renameSlugProblem (Pass G)', () => {
  const takenSlugs = new Set(['other-couple'])
  const takenAliases = new Set(['old-other-couple'])
  const problem = (wanted: string) =>
    renameSlugProblem(wanted, 'jessica-and-brett', takenSlugs, takenAliases)

  it('accepts a plain new address', () => {
    assert.equal(problem('jess-and-brett'), null)
    assert.equal(problem('jb-2027'), null)
  })

  it('refuses capitals and spaces exactly as typed', () => {
    assert.match(problem('Jess-and-Brett') ?? '', /lowercase/)
    assert.match(problem('jess and brett') ?? '', /no spaces/)
    assert.match(problem('jess_and_brett') ?? '', /lowercase/)
  })

  it('refuses too short and too long', () => {
    assert.ok(problem('ab'))
    assert.ok(problem('a'.repeat(49)))
    assert.equal(problem('a'.repeat(48)), null)
    assert.equal(problem('abc'), null)
  })

  it('refuses a hyphen at either end and doubled hyphens', () => {
    assert.ok(problem('-jess-and-brett'))
    assert.ok(problem('jess-and-brett-'))
    assert.ok(problem('jess--brett'))
  })

  it('refuses the address the couple already has', () => {
    assert.equal(
      problem('jessica-and-brett'),
      "That's already your address.",
    )
  })

  it('refuses the reserved route words', () => {
    for (const word of ['manage', 'sign-in', 'open', 'tutorial']) {
      assert.match(problem(word) ?? '', /RSVP pages themselves/)
    }
    // 'by' is refused too — on shape (two letters) before the
    // reserved check is reached. Either way it cannot be claimed.
    assert.ok(problem('by'))
  })

  it("refuses another wedding's address and another wedding's old address alike", () => {
    assert.equal(
      problem('other-couple'),
      'That address is already taken — pick another.',
    )
    assert.equal(
      problem('old-other-couple'),
      'That address is already taken — pick another.',
    )
  })
})

describe('previousSlugs parsing (Pass G)', () => {
  it('keeps address-shaped old addresses, deduplicated', () => {
    const parsed = parseWedding(
      {
        partnerOne: 'Jess',
        partnerTwo: 'Brett',
        previousSlugs: ['jess-and-brett', 'jb', 'jess-and-brett'],
      },
      'jessica-and-brett',
    )
    assert.deepEqual(parsed?.previousSlugs, ['jess-and-brett', 'jb'])
  })

  it('drops junk and the current address itself', () => {
    const parsed = parseWedding(
      {
        partnerOne: 'Jess',
        partnerTwo: 'Brett',
        previousSlugs: [
          'jessica-and-brett',
          'Not An Address',
          '',
          'under_score',
          42,
          null,
        ],
      },
      'jessica-and-brett',
    )
    assert.deepEqual(parsed?.previousSlugs, [])
  })

  it('defaults to no old addresses', () => {
    const parsed = parseWedding(
      { partnerOne: 'Jess', partnerTwo: 'Brett' },
      'jessica-and-brett',
    )
    assert.deepEqual(parsed?.previousSlugs, [])
  })
})
