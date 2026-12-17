import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import type { OverviewStats } from './model.ts'
import {
  applyCoupleReply,
  applyHousehold,
  catererCsv,
  countsAreFinal,
  handMarkAttribution,
  handMarkOverwriteNotice,
  isPastDeadline,
  overviewNote,
  parseWedding,
  partiesChangedSinceExport,
  partyChangedSinceExport,
  restoreHandMark,
  rsvpPhase,
} from './model.ts'

function stats(partial: Partial<OverviewStats>): OverviewStats {
  return {
    guests: 0,
    parties: 0,
    attending: 0,
    declined: 0,
    waitingGuests: 0,
    waitingParties: 0,
    waitingEmailParties: 0,
    waitingNoEmailParties: 0,
    repliedGuests: 0,
    byEvent: [],
    meals: [],
    gettingHome: [],
    latest: [],
    ...partial,
  }
}

describe('rsvp phase against the deadline and the day', () => {
  const wedding = { deadline: '2027-05-08', eventDate: '2027-06-12' }
  it('is open before and on the deadline day', () => {
    assert.equal(rsvpPhase(wedding, '2027-05-01'), 'open')
    assert.equal(rsvpPhase(wedding, '2027-05-08'), 'open')
    assert.equal(isPastDeadline(wedding, '2027-05-08'), false)
  })
  it('is final the day after the deadline, until the wedding', () => {
    assert.equal(rsvpPhase(wedding, '2027-05-09'), 'final')
    assert.equal(rsvpPhase(wedding, '2027-06-12'), 'final')
    assert.equal(isPastDeadline(wedding, '2027-05-09'), true)
  })
  it('is after once the wedding day has passed', () => {
    assert.equal(rsvpPhase(wedding, '2027-06-13'), 'after')
    assert.equal(isPastDeadline(wedding, '2027-06-13'), true)
  })
  it('stays open when the deadline is missing or unreadable', () => {
    assert.equal(
      rsvpPhase({ deadline: '', eventDate: '' }, '2027-06-13'),
      'open',
    )
    assert.equal(
      rsvpPhase({ deadline: 'soon', eventDate: '2027-06-12' }, '2027-06-01'),
      'open',
    )
  })
})

describe("Martin's overview note", () => {
  it('starts with the guest list when there are no guests', () => {
    assert.match(
      overviewNote(stats({ guests: 0 }), 'open'),
      /Start with your guest list/,
    )
  })
  it('says no replies yet when guests exist but nobody answered', () => {
    const note = overviewNote(
      stats({ guests: 10, parties: 6, waitingGuests: 10, waitingParties: 6 }),
      'open',
    )
    assert.match(note, /No replies in yet/)
    assert.doesNotMatch(note, /left to chase/)
  })
  it('uses singular grammar for exactly one reply', () => {
    const note = overviewNote(
      stats({
        guests: 10,
        parties: 6,
        attending: 1,
        waitingGuests: 9,
        waitingParties: 5,
        repliedGuests: 1,
      }),
      'open',
    )
    assert.match(note, /The first reply is in — 1 of your 10 guests/)
  })
  it('celebrates plainly when every party is in', () => {
    const note = overviewNote(
      stats({
        guests: 4,
        parties: 2,
        attending: 3,
        declined: 1,
        repliedGuests: 4,
      }),
      'open',
    )
    assert.match(note, /Every party's in — 4 of your 4 guests replied/)
  })
  it('drops the cheerful wording when most replies are declines', () => {
    const note = overviewNote(
      stats({
        guests: 10,
        parties: 6,
        attending: 1,
        declined: 5,
        waitingGuests: 4,
        waitingParties: 2,
        repliedGuests: 6,
      }),
      'open',
    )
    assert.match(note, /5 can't make it/)
    assert.doesNotMatch(note, /song request lands/)
    assert.doesNotMatch(note, /left to chase/)
  })
  it('never calls counts final while parties are still waiting', () => {
    const waiting = stats({
      guests: 10,
      parties: 5,
      attending: 6,
      declined: 2,
      waitingGuests: 2,
      waitingParties: 1,
      repliedGuests: 8,
    })
    const interim = overviewNote(waiting, 'final', false)
    assert.match(interim, /deadline has passed, and 1 party hasn't replied yet/)
    assert.match(
      interim,
      /Mark their replies on their cards, or leave them out/,
    )
    assert.doesNotMatch(interim, /counts are final/)
    // Nobody waiting: final without a lock.
    const done = overviewNote(
      stats({
        guests: 8,
        parties: 5,
        attending: 6,
        declined: 2,
        repliedGuests: 8,
      }),
      'final',
      true,
    )
    assert.match(done, /counts are final/)
    // Locked by the couple even with a party outstanding: final, and the
    // missing party is counted as not coming.
    const locked = overviewNote(waiting, 'final', true)
    assert.match(locked, /counts are final/)
    assert.match(locked, /1 party never replied/)
  })

  it('countsAreFinal follows waiting parties and the couple lock', () => {
    const base = {
      deadline: '2027-05-08',
      eventDate: '2027-06-12',
      countsLockedAt: '',
    }
    assert.equal(
      countsAreFinal(base, { waitingParties: 2 }, '2027-05-09'),
      false,
    )
    assert.equal(
      countsAreFinal(base, { waitingParties: 0 }, '2027-05-09'),
      true,
    )
    assert.equal(
      countsAreFinal(
        { ...base, countsLockedAt: '2027-05-09T12:00:00.000Z' },
        { waitingParties: 2 },
        '2027-05-09',
      ),
      true,
    )
    assert.equal(
      countsAreFinal(base, { waitingParties: 0 }, '2027-05-01'),
      false,
    )
    assert.equal(
      countsAreFinal(base, { waitingParties: 3 }, '2027-06-13'),
      true,
    )
  })
  it('is calm the day after the wedding', () => {
    const note = overviewNote(
      stats({
        guests: 4,
        parties: 2,
        attending: 3,
        declined: 1,
        repliedGuests: 4,
      }),
      'after',
    )
    assert.match(note, /The day's behind you/)
    assert.match(note, /counts below are final/)
  })
})

describe('hand-mark attribution and overwrite notice', () => {
  it('is empty for a party that replied online', () => {
    assert.equal(
      handMarkAttribution({
        name: 'Rose Harrington',
        phoneReply: false,
        lastRepliedAt: '2026-10-10T15:00:00.000Z',
      }),
      '',
    )
  })
  it('names the day when it is recorded', () => {
    const line = handMarkAttribution({
      name: 'Rose Harrington',
      phoneReply: true,
      lastRepliedAt: '2026-10-10T15:00:00.000Z',
    })
    assert.match(line, /You marked Rose Harrington's reply/)
    assert.match(line, /October 10/)
  })
  it('degrades gracefully when the day was never recorded', () => {
    for (const stamp of ['', 'not-a-date']) {
      const line = handMarkAttribution({
        name: 'Rose Harrington',
        phoneReply: true,
        lastRepliedAt: stamp,
      })
      assert.match(line, /marked .* by hand/)
      assert.match(line, /wasn't recorded/)
      assert.doesNotMatch(line, /undefined|on \.|on $/)
    }
  })
  it('notices an overwrite only when one is recorded', () => {
    assert.equal(
      handMarkOverwriteNotice({
        name: 'Rose Harrington',
        replyOverwroteHandMarkAt: '',
      }),
      '',
    )
    const line = handMarkOverwriteNotice({
      name: 'Rose Harrington',
      replyOverwroteHandMarkAt: '2026-10-12T09:00:00.000Z',
    })
    assert.match(line, /Changed by guest after you marked them/)
    assert.match(line, /replied online on October 12/)
    assert.match(line, /Keep mine/)
  })
})

describe('a guest reply replacing a hand-marked reply', () => {
  const NOW = '2026-10-12T09:00:00.000Z'
  function finalReply() {
    return applyHousehold(sampleWedding(), 'rose', {
      email: 'rose@example.com',
      note: '',
      final: true,
      today: '2026-10-12',
      now: NOW,
      guests: [
        {
          id: 'grandma',
          replies: { ceremony: 'declined' },
          meal: '',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
    })
  }
  it('records the overwrite and clears the hand-marked flag', () => {
    const result = finalReply()
    assert.ok(result.ok)
    assert.equal(result.party.phoneReply, false)
    assert.equal(result.party.replyOverwroteHandMarkAt, NOW)
    assert.equal(result.party.lastRepliedAt, NOW)
  })
  it('records nothing when the party was not hand-marked', () => {
    const result = applyHousehold(sampleWedding(), 'miller', {
      email: 'liz.miller@example.com',
      note: '',
      final: true,
      today: '2026-10-12',
      now: NOW,
      guests: [
        {
          id: 'liz',
          replies: { ceremony: 'attending', brunch: 'attending' },
          meal: 'Wild salmon',
          dietary: ['Gluten-free'],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
        {
          id: 'david',
          replies: { ceremony: 'attending', brunch: 'declined' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
        {
          id: 'nora',
          replies: { ceremony: 'declined', brunch: 'declined' },
          meal: '',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
    })
    assert.ok(result.ok)
    assert.equal(result.party.replyOverwroteHandMarkAt, '')
  })
  it('keeps the couple’s answers so "Keep mine" can put them back', () => {
    const first = finalReply()
    assert.ok(first.ok)
    // The guest said declined online; the couple had marked Rose attending
    // with the prime rib. Keep mine restores exactly that.
    const restored = restoreHandMark(first.wedding, 'rose')
    assert.ok(restored.ok)
    const party = restored.wedding.parties.find((item) => item.id === 'rose')!
    assert.equal(party.phoneReply, true)
    assert.equal(party.replyOverwroteHandMarkAt, '')
    assert.equal(party.handMarkSnapshot, null)
    const grandma = party.guests.find((guest) => guest.id === 'grandma')!
    assert.equal(grandma.replies.ceremony, 'attending')
    assert.equal(grandma.meal, 'Prime rib')
    // Nothing left to restore a second time.
    assert.equal(restoreHandMark(restored.wedding, 'rose').ok, false)
  })

  it('flags a final reply that arrives after the deadline as late', () => {
    const wedding = sampleWedding()
    wedding.deadline = '2026-10-01'
    const result = applyHousehold(wedding, 'thompson', {
      email: 'william@example.com',
      note: '',
      final: true,
      today: '2026-10-12',
      now: NOW,
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      removePlusOneIds: [],
      addPlusOne: null,
    })
    // Accepted, not refused — and flagged.
    assert.ok(result.ok)
    assert.equal(result.party.lateReplyAt, NOW)
  })

  it('is cleared when the couple marks the party by hand again', () => {
    const first = finalReply()
    assert.ok(first.ok)
    const remarked = applyCoupleReply(
      first.wedding,
      'rose',
      [
        {
          id: 'grandma',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
        },
      ],
      '2026-10-13T09:00:00.000Z',
    )
    assert.ok(remarked.ok)
    assert.equal(remarked.party.phoneReply, true)
    assert.equal(remarked.party.replyOverwroteHandMarkAt, '')
  })
})

describe('caterer export change marker', () => {
  it('marks only parties that replied after the last export', () => {
    const wedding = sampleWedding()
    wedding.lastCatererExportAt = '2026-10-11T21:00:00.000Z'
    const miller = wedding.parties.find((party) => party.id === 'miller')!
    const okafor = wedding.parties.find((party) => party.id === 'okafor')!
    assert.equal(partyChangedSinceExport(wedding, miller), true)
    assert.equal(partyChangedSinceExport(wedding, okafor), false)
    const csv = catererCsv(wedding)
    assert.match(csv, /Changed since last export/)
    const millerRow = csv
      .split('\r\n')
      .find((row) => row.includes('Elizabeth Miller'))
    const okaforRow = csv
      .split('\r\n')
      .find((row) => row.includes('Chidi Okafor'))
    assert.ok(millerRow?.endsWith(',Yes'))
    assert.ok(okaforRow && !okaforRow.endsWith(',Yes'))
  })
  it('marks nothing when there has been no export yet', () => {
    const csv = catererCsv(sampleWedding())
    assert.doesNotMatch(csv, /,Yes/)
  })

  it('the Hand-offs count is the CSV flag, counted (Pass A)', () => {
    const wedding = sampleWedding()
    wedding.lastCatererExportAt = '2026-10-11T21:00:00.000Z'
    // The count must agree party-for-party with the per-party flag the
    // CSV prints — one derivation, two surfaces.
    const flagged = wedding.parties.filter((party) =>
      partyChangedSinceExport(wedding, party),
    )
    assert.equal(flagged.length, 1)
    assert.equal(flagged[0]?.id, 'miller')
    assert.equal(partiesChangedSinceExport(wedding), flagged.length)
  })

  it('counts zero when no sheet has ever been sent', () => {
    const wedding = sampleWedding()
    wedding.lastCatererExportAt = ''
    assert.equal(partiesChangedSinceExport(wedding), 0)
  })

  it('counts zero once a newer stamp lands — the print stamp clears it', () => {
    const wedding = sampleWedding()
    wedding.lastCatererExportAt = '2026-10-11T21:00:00.000Z'
    assert.equal(partiesChangedSinceExport(wedding), 1)
    // A print (or download) after the last reply re-stamps the wedding;
    // nothing is "changed since" anymore.
    wedding.lastCatererExportAt = '2026-10-12T09:00:00.000Z'
    assert.equal(partiesChangedSinceExport(wedding), 0)
    for (const party of wedding.parties) {
      assert.equal(partyChangedSinceExport(wedding, party), false)
    }
  })
})

describe('pre-makeover records (fixture in the old shape)', () => {
  // No real pre-makeover data exists locally, so this fixture is built by
  // hand in the exact shape records had before the makeover fields existed:
  // no replyOverwroteHandMarkAt, no handMarkSnapshot, no lateReplyAt on the
  // party, and no lastCatererExportAt / countsLockedAt on the wedding.
  function oldShape(): Record<string, unknown> {
    const wedding = sampleWedding() as unknown as Record<string, unknown>
    delete wedding.lastCatererExportAt
    delete wedding.countsLockedAt
    const parties = wedding.parties as Record<string, unknown>[]
    for (const party of parties) {
      delete party.replyOverwroteHandMarkAt
      delete party.handMarkSnapshot
      delete party.lateReplyAt
    }
    // Rose was marked by hand before the makeover, and the day the answer
    // came in was never recorded.
    const rose = parties.find((party) => party.id === 'rose')!
    rose.lastRepliedAt = ''
    return wedding
  }

  it('parses with safe defaults for every makeover field', () => {
    const parsed = parseWedding(oldShape(), 'sarah-and-michael')
    assert.ok(parsed)
    assert.equal(parsed.lastCatererExportAt, '')
    assert.equal(parsed.countsLockedAt, '')
    const rose = parsed.parties.find((party) => party.id === 'rose')!
    assert.equal(rose.replyOverwroteHandMarkAt, '')
    assert.equal(rose.handMarkSnapshot, null)
    assert.equal(rose.lateReplyAt, '')
  })

  it('still gives the old hand-mark a sensible attribution line', () => {
    const parsed = parseWedding(oldShape(), 'sarah-and-michael')!
    const rose = parsed.parties.find((party) => party.id === 'rose')!
    const line = handMarkAttribution(rose)
    assert.match(line, /marked .* by hand/)
    assert.doesNotMatch(line, /undefined|on \./)
  })
})
