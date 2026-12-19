import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning } from '../crm/planning.ts'
import type { Planning } from '../crm/planning.ts'
import {
  pasteIntoPreset,
  playlistFields,
  playlistLabels,
  playlistModel,
  playlistPresetsFor,
  playlistsText,
  presetFieldForLabel,
} from './playlists.ts'

const seed = {
  coupleNames: '',
  email: '',
  phone: '',
  weddingDate: '',
  venueName: '',
}

function plan(patch: Partial<Planning>): Planning {
  return { ...blankPlanning(seed), ...patch }
}

/** Roxana & Ibu's stored playlists, exactly as the Desk holds them. */
const ROXANA = plan({
  playlistLinks: 'Dinner - Spotify.com/1234\nMust play - Spotify.com/3456',
  specialPlaylists:
    'Reception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI\nPersian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
})

/** CJ & Laura's one stored playlist: a bare link in the retired field. */
const CJ_LAURA = plan({
  preCeremony:
    'https://open.spotify.com/playlist/1M1Yi31vF2CXYXPdaCGzh2?si=rWYEkBR2QBGDm5LRd6qZyQ&utm_source=copy-link&pi=S1jM-xAgTCGA4',
})

describe('the combined Playlists model folds the legacy box losslessly', () => {
  it("Roxana's dinner line fills the Dinner preset; the rest become Special rows", () => {
    const model = playlistModel(ROXANA)
    assert.equal(model.presets.dinner, 'Spotify.com/1234')
    assert.equal(model.presets.preCeremony, '')
    assert.equal(model.presets.cocktail, '')
    assert.equal(model.presets.dance, '')
    // The folded-in leftover keeps its place ahead of the entries
    // that were always special.
    assert.deepEqual(
      model.special.map((row) => (row.kind === 'link' ? row.label : row.text)),
      ['Must play', 'Reception dance list', 'Persian list'],
    )
  })

  it("a save writes Roxana's playlists to the canonical fields and clears the legacy box", () => {
    const fields = playlistFields(playlistModel(ROXANA))
    assert.equal(fields.dinner, 'Spotify.com/1234')
    assert.equal(fields.preCeremony, '')
    assert.equal(fields.cocktail, '')
    assert.equal(fields.dance, '')
    assert.equal(
      fields.specialPlaylists,
      'Must play - Spotify.com/3456\nReception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI\nPersian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
    )
    assert.equal(fields.playlistLinks, '')
  })

  it('folding then saving then folding again changes nothing (idempotent)', () => {
    const saved = plan(playlistFields(playlistModel(ROXANA)))
    assert.deepEqual(playlistModel(saved), playlistModel(ROXANA))
    assert.deepEqual(
      playlistFields(playlistModel(saved)),
      playlistFields(playlistModel(ROXANA)),
    )
  })

  it("CJ & Laura's bare pre-ceremony link shows in its preset row", () => {
    const model = playlistModel(CJ_LAURA)
    assert.equal(model.presets.preCeremony, CJ_LAURA.preCeremony)
    assert.deepEqual(model.special, [])
    const fields = playlistFields(model)
    assert.equal(fields.preCeremony, CJ_LAURA.preCeremony)
    assert.equal(fields.specialPlaylists, '')
    assert.equal(fields.playlistLinks, '')
  })

  it('preset labels match case-insensitively, unhyphenated, and by house name', () => {
    assert.equal(presetFieldForLabel('Pre ceremony'), 'preCeremony')
    assert.equal(presetFieldForLabel('PRE-CEREMONY'), 'preCeremony')
    assert.equal(presetFieldForLabel('preceremony'), 'preCeremony')
    assert.equal(presetFieldForLabel('Cocktail hour'), 'cocktail')
    assert.equal(presetFieldForLabel('  Dinner  '), 'dinner')
    assert.equal(presetFieldForLabel('Dancing'), 'dance')
    assert.equal(presetFieldForLabel('Must play'), null)
    assert.equal(presetFieldForLabel(''), null)
  })

  it("Claude's variants match their presets regardless of case or punctuation", () => {
    // The confirmation pass (Dec 15, 2026): plurals and the longer
    // dance name a couple would plausibly write must find their
    // preset, and punctuation must not matter.
    assert.equal(presetFieldForLabel('Cocktails'), 'cocktail')
    assert.equal(presetFieldForLabel('COCKTAILS'), 'cocktail')
    assert.equal(presetFieldForLabel('Dance floor'), 'dance')
    assert.equal(presetFieldForLabel('DANCE FLOOR'), 'dance')
    assert.equal(presetFieldForLabel('dancefloor'), 'dance')
    assert.equal(presetFieldForLabel('Pre-ceremony'), 'preCeremony')
    assert.equal(presetFieldForLabel('Dinner!'), 'dinner')
    assert.equal(presetFieldForLabel('Cocktail  hour'), 'cocktail')
    // Near misses still fall to Special, the safe side: a first
    // dance is a moment, not the dance-floor preset.
    assert.equal(presetFieldForLabel('First dance'), null)
    // 'Ceremony' named no preset in this pass; it names one since
    // Martin added the Ceremony preset for The Aisle (Dec 15, 2026,
    // later the same day) — pinned in the Ceremony describe below.
    assert.equal(presetFieldForLabel('Ceremony'), 'ceremony')
  })

  it("a folded line never overrides the preset's own field — it becomes a Special row", () => {
    const model = playlistModel(
      plan({
        dinner: 'https://open.spotify.com/playlist/ours',
        playlistLinks: 'Dinner - Spotify.com/1234',
      }),
    )
    assert.equal(model.presets.dinner, 'https://open.spotify.com/playlist/ours')
    assert.deepEqual(
      model.special.map((row) =>
        row.kind === 'link' ? `${row.label}${row.sep}${row.link}` : row.text,
      ),
      ['Dinner - Spotify.com/1234'],
    )
  })

  it('the collision case survives a save: preset untouched, line kept as a labelled Special row', () => {
    // Claude's confirmation pass (Dec 15, 2026), Check 1: the dinner
    // field is already filled and a legacy line names Dinner too.
    // The line must land in Special with its label — never dropped,
    // never overwriting the preset — and a save must keep both.
    const fields = playlistFields(
      playlistModel(
        plan({
          dinner: 'https://open.spotify.com/playlist/ours',
          playlistLinks: 'Dinner - https://example.com/other',
        }),
      ),
    )
    assert.equal(fields.dinner, 'https://open.spotify.com/playlist/ours')
    assert.equal(fields.specialPlaylists, 'Dinner - https://example.com/other')
    assert.equal(fields.playlistLinks, '')
  })

  it('two folded lines naming the same preset: the first fills it, the second goes Special', () => {
    const model = playlistModel(
      plan({
        playlistLinks: 'Dinner - Spotify.com/1111\nDinner - Spotify.com/2222',
      }),
    )
    assert.equal(model.presets.dinner, 'Spotify.com/1111')
    assert.equal(model.special.length, 1)
    assert.equal(
      model.special[0]?.kind === 'link' ? model.special[0].link : '',
      'Spotify.com/2222',
    )
  })

  it('bare-link and prose lines from the legacy box become Special rows, in order', () => {
    const model = playlistModel(
      plan({
        playlistLinks:
          'https://open.spotify.com/playlist/bare\nThe big band one Sam made',
      }),
    )
    assert.deepEqual(
      model.special.map((row) => (row.kind === 'text' ? row.text : row.label)),
      ['https://open.spotify.com/playlist/bare', 'The big band one Sam made'],
    )
  })

  it('an untouched plan folds to an empty model and saves back blank', () => {
    const model = playlistModel(plan({}))
    assert.deepEqual(model.special, [])
    assert.equal(playlistsText(plan({})), '')
    assert.deepEqual(playlistFields(model), {
      preCeremony: '',
      ceremony: '',
      cocktail: '',
      dinner: '',
      dance: '',
      specialPlaylists: '',
      playlistLinks: '',
    })
  })

  it('the combined text and labels name every playlist exactly once', () => {
    assert.equal(
      playlistsText(ROXANA),
      'Dinner - Spotify.com/1234\nMust play - Spotify.com/3456\nReception dance list: https://music.youtube.com/playlist?list=PLRD-pFFIkEmI\nPersian list: https://music.youtube.com/playlist?list=PLd0Z5AxZ4iBo',
    )
    assert.deepEqual(playlistLabels(ROXANA), [
      'Dinner',
      'Must play',
      'Reception dance list',
      'Persian list',
    ])
    assert.deepEqual(playlistLabels(CJ_LAURA), ['Pre-ceremony'])
  })
})

describe('the Ceremony preset (The Aisle only)', () => {
  it('the shown preset sets are per package, in display order', () => {
    assert.deepEqual(
      playlistPresetsFor(false).map(({ field }) => field),
      ['preCeremony', 'cocktail', 'dinner', 'dance'],
    )
    assert.deepEqual(
      playlistPresetsFor(true).map(({ field }) => field),
      ['preCeremony', 'ceremony'],
    )
  })

  it('the ceremony field rides the model and a save, like any preset', () => {
    const model = playlistModel(
      plan({ ceremony: 'https://open.spotify.com/playlist/ceremony' }),
      true,
    )
    assert.equal(
      model.presets.ceremony,
      'https://open.spotify.com/playlist/ceremony',
    )
    const fields = playlistFields(model)
    assert.equal(fields.ceremony, 'https://open.spotify.com/playlist/ceremony')
    // Folding then saving then folding again changes nothing.
    const saved = plan(fields)
    assert.deepEqual(playlistModel(saved, true), model)
  })

  it("a legacy 'Ceremony' line folds into the preset for an Aisle couple whose preset is empty", () => {
    const model = playlistModel(
      plan({ playlistLinks: 'Ceremony - Spotify.com/7777' }),
      true,
    )
    assert.equal(model.presets.ceremony, 'Spotify.com/7777')
    assert.deepEqual(model.special, [])
  })

  it("a legacy 'Ceremony' line goes Special once the Aisle couple's preset is filled", () => {
    const model = playlistModel(
      plan({
        ceremony: 'https://open.spotify.com/playlist/ours',
        playlistLinks: 'Ceremony - Spotify.com/7777',
      }),
      true,
    )
    assert.equal(
      model.presets.ceremony,
      'https://open.spotify.com/playlist/ours',
    )
    assert.deepEqual(
      model.special.map((row) =>
        row.kind === 'link' ? `${row.label}${row.sep}${row.link}` : row.text,
      ),
      ['Ceremony - Spotify.com/7777'],
    )
  })

  it("a legacy 'Ceremony' line goes Special for a full-day couple, preset untouched", () => {
    const model = playlistModel(
      plan({ playlistLinks: 'Ceremony - Spotify.com/7777' }),
    )
    assert.equal(model.presets.ceremony, '')
    assert.deepEqual(
      model.special.map((row) =>
        row.kind === 'link' ? `${row.label}${row.sep}${row.link}` : row.text,
      ),
      ['Ceremony - Spotify.com/7777'],
    )
  })

  it('the combined text counts only the groups the couple is shown', () => {
    // A downgraded couple: their dinner link is stored but hidden,
    // so it must not read as an answer for The Aisle — and their
    // ceremony link must, while a full-day reading keeps the dinner.
    const downgraded = plan({
      dinner: 'https://open.spotify.com/playlist/dinner',
      ceremony: 'https://open.spotify.com/playlist/ceremony',
    })
    assert.equal(
      playlistsText(downgraded, true),
      'Ceremony - https://open.spotify.com/playlist/ceremony',
    )
    assert.equal(
      playlistsText(downgraded, false),
      'Dinner - https://open.spotify.com/playlist/dinner',
    )
    assert.deepEqual(playlistLabels(downgraded, true), ['Ceremony'])
    const hiddenOnly = plan({
      dinner: 'https://open.spotify.com/playlist/dinner',
    })
    assert.equal(playlistsText(hiddenOnly, true), '')
    assert.equal(
      playlistsText(hiddenOnly, false),
      'Dinner - https://open.spotify.com/playlist/dinner',
    )
  })

  it('a paste naming Ceremony sets the Ceremony preset, like any preset', () => {
    const next = pasteIntoPreset(
      playlistModel(plan({}), true),
      'ceremony',
      'Ceremony - https://example.com/a\nhttps://example.com/b',
    )
    assert.equal(next.presets.ceremony, 'https://example.com/a')
    assert.deepEqual(next.special, [
      { kind: 'text', text: 'https://example.com/b' },
    ])
  })
})

describe('pasting into a preset link field', () => {
  it('a bare-links paste into an empty preset sets the first and sends the rest to Special', () => {
    const next = pasteIntoPreset(
      playlistModel(plan({})),
      'dinner',
      'https://example.com/one\nhttps://example.com/two',
    )
    assert.equal(next.presets.dinner, 'https://example.com/one')
    assert.deepEqual(
      next.special.map((row) => (row.kind === 'text' ? row.text : row.label)),
      ['https://example.com/two'],
    )
  })

  it("a label + link line naming the preset sets the preset's link", () => {
    const next = pasteIntoPreset(
      playlistModel(plan({})),
      'dinner',
      'Dinner - https://example.com/a\nhttps://example.com/b',
    )
    assert.equal(next.presets.dinner, 'https://example.com/a')
    assert.equal(next.special.length, 1)
    // The spilled second line is the b line itself, as its own row.
    assert.deepEqual(next.special[0], {
      kind: 'text',
      text: 'https://example.com/b',
    })
  })

  it('a line naming a different part of the day goes to Special, preset untouched', () => {
    const next = pasteIntoPreset(
      playlistModel(plan({})),
      'dinner',
      'Cocktail - https://example.com/c',
    )
    assert.equal(next.presets.dinner, '')
    assert.equal(next.special.length, 1)
  })

  it('a paste never overwrites a link already in the preset — every line goes Special', () => {
    const before = playlistModel(
      plan({ dinner: 'https://open.spotify.com/playlist/ours' }),
    )
    const next = pasteIntoPreset(
      before,
      'dinner',
      'https://example.com/one\nhttps://example.com/two',
    )
    assert.equal(next.presets.dinner, 'https://open.spotify.com/playlist/ours')
    assert.equal(next.special.length, 2)
  })

  it('a blank paste changes nothing', () => {
    const before = playlistModel(ROXANA)
    assert.equal(pasteIntoPreset(before, 'dance', '\n  \n'), before)
  })
})
