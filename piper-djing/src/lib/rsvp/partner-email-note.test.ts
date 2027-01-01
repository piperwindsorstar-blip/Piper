import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { emailSignsIntoAnotherWedding } from './model.ts'

/**
 * Checkpoint fix (Dec 16, 2026): a partner email that already signs
 * in to another wedding earns one plain note when a couple saves it
 * in Settings. The matcher itself lives in signin-request.server.ts
 * (its rule is pinned there); this file pins the collision decision
 * the Settings save consults, and the wiring — the handlers need the
 * Start request context, so the wiring half is structural, the
 * send-targets pattern.
 */

const functionsSource = readFileSync(
  new URL('./rsvp.functions.ts', import.meta.url),
  'utf8',
)
const manageSource = readFileSync(
  new URL('../../components/rsvp/manage.tsx', import.meta.url),
  'utf8',
)

const weddings = [
  { slug: 'ours', email: 'us@example.com', partnerEmail: '' },
  { slug: 'theirs', email: 'them@example.com', partnerEmail: 'plus@example.com' },
]

describe('emailSignsIntoAnotherWedding', () => {
  it("matches another wedding's main email", () => {
    assert.equal(
      emailSignsIntoAnotherWedding(weddings, 'ours', 'them@example.com'),
      true,
    )
  })

  it("matches another wedding's partner email", () => {
    assert.equal(
      emailSignsIntoAnotherWedding(weddings, 'ours', 'plus@example.com'),
      true,
    )
  })

  it('ignores case and surrounding spaces', () => {
    assert.equal(
      emailSignsIntoAnotherWedding(weddings, 'ours', '  THEM@Example.com '),
      true,
    )
  })

  it("never counts the wedding's own addresses", () => {
    assert.equal(
      emailSignsIntoAnotherWedding(weddings, 'ours', 'us@example.com'),
      false,
    )
    assert.equal(
      emailSignsIntoAnotherWedding(weddings, 'theirs', 'plus@example.com'),
      false,
    )
  })

  it('an unused or empty email is no collision', () => {
    assert.equal(
      emailSignsIntoAnotherWedding(weddings, 'ours', 'new@example.com'),
      false,
    )
    assert.equal(emailSignsIntoAnotherWedding(weddings, 'ours', ''), false)
    assert.equal(emailSignsIntoAnotherWedding(weddings, 'ours', '   '), false)
  })
})

describe('the Settings save carries the note', () => {
  it('saveRsvpSetup checks the saved partner email against the other weddings', () => {
    const start = functionsSource.indexOf('export const saveRsvpSetup')
    assert.ok(start >= 0, 'saveRsvpSetup exists')
    const next = functionsSource.indexOf('\nexport const ', start + 1)
    const block = functionsSource.slice(start, next === -1 ? undefined : next)
    assert.match(block, /emailSignsIntoAnotherWedding\(/)
    assert.match(block, /await listRsvps\(\)/)
    assert.match(block, /That email is also on another RSVP site/)
    assert.match(block, /note/)
  })

  it('the main email stays force-preserved in the same save', () => {
    const start = functionsSource.indexOf('export const saveRsvpSetup')
    const next = functionsSource.indexOf('\nexport const ', start + 1)
    const block = functionsSource.slice(start, next === -1 ? undefined : next)
    assert.match(block, /parsed\.email = fresh\.email/)
  })

  it('Settings shows the note the save returns', () => {
    assert.match(manageSource, /partnerNote/)
    assert.match(manageSource, /result\.note/)
  })
})
