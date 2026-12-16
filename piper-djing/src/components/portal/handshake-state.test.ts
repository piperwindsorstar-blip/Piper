import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * The bulletproof handshake (Dec 16, 2026): staleness is judged
 * at read time, from the confirmation's facts snapshot against
 * the current derivation. That only holds if every surface that
 * shows the state derives it the same way — the handshake card
 * and the wedding-week home both call handshakeStateOf WITH the
 * booking, and the card's "Looks right" tap carries the facts it
 * displayed. These pins hold the wiring in place; the behaviour
 * itself is pinned in the planning and store suites.
 */
describe('handshake state wiring on the portal surfaces', () => {
  const card = readFileSync(
    new URL('./handshake-card.tsx', import.meta.url),
    'utf8',
  )
  const week = readFileSync(
    new URL('./wedding-week.tsx', import.meta.url),
    'utf8',
  )
  const state = readFileSync(
    new URL('./portal-state.tsx', import.meta.url),
    'utf8',
  )
  const planning = readFileSync(
    new URL('../../lib/crm/planning.ts', import.meta.url),
    'utf8',
  )

  it('the card derives its state with the booking, so read-time staleness applies', () => {
    assert.ok(card.includes('handshakeStateOf(planning, {'))
    assert.ok(card.includes('eventDate: page.eventDate'))
    assert.ok(card.includes('venueName: page.venueName'))
  })

  it('the wedding-week home derives the same state the same way, in both places', () => {
    const calls = week.split('handshakeStateOf(planning, {').length - 1
    assert.equal(calls, 2)
  })

  it("the card's Looks right tap carries the facts it displayed", () => {
    assert.ok(card.includes('confirm({ data: { facts } })'))
  })

  it('a refused tap re-renders from the facts the server sent back', () => {
    assert.ok(card.includes('result.factsChanged'))
    assert.ok(card.includes('setFresh({'))
  })

  it('the refusal note is the neutral wording, and the old wording is gone', () => {
    // The change may have been the other partner's edit, so the
    // note names no culprit — and it no longer repeats itself.
    assert.ok(card.includes('Your plan was just updated'))
    assert.ok(card.includes('Check it over, then tap Looks right.'))
    assert.ok(!card.includes('Something just changed'))
    assert.ok(!card.includes('Tap Looks right if it looks right'))
  })

  it('a refusal hands the booking to the page, so the header agrees with the card', () => {
    assert.ok(card.includes('noteFreshBooking(result.booking)'))
    // The context lays the handed-back date and venue over the
    // loaded page every surface renders from.
    assert.ok(state.includes('noteFreshBooking'))
    assert.ok(state.includes('eventDate: freshBooking.eventDate'))
    assert.ok(state.includes('venueName: freshBooking.venueName'))
  })

  it('the booking is a required argument in the state function and its siblings', () => {
    // No optional booking, no blank default to fall back on: a
    // surface that forgets it does not compile. The only fallback
    // left is a legacy confirmation with no snapshot.
    assert.ok(
      planning.includes(
        'export function handshakeStateOf(\n  planning: Planning,\n  booking: { eventDate: string; venueName: string },',
      ),
    )
    assert.ok(!planning.includes('booking?:'))
    assert.ok(!planning.includes('venueName: string } = {'))
  })
})
