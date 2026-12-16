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
})
