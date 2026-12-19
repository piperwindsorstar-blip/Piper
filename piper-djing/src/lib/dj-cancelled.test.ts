import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(
  new URL('../routes/dj-cancelled.tsx', import.meta.url),
  'utf8',
)

describe('dj cancelled page', () => {
  it('carries the approved copy', () => {
    assert.match(page, /Your DJ cancelled\. Your wedding didn’t\./)
    assert.match(page, /\$1,650/)
    assert.match(page, /\$1,250/)
    assert.match(page, /I reply within 24 hours/)
    assert.match(page, /One offer\s+per booking/)
    assert.match(page, /to="\/book"/)
    assert.match(page, /to="\/date-taken"/)
  })

  it('keeps the settled exclusions out', () => {
    assert.doesNotMatch(page, /Rescue/)
    assert.doesNotMatch(page, /insur/i)
    assert.doesNotMatch(page, /coordinat/i)
  })

  it('is wired into the sitemap, the seo union and llms.txt', () => {
    const sitemap = readFileSync(
      new URL('../routes/sitemap[.]xml.ts', import.meta.url),
      'utf8',
    )
    assert.ok(sitemap.includes(`publicUrl('/dj-cancelled')`))
    const seo = readFileSync(new URL('./seo.ts', import.meta.url), 'utf8')
    assert.ok(seo.includes(`| '/dj-cancelled'`))
    const llms = readFileSync(
      new URL('../../public/llms.txt', import.meta.url),
      'utf8',
    )
    assert.ok(llms.includes('piperpweddingdj.services/dj-cancelled'))
  })
})
