import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { manageHomePhase } from './home.ts'
import { sampleWedding } from './demo.ts'
import { confirmationEmail } from './emails.ts'
import {
  countsAreFinal,
  daysUntil,
  isPastDeadline,
  partiesToRemind,
  repliesDueLine,
  rsvpPhase,
  shortMonthDay,
} from './model.ts'
import type { RsvpWedding } from './model.ts'

/**
 * One deadline, read by everyone (Dec 16, 2026 sign-off fix).
 *
 * A wedding is BORN with a computed deadline (the wedding date minus
 * 21 days), but the couple can move it on Your page — and from then
 * on the stored date is the only deadline there is. This fixture's
 * stored deadline (April 30) deliberately differs from the default
 * its wedding date would compute (May 29): every consumer — the
 * Replies page's label and countdown, the guest page's label and
 * countdown, the home phases, the final-count lock, the manual and
 * automatic reminders — must follow the STORED date, so a label and
 * a countdown can never point at different days again.
 */
function divergentWedding(): RsvpWedding {
  return {
    ...sampleWedding(),
    eventDate: '2027-06-19',
    deadline: '2027-04-30',
    catererDeadline: '2027-06-05',
  }
}

const TODAY = '2026-12-16'

describe('the stored deadline is the only deadline', () => {
  it('the Replies line names the stored date with the matching countdown', () => {
    const wedding = divergentWedding()
    assert.equal(
      repliesDueLine(wedding, TODAY),
      'Replies due April 30 · 135 days left · Late replies still come in.',
    )
    // The two halves of the line are the two expressions the guest
    // page renders from the same field — they agree by construction.
    assert.equal(shortMonthDay(wedding.deadline), 'April 30')
    assert.equal(daysUntil(wedding.deadline, TODAY), 135)
  })

  it('the Replies line follows the stored date across its life', () => {
    const wedding = divergentWedding()
    assert.equal(
      repliesDueLine(wedding, '2027-04-30'),
      'Replies due April 30 · today · Late replies still come in.',
    )
    // May 1: the computed default (May 29) is still ahead, but the
    // stored deadline has passed — and the line says so, with the
    // standing promise instead of a closure.
    assert.equal(
      repliesDueLine(wedding, '2027-05-01'),
      'Deadline was April 30 — late replies still come in.',
    )
    assert.equal(
      repliesDueLine(wedding, '2027-06-20'),
      'Deadline was April 30 — the wedding has happened.',
    )
    assert.equal(repliesDueLine({ ...wedding, deadline: '' }, TODAY), '')
  })

  it('the phase flips the day after the stored date, not the default', () => {
    const wedding = divergentWedding()
    assert.equal(rsvpPhase(wedding, '2027-04-30'), 'open')
    assert.equal(rsvpPhase(wedding, '2027-05-01'), 'final')
    assert.equal(isPastDeadline(wedding, '2027-04-30'), false)
    assert.equal(isPastDeadline(wedding, '2027-05-01'), true)
    // The Manage home follows the same flip.
    assert.equal(manageHomePhase(wedding, { guests: 5 }, '2027-04-30'), 'collecting')
    assert.equal(
      manageHomePhase(wedding, { guests: 5 }, '2027-05-01'),
      'after-deadline',
    )
  })

  it('the final-count lock follows the stored date', () => {
    const wedding = divergentWedding()
    const locked = { ...wedding, countsLockedAt: '2027-05-01T12:00:00.000Z' }
    // Before the stored date the counts can never be final, lock or not.
    assert.equal(
      countsAreFinal(locked, { waitingParties: 0 }, '2027-04-30'),
      false,
    )
    // After it, the lock (which the server only accepts once
    // isPastDeadline reads the same stored date) makes them final.
    assert.equal(countsAreFinal(locked, { waitingParties: 2 }, '2027-05-01'), true)
    assert.equal(
      countsAreFinal(wedding, { waitingParties: 2 }, '2027-05-01'),
      false,
    )
    assert.equal(
      countsAreFinal(wedding, { waitingParties: 0 }, '2027-05-01'),
      true,
    )
  })

  it('the automatic reminder window hangs off the stored date', () => {
    const wedding = divergentWedding()
    const ids = (today: string) =>
      partiesToRemind(wedding, today).map((party) => party.id)
    assert.deepEqual(ids('2027-04-22'), [])
    assert.deepEqual(ids('2027-04-23'), ['thompson'])
    assert.deepEqual(ids('2027-04-29'), ['thompson'])
    assert.deepEqual(ids('2027-04-30'), [])
    // Inside the computed default's window (May 22–28) the stored
    // deadline is long past: nobody is reminded.
    assert.deepEqual(ids('2027-05-22'), [])
  })

  it('the server views derive label and countdown from the stored field', () => {
    const source = readFileSync(
      new URL('./rsvp.functions.ts', import.meta.url),
      'utf8',
    )
    // The guest page's pair.
    assert.ok(
      source.includes('deadline: shortMonthDay(wedding.deadline)'),
      'guest home label reads wedding.deadline',
    )
    assert.ok(
      source.includes('daysLeft: daysUntil(wedding.deadline, torontoToday())'),
      'guest home countdown reads wedding.deadline',
    )
    // The Manage view's label.
    assert.ok(
      source.includes('deadlineLabel: shortMonthDay(copy.deadline)'),
      'manage label reads the stored deadline',
    )
    // No path recomputes a deadline from the wedding date at read
    // time: the only shiftDate on an event date is blankWedding's
    // creation default, in model.ts.
    assert.ok(!source.includes('shiftDate(wedding.eventDate'))
    assert.ok(!source.includes('shiftDate(copy.eventDate'))
  })
})

describe('nothing tells a guest or a couple that replies close', () => {
  // "Replies are closed" survives in exactly two places — the guest
  // home's and the household page's AFTER-WEDDING frames, where it is
  // true (the server refuses replies once the wedding has happened).
  // Everywhere else, no surface may say or imply that replies close
  // at the deadline: a late reply is accepted and flagged, never
  // refused.
  const surfaces: [string, string][] = [
    ['guest home', './../../components/rsvp/guest-home.tsx'],
    ['household reply page', './../../components/rsvp/household.tsx'],
    ['manage', './../../components/rsvp/manage.tsx'],
    ['manage home', './../../components/rsvp/home.tsx'],
    ['your page', './../../components/rsvp/your-page.tsx'],
    ['emails', './emails.ts'],
    ['portal home phase', './../portal/home-phase.ts'],
  ]
  for (const [name, path] of surfaces) {
    it(`${name} never closes replies at the deadline`, () => {
      const source = readFileSync(new URL(path, import.meta.url), 'utf8')
      assert.ok(!/replies close(?!d)/i.test(source), `${name}: "replies close"`)
      assert.ok(!/reply window has closed/i.test(source), `${name}: window`)
      if (name !== 'guest home' && name !== 'household reply page') {
        assert.ok(!/replies closed/i.test(source), `${name}: "replies closed"`)
      }
    })
  }

  it('the guest home no longer badges a past-deadline wedding Closed', () => {
    const source = readFileSync(
      new URL('./../../components/rsvp/guest-home.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(!source.includes("? 'Closed' : 'Open'"))
    assert.ok(source.includes('The reply date has passed — late replies still come in'))
  })

  it('the confirmation email keeps the edit link honest', () => {
    const wedding = divergentWedding()
    const party = wedding.parties[0]
    assert.ok(party)
    const letter = confirmationEmail(
      wedding,
      party,
      'https://piperpweddingdj.services/rsvp/x/p/y',
    )
    // The link works until the wedding day, not the reply deadline:
    // a late reply sent through it is accepted and flagged.
    assert.match(letter.text, /works until the wedding day/)
    assert.ok(!/works until April/.test(letter.text))
  })
})
