import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning } from '../crm/planning.ts'
import type {
  MomentEntry,
  Planning,
  TimelineRow,
} from '../crm/planning.ts'
import { songListFilename, songListM3u8 } from './song-export.ts'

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

function plan(patch: Partial<Planning>): Planning {
  return {
    ...blankPlanning({
      coupleNames: 'CJ & Laura',
      email: '',
      phone: '',
      weddingDate: '12 March 2027',
      venueName: '',
    }),
    timeline: [],
    ...patch,
  }
}

const HEAD = { couple: 'CJ & Laura', dateLabel: '12 March 2027' }

function extinf(text: string): string[] {
  return text.split('\n').filter((line) => line.startsWith('#EXTINF'))
}

describe('song list export — running order', () => {
  it('groups moments by chapter in day order, whatever the stored order', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            id: 'last',
            presetKey: 'last-dance',
            activity: 'Last dance',
            song: 'Closing Time',
            artist: 'Semisonic',
          }),
          row({
            id: 'proc',
            presetKey: 'bride-processional',
            activity: "Couple's processional",
            song: 'Honor Him',
            artist: 'Hans Zimmer',
          }),
          row({
            id: 'first',
            presetKey: 'first-dance',
            activity: 'First dance',
            time: '8:00 PM',
            song: 'Perfect',
            artist: 'Ed Sheeran',
          }),
        ],
      }),
      HEAD,
    )
    const ceremony = text.indexOf('# ===== Ceremony =====')
    const reception = text.indexOf('# ===== Reception =====')
    const dancing = text.indexOf('# ===== Dancing =====')
    assert.ok(ceremony >= 0 && reception > ceremony && dancing > reception)
    assert.ok(text.indexOf('Honor Him') < text.indexOf('Perfect'))
    assert.ok(text.indexOf('Perfect') < text.indexOf('Closing Time'))
  })

  it('labels each moment and writes Artist - Title on the #EXTINF line', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            presetKey: 'first-dance',
            activity: 'First dance',
            time: '8:00 PM',
            song: 'Perfect',
            artist: 'Ed Sheeran',
          }),
        ],
      }),
      HEAD,
    )
    assert.ok(text.includes('# First dance · 8:00 PM'))
    assert.ok(text.includes('#EXTINF:-1,Ed Sheeran - Perfect'))
    // No link given: the location line repeats the track text as a
    // placeholder — never an invented file path.
    assert.ok(text.includes('#EXTINF:-1,Ed Sheeran - Perfect\nEd Sheeran - Perfect'))
  })

  it('uses the couple link as the location line when they gave one', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            presetKey: 'recessional',
            activity: 'Recessional',
            song: 'A Sky Full of Stars',
            artist: 'Coldplay',
            link: 'https://www.deezer.com/track/123',
          }),
        ],
      }),
      HEAD,
    )
    assert.ok(
      text.includes(
        '#EXTINF:-1,Coldplay - A Sky Full of Stars\nhttps://www.deezer.com/track/123',
      ),
    )
  })

  it('skips moments with no song: anchors, cocktail hour, speeches, unfilled', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({ presetKey: 'photos-anchor', activity: 'Photos', time: '5:00 PM' }),
          row({ presetKey: 'cocktail-hour', activity: 'Cocktail hour', time: '5:00 PM' }),
          row({
            presetKey: 'speeches',
            activity: 'Speeches',
            entries: [
              { id: 'e1', name: 'Jacob', time: '', song: '', artist: '', link: '' },
            ],
          }),
          row({ presetKey: 'bouquet', activity: 'Bouquet toss' }),
          row({
            presetKey: 'first-dance',
            activity: 'First dance',
            song: 'Perfect',
            artist: 'Ed Sheeran',
          }),
        ],
      }),
      HEAD,
    )
    assert.deepEqual(extinf(text), ['#EXTINF:-1,Ed Sheeran - Perfect'])
    assert.ok(!text.includes('Speeches'))
    assert.ok(!text.includes('Bouquet toss'))
  })

  it('leaves hidden moments out, like the sheet does', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            presetKey: 'bouquet',
            activity: 'Bouquet toss',
            song: 'Single Ladies',
            artist: 'Beyoncé',
            hidden: true,
          }),
        ],
      }),
      HEAD,
    )
    assert.deepEqual(extinf(text), [])
    assert.ok(text.includes('# No songs in the plan yet.'))
  })

  it('carries wedding-party entries under their moment, named, songless ones skipped', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            presetKey: 'entrance-party',
            activity: 'Grand entrance: wedding party',
            time: '6:30 PM',
            entries: [
              {
                id: 'pair-1',
                name: 'Alex & Sam',
                time: '',
                song: 'Levitating',
                artist: 'Dua Lipa',
                link: '',
              },
              {
                id: 'pair-2',
                name: 'Jo & Kim',
                time: '',
                song: '',
                artist: '',
                link: '',
              },
            ],
          }),
        ],
      }),
      HEAD,
    )
    assert.ok(text.includes('# Grand entrance: wedding party · 6:30 PM'))
    assert.ok(text.includes('# Alex & Sam'))
    assert.ok(text.includes('#EXTINF:-1,Dua Lipa - Levitating'))
    assert.ok(!text.includes('Jo & Kim'))
    assert.equal(extinf(text).length, 1)
  })

  it('notes a couple entrance that goes straight into the first dance', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            presetKey: 'entrance-couple',
            activity: 'Grand entrance: the couple',
            song: 'The Nights',
            artist: 'Avicii',
            direct: true,
          }),
        ],
      }),
      HEAD,
    )
    assert.ok(text.includes('# Straight into the first dance'))
  })
})

describe('song list export — the two lists', () => {
  it('puts Must play after the moments and Do not play last, flagged in the title', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            presetKey: 'first-dance',
            activity: 'First dance',
            song: 'Perfect',
            artist: 'Ed Sheeran',
          }),
        ],
        mustPlayItems: [{ song: 'Uptown Funk', artist: 'Mark Ronson', link: '' }],
        doNotPlayItems: [
          { song: 'Happy', artist: 'Pharrell Williams', link: '' },
        ],
      }),
      HEAD,
    )
    const must = text.indexOf('# ===== Must play =====')
    const never = text.indexOf('# ===== DO NOT PLAY — never play these =====')
    assert.ok(must > text.indexOf('Perfect'))
    assert.ok(never > must)
    assert.ok(
      text.includes('#EXTINF:-1,DO NOT PLAY — Pharrell Williams - Happy'),
    )
    // Nothing playable after the do-not-play section opens.
    assert.equal(extinf(text.slice(never)).length, 1)
  })

  it('reads the legacy one-line list when no structured items exist', () => {
    const text = songListM3u8(
      plan({ mustPlay: 'Brown Eyed Girl', mustPlayItems: [] }),
      HEAD,
    )
    assert.ok(text.includes('#EXTINF:-1,Brown Eyed Girl'))
  })
})

describe('song list export — playlists and empty plans', () => {
  it('carries playlist links as comments only, never as tracks', () => {
    const text = songListM3u8(
      plan({
        dinner: 'https://open.spotify.com/playlist/abc',
        specialPlaylists: 'Persian list: https://music.youtube.com/playlist?list=PL1',
      }),
      HEAD,
    )
    assert.ok(
      text.includes('# Playlist — Dinner: https://open.spotify.com/playlist/abc'),
    )
    assert.ok(
      text.includes(
        '# Playlist — Special: Persian list: https://music.youtube.com/playlist?list=PL1',
      ),
    )
    assert.deepEqual(extinf(text), [])
  })

  it('an empty plan still produces a valid, clearly-empty file', () => {
    const text = songListM3u8(plan({}), HEAD)
    assert.ok(text.startsWith('#EXTM3U\n'))
    assert.ok(text.includes('# Songs for CJ & Laura — 12 March 2027'))
    assert.ok(text.includes('# No songs in the plan yet.'))
    assert.deepEqual(extinf(text), [])
  })
})

describe('song list export — multi-song moments', () => {
  const entry = (partial: Partial<MomentEntry>): MomentEntry => ({
    id: 'custom-x',
    name: '',
    time: '',
    song: '',
    artist: '',
    link: '',
    ...partial,
  })

  it('emits the main song and every extra song, in order', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            id: 'proc',
            presetKey: 'bride-processional',
            activity: "Couple's processional",
            song: "Can't Help Falling in Love",
            artist: 'Elvis Presley',
            entries: [
              entry({ id: 'custom-1', song: 'Iris', artist: 'Goo Goo Dolls' }),
              entry({
                id: 'custom-2',
                song: 'A Thousand Years',
                artist: 'Christina Perri',
              }),
            ],
          }),
        ],
      }),
      HEAD,
    )
    assert.deepEqual(extinf(text), [
      "#EXTINF:-1,Elvis Presley - Can't Help Falling in Love",
      '#EXTINF:-1,Goo Goo Dolls - Iris',
      '#EXTINF:-1,Christina Perri - A Thousand Years',
    ])
  })

  it('emits extras even when the main song is still unpicked', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            id: 'proc',
            presetKey: 'bride-processional',
            activity: "Couple's processional",
            entries: [
              entry({ id: 'custom-1', song: 'Iris', artist: 'Goo Goo Dolls' }),
            ],
          }),
        ],
      }),
      HEAD,
    )
    assert.deepEqual(extinf(text), ['#EXTINF:-1,Goo Goo Dolls - Iris'])
  })

  it('skips an added-but-unfilled extra', () => {
    const text = songListM3u8(
      plan({
        timeline: [
          row({
            id: 'first',
            presetKey: 'first-dance',
            activity: 'First dance',
            song: 'Perfect',
            artist: 'Ed Sheeran',
            entries: [entry({ id: 'custom-1' })],
          }),
        ],
      }),
      HEAD,
    )
    assert.deepEqual(extinf(text), ['#EXTINF:-1,Ed Sheeran - Perfect'])
  })
})

describe('song list filename', () => {
  it('is couple-and-date, file-safe', () => {
    assert.equal(
      songListFilename('CJ', 'Laura', '2027-03-12'),
      'cj-and-laura-2027-03-12-songs.m3u8',
    )
  })

  it('strips accents and punctuation', () => {
    assert.equal(
      songListFilename('Renée', "José O'Brien", '2027-01-01'),
      'renee-and-jose-o-brien-2027-01-01-songs.m3u8',
    )
  })

  it('survives missing names and a non-ISO date', () => {
    assert.equal(songListFilename('', '', '12 March 2027'), 'wedding-songs.m3u8')
  })
})
