import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import {
  isPastDeadline,
  overviewStats,
  partiesToRemind,
  partiesWaiting,
} from './model.ts'
import type { RsvpParty, RsvpWedding } from './model.ts'

/**
 * Pass B (Dec 16, 2026): chasing after the deadline, and honesty
 * about who a round can reach.
 *
 * (1) Manual reminder rounds keep working after the deadline. The
 * handler (sendRsvpReminders) used to refuse outright — "The reply
 * deadline has passed, so reminders are off." — leaving a deadline
 * move (which also unlocks a locked count) as the only way to send
 * one more chase. The refusal is gone; the 24-hour gate is the only
 * throttle, and the recipient set is partiesWaiting, which never
 * consulted the deadline. The automatic reminder is unchanged: its
 * window still ends at the deadline.
 *
 * (2) The Replies button used to count ALL waiting parties while the
 * server mails only those with an email. overviewStats now derives
 * waitingEmailParties / waitingNoEmailParties in the same loop that
 * counts the waiting, and every reminder surface reads those.
 */

const functionsSource = readFileSync(
  new URL('./rsvp.functions.ts', import.meta.url),
  'utf8',
)

function handlerBlock(name: string): string {
  const start = functionsSource.indexOf(`export const ${name}`)
  assert.ok(start >= 0, `${name} exists`)
  const next = functionsSource.indexOf('\nexport const ', start + 1)
  return functionsSource.slice(start, next === -1 ? undefined : next)
}

/**
 * A paid wedding past its deadline: Thompson waiting with an email,
 * a second party waiting with NO email, everyone else replied.
 */
function pastDeadlineWedding(): RsvpWedding {
  const wedding = sampleWedding()
  wedding.eventDate = '2027-06-19'
  wedding.deadline = '2027-04-30'
  const noEmail = structuredClone(
    wedding.parties.find((party) => party.id === 'thompson')!,
  ) as RsvpParty
  noEmail.id = 'noemail'
  noEmail.name = 'The No-Email Party'
  noEmail.email = ''
  wedding.parties.push(noEmail)
  return wedding
}

const AFTER = '2027-05-01'

describe('pass B: a manual round still has recipients after the deadline', () => {
  it('the fixture really is past its deadline', () => {
    assert.equal(isPastDeadline(pastDeadlineWedding(), AFTER), true)
  })

  it('partiesWaiting returns the waiting party with an email — and only that one', () => {
    const wedding = pastDeadlineWedding()
    assert.deepEqual(
      partiesWaiting(wedding).map((party) => party.id),
      ['thompson'],
    )
  })

  it('the automatic reminder still returns nobody past the deadline', () => {
    const wedding = pastDeadlineWedding()
    assert.deepEqual(partiesToRemind(wedding, AFTER), [])
    // …and inside its window it still selects the same party.
    assert.deepEqual(
      partiesToRemind(wedding, '2027-04-29').map((party) => party.id),
      ['thompson'],
    )
  })

  it('the handler no longer refuses past the deadline', () => {
    const block = handlerBlock('sendRsvpReminders')
    assert.ok(!block.includes('isPastDeadline'), 'no deadline check remains')
    assert.ok(!/reminders are off/i.test(block), 'the refusal wording is gone')
  })

  it('the 24-hour gate still stands in front of the send', () => {
    const block = handlerBlock('sendRsvpReminders')
    const gate = block.indexOf('manualReminderAllowed(wedding.remindedManualAt)')
    const targets = block.indexOf('const parties = partiesWaiting(wedding)')
    assert.ok(gate >= 0, 'the gate is consulted')
    assert.ok(targets > gate, 'the gate is consulted before targets are read')
    assert.ok(
      block.includes('A manual reminder went out in the last 24 hours.'),
      'the gate refusal keeps its wording',
    )
  })
})

describe('pass B: the waiting counts split by email reach', () => {
  it('overviewStats counts reachable and unreachable waiting parties', () => {
    const stats = overviewStats(pastDeadlineWedding(), Date.parse(AFTER))
    assert.equal(stats.waitingParties, 2)
    assert.equal(stats.waitingEmailParties, 1)
    assert.equal(stats.waitingNoEmailParties, 1)
  })

  it('a replied party with an email counts as neither', () => {
    const wedding = pastDeadlineWedding()
    const stats = overviewStats(wedding, Date.parse(AFTER))
    // miller + okafor replied with emails; rose replied with none.
    assert.equal(stats.waitingEmailParties + stats.waitingNoEmailParties, 2)
  })

  it('every waiting party reachable: the no-email count is zero', () => {
    const wedding = pastDeadlineWedding()
    wedding.parties = wedding.parties.filter((party) => party.id !== 'noemail')
    const stats = overviewStats(wedding, Date.parse(AFTER))
    assert.equal(stats.waitingParties, 1)
    assert.equal(stats.waitingEmailParties, 1)
    assert.equal(stats.waitingNoEmailParties, 0)
  })
})

describe('pass B: no surface says the chase stops at the deadline', () => {
  const surfaces: [string, string][] = [
    ['manage', './../../components/rsvp/manage.tsx'],
    ['home', './../../components/rsvp/home.tsx'],
    ['guest paste', './../../components/rsvp/guest-paste.tsx'],
    ['your page', './../../components/rsvp/your-page.tsx'],
  ]
  for (const [name, path] of surfaces) {
    it(`${name} never declares reminders off or stopped`, () => {
      const source = readFileSync(new URL(path, import.meta.url), 'utf8')
      assert.ok(!/reminders are off/i.test(source), `${name}: reminders are off`)
      assert.ok(
        !/rounds stop at the deadline/i.test(source),
        `${name}: rounds stop`,
      )
      assert.ok(
        !/reminder rounds stop/i.test(source),
        `${name}: rounds stop (long form)`,
      )
    })
  }

  it('the reminder surfaces read the email-reach counts', () => {
    const manage = readFileSync(
      new URL('./../../components/rsvp/manage.tsx', import.meta.url),
      'utf8',
    )
    const home = readFileSync(
      new URL('./../../components/rsvp/home.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(manage.includes('waitingEmailParties'), 'manage reads reachable')
    assert.ok(manage.includes('waitingNoEmailParties'), 'manage reads no-email')
    assert.ok(home.includes('waitingNoEmailParties'), 'home reads no-email')
  })

  it('the Your page warning says rounds keep working', () => {
    const source = readFileSync(
      new URL('./../../components/rsvp/your-page.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(
      source.includes('keep\n        working after it') ||
        source.includes('keep working after it'),
      'the warning carries the new sentence',
    )
  })
})
