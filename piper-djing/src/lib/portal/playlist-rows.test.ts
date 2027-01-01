import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parsePlanning } from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import { playlistLines } from './sheet-lines.ts'
import { textValue } from './questions.ts'
import {
  applyPaste,
  defaultSeparator,
  expandRowLines,
  parsePlaylistRow,
  parsePlaylistRows,
  serializePlaylistRows,
} from './playlist-rows.ts'
import { QUESTIONS } from './questions.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Roxana and Ibu',
  email: 'roxana@example.com',
  phone: '555-0100',
  weddingDate: '2026-10-29',
  venueName: "River's Edge",
}

/**
 * Every playlist value stored on a real plan (Desk export, Dec 15,
 * 2026): the two free-text fields across all five plans that have
 * planning saved. Most are empty; Roxana & Ibu carry both shapes.
 */
const REAL_VALUES: Array<{
  field: 'specialPlaylists' | 'playlistLinks'
  value: string
}> = [
  {
    field: 'specialPlaylists',
    value:
      'Reception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI\nPersian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
  },
  {
    field: 'playlistLinks',
    value: 'Dinner - Spotify.com/1234\nMust play - Spotify.com/3456',
  },
  { field: 'specialPlaylists', value: '' },
  { field: 'playlistLinks', value: '' },
]

describe('playlist rows: the real stored values round-trip byte-identically', () => {
  for (const { field, value } of REAL_VALUES) {
    it(`${field} survives parse → rows → serialize unchanged`, () => {
      assert.equal(serializePlaylistRows(parsePlaylistRows(value)), value)
    })

    it(`${field} survives the full load → edit → save path unchanged`, () => {
      const stored = JSON.stringify({ [field]: value })
      const { planning } = parsePlanning(stored, SEED)
      const loaded = textValue(planning, field)
      assert.equal(serializePlaylistRows(parsePlaylistRows(loaded)), loaded)
      assert.equal(loaded, value)
    })

    it(`${field} prints the same sheet lines after a round trip`, () => {
      const roundTripped = serializePlaylistRows(parsePlaylistRows(value))
      assert.deepEqual(playlistLines(roundTripped), playlistLines(value))
    })
  }

  it('a plan with no playlists saves empty, as today', () => {
    assert.deepEqual(parsePlaylistRows(''), [])
    assert.equal(serializePlaylistRows([]), '')
    assert.equal(
      serializePlaylistRows([{ kind: 'link', label: '', link: '', sep: ': ' }]),
      '',
    )
    assert.equal(serializePlaylistRows([{ kind: 'text', text: '  ' }]), '')
  })
})

describe('playlist rows: how a stored line parses', () => {
  it('a "Label: link" line is a label + link row keeping its separator', () => {
    assert.deepEqual(
      parsePlaylistRow(
        'Persian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
      ),
      {
        kind: 'link',
        label: 'Persian list',
        link: 'https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
        sep: ': ',
      },
    )
  })

  it('a "Label - link" line is a label + link row keeping its separator', () => {
    assert.deepEqual(parsePlaylistRow('Dinner - Spotify.com/1234'), {
      kind: 'link',
      label: 'Dinner',
      link: 'Spotify.com/1234',
      sep: ' - ',
    })
  })

  it('a bare link line stays one freeform row, exactly as written', () => {
    const line =
      'https://open.spotify.com/playlist/1M1Yi31vF2CXYXPdaCGzh2?si=abc'
    assert.deepEqual(parsePlaylistRow(line), { kind: 'text', text: line })
  })

  it('a line whose tail is prose stays one freeform row', () => {
    const line = 'Dinner: the playlist Sam made last summer'
    assert.deepEqual(parsePlaylistRow(line), { kind: 'text', text: line })
  })

  it('each field adds new rows with its own usual separator', () => {
    assert.equal(defaultSeparator('specialPlaylists'), ': ')
    assert.equal(defaultSeparator('playlistLinks'), ' - ')
  })
})

describe('playlist rows: adding and removing rows', () => {
  const roxana =
    'Reception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI\nPersian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo'

  it('Roxana’s two special playlists load as two label + link rows', () => {
    const rows = parsePlaylistRows(roxana)
    assert.equal(rows.length, 2)
    assert.deepEqual(rows[0], {
      kind: 'link',
      label: 'Reception dance list',
      link: 'https://music.youtube.com/playlist?list=PLRD-pFFIkEmI',
      sep: ': ',
    })
    assert.deepEqual(rows[1], {
      kind: 'link',
      label: 'Persian list',
      link: 'https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
      sep: ': ',
    })
  })

  it('an added row appends one line in the field’s format', () => {
    const rows = parsePlaylistRows(roxana)
    rows.push({
      kind: 'link',
      label: 'Cocktail hour',
      link: 'https://open.spotify.com/playlist/xyz',
      sep: defaultSeparator('specialPlaylists'),
    })
    assert.equal(
      serializePlaylistRows(rows),
      `${roxana}\nCocktail hour: https://open.spotify.com/playlist/xyz`,
    )
  })

  it('a removed row drops exactly its line', () => {
    const rows = parsePlaylistRows(roxana)
    assert.equal(
      serializePlaylistRows(rows.slice(1)),
      'Persian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
    )
    assert.equal(
      serializePlaylistRows(rows.slice(0, 1)),
      'Reception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI',
    )
  })

  it('clearing a row’s label leaves the link standing on its own line', () => {
    assert.equal(
      serializePlaylistRows([
        { kind: 'link', label: '', link: 'Spotify.com/1234', sep: ' - ' },
      ]),
      'Spotify.com/1234',
    )
  })
})

describe('playlist rows: the split anchors on the link (Claude’s edge cases)', () => {
  it('a label containing " - " keeps the whole label', () => {
    const line =
      'Father - Daughter dance - https://open.spotify.com/playlist/xyz'
    assert.deepEqual(parsePlaylistRow(line), {
      kind: 'link',
      label: 'Father - Daughter dance',
      link: 'https://open.spotify.com/playlist/xyz',
      sep: ' - ',
    })
    assert.equal(serializePlaylistRows(parsePlaylistRows(line)), line)
  })

  it('a label containing ": " keeps the whole label', () => {
    const line = 'Songs: dinner set: https://open.spotify.com/playlist/xyz'
    assert.deepEqual(parsePlaylistRow(line), {
      kind: 'link',
      label: 'Songs: dinner set',
      link: 'https://open.spotify.com/playlist/xyz',
      sep: ': ',
    })
    assert.equal(serializePlaylistRows(parsePlaylistRows(line)), line)
  })

  it('a link’s own "https:" colon is never a separator', () => {
    const line = 'https://open.spotify.com/playlist/xyz'
    assert.deepEqual(parsePlaylistRow(line), { kind: 'text', text: line })
    const labelled = 'Dinner - https://open.spotify.com/playlist/xyz'
    assert.deepEqual(parsePlaylistRow(labelled), {
      kind: 'link',
      label: 'Dinner',
      link: 'https://open.spotify.com/playlist/xyz',
      sep: ' - ',
    })
  })

  it('a line whose tail is not link-like still stays one freeform row', () => {
    const line = 'Dinner - the playlist Sam made last summer'
    assert.deepEqual(parsePlaylistRow(line), { kind: 'text', text: line })
    assert.equal(serializePlaylistRows(parsePlaylistRows(line)), line)
  })
})

describe('playlist rows: blank and partial rows (the deliberate rules)', () => {
  it('a row added and left empty leaves no trace in storage or on reload', () => {
    const rows = parsePlaylistRows('Dinner - Spotify.com/1234')
    rows.push({ kind: 'link', label: '', link: '', sep: ' - ' })
    rows.push({ kind: 'text', text: '' })
    const stored = serializePlaylistRows(rows)
    assert.equal(stored, 'Dinner - Spotify.com/1234')
    assert.equal(parsePlaylistRows(stored).length, 1)
  })

  it('a label-only row is kept as the label itself, and reloads as a text row holding it exactly', () => {
    const stored = serializePlaylistRows([
      { kind: 'link', label: 'Cousin Vinny list', link: '', sep: ': ' },
    ])
    assert.equal(stored, 'Cousin Vinny list')
    assert.deepEqual(parsePlaylistRows(stored), [
      { kind: 'text', text: 'Cousin Vinny list' },
    ])
  })

  it('a link-only row serializes as the bare link line', () => {
    const stored = serializePlaylistRows([
      { kind: 'link', label: '', link: 'https://youtu.be/abc', sep: ': ' },
    ])
    assert.equal(stored, 'https://youtu.be/abc')
    assert.deepEqual(parsePlaylistRows(stored), [
      { kind: 'text', text: 'https://youtu.be/abc' },
    ])
  })
})

describe('playlist rows: pasted line breaks split into rows at once', () => {
  it('two links pasted into one link field become two rows', () => {
    const rows = expandRowLines({
      kind: 'link',
      label: 'Dinner',
      link: 'https://a.example/1\nhttps://b.example/2',
      sep: ' - ',
    })
    assert.equal(rows.length, 2)
    assert.equal(
      serializePlaylistRows(rows),
      'Dinner - https://a.example/1\nhttps://b.example/2',
    )
    // And what reload shows is exactly those two rows — no silent change.
    assert.deepEqual(parsePlaylistRows(serializePlaylistRows(rows)), rows)
  })

  it('two labelled lines pasted into a text field become two link rows', () => {
    const rows = expandRowLines({
      kind: 'text',
      text: 'Dinner - Spotify.com/1234\nMust play - Spotify.com/3456',
    })
    assert.deepEqual(rows, [
      { kind: 'link', label: 'Dinner', link: 'Spotify.com/1234', sep: ' - ' },
      {
        kind: 'link',
        label: 'Must play',
        link: 'Spotify.com/3456',
        sep: ' - ',
      },
    ])
  })

  it('lines pasted into a label field keep the first as the label and parse the rest as rows', () => {
    const rows = expandRowLines({
      kind: 'link',
      label: 'First\nSecond: https://c.example/3',
      link: '',
      sep: ': ',
    })
    assert.equal(rows.length, 2)
    assert.equal(
      serializePlaylistRows(rows),
      'First\nSecond: https://c.example/3',
    )
  })

  it('CRLF pastes split the same way, and blank pasted lines vanish', () => {
    const rows = expandRowLines({
      kind: 'text',
      text: 'Dinner - Spotify.com/1234\r\n\r\nMust play - Spotify.com/3456',
    })
    assert.equal(rows.length, 2)
    assert.equal(
      serializePlaylistRows(rows),
      'Dinner - Spotify.com/1234\nMust play - Spotify.com/3456',
    )
  })

  it('a row with no line breaks comes back untouched', () => {
    for (const { value } of REAL_VALUES) {
      for (const row of parsePlaylistRows(value)) {
        assert.deepEqual(expandRowLines(row), [row])
      }
    }
    const single = { kind: 'text', text: 'one line only' } as const
    assert.deepEqual(expandRowLines(single), [single])
  })
})

describe('playlist rows: applyPaste — a real paste, read off the clipboard', () => {
  const emptyLinkRow = {
    kind: 'link',
    label: '',
    link: '',
    sep: ' - ',
  } as const

  it('two links pasted into an empty row’s link field become two rows', () => {
    const rows = applyPaste(
      emptyLinkRow,
      'link',
      'https://example.com/one\nhttps://example.com/two',
    )
    assert.equal(rows.length, 2)
    assert.equal(
      serializePlaylistRows(rows),
      'https://example.com/one\nhttps://example.com/two',
    )
    // What reload shows is exactly those rows — no silent change.
    assert.deepEqual(parsePlaylistRows(serializePlaylistRows(rows)), rows)
  })

  it('a "Label - link" first line pasted into an empty link field parses into label + link — it does not sit whole in the link box', () => {
    const rows = applyPaste(
      emptyLinkRow,
      'link',
      'Dinner - https://a\nhttps://b',
    )
    assert.equal(rows.length, 2)
    assert.deepEqual(rows[0], {
      kind: 'link',
      label: 'Dinner',
      link: 'https://a',
      sep: ' - ',
    })
    assert.equal(serializePlaylistRows(rows), 'Dinner - https://a\nhttps://b')
  })

  it("Claude's close-out: the two-line paste into an empty Special row yields BOTH rows — the second line is never dropped", () => {
    // The confirmation pass (Dec 15, 2026), Check 3. Martin's live
    // paste left the https://example.com/b line unaccounted for;
    // this runs the exact paste through applyPaste exactly as the
    // merged editor's onPaste handler invokes it for a Special row —
    // the row "Add a playlist" creates (sep ': ', the Special
    // separator) and the link field he pasted into.
    const rows = applyPaste(
      { kind: 'link', label: '', link: '', sep: ': ' },
      'link',
      'Dinner - https://example.com/a\nhttps://example.com/b',
    )
    assert.equal(rows.length, 2)
    assert.deepEqual(rows[0], {
      kind: 'link',
      label: 'Dinner',
      link: 'https://example.com/a',
      sep: ' - ',
    })
    assert.deepEqual(rows[1], { kind: 'text', text: 'https://example.com/b' })
    assert.equal(
      serializePlaylistRows(rows),
      'Dinner - https://example.com/a\nhttps://example.com/b',
    )
    // And a reload shows exactly those two rows — nothing appears,
    // nothing vanishes.
    assert.deepEqual(parsePlaylistRows(serializePlaylistRows(rows)), rows)
  })

  it('a multi-line paste into a text row splits into parsed rows', () => {
    const rows = applyPaste(
      { kind: 'text', text: '' },
      'text',
      'Dinner - Spotify.com/1234\nMust play - Spotify.com/3456',
    )
    assert.deepEqual(rows, [
      { kind: 'link', label: 'Dinner', link: 'Spotify.com/1234', sep: ' - ' },
      {
        kind: 'link',
        label: 'Must play',
        link: 'Spotify.com/3456',
        sep: ' - ',
      },
    ])
  })

  it('a multi-line paste into an empty row’s label field splits the same way', () => {
    const rows = applyPaste(
      { kind: 'link', label: '', link: '', sep: ': ' },
      'label',
      'Reception dance list: https://x.example/1\nPersian list: https://x.example/2',
    )
    assert.equal(rows.length, 2)
    assert.equal(
      serializePlaylistRows(rows),
      'Reception dance list: https://x.example/1\nPersian list: https://x.example/2',
    )
  })

  it('a paste into a non-empty link field preserves what was there and splits the rest', () => {
    const rows = applyPaste(
      {
        kind: 'link',
        label: 'Dinner',
        link: 'https://a.example/1',
        sep: ' - ',
      },
      'link',
      '\nhttps://b.example/2',
    )
    assert.equal(
      serializePlaylistRows(rows),
      'Dinner - https://a.example/1\nhttps://b.example/2',
    )
    assert.deepEqual(parsePlaylistRows(serializePlaylistRows(rows)), rows)
  })

  it('a paste into a non-empty label field keeps the first line as the label', () => {
    const rows = applyPaste(
      { kind: 'link', label: 'First', link: '', sep: ': ' },
      'label',
      '\nSecond: https://c.example/3',
    )
    assert.equal(rows.length, 2)
    assert.equal(
      serializePlaylistRows(rows),
      'First\nSecond: https://c.example/3',
    )
  })

  it('CRLF pastes split the same way, and blank pasted lines vanish', () => {
    const rows = applyPaste(
      emptyLinkRow,
      'link',
      'https://example.com/one\r\n\r\nhttps://example.com/two',
    )
    assert.equal(rows.length, 2)
    assert.equal(
      serializePlaylistRows(rows),
      'https://example.com/one\nhttps://example.com/two',
    )
  })

  it('a paste with no line breaks just joins the field — one row in, one row out', () => {
    assert.deepEqual(
      applyPaste(
        { kind: 'link', label: 'Din', link: '', sep: ' - ' },
        'label',
        'ner',
      ),
      [{ kind: 'link', label: 'Dinner', link: '', sep: ' - ' }],
    )
  })
})

describe('playlist rows: spotify URIs and scheme-less links', () => {
  it('a spotify: URI counts as a link, so its line splits into label + link and round-trips', () => {
    const line = 'Dinner: spotify:playlist:abc123'
    assert.deepEqual(parsePlaylistRow(line), {
      kind: 'link',
      label: 'Dinner',
      link: 'spotify:playlist:abc123',
      sep: ': ',
    })
    assert.equal(serializePlaylistRows(parsePlaylistRows(line)), line)
  })

  it('a scheme-less open.spotify.com link parses as a link', () => {
    const line = 'Dinner - open.spotify.com/playlist/xyz'
    assert.deepEqual(parsePlaylistRow(line), {
      kind: 'link',
      label: 'Dinner',
      link: 'open.spotify.com/playlist/xyz',
      sep: ' - ',
    })
    assert.equal(serializePlaylistRows(parsePlaylistRows(line)), line)
  })

  it('a bare spotify: URI line stays one freeform row, like a bare web link', () => {
    const line = 'spotify:playlist:abc123'
    assert.deepEqual(parsePlaylistRow(line), { kind: 'text', text: line })
  })

  it('prose that merely mentions spotify stays a freeform row', () => {
    const line = 'Note: spotify is where our playlists live'
    assert.deepEqual(parsePlaylistRow(line), { kind: 'text', text: line })
  })
})

describe('the one Playlists question: a single helper line', () => {
  const helper = (id: string) =>
    QUESTIONS.find((question) => question.id === id)?.helper ?? ''

  it('the merged question carries one helper covering presets and specials', () => {
    // The two boxes merged (Martin's simplification, Dec 15, 2026),
    // so the two helper lines became one.
    assert.equal(
      helper('playlists'),
      'One link for each part of the day — plus room for special ones.',
    )
  })

  it('the retired boxes are no longer questions', () => {
    assert.equal(
      QUESTIONS.some((question) => question.id === 'playlistLinks'),
      false,
    )
    assert.equal(
      QUESTIONS.some((question) => question.id === 'specialPlaylists'),
      false,
    )
  })
})
