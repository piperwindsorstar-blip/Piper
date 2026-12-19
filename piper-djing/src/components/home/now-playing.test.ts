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
const styles = readFileSync(
  new URL('../../styles.css', import.meta.url),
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

  it('the tracks run in the approved order, numbered 01 to 04', () => {
    const ids = [...nowPlaying.matchAll(/id: '(full|reception|stag|ceremony)'/g)].map(
      (m) => m[1],
    )
    assert.deepEqual(ids, ['full', 'reception', 'stag', 'ceremony'])
    const names = [...nowPlaying.matchAll(/name: '(The [^']+)'/g)].map(
      (m) => m[1],
    )
    assert.deepEqual(names, [
      'The Main Event',
      'The After Party',
      'The Pre-Party',
      'The Aisle',
    ])
    const nums = [...nowPlaying.matchAll(/num: '(\d{2})'/g)].map((m) => m[1])
    assert.deepEqual(nums, ['01', '02', '03', '04'])
    // The planning flags ride with their packages through the reorder:
    // Main Event, Pre-Party and Aisle carry it; The After Party does not.
    const planningById = [
      ...nowPlaying.matchAll(
        /id: '(full|reception|stag|ceremony)',[\s\S]*?planning: (true|false)/g,
      ),
    ].map((m) => [m[1], m[2]])
    assert.deepEqual(planningById, [
      ['full', 'true'],
      ['reception', 'false'],
      ['stag', 'true'],
      ['ceremony', 'true'],
    ])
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

describe('NP2 homepage: mockup rhythm', () => {
  it('the readout rows run at the mockup size and the values never wrap', () => {
    const rows = nowPlaying.match(/text-\[12\.5px\] leading-\[1\.4\]/g) ?? []
    assert.equal(rows.length, 2)
    const nowrap = nowPlaying.match(/whitespace-nowrap/g) ?? []
    assert.equal(nowrap.length, 2)
    // Below 400px the cover and gaps step down a notch so the rating
    // value still fits its row on one line; at 400px and up the mockup's
    // 124px cover and full gaps stand.
    assert.ok(nowPlaying.includes('min-[400px]:w-[124px]'))
    assert.ok(nowPlaying.includes('min-[400px]:gap-4'))
  })

  it('the review break is 20px to the hairline, the quote 10px under it', () => {
    assert.ok(nowPlaying.includes('className="bp-pad mt-5 pb-0 scroll-mt-24"'))
    assert.ok(nowPlaying.includes('border-t border-white/10 pt-2.5'))
    assert.ok(!nowPlaying.includes('mt-14'))
    assert.ok(!nowPlaying.includes('pt-10'))
  })
})

describe('NP2 homepage: T2 trimmed (Dec 19, 2026)', () => {
  it('section gaps run at 20px, with bp-pad bottom padding neutralised', () => {
    // Every NowPlaying section carries pb-0 so the shared bp-pad bottom
    // padding cannot widen the set rhythm; gaps are margins only.
    const sections = nowPlaying.match(/className="bp-pad [^"]*pb-0/g) ?? []
    assert.equal(sections.length, 6)
    assert.ok(!nowPlaying.includes('bp-pad mt-10'))
    assert.ok(!nowPlaying.includes('bp-pad mt-6'))
  })

  it('line-heights run at the compressed takes: body 1.42, small 1.4, lead 1.3', () => {
    assert.ok(nowPlaying.includes("'text-sm leading-[1.4] text-[#a8a8a8]'"))
    assert.ok(nowPlaying.includes('mt-3 text-[17px] leading-[1.42]'))
    assert.ok(nowPlaying.includes('text-[17px] leading-[1.42]'))
    assert.ok(!nowPlaying.includes('leading-[1.45]'))
    assert.ok(!nowPlaying.includes('leading-[1.5]'))
    assert.ok(!nowPlaying.includes('leading-[1.35]'))
  })

  it('track rows run 9px tall, the hot track 11px, numbers at 22px', () => {
    assert.ok(nowPlaying.includes('py-[9px]'))
    assert.ok(nowPlaying.includes('py-[11px]'))
    assert.ok(nowPlaying.includes('text-[22px] leading-[1.25]'))
    assert.ok(!nowPlaying.includes('py-[15px]'))
  })

  it("What's included is the tracklist's last row, not a standalone link", () => {
    const included = nowPlaying.match(/What’s included/g) ?? []
    assert.equal(included.length, 1)
    // The row sits inside the tracks container, after The Aisle and
    // before the review section, hairline above it, number column empty.
    const rowAt = nowPlaying.indexOf('What’s included')
    assert.ok(rowAt > nowPlaying.indexOf('The Aisle'))
    assert.ok(rowAt < nowPlaying.indexOf('id="reviews"'))
    assert.ok(
      nowPlaying.includes(
        'className="flex min-h-11 items-center gap-3 border-t border-[#a8a8a8]/35 py-[9px]',
      ),
    )
    assert.ok(
      nowPlaying.includes(
        '<span aria-hidden="true" className="w-[34px] flex-none" />',
      ),
    )
    // The old standalone link under the tracklist is gone.
    assert.ok(!nowPlaying.includes('mt-3.5 inline-block'))
  })

  it('the commitment lines sit on the pink band, black type', () => {
    const bandAt = nowPlaying.indexOf(
      'mx-[-14px] bg-neon px-[14px] py-[13px] text-black',
    )
    assert.ok(bandAt > -1)
    const replyAt = nowPlaying.indexOf(
      'I reply personally within one business day.',
    )
    const followAt = nowPlaying.indexOf('I follow up after your wedding.')
    assert.ok(bandAt < replyAt && replyAt < followAt)
  })

  it('the splatter divider stands alone between the venues and the band', () => {
    assert.ok(nowPlaying.includes("LINKS, LOGO_SRC, PORTRAIT_ALT, PORTRAIT_SRC"))
    const venuesAt = nowPlaying.indexOf('Earth to Table: The Farm')
    const dividerAt = nowPlaying.indexOf('The splatter divider')
    const bandAt = nowPlaying.indexOf(
      'mx-[-14px] bg-neon px-[14px] py-[13px] text-black',
    )
    assert.ok(venuesAt > -1 && venuesAt < dividerAt && dividerAt < bandAt)
    assert.ok(
      nowPlaying.includes(
        '<img src={LOGO_SRC} alt="" className="h-16 w-auto" loading="lazy" />',
      ),
    )
  })

  it('the pink rule under the header is homepage-only, in page.tsx', () => {
    assert.ok(page.includes('className="h-[2px] bg-neon"'))
  })

  it("the footer's top padding tightens on the homepage only", () => {
    assert.ok(styles.includes('.home .bp-footer'))
    assert.ok(styles.includes('padding-top: 22px'))
  })

  it('the cut pink devices stay out: no pink venue markers, no review bar', () => {
    const venuesBlock = nowPlaying.slice(
      nowPlaying.indexOf('Venues I’ve played'),
      nowPlaying.indexOf('Earth to Table: The Farm'),
    )
    assert.ok(!venuesBlock.includes('bg-neon'))
    const reviewBlock = nowPlaying.slice(
      nowPlaying.indexOf('id="reviews"'),
      nowPlaying.indexOf('Read them on Google'),
    )
    assert.ok(!reviewBlock.includes('border-l'))
    assert.ok(!reviewBlock.includes('bg-neon'))
    // Track hairlines stay the neutral grey.
    assert.ok(nowPlaying.includes('border-[#a8a8a8]/35'))
  })

  it('both play buttons keep a 44px-plus tap target', () => {
    assert.ok(nowPlaying.includes('h-[60px] w-[60px]'))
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
