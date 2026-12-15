import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Claude's edge (Dec 15, 2026): the reminder question's party count is
 * computed when the question opens on the couple's phone. If replies
 * land while the question sits there, the send must still go to whoever
 * is waiting on the server at confirm time — never to a set the client
 * named when it asked. Both send handlers take no party list from the
 * client at all: the reminder handler accepts only a "now" flag and
 * recomputes partiesWaiting on the freshly loaded wedding; the
 * invitations handler accepts one party id or "all" and derives its
 * targets from the loaded wedding's parties. These pins keep it so.
 */

const source = readFileSync(
  new URL('./rsvp.functions.ts', import.meta.url),
  'utf8',
)

function handlerBlock(name: string): string {
  const start = source.indexOf(`export const ${name}`)
  assert.ok(start >= 0, `${name} exists`)
  const next = source.indexOf('\nexport const ', start + 1)
  return source.slice(start, next === -1 ? undefined : next)
}

describe('send targets are recomputed on the server at send time', () => {
  it('the reminder send accepts no party list — only the "now" flag', () => {
    const block = handlerBlock('sendRsvpReminders')
    const validator = block.slice(0, block.indexOf('.handler'))
    assert.match(validator, /now\?: boolean/)
    assert.doesNotMatch(validator, /party|parties|ids|list/i)
  })

  it('the reminder send recomputes who is waiting on the loaded wedding', () => {
    const block = handlerBlock('sendRsvpReminders')
    assert.match(block, /const wedding = await ownedWedding\(\)/)
    assert.match(block, /const parties = partiesWaiting\(wedding\)/)
    assert.match(block, /mailParties\(wedding, parties\)/)
  })

  it('the invitation send accepts a single id or "all", never a list', () => {
    const block = handlerBlock('emailRsvpInvitations')
    const validator = block.slice(0, block.indexOf('.handler'))
    assert.match(validator, /partyId\?: string/)
    assert.match(validator, /all\?: boolean/)
    assert.doesNotMatch(validator, /partyIds|parties|recipients|emails/i)
  })

  it('the invitation send derives its targets from the loaded wedding', () => {
    const block = handlerBlock('emailRsvpInvitations')
    assert.match(block, /const wedding = await ownedWedding\(\)/)
    assert.match(block, /const targets = wedding\.parties\.filter/)
  })
})
