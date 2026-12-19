import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Source pins for the NP2 "Tracklist" homepage (Martin's pick, Dec
 * 18–19, 2026; the approved true mockup is the build reference). These
 * pin the ruled composition and copy the same way the other component
 * tests pin theirs: the whole-day line on screen one, the planning line
 * on exactly the three packages Martin named, The After Party's
 * cocktails wording, and the OG photo as the link preview image.
 */

const nowPlaying = readFileSync(
  new URL('./now-playing.tsx', import.meta.url),
  'utf8',
)
const page = readFileSync(new URL('./page.tsx', import.meta.url), 'utf8')
const indexRoute = readFileSync(
  new URL('../../routes/index.tsx', import.meta.url),
  'utf8',
)
const seo = readFileSync(
  new URL('../../lib/seo.ts', import.meta.url),
  'utf8',
)

describe('NP2 homepage: composition', () => {
  it('the page composes NowPlaying and none of the old sections', () => {
    assert.ok(page.includes('<NowPlaying'))
    for (const gone of [
      'HomeTabs',
      'PromiseTabs',
      'EventCards',
      'InstagramStrip',
      'BrandStrip',
      'VenueBand',
      '<Hero',
      'FinalCta',
    ]) {
      assert.ok(!page.includes(gone), `page.tsx still references ${gone}`)
    }
  })

  it('the OG photo runs whole as the cover, from the content constants', () => {
    assert.ok(nowPlaying.includes('PORTRAIT_SRC'))
    assert.ok(nowPlaying.includes('PORTRAIT_ALT'))
  })

  it('both play buttons open the real date checker in its dialog', () => {
    assert.ok(nowPlaying.includes('<DateChecker embedded />'))
    assert.ok(nowPlaying.includes('<dialog'))
    const plays = nowPlaying.match(/<PlayCheck onOpen=\{onCheckDate\} \/>/g)
    assert.equal(plays?.length, 2)
  })
})

describe('NP2 homepage: ruled copy', () => {
  it('carries the whole-day line, the rating line and the towns', () => {
    assert.ok(
      nowPlaying.includes(
        "'One DJ for your whole day. Ceremony to last song.'",
      ),
    )
    assert.ok(nowPlaying.includes("'5.0 on Google · 8 reviews'"))
    assert.ok(nowPlaying.includes('Brant County'))
    assert.ok(nowPlaying.includes('Brantford wedding DJ'))
  })

  it('the planning line sits on exactly the three packages Martin named', () => {
    const planningFlags = nowPlaying.match(/planning: (true|false)/g) ?? []
    assert.deepEqual(planningFlags, [
      'planning: true',
      'planning: false',
      'planning: true',
      'planning: true',
    ])
    assert.ok(
      nowPlaying.includes(
        "'Includes a planning call, a written timeline and your must-play and do-not-play lists.'",
      ),
    )
  })

  it('The After Party starts at the cocktail hour', () => {
    assert.ok(nowPlaying.includes("len: 'Cocktails to last song'"))
    assert.ok(!nowPlaying.includes("len: 'Reception'"))
  })

  it("What's included links to the Weddings page", () => {
    assert.ok(nowPlaying.includes('to="/weddings"'))
    assert.ok(nowPlaying.includes('What’s included'))
  })

  it("Todd's review stands plain with its ruled byline", () => {
    assert.ok(
      nowPlaying.includes("reviews.find((review) => review.names === 'Todd Munroe')"),
    )
    assert.ok(
      nowPlaying.includes("'Todd Munroe, reviewed Oct 13, 2026'"),
    )
    assert.ok(nowPlaying.includes('Read them on Google'))
  })

  it('keeps both commitment lines', () => {
    assert.ok(
      nowPlaying.includes('I reply personally within one business day.'),
    )
    assert.ok(nowPlaying.includes('I follow up after your wedding.'))
  })
})

describe('NP2 homepage: link preview image', () => {
  it('the booth photo is the OG and Twitter image for the homepage only', () => {
    assert.ok(
      seo.includes(
        'export const HOME_OG_IMAGE = `${site.url}/photos/dj-piper-at-the-booth.jpg`',
      ),
    )
    assert.ok(indexRoute.includes('HOME_OG_IMAGE'))
    assert.ok(indexRoute.includes("name: 'twitter:image'"))
    assert.ok(!indexRoute.includes('WEDDING_OG_IMAGE'))
  })
})
