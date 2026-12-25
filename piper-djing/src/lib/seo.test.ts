import assert from 'node:assert/strict'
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
