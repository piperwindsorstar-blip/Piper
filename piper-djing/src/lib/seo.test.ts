import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  businessJsonLd,
  homeRatingJsonLd,
  professionalServiceJsonLd,
} from './seo.ts'

/**
 * One business entity (Martin's ruling, Dec 25, 2026): every schema
 * node that describes the business is named "Piper P Wedding DJ" and
 * carries the same @id, so engines merge the per-page nodes into one
 * business. The homepage's aggregateRating (Martin's ruling,
 * Dec 19, 2026) rides on the rating node with that @id — Google's
 * numbers, 5.0 from 8 reviews, the figures the visible badge shows —
 * and nowhere else: exactly one on the page.
 */
describe('one business entity', () => {
  it('the business node is Piper P Wedding DJ with phone and full area', () => {
    const schema = JSON.parse(businessJsonLd())
    assert.equal(schema.name, 'Piper P Wedding DJ')
    assert.equal(schema.telephone, '+1-519-755-1134')
    const areas = JSON.stringify(schema.areaServed)
    for (const place of ['Brantford', 'Hamilton', 'London', 'Niagara']) {
      assert.ok(areas.includes(place), `areaServed includes ${place}`)
    }
    const services = JSON.stringify(schema.hasOfferCatalog)
    assert.ok(services.includes('Guest-List Rescue'))
  })

  it('the weddings node is the same entity under the same @id', () => {
    const business = JSON.parse(businessJsonLd())
    const weddings = JSON.parse(professionalServiceJsonLd())
    assert.equal(weddings['@id'], business['@id'])
    assert.equal(weddings.name, 'Piper P Wedding DJ')
    assert.equal(weddings.telephone, business.telephone)
  })

  it('the home rating node carries Google’s 5.0 from 8 reviews', () => {
    const schema = JSON.parse(homeRatingJsonLd())
    assert.equal(schema['@id'], JSON.parse(businessJsonLd())['@id'])
    assert.equal(schema.aggregateRating['@type'], 'AggregateRating')
    assert.equal(schema.aggregateRating.ratingValue, '5.0')
    assert.equal(schema.aggregateRating.reviewCount, 8)
  })

  it('exactly one aggregateRating across the homepage’s nodes', () => {
    const all = [homeRatingJsonLd(), businessJsonLd()].join('')
    assert.equal(all.split('aggregateRating').length - 1, 1)
  })
})

describe('page meta descriptions', () => {
  it('keeps the seven trimmed descriptions within 155 characters', () => {
    // Trimmed Dec 25, 2026 (the tidy pass): these seven ran 186 to 235
    // characters and risked truncation in search results. Each now sits
    // at 155 or fewer, in plain sentences with no em dashes.
    const sources: [string, RegExp][] = [
      ['../components/articles/guide.tsx', /GUIDE_DESCRIPTION =\s*'([^']*)'/],
      ['../components/articles/rivers-edge.tsx', /RECAP_DESCRIPTION =\s*'([^']*)'/],
      ['../routes/promos.tsx', /description:\s*'([^']*)'/],
      ['../routes/weekday.tsx', /description:\s*'([^']*)'/],
      ['../routes/for-djs.tsx', /description:\s*'([^']*)'/],
      ['../routes/guest-photos.tsx', /description:\s*'([^']*)'/],
      ['../routes/dj-cancelled.tsx', /description:\s*'([^']*)'/],
    ]
    for (const [path, pattern] of sources) {
      const file = readFileSync(new URL(path, import.meta.url), 'utf8')
      const description = pattern.exec(file)?.[1] ?? ''
      assert.ok(description.length > 0, `${path} description not found`)
      assert.ok(
        description.length <= 155,
        `${path} description runs ${description.length} characters`,
      )
      assert.doesNotMatch(description, /—/, `${path} description has an em dash`)
    }
  })
})
