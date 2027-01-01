import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { torontoToday } from '../piper/rules.ts'
import { sampleWedding } from './demo.ts'
import { listRsvpEmails } from './mailer.server.ts'
import {
  applyCoupleReply,
  applyHousehold,
  catererCsv,
  countsAreFinal,
  overviewStats,
  partiesToRemind,
  shiftDate,
} from './model.ts'
import type { RsvpWedding } from './model.ts'
import { deliverDueReminders } from './reminders.server.ts'
import { readRsvp, writeRsvp } from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

/**
 * Claude's two sign-off questions (Dec 16, 2026), answered from the
 * code and pinned here so the answers cannot quietly change.
 *
 * QUESTION 1 — a late reply after the final count is locked.
 * The lock (lockRsvpFinalCount) only stamps countsLockedAt. Nothing
 * that produces numbers reads it: overviewStats and catererCsv are
 * computed live from the parties as they stand, and neither the
 * guest reply path (applyHousehold) nor the couple's hand-mark
 * (applyCoupleReply) consults it. countsAreFinal reads it — as a
 * LABEL, deciding whether the counts may be called final. So a late
 * reply after the lock lands, is stamped late, and moves the totals
 * and the caterer sheet. The lock marks the count to plan from; it
 * does not freeze anything, and the couple-facing copy now says so.
 *
 * QUESTION 2 — moving the deadline and the automatic reminder.
 * (a) Moving the deadline to fewer than 7 days away puts today
 * inside the reminder window [deadline − 7, deadline), so the next
 * sender run mails every still-waiting party it has not reminded.
 * (b) It can never mail the same party twice: deliverDueReminders
 * reserves each party in remindedIds before sending, the selection
 * filters remindedIds out, and nothing ever clears the list — a
 * deadline move (saveRsvpSetup) clears countsLockedAt and leaves
 * remindedIds untouched. A failed send un-reserves its parties so a
 * later run can retry; that is a retry, not a second reminder.
 */

/** A paid sample wedding past its (stored) deadline, count locked. */
function lockedWedding(): RsvpWedding {
  const wedding = sampleWedding()
  wedding.eventDate = '2027-06-19'
  wedding.deadline = '2027-04-30'
  wedding.countsLockedAt = '2027-05-01T12:00:00.000Z'
  return wedding
}

const AFTER_DEADLINE = '2027-05-01'
const NOW = '2027-05-01T12:30:00.000Z'

describe('question 1: a late reply after the lock still counts', () => {
  it('the lock changes the label, never the numbers', () => {
    const locked = lockedWedding()
    const unlocked: RsvpWedding = { ...locked, countsLockedAt: '' }
    // Same replies, two lock states: the totals and the caterer
    // sheet are identical — countsLockedAt is not an input to either.
    assert.deepEqual(
      overviewStats(locked, Date.parse(NOW)),
      overviewStats(unlocked, Date.parse(NOW)),
    )
    assert.equal(catererCsv(locked), catererCsv(unlocked))
    // Only the label moves.
    assert.equal(
      countsAreFinal(locked, overviewStats(locked, Date.parse(NOW)), AFTER_DEADLINE),
      true,
    )
    assert.equal(
      countsAreFinal(unlocked, overviewStats(unlocked, Date.parse(NOW)), AFTER_DEADLINE),
      false,
    )
  })

  it('a guest reply after the lock lands and moves the totals and the sheet', () => {
    const wedding = lockedWedding()
    const before = overviewStats(wedding, Date.parse(NOW))
    const sheetBefore = catererCsv(wedding)
    assert.ok(before.waitingParties > 0)

    const saved = applyHousehold(wedding, 'thompson', {
      email: 'william@example.com',
      note: '',
      final: true,
      today: AFTER_DEADLINE,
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
    if (!saved.ok) throw new Error(saved.error)
    // Accepted, and stamped as what it is: a late reply.
    assert.equal(saved.party.lateReplyAt, NOW)

    const after = overviewStats(saved.wedding, Date.parse(NOW))
    assert.equal(after.attending, before.attending + 1)
    assert.equal(after.waitingParties, before.waitingParties - 1)
    const sheetAfter = catererCsv(saved.wedding)
    assert.notEqual(sheetAfter, sheetBefore)
    assert.match(sheetAfter, /Thompson/)
    assert.match(sheetAfter, /Prime rib/)
  })

  it('a couple hand-mark after the lock moves the totals too', () => {
    const wedding = lockedWedding()
    const before = overviewStats(wedding, Date.parse(NOW))
    const marked = applyCoupleReply(
      wedding,
      'thompson',
      [{ id: 'william', replies: { ceremony: 'attending' }, meal: 'Prime rib' }],
      NOW,
    )
    if (!marked.ok) throw new Error(marked.error)
    const after = overviewStats(marked.wedding, Date.parse(NOW))
    assert.equal(after.attending, before.attending + 1)
    assert.equal(after.waitingParties, before.waitingParties - 1)
    assert.match(catererCsv(marked.wedding), /Thompson/)
  })

  it('the lock copy tells the couple a late reply still updates the sheet', () => {
    const manage = readFileSync(
      new URL('./../../components/rsvp/manage.tsx', import.meta.url),
      'utf8',
    )
    // The lock confirmation, before the guest answers for everyone.
    assert.ok(
      manage.includes(
        'Replies can still come in after you lock — if one does, the counts and the caterer sheet update.',
      ),
    )
    // The locked-in panel, after.
    assert.ok(
      manage.includes(
        'A reply that still comes in updates these counts and the caterer sheet.',
      ),
    )
  })
})

/** A paid, auto-remind wedding whose only waiting party is Thompson. */
function reminderWedding(slug: string, deadline: string): RsvpWedding {
  const wedding = sampleWedding()
  wedding.slug = slug
  wedding.paid = true
  wedding.autoRemind = true
  wedding.deadline = deadline
  wedding.eventDate = shiftDate(deadline, 21)
  wedding.remindedOn = ''
  wedding.remindedIds = []
  wedding.remindedManualAt = ''
  wedding.deadlineSummaryOn = ''
  return wedding
}

async function reminderRows(slug: string) {
  return (await listRsvpEmails(slug)).filter((row) => row.kind === 'reminder')
}

describe('question 2: moving the deadline and the automatic reminder', () => {
  it('(a) at selection level: inside 7 days, the waiting party is due', () => {
    const today = '2027-06-01'
    const far = reminderWedding('selection', '2027-07-01')
    assert.deepEqual(partiesToRemind(far, today), [])
    const moved: RsvpWedding = { ...far, deadline: '2027-06-05' }
    assert.deepEqual(
      partiesToRemind(moved, today).map((party) => party.id),
      ['thompson'],
    )
  })

  it('(b) at selection level: a reminded party stays out of every later window', () => {
    const wedding = reminderWedding('selection-stamped', '2027-07-01')
    wedding.remindedIds = ['thompson']
    // The deadline was pushed later; when its new window arrives the
    // party is date-due again, but the sender's stamp filter — the
    // exact filter deliverDueReminders applies — leaves nobody.
    const windowDay = shiftDate(wedding.deadline, -7)
    const dateDue = partiesToRemind(wedding, windowDay)
    assert.deepEqual(
      dateDue.map((party) => party.id),
      ['thompson'],
    )
    assert.deepEqual(
      dateDue.filter((party) => !wedding.remindedIds.includes(party.id)),
      [],
    )
  })

  it('a deadline move unlocks the count but never clears the reminded stamp', () => {
    const source = readFileSync(
      new URL('./rsvp.functions.ts', import.meta.url),
      'utf8',
    )
    const start = source.indexOf('export const saveRsvpSetup')
    const end = source.indexOf('export const', start + 1)
    const handler = source.slice(start, end)
    assert.ok(handler.includes("parsed.countsLockedAt = ''"))
    assert.ok(!handler.includes('remindedIds'))
  })

  it('the Your page warning tells the whole story', () => {
    const yourPage = readFileSync(
      new URL('./../../components/rsvp/your-page.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(yourPage.includes("doesn&apos;t email anyone by itself"))
    assert.ok(yourPage.includes('moving the deadline closer can send it'))
    assert.ok(yourPage.includes('never sends anyone a second one'))
    assert.ok(!yourPage.includes("aren&apos;t emailed if you move this"))
  })
})

describe('question 2: the sender, run end to end', { skip: liveBook }, () => {
  it('(a) moving the deadline inside 7 days sends at the next run', async () => {
    const today = torontoToday()
    const wedding = reminderWedding('move-closer', shiftDate(today, 30))
    await writeRsvp(wedding)
    await deliverDueReminders(wedding)
    assert.equal((await reminderRows(wedding.slug)).length, 0)

    const moved = await readRsvp(wedding.slug)
    assert.ok(moved)
    moved.deadline = shiftDate(today, 5)
    await writeRsvp(moved)
    await deliverDueReminders(moved)
    const rows = await reminderRows(wedding.slug)
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.to, 'william@example.com')
  })

  it('(b) a reminded party is never mailed again, however the deadline moves', async () => {
    const today = torontoToday()
    const wedding = reminderWedding('move-later', shiftDate(today, 7))
    // The state a delivered reminder leaves behind.
    wedding.remindedIds = ['thompson']
    wedding.remindedOn = shiftDate(today, -20)
    await writeRsvp(wedding)
    await deliverDueReminders(wedding)
    assert.equal((await reminderRows(wedding.slug)).length, 0)

    // Pushed far later, then back inside a fresh window: the stamp
    // survived both moves, so the sender still has nobody to mail.
    const later = await readRsvp(wedding.slug)
    assert.ok(later)
    later.deadline = shiftDate(today, 60)
    await writeRsvp(later)
    await deliverDueReminders(later)
    const back = await readRsvp(wedding.slug)
    assert.ok(back)
    back.deadline = shiftDate(today, 5)
    await writeRsvp(back)
    await deliverDueReminders(back)
    assert.equal((await reminderRows(wedding.slug)).length, 0)
    const saved = await readRsvp(wedding.slug)
    assert.deepEqual(saved?.remindedIds, ['thompson'])
  })
})
