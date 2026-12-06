import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { asLeadFit, asLeadStage, nextStepForLead } from './lead-ladder.ts'

describe('lead ladder', () => {
  it('keeps only the approved stages and fits', () => {
    assert.equal(asLeadStage('talking'), 'talking')
    assert.equal(asLeadStage('reviewed'), 'reviewed')
    assert.equal(asLeadStage('went-quiet'), 'went-quiet')
    assert.equal(asLeadStage('qualified'), 'new')
    assert.equal(asLeadStage(''), 'new')
    assert.equal(asLeadFit('strong'), 'strong')
    assert.equal(asLeadFit('bogus'), '')
  })

  it('walks the cadence for a new enquiry', () => {
    const start = new Date('2026-12-01T12:00:00Z')
    const at = (days: number) => new Date(start.getTime() + days * 86_400_000)
    assert.match(
      nextStepForLead({
        stage: 'new',
        responded: false,
        createdAt: start.toISOString(),
        now: at(0),
      }).text,
      /Reply due/,
    )
    assert.match(
      nextStepForLead({
        stage: 'new',
        responded: true,
        createdAt: start.toISOString(),
        now: at(2),
      }).text,
      /Day 1–2/,
    )
    assert.match(
      nextStepForLead({
        stage: 'new',
        responded: true,
        createdAt: start.toISOString(),
        now: at(5),
      }).text,
      /Day 4/,
    )
    assert.match(
      nextStepForLead({
        stage: 'new',
        responded: true,
        createdAt: start.toISOString(),
        now: at(9),
      }).text,
      /Day 7/,
    )
    assert.match(
      nextStepForLead({
        stage: 'new',
        responded: true,
        createdAt: start.toISOString(),
        now: at(16),
      }).text,
      /Day 14/,
    )
  })

  it('stops the cadence once talking or booked', () => {
    assert.match(
      nextStepForLead({ stage: 'talking', responded: true, createdAt: null })
        .text,
      /paused/,
    )
    assert.match(
      nextStepForLead({ stage: 'booked', responded: true, createdAt: null })
        .text,
      /booking track/,
    )
  })
})
