import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Source pins for the Album Sleeve homepage (M1 makeover, Martin's
 * pick Dec 19, 2026; the r9-m1 mockup with Claude's three fixes is the
 * build reference). These pin the ruled composition and copy the same
 * way the other component tests pin theirs: the title art on black
 * above the whole cover photo, the whole-day line in the readout at
 * lead size, the corrected track length lines with no planning line
 * on any track (Martin's ruling, Dec 29, 2026), no "Liner notes"
 * label anywhere, and the sticky play bar with its hide rule.
 */

const nowPlaying = readFileSync(
  new URL('./now-playing.tsx', import.meta.url),
  'utf8',
)
const page = readFileSync(new URL('./page.tsx', import.meta.url), 'utf8')
const dateChecker = readFileSync(
  new URL('./date-checker.tsx', import.meta.url),
  'utf8',
)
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

describe('Album Sleeve homepage: composition', () => {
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

  it('the sections run in the sleeve order', () => {
    const order = [
      'Brantford wedding DJ',
      'text-[30px]',
      'id="packages"',
      'Member, Canadian Professional DJ Association',
      'id="reviews"',
      '{PLAYED_AT_LINE}',
      '{CLOSING_LINE}',
      '<StickyBar onOpen={onCheckDate} />',
    ].map((needle) => nowPlaying.indexOf(needle))
    for (const at of order) assert.ok(at > -1)
    for (let i = 1; i < order.length; i++) {
      assert.ok(order[i] > order[i - 1], `section ${i} out of order`)
    }
  })

  it('all three play buttons open the real date checker in its dialog', () => {
    assert.ok(nowPlaying.includes('<DateChecker embedded />'))
    assert.ok(nowPlaying.includes('<dialog'))
    const plays = nowPlaying.match(/<PlayCheck onOpen=\{onCheckDate\} \/>/g)
    assert.equal(plays?.length, 2)
    // The third trigger is the sticky bar's own button.
    assert.ok(nowPlaying.includes('<StickyBar onOpen={onCheckDate} />'))
  })
})

describe('Album Sleeve homepage: the sleeve front', () => {
  it('the title art stands on black above the cover, never over it', () => {
    const artAt = nowPlaying.indexOf('alt={LOGO_ALT}')
    const coverAt = nowPlaying.indexOf('alt={PORTRAIT_ALT}')
    assert.ok(artAt > -1 && coverAt > -1 && artAt < coverAt)
    // The title art is a plain centred block at the mockup's 96px.
    assert.ok(nowPlaying.includes('className="h-24 w-auto"'))
    // Nothing is positioned over the cover photo: the only absolute
    // element on the page is the dialog's close button.
    const absolutes = nowPlaying.match(/absolute/g) ?? []
    assert.equal(absolutes.length, 1)
    assert.ok(nowPlaying.includes('absolute top-2 right-2'))
  })

  it('the OG photo runs whole at full column width as the cover', () => {
    assert.ok(nowPlaying.includes('src={PORTRAIT_SRC}'))
    assert.ok(nowPlaying.includes('width={720}'))
    assert.ok(nowPlaying.includes('height={961}'))
    assert.ok(nowPlaying.includes('className="mt-4 h-auto w-full"'))
  })
})

describe('Album Sleeve homepage: the readout', () => {
  it('the whole-day line sits in the readout at lead size (Claude fix 1)', () => {
    // Exactly one render of the line, inside the readout: after the
    // title and artist, before the packages section — and at the
    // 20px lead size, not the credits' small type.
    const uses = nowPlaying.match(/\{WHOLE_DAY_LINE\}/g) ?? []
    assert.equal(uses.length, 1)
    const lineAt = nowPlaying.indexOf('{WHOLE_DAY_LINE}')
    assert.ok(lineAt > nowPlaying.indexOf('Your wedding'))
    assert.ok(lineAt < nowPlaying.indexOf('id="packages"'))
    assert.ok(
      nowPlaying.includes(
        '<p className="mt-[5px] text-[20px] leading-[1.3]">',
      ),
    )
    assert.ok(
      nowPlaying.includes(
        "'One DJ for your whole day. Ceremony to last song.'",
      ),
    )
  })

  it('the MC line steps down under the whole-day line (Dec 30, 2026)', () => {
    const uses = nowPlaying.match(/\{MC_LINE\}/g) ?? []
    assert.equal(uses.length, 1)
    const mcAt = nowPlaying.indexOf('{MC_LINE}')
    assert.ok(mcAt > nowPlaying.indexOf('{WHOLE_DAY_LINE}'))
    assert.ok(mcAt < nowPlaying.indexOf('id="packages"'))
    // 17px in the readout label grey, tight under the lead; the
    // label rows widen their top gap to 10px above the row's own.
    assert.ok(
      nowPlaying.includes(
        'className="mt-2 text-[17px] leading-[1.35] text-[#a8a8a8]"',
      ),
    )
    assert.ok(nowPlaying.includes('<dl className="mt-[10px]">'))
    // The ruled wording, "speech introductions" (not "speeches"),
    // with the non-breaking space keeping "time." off its own line.
    assert.ok(
      nowPlaying.includes(
        'Entrances, speech introductions and announcements, right on time.',
      ),
    )
    assert.ok(!nowPlaying.includes('Entrances, speeches and'))
  })

  it('carries the rating line, and the readout rows never wrap', () => {
    assert.ok(nowPlaying.includes("'5.0 on Google · 8 reviews'"))
    const rows = nowPlaying.match(/text-\[12\.5px\] leading-\[1\.4\]/g) ?? []
    assert.equal(rows.length, 2)
    const nowrap = nowPlaying.match(/whitespace-nowrap/g) ?? []
    assert.equal(nowrap.length, 2)
  })

  it('the credits hold the towns and the association line, in small type', () => {
    const townsAt = nowPlaying.indexOf('{TOWNS_LINE}')
    assert.ok(townsAt > nowPlaying.indexOf('What’s included'))
    assert.ok(townsAt < nowPlaying.indexOf('id="reviews"'))
    assert.ok(nowPlaying.includes('Brant County'))
    const memberAt = nowPlaying.indexOf(
      'Member, Canadian Professional DJ Association',
    )
    assert.ok(memberAt > townsAt)
    // The credits sit under their own hairline.
    assert.ok(
      nowPlaying.includes(
        'border-t border-[#a8a8a8]/35 pt-2.5',
      ),
    )
  })
})

describe('Album Sleeve homepage: tracklist and ruled copy', () => {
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
  })

  it('the track length lines carry the Dec 29, 2026 corrections', () => {
    assert.ok(
      nowPlaying.includes("len: 'Full day wedding package up to 1am'"),
    )
    assert.ok(nowPlaying.includes("len: 'Stag and Doe'"))
    assert.ok(nowPlaying.includes("len: 'Ceremony only'"))
    assert.ok(!nowPlaying.includes('Dance floor lighting included'))
    assert.ok(!nowPlaying.includes('Full day.'))
    assert.ok(!nowPlaying.includes("len: 'Stag and doe'"))
    assert.ok(!nowPlaying.includes("len: 'Ceremony, paid in full'"))
  })

  it('no track row renders the planning line (Dec 29, 2026 ruling)', () => {
    // Martin: "Remove the includes part. We have a link for that." —
    // the line, its constant and the per-track flag are all gone; the
    // "What's included" link row stays (pinned separately below).
    assert.ok(!nowPlaying.includes('PLANNING_LINE'))
    assert.ok(!nowPlaying.includes('planning:'))
    assert.ok(!nowPlaying.includes('track.planning'))
    assert.ok(
      !nowPlaying.includes(
        'Includes a planning call, a written timeline and your must-play and do-not-play lists.',
      ),
    )
  })

  it('The After Party starts at the cocktail hour', () => {
    assert.ok(nowPlaying.includes("len: 'Cocktails to last song'"))
    assert.ok(!nowPlaying.includes("len: 'Reception'"))
  })

  it('the track numbers run at the sleeve size, 28px in a 46px column', () => {
    assert.ok(nowPlaying.includes('text-[28px] leading-[1.25]'))
    assert.ok(nowPlaying.includes('w-[46px] flex-none'))
    assert.ok(!nowPlaying.includes('text-[22px] leading-[1.25]'))
    // Track rows keep the compressed takes: 9px tall, hot track 11px.
    assert.ok(nowPlaying.includes('py-[9px]'))
    assert.ok(nowPlaying.includes('py-[11px]'))
    assert.ok(!nowPlaying.includes('py-[15px]'))
  })

  it("What's included is the tracklist's last row, not a standalone link", () => {
    const included = nowPlaying.match(/What’s included/g) ?? []
    assert.equal(included.length, 1)
    const rowAt = nowPlaying.indexOf('What’s included')
    assert.ok(rowAt > nowPlaying.indexOf('The Aisle'))
    assert.ok(rowAt < nowPlaying.indexOf('id="reviews"'))
    assert.ok(nowPlaying.includes('to="/weddings"'))
    assert.ok(
      nowPlaying.includes(
        'className="flex min-h-11 items-center gap-3 border-t border-[#a8a8a8]/35 py-[9px]',
      ),
    )
    // The number column stays empty, at the sleeve's 46px width.
    assert.ok(
      nowPlaying.includes(
        '<span aria-hidden="true" className="w-[46px] flex-none" />',
      ),
    )
  })

  it('the RSVP note runs under the tracklist as a grey sleeve note (Dec 30, 2026)', () => {
    const noteAt = nowPlaying.indexOf('come with')
    assert.ok(noteAt > nowPlaying.indexOf('What’s included'))
    assert.ok(noteAt < nowPlaying.indexOf('{TOWNS_LINE}'))
    // Aligned to the track text column (46px number + 12px gap), in
    // the scope-line grey; the RSVP site itself is the link.
    assert.ok(
      nowPlaying.includes(
        'className="mt-[14px] ml-[58px] text-[16px] leading-[1.45] text-[#a8a8a8]"',
      ),
    )
    assert.ok(nowPlaying.includes('to="/rsvp"'))
    assert.ok(nowPlaying.includes('my RSVP site'))
    assert.ok(
      nowPlaying.includes('The Main Event and The After Party come with'),
    )
    assert.ok(
      nowPlaying.includes(
        'Guests reply online, pick their meals and request songs.',
      ),
    )
    // The Aisle is never named in the note: the RSVP site does not
    // come with the ceremony-only package (Martin's ruling).
    const note = nowPlaying.slice(
      noteAt,
      nowPlaying.indexOf('{TOWNS_LINE}'),
    )
    assert.ok(!note.includes('The Aisle'))
  })
})

describe('Album Sleeve homepage: review, venues and close', () => {
  it("Todd's review stands big and plain, with no label over it", () => {
    assert.ok(
      nowPlaying.includes("reviews.find((review) => review.names === 'Todd Munroe')"),
    )
    assert.ok(
      nowPlaying.includes(
        'className="text-[23px] leading-[1.35] font-semibold"',
      ),
    )
    assert.ok(nowPlaying.includes("'Todd Munroe, reviewed Oct 13, 2026'"))
    assert.ok(nowPlaying.includes('Read them on Google'))
    // The "Liner notes" label was cut (Claude's ruling): liner notes
    // are the artist's own words, and the review is not Martin's.
    assert.ok(!nowPlaying.includes('Liner notes'))
    assert.ok(!page.includes('Liner notes'))
  })

  it('the venues run as one caption line inside the review block', () => {
    // Dec 29, 2026 compression: no "Played at" section of its own —
    // the venues are a single small-type caption directly under the
    // "Read them on Google" link, in the review's visual unit.
    assert.ok(!nowPlaying.includes('np-venues-title'))
    assert.ok(!nowPlaying.includes('const VENUES'))
    assert.ok(!nowPlaying.includes('Venues I’ve played'))
    const caption =
      'Played at: River’s Edge at the Arlington · Brantford Golf & Country Club · Polish Hall · Embee Gardens · Pearle Hotel & Spa · Earth to Table: The Farm · + many more'
    const uses = nowPlaying.match(/\{PLAYED_AT_LINE\}/g) ?? []
    assert.equal(uses.length, 1)
    assert.ok(nowPlaying.includes(`'${caption}'`))
    const googleAt = nowPlaying.indexOf('Read them on Google')
    const captionAt = nowPlaying.indexOf('{PLAYED_AT_LINE}')
    assert.ok(googleAt > -1 && captionAt > googleAt)
    // The caption closes the review block: it sits before the close.
    assert.ok(captionAt < nowPlaying.indexOf('{CLOSING_LINE}'))
    assert.ok(
      nowPlaying.includes(
        '<p className={`mt-2 ${SMALL_ON_BLACK}`}>{PLAYED_AT_LINE}</p>',
      ),
    )
  })

  it('the single commitment line stands plain — the pink band is gone', () => {
    assert.ok(
      nowPlaying.includes(
        "'You get me from the first reply to the last song, and I follow up after your wedding.'",
      ),
    )
    const uses = nowPlaying.match(/\{CLOSING_LINE\}/g) ?? []
    assert.equal(uses.length, 1)
    assert.ok(!nowPlaying.includes('within one business day'))
    assert.ok(!nowPlaying.includes('I reply personally'))
    assert.ok(!nowPlaying.includes('py-[13px]'))
  })

  it('the splatter divider stands after the commitment, before the close', () => {
    const followAt = nowPlaying.indexOf('{CLOSING_LINE}')
    const dividerAt = nowPlaying.indexOf('className="h-16 w-auto"')
    const closeAt = nowPlaying.lastIndexOf('<PlayCheck')
    assert.ok(followAt > -1 && followAt < dividerAt && dividerAt < closeAt)
  })
})

describe('Album Sleeve homepage: rhythm', () => {
  it('section gaps run at 20px, with bp-pad bottom padding neutralised', () => {
    // Every NowPlaying section carries pb-0 so the shared bp-pad bottom
    // padding cannot widen the set rhythm; gaps are margins only.
    const sections = nowPlaying.match(/className="bp-pad [^"]*pb-0/g) ?? []
    assert.equal(sections.length, 6)
    assert.ok(!nowPlaying.includes('bp-pad mt-10'))
    assert.ok(!nowPlaying.includes('bp-pad mt-6'))
  })

  it('the pink rule under the header is homepage-only, in page.tsx', () => {
    assert.ok(page.includes('className="h-[2px] bg-neon"'))
  })

  it("the footer's top padding tightens on the homepage only", () => {
    assert.ok(styles.includes('.home .bp-footer'))
    assert.ok(styles.includes('padding-top: 22px'))
  })

  it('both in-page play buttons keep a 44px-plus tap target', () => {
    assert.ok(nowPlaying.includes('h-[60px] w-[60px]'))
  })
})

describe('Album Sleeve homepage: the sticky play bar', () => {
  it('the bar is one slim line: the title and a Check a date pill', () => {
    assert.ok(nowPlaying.includes('data-np-bar'))
    assert.ok(nowPlaying.includes('flex h-11 items-center'))
    assert.ok(nowPlaying.includes('border-t-2 border-neon bg-black'))
    assert.ok(nowPlaying.includes('Your wedding'))
    assert.ok(nowPlaying.includes('· Piper P'))
    assert.ok(nowPlaying.includes('Check a date'))
    assert.ok(nowPlaying.includes('rounded-full bg-neon px-3.5'))
  })

  it('on mobile the bar hides on scroll down and returns on scroll up', () => {
    assert.ok(nowPlaying.includes("addEventListener('scroll'"))
    assert.ok(nowPlaying.includes('window.innerWidth >= 768'))
    assert.ok(nowPlaying.includes('const shown = visible && !scrollHidden'))
  })

  it('the hide rule watches both play buttons and the footer', () => {
    assert.ok(nowPlaying.includes('new IntersectionObserver'))
    assert.ok(nowPlaying.includes("querySelectorAll('[data-np-play]')"))
    assert.ok(nowPlaying.includes("querySelector('.home footer')"))
    const marks = nowPlaying.match(/<div data-np-play/g) ?? []
    assert.equal(marks.length, 2)
    // Hidden means slid away and out of the tab order.
    assert.ok(nowPlaying.includes('invisible translate-y-full'))
    assert.ok(nowPlaying.includes('tabIndex={shown ? 0 : -1}'))
  })

  it('the slide respects reduced motion, and the page pads for the bar', () => {
    assert.ok(nowPlaying.includes('motion-reduce:transition-none'))
    assert.ok(page.includes('pb-16'))
  })
})

describe('Album Sleeve homepage: link preview image', () => {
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

describe('Album Sleeve homepage: the confetti field', () => {
  it("Martin's P4 texture tiles the homepage black, and no other page's", () => {
    // The tile rides the .home.bp root as a background layer over the
    // black: a 260px SVG of splashes, dots, dashes and rings, the
    // splashes in muted plum #4e2d3a (mockup r14-p4, picked Dec 19,
    // 2026). Under every section, never over the cover photo.
    const rootAt = styles.indexOf('.home.bp {')
    assert.ok(rootAt > -1)
    const rootBlock = styles.slice(rootAt, styles.indexOf('}', rootAt))
    assert.ok(rootBlock.includes('background: #000'))
    assert.ok(
      rootBlock.includes('background-image: url("data:image/svg+xml,'),
    )
    assert.ok(rootBlock.includes("viewBox='0 0 260 260'"))
    assert.ok(rootBlock.includes("fill='%234e2d3a'"))
    assert.ok(rootBlock.includes('background-size: 260px 260px'))
    assert.ok(rootBlock.includes('background-position: center top'))
    assert.ok(rootBlock.includes('background-repeat: repeat'))
    // Exactly one SVG tile in the whole stylesheet, and it is this
    // one: no other page picks the pattern up.
    const tiles = styles.match(/data:image\/svg\+xml/g) ?? []
    assert.equal(tiles.length, 1)
  })
})

describe('Homepage date checker: readability pass (Dec 29, 2026)', () => {
  it('the embedded intro lines run at 16px, white/90, 24px line height', () => {
    const intros =
      dateChecker.match(
        /mt-2 text-\[16px\] leading-\[24px\] text-white\/90/g,
      ) ?? []
    assert.equal(intros.length, 2)
    assert.ok(!dateChecker.includes('mt-2 text-sm text-white/75'))
  })

  it('field labels run at 13px, white/80, keeping bold uppercase tracking', () => {
    const labels =
      dateChecker.match(
        /text-\[13px\] font-bold tracking-widest text-white\/80 uppercase/g,
      ) ?? []
    assert.equal(labels.length, 2)
    assert.ok(!dateChecker.includes('text-white/55 uppercase'))
  })

  it('weekday headers run at 14px, white/75', () => {
    assert.ok(
      dateChecker.includes(
        'text-center text-[14px] font-bold tracking-wide text-white/75 uppercase',
      ),
    )
    assert.ok(!dateChecker.includes('text-[11px]'))
    assert.ok(!dateChecker.includes('text-white/45'))
  })

  it('day numbers run at 16px semibold, out-of-month at white/55, cells stay h-10', () => {
    assert.ok(
      dateChecker.includes(
        'grid h-10 place-items-center rounded-lg text-[16px] font-semibold',
      ),
    )
    assert.ok(dateChecker.includes("'text-white/55 hover:bg-white/10'"))
    assert.ok(!dateChecker.includes('text-white/35'))
    // Past days keep the disabled 30% opacity treatment.
    assert.ok(dateChecker.includes('disabled:opacity-30'))
  })
})
