import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { dayAfterWedding, pastDeadlineWedding, waitingWedding } from './demo.ts'
import { countsAreFinal, overviewStats, rsvpPhase } from './model.ts'

/** The fixtures are pinned to dates in late 2026; judge them at a fixed
 * "today" inside their window so the test never ages. */
const TODAY = '2026-10-14'

describe('review fixtures', () => {
  it('(a) the waiting fixture: guests in, almost nobody replied', () => {
    const wedding = waitingWedding()
    const stats = overviewStats(wedding, Date.parse('2026-10-14T12:00:00Z'))
    assert.equal(rsvpPhase(wedding, TODAY), 'open')
    assert.ok(stats.waitingParties >= 3)
    assert.ok(stats.attending > 0, 'one party has replied')
    assert.ok(stats.waitingGuests > stats.attending)
  })

  it('(b) the deadline fixture: passed, one party out, counts not final', () => {
    const wedding = pastDeadlineWedding()
    const stats = overviewStats(wedding, Date.parse('2026-10-14T12:00:00Z'))
    assert.equal(rsvpPhase(wedding, TODAY), 'final')
    assert.equal(stats.waitingParties, 1)
    assert.equal(countsAreFinal(wedding, stats, TODAY), false)
    wedding.countsLockedAt = '2026-10-14T00:00:00.000Z'
    assert.equal(countsAreFinal(wedding, stats, TODAY), true)
  })

  it('(c) the day-after fixture: phase after, counts final', () => {
    const wedding = dayAfterWedding()
    const stats = overviewStats(wedding, Date.parse('2026-10-14T12:00:00Z'))
    assert.equal(rsvpPhase(wedding, TODAY), 'after')
    assert.equal(countsAreFinal(wedding, stats, TODAY), true)
  })
})
