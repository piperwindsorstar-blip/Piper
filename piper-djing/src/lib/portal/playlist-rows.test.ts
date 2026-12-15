import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parsePlanning } from '../crm/planning.ts'
import type { PlanningSeed } from '../crm/planning.ts'
import { playlistLines } from './sheet-lines.ts'
import { textValue } from './questions.ts'
import {
  defaultSeparator,
  parsePlaylistRow,
  parsePlaylistRows,
  serializePlaylistRows,
} from './playlist-rows.ts'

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
