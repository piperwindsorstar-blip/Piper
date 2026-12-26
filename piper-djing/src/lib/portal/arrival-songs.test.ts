import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  blankPlanning,
  planningFromUnknown,
  songRepeatedOnMoment,
} from '../crm/planning.ts'
import type { MomentEntry, TimelineRow } from '../crm/planning.ts'
import { songPlanFromImported } from '../imported-plans.ts'
import type { ImportedPlanRecord } from '../imported-plans.ts'
import { questionAnswered } from './progress.ts'
import { timelineQuestions } from './questions.ts'
import { momentLines } from './sheet-lines.ts'
import { picksFromPlan } from './song-insights.ts'
import { songListM3u8 } from './song-export.ts'

/**
 * The fix batch (Martin's ruling, Dec 17, 2026, from the imported-plan
 * sweep): guest arrival and cocktail hour take optional songs, and a
 * song repeated on one moment earns a soft note, never a block.
 * Arrival/cocktail songs ride the row's own song fields — the parse
 * layer always read them — so the sheet, the export and the Desk
 * Songs page carry them like any other moment's songs, while the
 * moments stay answered by their time alone.
 */

const seed = {
  coupleNames: 'Arrival Tester and Partner',
  email: 'arrival@example.com',
  phone: '555',
  weddingDate: '19 June 2028',
  venueName: "River's Edge",
}

function row(partial: Partial<TimelineRow>): TimelineRow {
  return {
    id: 'row-1',
    presetKey: '',
    time: '',
    section: '',
    activity: '',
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
    ...partial,
  }
}

function entry(partial: Partial<MomentEntry>): MomentEntry {
  return {
    id: 'custom-1',
    name: '',
    time: '',
    song: '',
    artist: '',
    link: '',
    ...partial,
  }
}

describe('arrival and cocktail songs on the plan sheet', () => {
  it('prints nothing for a timed moment with no songs — never "DJ\'s choice"', () => {
    assert.deepEqual(
      momentLines(row({ presetKey: 'guest-arrival', time: '4:00 PM' })),
      [],
    )
    assert.deepEqual(
      momentLines(row({ presetKey: 'cocktail-hour', time: '5:00 PM' })),
      [],
    )
  })

  it('prints the main song and the extras, in order', () => {
    const lines = momentLines(
      row({
        presetKey: 'guest-arrival',
        song: "You're Still the One",
        artist: 'Shania Twain',
        entries: [
          entry({ id: 'custom-1', song: 'Iris', artist: 'Grace Davies' }),
          entry({ id: 'custom-2', song: '', artist: '', link: '' }),
        ],
      }),
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      ["You're Still the One — Shania Twain", 'Iris — Grace Davies'],
    )
  })

  it('prints extras on their own when no main song was picked', () => {
    const lines = momentLines(
      row({
        presetKey: 'cocktail-hour',
        entries: [entry({ song: 'Blue in Green', artist: 'Miles Davis' })],
      }),
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      ['Blue in Green — Miles Davis'],
    )
  })

  it('an artist-less arrival song prints its title alone', () => {
    const lines = momentLines(
      row({ presetKey: 'guest-arrival', song: 'No Ed Sheeran' }),
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      ['No Ed Sheeran'],
    )
  })
})

describe('arrival and cocktail songs in the song export', () => {
  const HEAD = { couple: 'Arrival Tester and Partner', dateLabel: '' }

  function planWith(timeline: TimelineRow[]) {
    return { ...blankPlanning(seed), timeline }
  }

  it('rides the .m3u8 once songs are named, in sheet order', () => {
    const text = songListM3u8(
      planWith([
        row({
          presetKey: 'guest-arrival',
          activity: 'Guest arrival & seating',
          section: 'Ceremony',
          song: "You're Still the One",
          artist: 'Shania Twain',
        }),
        row({
          presetKey: 'cocktail-hour',
          activity: 'Cocktail hour',
          section: 'Cocktail time',
          entries: [entry({ song: 'Blue in Green', artist: 'Miles Davis' })],
        }),
      ]),
      HEAD,
    )
    assert.ok(text.includes("Shania Twain - You're Still the One"))
    assert.ok(text.includes('Miles Davis - Blue in Green'))
  })

  it('stays out of the .m3u8 while no songs are named', () => {
    const text = songListM3u8(
      planWith([
        row({
          presetKey: 'guest-arrival',
          activity: 'Guest arrival & seating',
          section: 'Ceremony',
          time: '4:00 PM',
        }),
        row({
          presetKey: 'cocktail-hour',
          activity: 'Cocktail hour',
          section: 'Cocktail time',
          time: '5:00 PM',
        }),
      ]),
      HEAD,
    )
    assert.ok(!text.includes('#EXTINF'))
  })
})

describe('arrival and cocktail songs survive the save round-trip', () => {
  it('keeps the songs and extras on both timed rows', () => {
    const parsed = planningFromUnknown(
      {
        timeline: [
          {
            presetKey: 'guest-arrival',
            time: '4:00 PM',
            song: "You're Still the One",
            artist: 'Shania Twain',
            entries: [
              {
                id: 'custom-1',
                name: '',
                time: '',
                song: 'Iris',
                artist: 'Grace Davies',
                link: '',
              },
            ],
          },
          {
            presetKey: 'cocktail-hour',
            time: '5:00 PM',
            song: 'Blue in Green',
            artist: 'Miles Davis',
          },
        ],
      },
      seed,
    )
    const arrival = parsed.timeline.find(
      (item) => item.presetKey === 'guest-arrival',
    )
    assert.equal(arrival?.song, "You're Still the One")
    assert.equal(arrival?.entries.length, 1)
    assert.equal(arrival?.entries[0]?.song, 'Iris')
    const cocktail = parsed.timeline.find(
      (item) => item.presetKey === 'cocktail-hour',
    )
    assert.equal(cocktail?.song, 'Blue in Green')
  })
})

describe('arrival and cocktail songs never count toward progress', () => {
  function answered(presetKey: string, patch: Partial<TimelineRow>): boolean {
    const planning = blankPlanning(seed)
    const index = planning.timeline.findIndex(
      (item) => item.presetKey === presetKey,
    )
    planning.timeline[index] = {
      ...planning.timeline[index],
      ...patch,
    } as TimelineRow
    const question = timelineQuestions(planning).find(
      (item) => item.id === `moment-${presetKey}`,
    )
    assert.ok(question)
    return questionAnswered(planning, question)
  }

  it('songs without a time leave guest arrival unanswered', () => {
    assert.equal(
      answered('guest-arrival', { song: 'Iris', artist: 'Grace Davies' }),
      false,
    )
  })

  it('songs without a time leave cocktail hour unanswered', () => {
    assert.equal(
      answered('cocktail-hour', {
        entries: [entry({ song: 'Blue in Green', artist: 'Miles Davis' })],
      }),
      false,
    )
  })

  it('the time alone still answers both', () => {
    assert.equal(answered('guest-arrival', { time: '4:00 PM' }), true)
    assert.equal(answered('cocktail-hour', { time: '5:00 PM' }), true)
  })
})

describe('the Desk Songs page carries arrival and cocktail songs', () => {
  it('picks them from a portal plan, main song and extras', () => {
    const planning = blankPlanning(seed)
    const index = planning.timeline.findIndex(
      (item) => item.presetKey === 'guest-arrival',
    )
    planning.timeline[index] = {
      ...planning.timeline[index],
      song: "You're Still the One",
      artist: 'Shania Twain',
      entries: [
        entry({ id: 'custom-1', song: 'Iris', artist: 'Grace Davies' }),
      ],
    } as TimelineRow
    const { picks } = picksFromPlan({
      bookingId: 1,
      couple: seed.coupleNames,
      eventDate: '2028-06-19',
      planning,
    })
    const arrival = picks.filter(
      (pick) => pick.where === 'Guest arrival & seating',
    )
    assert.deepEqual(
      arrival.map((pick) => pick.song),
      ["You're Still the One", 'Iris'],
    )
  })

  it('already picked them from imported forms — pinned so it stays true', () => {
    const record: ImportedPlanRecord = {
      key: 'candice griffin & omari campbell|2026-04-18',
      couple: 'Candice Griffin & Omari Campbell',
      eventDate: '2026-04-18',
      lane: 'Pynx',
      source: 'Planning form (Google Sheets)',
      timeline: [
        {
          label: 'Guest arrival',
          presetKey: 'guest-arrival',
          song: 'If You Love Her',
          artist: 'Forest Blakk',
          link: '',
        },
        {
          label: 'Guest arrival',
          presetKey: 'guest-arrival',
          song: "You're Still the One",
          artist: 'Shania Twain',
          link: '',
        },
      ],
      mustPlayItems: [],
      doNotPlayItems: [],
    }
    const { picks } = picksFromPlan(songPlanFromImported(record, -1))
    assert.deepEqual(
      picks.map((pick) => pick.song),
      ['If You Love Her', "You're Still the One"],
    )
  })
})

describe('songRepeatedOnMoment: the duplicate note, never a block', () => {
  const moment = (partial: Partial<TimelineRow>): TimelineRow =>
    row({ presetKey: 'first-dance', ...partial })

  it('flags the main song when an extra repeats it, case and spacing aside', () => {
    const found = moment({
      song: 'At Last',
      artist: 'Etta James',
      entries: [entry({ song: '  at   last ', artist: 'ETTA JAMES' })],
    })
    assert.equal(songRepeatedOnMoment(found, found), true)
  })

  it('flags an extra that repeats the main song', () => {
    const extra = entry({
      id: 'custom-9',
      song: 'At Last',
      artist: 'Etta James',
    })
    const found = moment({
      song: 'At Last',
      artist: 'Etta James',
      entries: [extra],
    })
    assert.equal(songRepeatedOnMoment(found, extra, extra.id), true)
  })

  it('flags an extra that repeats a sibling extra', () => {
    const first = entry({ id: 'custom-1', song: 'Yeah', artist: 'Usher' })
    const second = entry({ id: 'custom-2', song: 'Yeah', artist: 'Usher' })
    const found = moment({ entries: [first, second] })
    assert.equal(songRepeatedOnMoment(found, second, second.id), true)
  })

  it('does not flag a song against itself', () => {
    const only = entry({ id: 'custom-1', song: 'Yeah', artist: 'Usher' })
    const found = moment({ entries: [only] })
    assert.equal(songRepeatedOnMoment(found, only, only.id), false)
    assert.equal(songRepeatedOnMoment(found, found), false)
  })

  it('does not flag the same title by a different artist', () => {
    const found = moment({
      song: 'Iris',
      artist: 'Grace Davies',
      entries: [entry({ song: 'Iris', artist: 'Goo Goo Dolls' })],
    })
    assert.equal(songRepeatedOnMoment(found, found), false)
  })

  it('flags two artist-less picks of the same title, but never link-only picks', () => {
    const found = moment({
      song: 'Crazy Frog',
      entries: [entry({ song: 'Crazy Frog', artist: '' })],
    })
    assert.equal(songRepeatedOnMoment(found, found), true)
    const links = moment({
      entries: [
        entry({ id: 'custom-1', song: '', link: 'https://youtu.be/x' }),
        entry({ id: 'custom-2', song: '', link: 'https://youtu.be/x' }),
      ],
    })
    const second = links.entries[1] as MomentEntry
    assert.equal(songRepeatedOnMoment(links, second, second.id), false)
  })
})
