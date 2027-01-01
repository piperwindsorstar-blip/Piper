import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { momentChipTime, planningFromUnknown } from '../../lib/crm/planning.ts'

const seed = {
  coupleNames: 'Nora and Ellis',
  email: 'nora@example.com',
  phone: '555-0100',
  weddingDate: '18 September 2027',
  venueName: 'Glenhyrst Gardens',
}

/**
 * The live finding (Dec 14, 2026): on a real plan the couple's
 * processional chip read "add time" while its editor seemed to hold
 * 6:10 pm. The chip and every editor read the one field — the row's
 * `time` — but the empty time box's placeholder was the literal text
 * "Time: 6:10 pm", which reads as a held value. These tests pin both
 * halves: a held time chips as itself, and no time box in the portal
 * may wear a concrete clock time as its placeholder again.
 */
describe('the processional chip and its editor agree', () => {
  it('a processional carrying 6:10 pm chips 6:10 pm, through the real read path', () => {
    const planning = planningFromUnknown(
      {
        timeline: [
          {
            presetKey: 'bride-processional',
            section: 'Ceremony',
            activity: "Couple's processional",
            time: '6:10 pm',
            song: 'Canon in D',
            artist: 'Pachelbel',
          },
        ],
      },
      seed,
    )
    const row = planning.timeline.find(
      (item) => item.presetKey === 'bride-processional',
    )
    assert.ok(row)
    // The editor's source of truth is the row's time — and it survives.
    assert.equal(row.time, '6:10 pm')
    assert.equal(momentChipTime(row), '6:10 pm')
  })

  it('an unset processional chips "add time"', () => {
    const planning = planningFromUnknown(
      {
        timeline: [
          {
            presetKey: 'bride-processional',
            section: 'Ceremony',
            activity: "Couple's processional",
            time: '',
            song: 'Canon in D',
            artist: 'Pachelbel',
          },
        ],
      },
      seed,
    )
    const row = planning.timeline.find(
      (item) => item.presetKey === 'bride-processional',
    )
    assert.ok(row)
    assert.equal(momentChipTime(row), 'add time')
  })

  it('no portal time box wears a concrete clock time as its placeholder', () => {
    for (const file of ['./timeline-screen.tsx', './moment-editors.tsx']) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8')
      const offenders = source.match(/placeholder="[^"]*\d{1,2}:\d{2}[^"]*"/g)
      assert.equal(
        offenders,
        null,
        `${file} has a concrete-time placeholder: ${offenders?.join(', ')}`,
      )
    }
  })
})
