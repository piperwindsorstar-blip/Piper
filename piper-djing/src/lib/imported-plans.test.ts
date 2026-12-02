import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning } from './crm/planning.ts'
import type { Planning } from './crm/planning.ts'
import {
  importedPlanCounts,
  normalizeImportedPlans,
  songPlanFromImported,
} from './imported-plans.ts'
import { songInsights } from './portal/song-insights.ts'
import type { SongPlan } from './portal/song-insights.ts'
import { isImportedPlansPath } from './bots/desk-rest.ts'

const PAYLOAD = {
  plans: [
    {
      couple: 'Historical & Couple',
      eventDate: '2025-06-14',
      lane: 'Pynx',
      source: 'Planning form',
      timeline: [
        {
          label: 'First dance',
          presetKey: 'first-dance',
          song: 'Everything',
          artist: 'Michael Bublé',
          link: '',
        },
        {
          label: 'Cake cutting',
          presetKey: 'not-a-preset',
          song: 'Sugar',
          artist: 'Maroon 5',
          link: '',
        },
        { label: 'Recessional', presetKey: '', song: '', artist: '', link: '' },
      ],
      mustPlayItems: [{ song: 'Yeah!', artist: 'Usher', link: '' }],
      doNotPlayItems: [{ song: 'Chicken Dance', artist: '', link: '' }],
    },
    {
      couple: 'No Songs',
      eventDate: '2025-07-01',
      lane: 'Pynx',
      source: '',
      timeline: [],
      mustPlayItems: [],
      doNotPlayItems: [],
    },
    { couple: 'No Date', eventDate: '', timeline: [], mustPlayItems: [] },
  ],
}

function portalPlan(): SongPlan {
  const planning: Planning = blankPlanning({
    coupleNames: 'Portal & Pair',
    email: '',
    phone: '',
    weddingDate: '2027-06-05',
    venueName: '',
  })
  const row = planning.timeline.find((item) => item.presetKey === 'first-dance')
  assert.ok(row)
  row.song = 'Perfect'
  row.artist = 'Ed Sheeran'
  planning.mustPlayItems = [{ song: 'Yeah!', artist: 'Usher', link: '' }]
  return {
    bookingId: 7,
    couple: 'Portal & Pair',
    eventDate: '2027-06-05',
    planning,
  }
}

describe('imported plans path', () => {
  it('matches only the imported-plans endpoint', () => {
    assert.equal(isImportedPlansPath('/api/bots/v1/imported-plans'), true)
    assert.equal(isImportedPlansPath('/api/bots/v1/imported-plans/'), true)
    assert.equal(isImportedPlansPath('/api/bots/v1/imported-plans/1'), false)
    assert.equal(isImportedPlansPath('/api/bots/v1/bookings'), false)
  })
})

describe('normalizeImportedPlans', () => {
  it('keeps plans with songs, keyed by couple and date', () => {
    const records = normalizeImportedPlans(PAYLOAD)
    assert.equal(records.length, 1)
    const [record] = records
    assert.ok(record)
    assert.equal(record.key, 'historical & couple|2025-06-14')
    assert.equal(record.couple, 'Historical & Couple')
    // The empty timeline row is dropped; the bogus preset is cleared.
    assert.equal(record.timeline.length, 2)
    assert.equal(record.timeline[1]?.presetKey, '')
    assert.deepEqual(importedPlanCounts(records), {
      plans: 1,
      timeline: 2,
      mustPlay: 1,
      doNotPlay: 1,
      songs: 4,
    })
  })

  it('is a pure replace: the same payload normalizes identically twice', () => {
    assert.deepEqual(
      normalizeImportedPlans(PAYLOAD),
      normalizeImportedPlans(PAYLOAD),
    )
    const changed = normalizeImportedPlans({
      plans: [
        {
          ...PAYLOAD.plans[0],
          mustPlayItems: [{ song: 'Levitating', artist: 'Dua Lipa', link: '' }],
        },
      ],
    })
    assert.equal(changed.length, 1)
    assert.equal(changed[0]?.mustPlayItems[0]?.song, 'Levitating')
    assert.equal(changed[0]?.mustPlayItems.length, 1)
  })

  it('keeps the last copy when a couple and date repeat', () => {
    const records = normalizeImportedPlans({
      plans: [
        PAYLOAD.plans[0],
        {
          ...PAYLOAD.plans[0],
          mustPlayItems: [
            { song: 'One More Time', artist: 'Daft Punk', link: '' },
          ],
        },
      ],
    })
    assert.equal(records.length, 1)
    assert.equal(records[0]?.mustPlayItems[0]?.song, 'One More Time')
  })
})

describe('imported plans in the Songs aggregation', () => {
  it('adds moment, must-play and do-not-play picks, all tagged imported', () => {
    const [record] = normalizeImportedPlans(PAYLOAD)
    assert.ok(record)
    const imported = songPlanFromImported(record, -1)
    const insights = songInsights([imported])
    assert.equal(insights.couples, 1)
    assert.equal(insights.couplesWithMusic, 1)
    assert.equal(insights.picks.length, 3)
    assert.equal(insights.doNotPlay.length, 1)
    assert.ok(insights.picks.every((pick) => pick.imported === true))
    assert.equal(insights.doNotPlay[0]?.imported, true)
    const firstDance = insights.moments.find(
      (row) => row.name === 'First dance',
    )
    assert.equal(firstDance?.picks[0]?.song, 'Everything')
    const couple = insights.perCouple[0]
    assert.equal(couple?.imported, true)
    assert.equal(couple?.picks, 4)
  })

  it('merges with portal plans without changing them', () => {
    const [record] = normalizeImportedPlans(PAYLOAD)
    assert.ok(record)
    const own = portalPlan()
    const alone = songInsights([own])
    const merged = songInsights([own, songPlanFromImported(record, -1)])
    assert.equal(merged.couples, 2)
    assert.equal(merged.picks.length, alone.picks.length + 3)
    assert.equal(merged.doNotPlay.length, alone.doNotPlay.length + 1)
    const ownPicks = merged.picks.filter((pick) => pick.bookingId === 7)
    assert.deepEqual(ownPicks, alone.picks)
    // A song both books picked counts both couples.
    const yeah = merged.top.find((row) => row.song === 'Yeah!')
    assert.equal(yeah?.count, 2)
    assert.deepEqual(yeah?.couples, ['Portal & Pair', 'Historical & Couple'])
  })
})
