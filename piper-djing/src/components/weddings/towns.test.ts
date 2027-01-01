import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { TOWN_LIST, TOWNS } from './towns.ts'

describe('town pages', () => {
  it('has one page per town', () => {
    assert.deepEqual(
      TOWN_LIST.map((town) => town.name),
      ['Hamilton', 'Cambridge', 'Paris', 'Woodstock', 'Burlington', 'Guelph', 'Oakville', 'Kitchener-Waterloo', 'Niagara'],
    )
    for (const [path, town] of Object.entries(TOWNS)) {
      assert.equal(town.path, path)
      assert.match(town.title, new RegExp(`^${town.name}.* wedding DJ \\| Piper P Wedding DJ$`))
    }
  })

  it('gives every town its own words, not a copy', () => {
    const texts = TOWN_LIST.flatMap((town) => [town.description, town.intro, ...town.body, ...(town.nearby ? [town.nearby] : [])])
    assert.equal(new Set(texts).size, texts.length)
    for (const town of TOWN_LIST) {
      assert.ok(town.description.length < 155, `${town.name} description is too long`)
      assert.ok(town.description.includes(town.name))
    }
  })

  it('runs every town on the short page, travel in the travel card only', () => {
    for (const town of TOWN_LIST) {
      assert.equal(town.shortPage, true, `${town.name} is not on the short page`)
      // The travel answer stands on the page once, in the travel card, and
      // no question repeats it.
      assert.ok(town.travel.length > 0, `${town.name} has no travel answer`)
      assert.equal(
        town.faq.filter(([q]) => /charge travel/i.test(q)).length,
        0,
        `${town.name} still asks the travel question`,
      )
      // One or two questions of its own, never the shared set.
      assert.ok(town.faq.length >= 1 && town.faq.length <= 2, `${town.name} faq count`)
    }
  })

  it('gives every town its own theme and motif', () => {
    const panels = TOWN_LIST.map((town) => town.theme.panel)
    assert.equal(new Set(panels).size, panels.length)
    for (const town of TOWN_LIST) {
      assert.notEqual(town.theme.motif, 'none', `${town.name} has no motif`)
    }
  })

  it('keeps em dashes out of the town copy', () => {
    for (const town of TOWN_LIST) {
      const texts = [
        town.title,
        town.description,
        town.intro,
        ...town.body,
        town.travel,
        ...(town.nearby ? [town.nearby] : []),
        ...(town.nearbyNote ? [town.nearbyNote] : []),
        ...(town.venueLine ? [town.venueLine] : []),
        ...(town.evidenceReview ? [town.evidenceReview.quote, town.evidenceReview.byline] : []),
        ...town.faq.flat(),
      ]
      for (const text of texts) assert.doesNotMatch(text, /—/, `${town.name}: ${text}`)
    }
  })

  it('lists played venues only where the record supports them', () => {
    assert.deepEqual(TOWNS['/cambridge-wedding-dj'].venues, ['Cambridge Mill', 'Tapestry Hall'])
    const paris = TOWNS['/paris-wedding-dj']
    assert.deepEqual(paris.venues, ["River's Edge at the Arlington", 'Baily Farm'])
    // Martin's career count at River's Edge is over 50 weddings (Dec 25,
    // 2026); the old six figure only counted the 2026 Desk records.
    assert.match(paris.venueLine ?? '', /Over 50 weddings at River's Edge/)
    assert.doesNotMatch(paris.venueLine ?? '', /six/i)
    assert.match(paris.faq[0]?.[1] ?? '', /over 50 weddings/)
    assert.equal(paris.venueLink?.href, '/rivers-edge-wedding-dj')
    for (const path of [
      '/woodstock-wedding-dj',
      '/burlington-wedding-dj',
      '/guelph-wedding-dj',
      '/oakville-wedding-dj',
      '/kitchener-waterloo-wedding-dj',
    ] as const) {
      assert.equal(TOWNS[path].venues, undefined, `${path} lists venues`)
      assert.equal(TOWNS[path].venueLine, undefined, `${path} carries a venue line`)
    }
  })

  it('runs the evidence band on the five towns with no played venues', () => {
    // The evidence pass (Dec 25, 2026): the towns with no venue list carry
    // Martin himself and one real review instead; the venue towns carry
    // their rooms and no band.
    for (const path of [
      '/woodstock-wedding-dj',
      '/burlington-wedding-dj',
      '/guelph-wedding-dj',
      '/oakville-wedding-dj',
      '/kitchener-waterloo-wedding-dj',
    ] as const) {
      assert.equal(TOWNS[path].evidence, true, `${path} has no evidence band`)
    }
    for (const path of [
      '/hamilton-wedding-dj',
      '/cambridge-wedding-dj',
      '/paris-wedding-dj',
      '/niagara-wedding-dj',
    ] as const) {
      assert.equal(TOWNS[path].evidence, undefined, `${path} carries the band`)
      assert.equal(TOWNS[path].evidenceReview, undefined, `${path} carries a band review`)
    }
  })

  it('gives each band town a different real review', () => {
    // The rotation (Dec 25, 2026): the band no longer repeats Todd
    // Munroe's review on all five pages. Each band town carries its own
    // Google review, verbatim from the Desk record, under the band's
    // byline format; Todd's stands on Oakville alone, the page the
    // mockup was approved on.
    const band = TOWN_LIST.filter((town) => town.evidence)
    assert.equal(band.length, 5)
    const quotes = band.map((town) => town.evidenceReview?.quote)
    assert.ok(quotes.every((quote) => typeof quote === 'string' && quote.length > 0))
    assert.equal(new Set(quotes).size, 5, 'band reviews are not all different')
    const bylines = band.map((town) => town.evidenceReview?.byline)
    assert.equal(new Set(bylines).size, 5, 'band bylines are not all different')
    for (const town of band) {
      assert.match(town.evidenceReview?.byline ?? '', / · Google review$/, `${town.name} byline`)
    }
    const todd = band.filter((town) => town.evidenceReview?.byline.startsWith('Todd Munroe'))
    assert.equal(todd.length, 1, "Todd Munroe's review stands on more than one band page")
    assert.equal(todd[0]?.name, 'Oakville')
  })

  it('keeps the crowd generalisations out of the town copy', () => {
    // Cut in the evidence pass (Dec 25, 2026): claims about a town's crowds
    // that Piper cannot back up. Venue types and geography stay.
    const all = JSON.stringify(TOWNS)
    for (const phrase of [
      'all seem to know each other',
      'known each other for years',
      'keeps the town young',
      'lean formal',
      'matches that polish',
      'most polished wedding rooms',
      'keeping the floors young',
      'young crowds',
    ]) {
      assert.doesNotMatch(all, new RegExp(phrase), phrase)
    }
    // The factual replacements stand in their place.
    assert.match(
      TOWNS['/paris-wedding-dj'].body[1] ?? '',
      /Piper reads the room and keeps the floor moving/,
    )
    assert.match(
      TOWNS['/oakville-wedding-dj'].intro,
      /wedding rooms all along the lake/,
    )
    assert.match(
      TOWNS['/kitchener-waterloo-wedding-dj'].body[1] ?? '',
      /big rooms of every kind/,
    )
  })

  it('gives Hamilton its own two questions on the short page', () => {
    const hamilton = TOWNS['/hamilton-wedding-dj']
    assert.equal(hamilton.shortPage, true)
    assert.deepEqual(
      hamilton.faq.map(([question]) => question),
      [
        'Have you played our Hamilton venue?',
        'What about parking at downtown Hamilton venues?',
      ],
    )
    // The travel answer still stands on the page, in the travel card.
    assert.equal(hamilton.travel.includes('Stoney Creek'), true)
    assert.equal(hamilton.faq.filter(([q]) => /travel/i.test(q)).length, 0)
  })

  it('gives Kitchener-Waterloo its own page, theme and travel band', () => {
    const kw = TOWNS['/kitchener-waterloo-wedding-dj']
    assert.equal(kw.shortPage, true)
    assert.equal(kw.theme.motif, 'skyline')
    // The travel answer comes from the site's own bands in rules.ts:
    // the twin cities sit 55 to 65 km out, inside the 50 to 100 km band.
    assert.match(kw.travel, /50 to 100 km band/)
    assert.match(kw.travel, /\$110/)
    assert.deepEqual(
      kw.faq.map(([question]) => question),
      [
        'Which parts of Kitchener-Waterloo do you cover?',
        'Our wedding lands on an Oktoberfest weekend. Anything we should know?',
      ],
    )
    // Bingemans is a Pynx-specific room (Martin's ruling, Dec 25, 2026):
    // he played it through Pynx, so the Piper P page makes no claim on it
    // anywhere: no venue list, no venue line, no mention in the copy.
    assert.equal(kw.venues, undefined)
    assert.equal(kw.venueLine, undefined)
    assert.doesNotMatch(JSON.stringify(kw), /Bingemans/)
  })

  it('gives Niagara its own page, theme, venues and split travel bands', () => {
    const niagara = TOWNS['/niagara-wedding-dj']
    assert.equal(niagara.shortPage, true)
    assert.equal(niagara.theme.motif, 'vines')
    // The three rooms Martin confirmed he has played in Niagara
    // (Dec 25, 2026), and only those three.
    assert.deepEqual(niagara.venues, [
      'Kehoe & Kin',
      'Fieldstone at Bench',
      'White Oaks Resort & Spa',
    ])
    // Travel comes from the site's own bands in rules.ts, and Niagara
    // splits across two of them: the Bench, St. Catharines and Wainfleet
    // sit 75 to 95 km out ($110), while Niagara Falls and
    // Niagara-on-the-Lake run past 100 km ($250).
    assert.match(niagara.travel, /50 to 100 km is \$110/)
    assert.match(niagara.travel, /past 100 km is \$250/)
    assert.deepEqual(
      niagara.faq.map(([question]) => question),
      [
        'Have you played our Niagara venue?',
        'Our ceremony is outside at a winery. Can you cover it?',
      ],
    )
    assert.match(niagara.faq[0]?.[1] ?? '', /Kehoe & Kin/)
    assert.match(niagara.faq[0]?.[1] ?? '', /Fieldstone at Bench/)
    assert.match(niagara.faq[0]?.[1] ?? '', /White Oaks Resort & Spa/)
  })

  it('keeps the home street off the public town pages', () => {
    for (const town of TOWN_LIST) {
      assert.doesNotMatch(JSON.stringify(town), /Butcher/)
    }
  })

  it('lists every town page in the sitemap', () => {
    const sitemap = readFileSync(
      new URL('../../routes/sitemap[.]xml.ts', import.meta.url),
      'utf8',
    )
    for (const town of TOWN_LIST) assert.ok(sitemap.includes(`publicUrl('${town.path}')`))
  })
})
