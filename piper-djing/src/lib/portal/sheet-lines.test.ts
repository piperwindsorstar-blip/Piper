import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { removeEntry, withAnchors } from '../crm/planning.ts'
import type { MomentEntry, TimelineRow } from '../crm/planning.ts'
import { momentLines, playlistLines, sheetChapters } from './sheet-lines.ts'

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

describe('plan sheet song lines for anchor moments', () => {
  it('gives the Photos anchor no song line, not "Not set yet"', () => {
    const lines = momentLines(
      row({ presetKey: 'photos-anchor', activity: 'Photos', time: '5:00 pm' }),
    )
    assert.deepEqual(lines, [])
  })

  it('gives the dinner-playlist anchor no song line, not "DJ\'s choice"', () => {
    const lines = momentLines(
      row({
        presetKey: 'dinner-anchor',
        activity: 'Dinner playlist',
        time: '6:30 pm',
      }),
    )
    assert.deepEqual(lines, [])
  })

  it('gives the anchors withAnchors adds to a plan no song line', () => {
    const anchors = withAnchors([]).filter(
      (item) =>
        item.presetKey === 'photos-anchor' ||
        item.presetKey === 'dinner-anchor',
    )
    assert.equal(anchors.length, 2)
    for (const anchor of anchors) {
      assert.deepEqual(momentLines(anchor), [])
    }
  })

  it('still reads "Not set yet" for a song moment with nothing picked', () => {
    const lines = momentLines(row({ presetKey: 'first-dance' }))
    assert.deepEqual(lines, [
      { text: 'Not set yet', choice: true, href: undefined },
    ])
  })

  it('reads "Not set yet" for a party moment with nobody chosen', () => {
    const lines = momentLines(row({ presetKey: 'bridal-party' }))
    assert.deepEqual(lines, [{ text: 'Not set yet', choice: true }])
  })

  it('still reads the picked song for a song moment', () => {
    const lines = momentLines(
      row({ presetKey: 'first-dance', song: 'At Last', artist: 'Etta James' }),
    )
    assert.deepEqual(lines, [
      { text: 'At Last — Etta James', choice: false, href: undefined },
    ])
  })
})

describe('plan sheet run of show chapters', () => {
  it('groups by the portal chapters, in day order', () => {
    const groups = sheetChapters([
      row({ id: 'a', presetKey: 'guest-arrival', section: 'Ceremony' }),
      row({ id: 'b', presetKey: 'cocktail-hour', section: 'Cocktail time' }),
      row({ id: 'c', presetKey: 'first-dance', section: 'Reception' }),
      row({ id: 'd', presetKey: 'bouquet', section: 'Reception' }),
    ])
    assert.deepEqual(
      groups.map((group) => group.chapter),
      ['Ceremony', 'Cocktail hour', 'Reception', 'Dancing'],
    )
    assert.deepEqual(
      groups.map((group) => group.rows.map((item) => item.id)),
      [['a'], ['b'], ['c'], ['d']],
    )
  })

  it('puts speeches stored after the dancing under Reception, like the portal', () => {
    const groups = sheetChapters([
      row({ id: 'a', presetKey: 'first-dance', section: 'Reception' }),
      row({ id: 'b', presetKey: 'bouquet', section: 'Reception' }),
      row({ id: 'c', presetKey: 'open-dance', section: 'Reception' }),
      row({ id: 'd', presetKey: 'last-dance', section: 'Reception' }),
      row({ id: 'e', presetKey: 'speeches', section: 'Reception' }),
    ])
    const reception = groups.find((group) => group.chapter === 'Reception')
    const dancing = groups.find((group) => group.chapter === 'Dancing')
    assert.deepEqual(
      reception?.rows.map((item) => item.id),
      ['a', 'e'],
    )
    assert.deepEqual(
      dancing?.rows.map((item) => item.id),
      ['b', 'c', 'd'],
    )
  })

  it('leaves hidden moments off the sheet chapters', () => {
    const groups = sheetChapters([
      row({ id: 'a', presetKey: 'speeches', section: 'Reception' }),
      row({
        id: 'b',
        presetKey: 'bouquet',
        section: 'Reception',
        hidden: true,
      }),
    ])
    assert.deepEqual(
      groups.map((group) => group.chapter),
      ['Reception'],
    )
    assert.deepEqual(
      groups[0]?.rows.map((item) => item.id),
      ['a'],
    )
  })
})

describe('plan sheet playlist lines', () => {
  it('gives each playlist its own line entry', () => {
    assert.deepEqual(
      playlistLines(
        'First dance picks\nCocktail hour jazz\nLate night throwbacks',
      ),
      ['First dance picks', 'Cocktail hour jazz', 'Late night throwbacks'],
    )
  })

  it('keeps a real couple\u2019s two special playlists as two lines, text unchanged', () => {
    assert.deepEqual(
      playlistLines(
        'Reception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI\nPersian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
      ),
      [
        'Reception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI',
        'Persian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
      ],
    )
  })

  it('drops blank lines, trims each line and handles CRLF', () => {
    assert.deepEqual(playlistLines('  One  \r\n\r\n\nTwo\n'), ['One', 'Two'])
  })

  it('leaves a single unbroken entry as one line', () => {
    assert.deepEqual(playlistLines('https://open.spotify.com/playlist/x'), [
      'https://open.spotify.com/playlist/x',
    ])
  })

describe('plan sheet song lines for multi-song moments', () => {
  const entry = (partial: Partial<MomentEntry>): MomentEntry => ({
    id: 'custom-x',
    name: '',
    time: '',
    song: '',
    artist: '',
    link: '',
    ...partial,
  })

  it('prints the main song, then every extra song, in order', () => {
    const lines = momentLines(
      row({
        presetKey: 'bride-processional',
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
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      [
        "Can't Help Falling in Love — Elvis Presley",
        'Iris — Goo Goo Dolls',
        'A Thousand Years — Christina Perri',
      ],
    )
  })

  it('removing one extra song leaves the main song and the other extra', () => {
    const entries = [
      entry({ id: 'custom-1', song: 'Iris', artist: 'Goo Goo Dolls' }),
      entry({
        id: 'custom-2',
        song: 'A Thousand Years',
        artist: 'Christina Perri',
      }),
    ]
    const lines = momentLines(
      row({
        presetKey: 'bride-processional',
        song: "Can't Help Falling in Love",
        artist: 'Elvis Presley',
        entries: removeEntry(entries, 'custom-1'),
      }),
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      [
        "Can't Help Falling in Love — Elvis Presley",
        'A Thousand Years — Christina Perri',
      ],
    )
  })

  it('an added-but-unfilled extra prints nothing', () => {
    const lines = momentLines(
      row({
        presetKey: 'first-dance',
        song: 'At Last',
        artist: 'Etta James',
        entries: [entry({ id: 'custom-1' })],
      }),
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      ['At Last — Etta James'],
    )
  })

  it('extras carrying the moment print without a "DJ\'s choice" stand-in', () => {
    const lines = momentLines(
      row({
        presetKey: 'bride-processional',
        entries: [entry({ id: 'custom-1', song: 'Iris', artist: 'Goo Goo Dolls' })],
      }),
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      ['Iris — Goo Goo Dolls'],
    )
  })

  it('keeps the direct-to-first-dance line after every song', () => {
    const lines = momentLines(
      row({
        presetKey: 'entrance-couple',
        song: 'Signed, Sealed, Delivered',
        artist: 'Stevie Wonder',
        direct: true,
        entries: [
          entry({ id: 'custom-1', song: 'Crazy in Love', artist: 'Beyoncé' }),
        ],
      }),
    )
    assert.deepEqual(
      lines.map((line) => line.text),
      [
        'Signed, Sealed, Delivered — Stevie Wonder',
        'Crazy in Love — Beyoncé',
        'Straight into the first dance',
      ],
    )
  })

  it('a single-song moment with no extras renders exactly as before', () => {
    const lines = momentLines(
      row({ presetKey: 'first-dance', song: 'At Last', artist: 'Etta James' }),
    )
    assert.deepEqual(lines, [
      { text: 'At Last — Etta James', choice: false, href: undefined },
    ])
  })
})

  it('returns no lines for an empty box', () => {
    assert.deepEqual(playlistLines(''), [])
    assert.deepEqual(playlistLines('  \n  '), [])
  })
})
