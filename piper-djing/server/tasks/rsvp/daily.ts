import { defineTask } from 'nitro/task'
import { deliverDueReminders } from '../../../src/lib/rsvp/reminders.server.ts'
import { listRsvps } from '../../../src/lib/rsvp/store.server.ts'
import { noteJobRun } from '../../../src/lib/job-runs.server.ts'
import { runWeeklyBackup } from '../../../src/lib/backup.server.ts'
import {
  deliverAnniversaryPlaylists,
  deliverPlanNudges,
} from '../../../src/lib/portal/nudges.server.ts'
import { deliverBalanceNudges } from '../../../src/lib/crm/balance-nudges.server.ts'
import { runRsvpOrphanCheck } from '../../../src/lib/rsvp/reconcile.server.ts'

/**
 * Every morning: the 7-day guest reminder and the deadline-day summary for
 * each couple, plan reminders to couples with unfinished music plans, so they go out even when nobody opens a dashboard that day.
 * First-anniversary playlists go to couples who opted in while planning.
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
    // First-anniversary playlists to couples who opted in while planning.
    try {
      const anniversaries = await deliverAnniversaryPlaylists()
      plan += ` Anniversary playlists: ${anniversaries.sent} sent${anniversaries.failed ? `, ${anniversaries.failed} failed` : ''}${anniversaries.skipped ? `, ${anniversaries.skipped} skipped (no songs)` : ''}.`
    } catch (error) {
      plan += ' Anniversary playlists failed.'
      console.error('[anniversary]', error)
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
