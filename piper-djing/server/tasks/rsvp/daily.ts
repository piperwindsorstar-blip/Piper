import { defineTask } from 'nitro/task'
import { deliverDueReminders } from '../../../src/lib/rsvp/reminders.server.ts'
import { listRsvps } from '../../../src/lib/rsvp/store.server.ts'
import { noteJobRun } from '../../../src/lib/job-runs.server.ts'
import { runWeeklyBackup } from '../../../src/lib/backup.server.ts'
import { deliverPlanNudges } from '../../../src/lib/portal/nudges.server.ts'
import { deliverBalanceNudges } from '../../../src/lib/crm/balance-nudges.server.ts'
import { runRsvpOrphanCheck } from '../../../src/lib/rsvp/reconcile.server.ts'
import { runGuestListDeletion } from '../../../src/lib/rsvp/deletion.server.ts'

/**
 * Every morning: the 7-day guest reminder and the deadline-day summary for
 * each couple, plan reminders to couples with unfinished music plans, so they go out even when nobody opens a dashboard that day.
 * Each send is guarded, so this never mails anyone twice.
 */
export default defineTask({
  meta: {
    name: 'rsvp:daily',
    description: 'Send due RSVP reminders and deadline summaries',
  },
  async run() {
    const weddings = await listRsvps()
    let checked = 0
    for (const wedding of weddings) {
      if (wedding.sample) continue
      try {
        await deliverDueReminders(wedding)
        checked += 1
      } catch (error) {
        console.error('[rsvp:daily]', wedding.slug, error)
      }
    }
    // Plan reminders to couples whose music plan is not finished.
    let plan = ''
    try {
      const nudges = await deliverPlanNudges()
      plan = nudges.off
        ? ' Plan reminders are off.'
        : ` Plan reminders: ${nudges.sent} sent${nudges.failed ? `, ${nudges.failed} failed` : ''}${nudges.noEmail ? `, ${nudges.noEmail} with no email` : ''}.`
    } catch (error) {
      plan = ' Plan reminders failed.'
      console.error('[plan:nudges]', error)
    }
    // Balance reminders to couples who still owe, a month and a week out.
    try {
      const owed = await deliverBalanceNudges()
      plan += owed.off
        ? ' Balance reminders are off.'
        : ` Balance reminders: ${owed.sent} sent${owed.failed ? `, ${owed.failed} failed` : ''}${owed.noEmail ? `, ${owed.noEmail} with no email` : ''}.`
    } catch (error) {
      plan += ' Balance reminders failed.'
      console.error('[balance:nudges]', error)
    }
    // Webhook-miss safety net: a paid RSVP purchase Stripe never told
    // us about leaves a couple with no site and nobody alerted. The
    // check emails the owner once per orphan; a clean run is silent.
    try {
      const orphans = await runRsvpOrphanCheck()
      if (!orphans.off && orphans.alerted > 0) {
        plan += ` RSVP purchase check: ${orphans.alerted} paid purchase${orphans.alerted === 1 ? '' : 's'} missing from the desk — owner emailed.`
      }
    } catch (error) {
      plan += ' RSVP purchase check failed.'
      console.error('[rsvp:orphan-check]', error)
    }
    // Guest-list deletion under the 90-day rule. The job ships in
    // dry-run: it reports what it would delete and deletes nothing
    // until the mode setting is flipped to live. Guarded lists (recent
    // activity) and clock-less lists are reported, never deleted.
    try {
      const deletion = await runGuestListDeletion()
      const bits: string[] = []
      if (deletion.wouldDelete.length) {
        bits.push(
          `${deletion.wouldDelete.length} guest list${deletion.wouldDelete.length === 1 ? '' : 's'} would be deleted (dry run)`,
        )
      }
      if (deletion.deleted.length) {
        bits.push(
          `${deletion.deleted.length} guest list${deletion.deleted.length === 1 ? '' : 's'} deleted`,
        )
      }
      if (deletion.guarded.length) {
        bits.push(
          `${deletion.guarded.length} held back by the activity guard`,
        )
      }
      if (deletion.noClock.length) {
        bits.push(`${deletion.noClock.length} with no deletion clock`)
      }
      if (deletion.reminded.length) {
        bits.push(
          `${deletion.reminded.length} day-80 download reminder${deletion.reminded.length === 1 ? '' : 's'} sent`,
        )
      }
      if (bits.length) {
        plan += ` Guest-list deletion (${deletion.mode}): ${bits.join(', ')}.`
      }
    } catch (error) {
      plan += ' Guest-list deletion failed.'
      console.error('[rsvp:deletion]', error)
    }
    // Sundays also email the weekly backup. A failure here must not stop the reminders.
    try {
      await runWeeklyBackup()
    } catch (error) {
      console.error('[backup:weekly]', error)
    }
    await noteJobRun(
      'rsvp:daily',
      `Checked ${checked} RSVP site${checked === 1 ? '' : 's'}.${plan}`,
    )
    return { result: { checked } }
  },
})
