import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import { eventReplyCount, type RsvpParty } from './model.ts'

/**
 * Removing an RSVP event used to ask through the native window.confirm.
 * The ask is in the page now, and it states the real cost: guest replies
 * are keyed by event, so the question counts them. These tests pin the
 * counting — only invited parties, only guests who actually answered.
 */

function partyWith(
  base: RsvpParty,
  eventIds: Array<string>,
  repliesList: Array<Record<string, 'attending' | 'declined' | 'pending'>>,
): RsvpParty {
  return {
    ...base,
    eventIds,
    guests: repliesList.map((replies, index) => {
      const guest = base.guests[index % base.guests.length]
      assert.ok(guest)
      return { ...guest, id: `${base.id}-g${index}`, replies }
    }),
  }
}

describe('the replies an event holds', () => {
  it('counts attending and declined answers, not pending ones', () => {
    const wedding = sampleWedding()
    // The demo's brunch: one attending, one declined, two still pending
    // among the invited party's guests.
    assert.equal(eventReplyCount(wedding.parties, 'brunch'), 2)
    assert.ok(
      eventReplyCount(wedding.parties, 'ceremony') >
        eventReplyCount(wedding.parties, 'brunch'),
    )
  })

  it('ignores parties that were never invited to the event', () => {
    const wedding = sampleWedding()
    const base = wedding.parties[0]
    assert.ok(base)
    // A stray answer keyed to the event on an uninvited party's guest
    // must not inflate the count (the parser prunes these, but the
    // count the couple reads should never overstate the loss).
    const stray = partyWith(base, ['ceremony'], [{ brunch: 'attending' }])
    assert.equal(eventReplyCount([stray], 'brunch'), 0)
  })

  it('an event nobody answered holds no replies', () => {
    const wedding = sampleWedding()
    const base = wedding.parties[0]
    assert.ok(base)
    const quiet = partyWith(base, ['brunch'], [{}, { brunch: 'pending' }])
    assert.equal(eventReplyCount([quiet], 'brunch'), 0)
    assert.equal(eventReplyCount([], 'brunch'), 0)
  })
})

describe('the wiring in the events editor', () => {
  const manage = readFileSync(
    new URL('../../components/rsvp/manage.tsx', import.meta.url),
    'utf8',
  )
  // The events editor moved into the Your page (reorganization stage 2);
  // the wiring it pins moved with it, word for word.
  const editor = readFileSync(
    new URL('../../components/rsvp/your-page.tsx', import.meta.url),
    'utf8',
  )

  it('no native dialog remains anywhere in the manage surface', () => {
    assert.doesNotMatch(manage, /window\.confirm/)
    assert.doesNotMatch(editor, /window\.confirm/)
  })

  it('the removal ask runs on the shared confirm machine, safe policy', () => {
    assert.match(editor, /confirmStep\(confirmStart, 'press'/)
    assert.match(editor, /focus: 'cancel'/)
    assert.match(editor, /CONFIRM_GUARD_MS/)
    assert.match(editor, /Not removed\./)
  })

  it('the question states the counted cost', () => {
    assert.match(editor, /eventReplyCount\(data\.wedding\.parties, item\.id\)/)
    assert.match(editor, /those are removed too/)
  })

  it('an unsaved event still removes without asking', () => {
    assert.match(editor, /if \(!original\.has\(item\.id\)\) \{\s*doRemoveEvent/)
  })
})
