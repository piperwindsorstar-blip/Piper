import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { businessJsonLd, homeLocalBusinessJsonLd, personJsonLd } from './seo.ts'

/**
 * The homepage's aggregateRating (Martin's ruling, Dec 19, 2026):
 * restored as invisible markup on the homepage's own business node,
 * carrying Google's numbers — 5.0 from 8 reviews, the figures the
 * visible badge shows. Exactly one on the page: the root business
 * node and the person node stay rating-free.
 */
describe('homepage aggregateRating', () => {
  it('the home business node carries Google’s 5.0 from 8 reviews', () => {
    const schema = JSON.parse(homeLocalBusinessJsonLd())
    assert.equal(schema['@type'], 'LocalBusiness')
    assert.equal(schema.aggregateRating['@type'], 'AggregateRating')
    assert.equal(schema.aggregateRating.ratingValue, '5.0')
    assert.equal(schema.aggregateRating.reviewCount, 8)
  })

  it('exactly one aggregateRating across the homepage’s nodes', () => {
    const all = [
      homeLocalBusinessJsonLd(),
      personJsonLd(),
      businessJsonLd(),
    ].join('')
    assert.equal(all.split('aggregateRating').length - 1, 1)
  })
})
