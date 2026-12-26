import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { TERMS_BODY } from './terms.ts'

/**
 * The card fee was dropped on Dec 15, 2026 (Martin: "Yeah drop it" — the
 * cost of card payments is absorbed). These pins keep every surface that
 * once stated the 3% fee from stating a fee that no longer exists.
 */

function source(relative: string): string {
  return readFileSync(new URL(relative, import.meta.url), 'utf8')
}

const FEE_CLAIMS = ['3% card fee', 'adds a 3%', 'Card adds a', 'plus a 3%']

describe('no surface states a card fee (source pins)', () => {
  const surfaces: [string, string][] = [
    ['balance reminder email', './balance-nudges.ts'],
    ['public /rsvp page', '../../routes/rsvp/index.tsx'],
    ['public /rsvp/buy page', '../../routes/rsvp/buy.tsx'],
    ['RSVP purchase card', '../../components/rsvp/purchase-card.tsx'],
    ['public Rescue page', '../../routes/guest-list-rescue.tsx'],
    ['Desk RSVP copy', '../../routes/desk/rsvp.tsx'],
    ['Desk settings copy', '../../routes/desk/settings.tsx'],
    ['public invoice page', '../../routes/p/$slug.tsx'],
    ['portal Payments screen', '../../components/portal/payments-screen.tsx'],
  ]
  for (const [name, path] of surfaces) {
    it(`${name} carries no card-fee claim`, () => {
      const text = source(path)
      for (const claim of FEE_CLAIMS) {
        assert.ok(!text.includes(claim), `${name} still says "${claim}"`)
      }
    })
  }

  it('the Terms body states no extra fee (the old wording stays only as a migration source)', () => {
    assert.ok(TERMS_BODY.includes('Card payments carry no extra fee.'))
    assert.ok(!TERMS_BODY.includes('3% card fee'))
  })

  it('the public pages say paying by card adds no fee', () => {
    // The standalone purchase moved to /rsvp/buy on Dec 20, 2026; the
    // no-fee line moved with the form.
    assert.ok(
      source('../../routes/rsvp/buy.tsx').includes(
        'Paying by card adds no fee.',
      ),
    )
    assert.ok(
      source('../../routes/guest-list-rescue.tsx').includes(
        'Paying by card adds no fee.',
      ),
    )
  })

  it('the portal Payments screen only renders a fee row for a real fee', () => {
    const text = source('../../components/portal/payments-screen.tsx')
    assert.ok(text.includes('view.cardFeeCents > 0'))
  })

  it('the RSVP buy form only renders its on-top row when there is one', () => {
    // The buy form lives in the shared purchase card since Dec 20, 2026.
    const text = source('../../components/rsvp/purchase-card.tsx')
    assert.ok(text.includes('price.hstCents > 0'))
  })
})
