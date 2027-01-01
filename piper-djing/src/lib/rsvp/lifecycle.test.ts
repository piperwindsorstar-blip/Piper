import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import type { RsvpGuest, RsvpParty, RsvpWedding } from './model.ts'
import {
  activityWithinGuard,
  deletionDate,
  guestListTotals,
  lastActivityDate,
  lifecycleBaseDate,
  lifecycleVerdict,
  reminderDate,
} from './lifecycle.ts'

function guest(partial: Partial<RsvpGuest> & { id: string }): RsvpGuest {
  return {
    firstName: partial.id,
    lastName: 'Guest',
    altNames: [],
    isChild: false,
    isPlusOne: false,
    plusOneAllowed: false,
    plusOneOf: '',
    replies: { ceremony: 'attending' },
    meal: '',
    dietary: [],
    dietaryNote: '',
    songTitle: '',
    songArtist: '',
    ...partial,
  }
}

function party(partial: Partial<RsvpParty> & { id: string }): RsvpParty {
  return {
    name: partial.id,
    email: '',
    note: '',
    seatingNote: '',
    gettingHome: '',
    token: 'token-' + partial.id,
    lastRepliedAt: '',
    phoneReply: false,
    isTest: false,
    replyOverwroteHandMarkAt: '',
    handMarkSnapshot: null,
    lateReplyAt: '',
    replyRevision: 1,
    draftReply: null,
    plusOneAllowed: false,
    eventIds: ['ceremony'],
    guests: [],
    ...partial,
  }
}

function weddingWith(parties: RsvpParty[]): RsvpWedding {
  const base = sampleWedding()
  return { ...base, sample: false, eventDate: '2026-09-19', parties }
}

describe('the deletion clock', () => {
  it('counts 90 days from the wedding date', () => {
    const wedding = weddingWith([])
    assert.equal(lifecycleBaseDate(wedding, null), '2026-09-19')
    assert.equal(deletionDate('2026-09-19'), '2026-12-18')
    assert.equal(reminderDate('2026-09-19'), '2026-12-08')
  })

  it('counts from the cancellation date for a cancelled booking', () => {
    const wedding = weddingWith([])
    const booking = { status: 'cancelled', cancelledOn: '2026-08-01' }
    assert.equal(lifecycleBaseDate(wedding, booking), '2026-08-01')
    assert.equal(deletionDate('2026-08-01'), '2026-10-30')
  })

  it('has no clock when a cancelled booking has no cancellation date', () => {
    const wedding = weddingWith([])
    const booking = { status: 'cancelled', cancelledOn: null }
    assert.equal(lifecycleBaseDate(wedding, booking), '')
  })

  it('ignores the booking unless it is cancelled', () => {
    const wedding = weddingWith([])
    const booking = { status: 'booked', cancelledOn: '2026-08-01' }
    assert.equal(lifecycleBaseDate(wedding, booking), '2026-09-19')
  })
})

describe('guest list totals', () => {
  it('tallies counted parties only, with the kids meal under one name', () => {
    const wedding = weddingWith([
      party({
        id: 'a',
        lastRepliedAt: '2026-09-01T00:00:00.000Z',
        guests: [
          guest({ id: 'g1', meal: 'Beef' }),
          guest({ id: 'g2', meal: 'Kids' }),
          guest({ id: 'g3', isChild: true, meal: '' }),
          guest({ id: 'g4', replies: { ceremony: 'declined' }, meal: 'Beef' }),
          guest({ id: 'g5', replies: {}, meal: '' }),
        ],
      }),
      party({
        id: 'test',
        isTest: true,
        lastRepliedAt: '2026-09-01T00:00:00.000Z',
        guests: [guest({ id: 't1', meal: 'Beef' })],
      }),
    ])
    // The waiting guest (no reply marked) reads as waiting because the
    // party has replied; the test party never counts at all.
    assert.deepEqual(guestListTotals(wedding), {
      guests: 5,
      parties: 1,
      attending: 3,
      declined: 1,
      meals: { Beef: 1, "Kids' meal": 2 },
    })
  })

  it('counts an attending adult with no meal pick under no plate', () => {
    const wedding = weddingWith([
      party({
        id: 'a',
        lastRepliedAt: '2026-09-01T00:00:00.000Z',
        guests: [guest({ id: 'g1', meal: '' })],
      }),
    ])
    const totals = guestListTotals(wedding)
    assert.equal(totals.attending, 1)
    assert.deepEqual(totals.meals, {})
  })
})

describe('the activity guard', () => {
  it('takes the latest signal across replies, seating and email', () => {
    const wedding = weddingWith([
      party({ id: 'a', lastRepliedAt: '2026-10-02T10:00:00.000Z' }),
    ])
    wedding.invitedAllAt = '2026-08-01T00:00:00.000Z'
    const latest = lastActivityDate({
      wedding,
      seatingUpdatedAt: '2026-11-20T00:00:00.000Z',
      lastEmailAt: '2026-09-15',
    })
    assert.equal(latest, '2026-11-20')
  })

  it('guards activity inside 30 days and frees older activity', () => {
    assert.equal(activityWithinGuard('2026-12-15', '2026-12-30'), true)
    assert.equal(activityWithinGuard('2026-11-30', '2026-12-30'), false)
    assert.equal(activityWithinGuard('2026-11-29', '2026-12-30'), false)
    assert.equal(activityWithinGuard('', '2026-12-30'), false)
  })
})

describe('the verdict', () => {
  const due = weddingWith([
    party({
      id: 'a',
      lastRepliedAt: '2026-09-20T00:00:00.000Z',
      guests: [guest({ id: 'g1' })],
    }),
  ])

  it('is due once day 90 passes with no recent activity', () => {
    const verdict = lifecycleVerdict({
      wedding: due,
      booking: null,
      seatingUpdatedAt: '',
      lastEmailAt: '',
      today: '2026-12-18',
    })
    assert.equal(verdict.kind, 'due')
  })

  it('waits before day 90', () => {
    const verdict = lifecycleVerdict({
      wedding: due,
      booking: null,
      seatingUpdatedAt: '',
      lastEmailAt: '',
      today: '2026-12-17',
    })
    assert.equal(verdict.kind, 'waiting')
  })

  it('is guarded when the list saw activity in the last 30 days', () => {
    const verdict = lifecycleVerdict({
      wedding: due,
      booking: null,
      seatingUpdatedAt: '2026-12-10T00:00:00.000Z',
      lastEmailAt: '',
      today: '2026-12-18',
    })
    assert.equal(verdict.kind, 'guarded')
  })

  it('never deletes a cancelled booking with no cancellation date', () => {
    const verdict = lifecycleVerdict({
      wedding: due,
      booking: { status: 'cancelled', cancelledOn: null },
      seatingUpdatedAt: '',
      lastEmailAt: '',
      today: '2027-06-01',
    })
    assert.equal(verdict.kind, 'no-clock')
  })

  it('settles samples and already-deleted lists', () => {
    const sample = { ...due, sample: true }
    assert.equal(
      lifecycleVerdict({
        wedding: sample,
        booking: null,
        seatingUpdatedAt: '',
        lastEmailAt: '',
        today: '2027-06-01',
      }).kind,
      'not-a-list',
    )
    const deleted = { ...due, guestListDeletedOn: '2026-12-18' }
    assert.equal(
      lifecycleVerdict({
        wedding: deleted,
        booking: null,
        seatingUpdatedAt: '',
        lastEmailAt: '',
        today: '2027-06-01',
      }).kind,
      'already-deleted',
    )
  })
})
