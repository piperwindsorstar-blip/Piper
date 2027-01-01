import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { footerCreditSlug, rsvpCreditHref } from './credit.ts'

describe('rsvp footer credit', () => {
  it('builds the counted href for a wedding', () => {
    assert.equal(
      rsvpCreditHref('vows-and-tester'),
      '/rsvp/by?w=vows-and-tester',
    )
  })

  it('falls back to the plain redirect when there is no wedding', () => {
    assert.equal(rsvpCreditHref(''), '/rsvp/by')
  })

  it('accepts a plain wedding slug, trimmed and lowered', () => {
    assert.equal(footerCreditSlug('  Vows-and-Tester '), 'vows-and-tester')
  })

  it('refuses anything that is not a slug', () => {
    assert.equal(footerCreditSlug(''), '')
    assert.equal(footerCreditSlug(null), '')
    assert.equal(footerCreditSlug(undefined), '')
    assert.equal(footerCreditSlug('a/b'), '')
    assert.equal(footerCreditSlug('a?b=1'), '')
    assert.equal(footerCreditSlug('-leading-dash'), '')
    assert.equal(footerCreditSlug('under_score'), '')
    assert.equal(footerCreditSlug('x'.repeat(121)), '')
  })

  it('a refused slug renders the uncounted href, never a broken one', () => {
    assert.equal(rsvpCreditHref('a/b'), '/rsvp/by')
  })
})
