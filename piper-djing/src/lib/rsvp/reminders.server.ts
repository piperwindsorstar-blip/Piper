import { publicUrl } from '../crm/safe-origin.ts'
import { torontoToday } from '../piper/rules.ts'
import { deadlineSummaryEmail, reminderEmail } from './emails.ts'
import {
  catererCsv,
  coupleReplyAddress,
  overviewStats,
  partiesToRemind,
  partiesWaiting,
  rsvpPath,
  shiftDate,
} from './model.ts'
import type { RsvpParty, RsvpWedding } from './model.ts'
import { flushFailureAlerts, sendKey, sendRsvpEmail } from './mailer.server.ts'
import { coupleBookings, updateRsvpWedding } from './store.server.ts'

/** The one invitation link a party replies on. */
export function partyUrl(wedding: RsvpWedding, party: RsvpParty): string {
  return publicUrl(`${rsvpPath(wedding.slug)}/p/${party.token}`)
}

/** Sends the 7-day reminder to one party and records it in the desk log. */
export async function mailPartyReminder(
  wedding: RsvpWedding,
  party: RsvpParty,
): Promise<{ delivered: boolean; detail: string; duplicate?: boolean }> {
  return sendRsvpEmail({
    slug: wedding.slug,
    kind: 'reminder',
    partyId: party.id,
    guard: sendKey(wedding.slug, 'reminder', party.id),
    to: party.email,
    email: reminderEmail(wedding, party, partyUrl(wedding, party), torontoToday()),
  })
}

/** Sends the reminder to each party and reports how many went out. */
export async function mailParties(
  wedding: RsvpWedding,
  parties: RsvpParty[],
): Promise<{ sent: number; detail: string }> {
  let sent = 0
  let detail = ''
  for (const party of parties) {
    const result = await mailPartyReminder(wedding, party)
    if (result.delivered) sent += 1
    else if (!result.duplicate) detail = result.detail
  }
  // One alert for the whole round's failures, with the full count.
  await flushFailureAlerts(wedding.slug)
  return { sent, detail }
}

/**
 * The automatic reminder: once per party, exactly seven days before the
 * deadline. Parties are reserved before the send, so a retry or a double load
 * cannot mail anyone twice.
 */
export async function deliverDueReminders(wedding: RsvpWedding): Promise<void> {
  const today = torontoToday()
  await deliverDeadlineSummary(wedding, today)

  // Reserve the due parties on the fresh record, through the guard:
  // a couple save landing at the same moment can no longer be
  // overwritten by this stamp, nor overwrite the reservation.
  let dueIds: string[] = []
  const reserved = await updateRsvpWedding(wedding.slug, (fresh) => {
    const due = partiesToRemind(fresh, today).filter(
      (party) => !fresh.remindedIds.includes(party.id),
    )
    if (due.length === 0) return null
    dueIds = due.map((party) => party.id)
    return {
      ...fresh,
      remindedIds: [...fresh.remindedIds, ...dueIds],
      remindedOn: today,
    }
  })
  if (!reserved.wrote) {
    // The summary above may still have failed; its alert must not wait
    // for a run that happens to have reminders due.
    await flushFailureAlerts(wedding.slug)
    return
  }
  const landed = reserved.wedding
  const due = landed.parties.filter((party) => dueIds.includes(party.id))

  const failed: string[] = []
  for (const party of due) {
    const result = await mailPartyReminder(landed, party)
    if (!result.delivered && !result.duplicate) {
      // Let a later run try again for the parties that did not go out.
      failed.push(party.id)
    }
  }
  if (failed.length > 0) {
    await updateRsvpWedding(wedding.slug, (fresh) => ({
      ...fresh,
      remindedIds: fresh.remindedIds.filter((id) => !failed.includes(id)),
    }))
  }
  // The deadline summary rides along inside this run; one flush at the
  // end covers its failures and the reminder round's together.
  await flushFailureAlerts(wedding.slug)
}

/** The final counts on the deadline day, with the caterer CSV attached. */
export async function deliverDeadlineSummary(
  wedding: RsvpWedding,
  today: string,
): Promise<void> {
  if (!wedding.paid) return
  if (!/^\d{4}-\d{2}-\d{2}$/.test(wedding.deadline)) return
  // On the deadline day, or caught up within three days if that day was missed.
  if (today < wedding.deadline || today > shiftDate(wedding.deadline, 3)) return
  if (wedding.deadlineSummaryOn >= wedding.deadline) return
  const to = coupleReplyAddress(wedding, await coupleBookings())
  if (!to.includes('@')) return
  // Stamp first, through the guard, so a racing run cannot send the
  // summary twice — and the stamp itself can never overwrite a
  // couple save that landed while this page was loading.
  const stamped = await updateRsvpWedding(wedding.slug, (fresh) => {
    if (fresh.deadlineSummaryOn >= fresh.deadline) return null
    return { ...fresh, deadlineSummaryOn: today }
  })
  if (!stamped.wrote) return
  const landed = stamped.wedding
  await sendRsvpEmail({
    slug: landed.slug,
    kind: 'deadline-summary',
    to,
    email: deadlineSummaryEmail(
      landed,
      overviewStats(landed, Date.now()),
      catererCsv(landed),
    ),
  })
}

export { partiesToRemind, partiesWaiting }
