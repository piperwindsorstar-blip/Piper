import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { madeOnFileDay, madeOnFileStamp, madeOnLine } from './made-on.ts'

describe('the Made-on line (Pass A)', () => {
  it('reads "Made <date> · <time> · <N> coming" in Toronto time', () => {
    // 2026-12-17T04:44Z is Dec 16, 11:44 p.m. in Toronto.
    const line = madeOnLine(new Date('2026-12-17T04:44:00.000Z'), 84)
    assert.equal(line, 'Made Dec 16 · 11:44 p.m. · 84 coming')
  })

  it('uses the Toronto calendar day, not the UTC day', () => {
    // 2027-01-01T02:00Z is still Dec 31, 2026 in Toronto.
    const line = madeOnLine(new Date('2027-01-01T02:00:00.000Z'), 1)
    assert.equal(line, 'Made Dec 31 · 9:00 p.m. · 1 coming')
    assert.equal(madeOnFileDay(new Date('2027-01-01T02:00:00.000Z')), '2026-12-31')
  })

  it('file day is the Toronto generation day', () => {
    assert.equal(madeOnFileDay(new Date('2026-12-17T04:44:00.000Z')), '2026-12-16')
    assert.equal(madeOnFileDay(new Date('2026-12-17T12:00:00.000Z')), '2026-12-17')
  })

  it('file stamp adds the Toronto generation time to the day', () => {
    // Two downloads on the same day must not share a filename.
    assert.equal(
      madeOnFileStamp(new Date('2026-12-17T04:44:00.000Z')),
      '2026-12-16-2344',
    )
    assert.equal(
      madeOnFileStamp(new Date('2026-12-17T12:05:00.000Z')),
      '2026-12-17-0705',
    )
  })
})
