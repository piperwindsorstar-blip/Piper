import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  blankPlanning,
  mergeCoupleSave,
  planningFromUnknown,
} from './planning.ts'
import type { PlanningSeed } from './planning.ts'
import {
  PlanConflictError,
  createBooking,
  coupleBySlug,
  lockCouplePlan,
  saveCouplePlanning,
  saveDeskPlanning,
  savePortalDeskFields,
} from './store.server.ts'

const SEED: PlanningSeed = {
  coupleNames: 'Nora and Ellis',
  email: 'nora@example.com',
  phone: '555-0100',
  weddingDate: '2028-08-12',
  venueName: 'The Hall',
}

describe('plan version parsing', () => {
  it('reads a stored counter and defaults legacy shapes to 0', () => {
    assert.equal(blankPlanning(SEED).planVersion, 0)
    assert.equal(planningFromUnknown({}, SEED).planVersion, 0)
    assert.equal(planningFromUnknown({ planVersion: 7 }, SEED).planVersion, 7)
    assert.equal(planningFromUnknown({ planVersion: 3.9 }, SEED).planVersion, 3)
    assert.equal(planningFromUnknown({ planVersion: -2 }, SEED).planVersion, 0)
    assert.equal(
      planningFromUnknown({ planVersion: '4' }, SEED).planVersion,
      0,
    )
    // A legacy stored plan (written before the counter existed) has no
    // field at all and parses to 0 — its first guarded save adopts 1.
    const legacy = JSON.parse(
      JSON.stringify({ coupleNames: 'Nora and Ellis', timeline: [] }),
    )
    assert.equal(planningFromUnknown(legacy, SEED).planVersion, 0)
  })

  it('mergeCoupleSave never lets the client echo set the version', () => {
    const existing = { ...blankPlanning(SEED), planVersion: 5 }
    const incoming = { ...blankPlanning(SEED), planVersion: 999 }
    assert.equal(
      mergeCoupleSave(existing, incoming, {
        eventDate: SEED.weddingDate,
        venueName: SEED.venueName,
      }).planVersion,
      5,
    )
  })
})

const liveBook = Boolean(process.env.DATABASE_URL)

describe('two-partner overwrite guard', { skip: liveBook }, () => {
  async function makeBooking() {
    return createBooking({
      partnerOne: 'Nora',
      partnerTwo: 'Ellis',
      email: 'nora@example.com',
      phone: '555-0100',
      eventDate: '2028-08-12',
      stagDate: null,
      packageId: 'full',
      withStag: false,
      uplights: 0,
      venueKm: [],
      venueName: 'The Hall',
      venueStreet: '12 Chapel Lane',
      venueTwoName: '',
      venueTwoStreet: '',
      sample: true,
      notes: '',
    })
  }

  it('two phones: the stale save is refused, the newer data survives, a reload saves clean', async () => {
    const booking = await makeBooking()
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const base = loaded.planning.planVersion
    assert.equal(base, 0)

    // Phone A saves first.
    const aSaved = await saveCouplePlanning(
      booking.slug,
      { ...loaded.planning, genres: 'Phone A picks' },
      { baseVersion: base },
    )
    assert.equal(aSaved.planVersion, base + 1)
    assert.equal(aSaved.genres, 'Phone A picks')

    // Phone B, still holding the version it loaded, is refused with
    // the distinct conflict signal — and A's answers are untouched.
    await assert.rejects(
      saveCouplePlanning(
        booking.slug,
        { ...loaded.planning, genres: 'Phone B picks' },
        { baseVersion: base },
      ),
      (error: unknown) => {
        assert.ok(error instanceof PlanConflictError)
        assert.equal((error as PlanConflictError).code, 'PLAN_CONFLICT')
        return true
      },
    )
    const after = await coupleBySlug(booking.slug)
    assert.ok(after)
    assert.equal(after.planning.genres, 'Phone A picks')
    assert.equal(after.planning.planVersion, base + 1)

    // B reloads, sees A's version, and saves on top of it.
    const bSaved = await saveCouplePlanning(
      booking.slug,
      { ...after.planning, genres: 'Phone B picks' },
      { baseVersion: after.planning.planVersion },
    )
    assert.equal(bSaved.planVersion, base + 2)
    assert.equal(bSaved.genres, 'Phone B picks')
  })

  it('a save with no base version (the desk path) is never refused, and bumps', async () => {
    const booking = await makeBooking()
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const first = await saveCouplePlanning(booking.slug, {
      ...loaded.planning,
      genres: 'First',
    })
    assert.equal(first.planVersion, 1)
    // Even a payload built from the stale load saves fine without a
    // base version — that is the desk's own write path.
    const second = await saveCouplePlanning(booking.slug, {
      ...loaded.planning,
      genres: 'Desk overwrite',
    })
    assert.equal(second.planVersion, 2)
    assert.equal(second.genres, 'Desk overwrite')
  })

  it('desk writes bump the version, so a stale couple tab is refused after them', async () => {
    const booking = await makeBooking()
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    const base = loaded.planning.planVersion

    const deskSaved = await saveDeskPlanning(booking.slug, {
      ...loaded.planning,
      genres: 'Desk edit',
    })
    assert.equal(deskSaved.planVersion, base + 1)

    await assert.rejects(
      saveCouplePlanning(
        booking.slug,
        { ...loaded.planning, genres: 'Stale couple edit' },
        { baseVersion: base },
      ),
      PlanConflictError,
    )

    // The desk-fields write (unlock toggle path) bumps too.
    const before = await coupleBySlug(booking.slug)
    assert.ok(before)
    const fields = await savePortalDeskFields(booking.slug, {
      unlock: false,
    })
    assert.equal(fields.planVersion, before.planning.planVersion + 1)

    // Locking bumps as well.
    const locked = await lockCouplePlan(booking.slug)
    assert.equal(locked.planVersion, fields.planVersion + 1)
    assert.equal(locked.planLocked, true)
  })

  it('the DJ-owned fields stay merge-protected on a guarded couple save', async () => {
    const booking = await makeBooking()
    const loaded = await coupleBySlug(booking.slug)
    assert.ok(loaded)
    // mergeCoupleSave is the established protection: neither save path
    // can move the DJ-owned fields off what is already stored. The
    // guard must not weaken that — a forged payload is refused the
    // fields and still saves the couple's own answers.
    const desk = await saveDeskPlanning(booking.slug, {
      ...loaded.planning,
      lastName: 'Desk',
    })
    const couple = await saveCouplePlanning(
      booking.slug,
      {
        ...loaded.planning,
        genres: 'Couple picks',
        djName: 'Forged',
        dueDate: '2028-01-01',
        arrivalTime: '9:00 am',
        planLocked: true,
      },
      { baseVersion: desk.planVersion },
    )
    assert.equal(couple.djName, '')
    assert.equal(couple.dueDate, '')
    assert.equal(couple.arrivalTime, '')
    assert.equal(couple.planLocked, false)
    assert.equal(couple.genres, 'Couple picks')
    assert.equal(couple.planVersion, desk.planVersion + 1)
  })
})
