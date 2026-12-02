import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { daysBetween, finishDate, nudgeBlock, nudgeDue, nudgeLetter } from './nudges.ts'
import type { NudgeCouple, NudgeStep } from './nudges.ts'

const couple = (over: Partial<NudgeCouple> = {}): NudgeCouple => ({
  status: 'booked',
  sample: false,
  email: 'pat@example.com',
  eventDate: '2026-12-12',
  planning: { dueDate: '', planLocked: false },
  percent: 20,
  ...over,
})

const letterFor = (step: NudgeStep, over: { answered?: number } = {}) =>
  nudgeLetter({
    partnerOne: 'Pat',
    partnerTwo: 'Sam',
    eventDate: '2026-12-12',
    link: 'https://piperpweddingdj.services/c/abc',
    due: { step, finish: '2026-12-07', days: 10 },
    answered: over.answered ?? 10,
    total: 38,
    percent: 26,
    next: 'First dance',
  })

describe('plan reminders', () => {
  it('finish date is always 5 days before the wedding', () => {
    assert.equal(finishDate({ dueDate: '' }, '2026-12-12'), '2026-12-07')
    assert.equal(finishDate({ dueDate: '2026-11-30' }, '2026-12-12'), '2026-12-07')
    assert.equal(daysBetween('2026-10-15', '2026-10-14'), -1)
  })

  it('three steps, anchored to the wedding date, nothing past finish-by', () => {
    // Days are counted back from the finish-by date (wedding minus 5 days):
    // 9 weeks before the wedding is 58, 3 weeks before is 16, and 10 days
    // before the plan locks is 10. Each window runs to the next step's day.
    const due = (today: string) => nudgeDue(couple(), today)?.step ?? null
    assert.equal(due('2026-10-09'), null) // 59 days out: too early
    assert.equal(due('2026-10-10'), 'nine-weeks') // the wedding minus 63 days
    assert.equal(due('2026-11-01'), 'nine-weeks') // catch-up window
    assert.equal(due('2026-11-21'), 'three-weeks') // the wedding minus 21 days
    assert.equal(due('2026-11-26'), 'three-weeks') // catch-up window
    assert.equal(due('2026-11-27'), 'lock-warning') // the wedding minus 15 days
    assert.equal(due('2026-12-07'), 'lock-warning') // the finish-by day itself
    assert.equal(due('2026-12-08'), null) // past finish-by: nothing, ever
    assert.equal(due('2026-12-09'), null)
  })

  it('only booked, real, unfinished, unlocked couples with an email', () => {
    const today = '2026-11-01' // finish 2026-12-07 is 36 days out
    assert.deepEqual(nudgeDue(couple(), today), { step: 'nine-weeks', finish: '2026-12-07', days: 36 })
    assert.equal(nudgeBlock(couple({ sample: true }), today), 'Test booking')
    assert.equal(nudgeBlock(couple({ status: 'hold' }), today), 'Not booked yet')
    assert.equal(nudgeBlock(couple({ percent: 100 }), today), 'Plan finished')
    assert.equal(nudgeBlock(couple({ email: '' }), today), 'No email on file')
    assert.equal(nudgeBlock(couple({ planning: { dueDate: '', planLocked: true } }), today), 'Plan locked')
    assert.equal(nudgeBlock(couple(), '2026-09-01'), 'More than 9 weeks to go')
    assert.equal(nudgeBlock(couple(), '2026-12-12'), 'Wedding has passed')
  })

  it('the letters keep the guidance, the link and the wedding date', () => {
    const letter = letterFor('nine-weeks')
    assert.equal(letter.subject, 'A gentle reminder about your music plan')
    assert.match(letter.text, /^Hello Pat and Sam,/)
    assert.match(letter.text, /Please finish it by 7 December 2026/)
    assert.match(letter.text, /Next up: First dance\./)
    assert.match(letter.text, /Open your plan: https:\/\/piperpweddingdj\.services\/c\/abc/)
    assert.match(letter.text, /Wedding date: 12 December 2026/)
    const fresh = letterFor('nine-weeks', { answered: 0 })
    assert.match(fresh.text, /haven't started your music plan yet\./)
    assert.equal(fresh.subject, 'A gentle reminder about your music plan')
    const noNext = nudgeLetter({
      partnerOne: 'Pat',
      partnerTwo: 'Sam',
      eventDate: '2026-12-12',
      link: 'x',
      due: { step: 'three-weeks', finish: '2026-12-07', days: 16 },
      answered: 5,
      total: 38,
      percent: 13,
      next: '',
    })
    assert.doesNotMatch(noNext.text, /Next up/)
    assert.equal(noNext.subject, 'Your music plan: three weeks to go')
  })

  it('the lock-warning letter names the day the plan locks', () => {
    const letter = letterFor('lock-warning')
    assert.equal(letter.subject, 'Your music plan locks soon')
    assert.match(letter.text, /Your plan locks on 7 December 2026/)
    assert.match(letter.text, /five days before your wedding/)
  })

  it('no letter states progress or mentions money', () => {
    for (const step of ['nine-weeks', 'three-weeks', 'lock-warning'] as NudgeStep[]) {
      for (const answered of [0, 10]) {
        const letter = letterFor(step, { answered })
        assert.doesNotMatch(letter.text, /%/, `${step} letter has a percentage`)
        assert.doesNotMatch(letter.text, /answered/, `${step} letter counts answers`)
        assert.doesNotMatch(letter.text, /questions left/, `${step} letter counts questions`)
        assert.doesNotMatch(letter.subject, /questions left/, `${step} subject counts questions`)
        assert.doesNotMatch(
          `${letter.subject} ${letter.text}`,
          /\$|owing|invoice|balance|payment|money/i,
          `${step} letter mentions money`,
        )
      }
    }
  })
})

describe('gentle automated line', () => {
  it('every letter says it is a gentle automated reminder, right after the greeting', () => {
    for (const step of ['nine-weeks', 'three-weeks', 'lock-warning'] as NudgeStep[]) {
      const letter = letterFor(step)
      assert.match(
        letter.text,
        /^Hello Pat and Sam,\n\nThis is a gentle automated reminder\.\n\n/,
        `${step} letter opens with the gentle automated line`,
      )
    }
  })
})
