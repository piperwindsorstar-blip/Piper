import { query, queryBatch } from '../db.server.ts'
import { torontoToday } from '../piper/rules.ts'
import { publicUrl } from '../crm/safe-origin.ts'
import { readSiteSetting } from '../crm/store.server.ts'
import {
  coupleBookings,
  ensureRsvp,
  listRsvps,
  updateRsvpWedding,
} from './store.server.ts'
import {
  guestListTotals,
  lifecycleVerdict,
  reminderDate,
} from './lifecycle.ts'
import type { GuestListTotals } from './lifecycle.ts'
import { coupleReplyAddress } from './model.ts'
import type { RsvpWedding } from './model.ts'
import { deletionReminderEmail } from './emails.ts'
import { flushFailureAlerts, sendRsvpEmail } from './mailer.server.ts'

/**
 * The guest-list deletion job (Martin's rulings, Dec 18–19, 2026;
 * build ruled Dec 30, 2026). Runs inside the daily task. A wedding's
 * guest list is deleted 90 days after the wedding — 90 days after the
 * cancellation for a cancelled booking — keeping only nameless totals.
 * A list with activity in the last 30 days is never auto-deleted; it
 * is flagged in the run's report instead.
 *
 * The mode is a site setting, `guest_list_deletion_mode`: anything but
 * 'live' is a dry run, which computes the same candidates and writes
 * the same report but deletes nothing. The build ships in dry-run;
 * Martin flips it after he has seen dry-run output he trusts.
 */

const MODE_SETTING = 'guest_list_deletion_mode'

const TOTALS_TABLE = `
CREATE TABLE IF NOT EXISTS guest_list_totals (
  slug text PRIMARY KEY,
  wedding_date text NOT NULL DEFAULT '',
  deleted_on text NOT NULL DEFAULT '',
  guests integer NOT NULL DEFAULT 0,
  parties integer NOT NULL DEFAULT 0,
  attending integer NOT NULL DEFAULT 0,
  declined integer NOT NULL DEFAULT 0,
  meals text NOT NULL DEFAULT '{}'
)`

const REPORTS_TABLE = `
CREATE TABLE IF NOT EXISTS deletion_reports (
  run_at text PRIMARY KEY,
  mode text NOT NULL DEFAULT 'dry-run',
  report text NOT NULL DEFAULT '{}'
)`

let ready = false

async function ensure(): Promise<void> {
  if (ready) return
  await query(TOTALS_TABLE)
  await query(REPORTS_TABLE)
  ready = true
}

export type DeletionEntry = {
  slug: string
  couple: string
  baseDate: string
  deleteOn: string
  guests: number
  note: string
}

export type DeletionReport = {
  runAt: string
  mode: 'dry-run' | 'live'
  wouldDelete: DeletionEntry[]
  deleted: DeletionEntry[]
  guarded: DeletionEntry[]
  noClock: DeletionEntry[]
  reminded: DeletionEntry[]
}

type BookingClock = { status: string; cancelledOn: string | null }

async function bookingClocks(): Promise<Map<string, BookingClock>> {
  // The cancelled_on column arrives with the crm store's column probes;
  // until it exists every booking reads as never cancelled-dated.
  let rows: { slug: string; status: string; cancelled_on: string | null }[] =
    []
  try {
    rows = await query(
      'SELECT slug, status, cancelled_on FROM bookings',
    )
  } catch {
    rows = await query<{ slug: string; status: string }>(
      'SELECT slug, status FROM bookings',
    ).then((plain) =>
      plain.map((row) => ({ ...row, cancelled_on: null })),
    )
  }
  const clocks = new Map<string, BookingClock>()
  for (const row of rows) {
    clocks.set(row.slug, {
      status: row.status,
      cancelledOn: row.cancelled_on,
    })
  }
  return clocks
}

async function seatingUpdatedAt(slug: string): Promise<string> {
  try {
    const rows = await query<{ updated_at: string }>(
      'SELECT updated_at FROM rsvp_seating WHERE slug = $1',
      [slug],
    )
    return rows[0]?.updated_at ?? ''
  } catch {
    return ''
  }
}

async function lastEmailAt(slug: string): Promise<string> {
  try {
    const rows = await query<{ sent_at: string | null }>(
      'SELECT MAX(sent_at) AS sent_at FROM rsvp_emails WHERE slug = $1',
      [slug],
    )
    return rows[0]?.sent_at ?? ''
  } catch {
    return ''
  }
}

function coupleName(wedding: RsvpWedding): string {
  return [wedding.partnerOne, wedding.partnerTwo]
    .map((name) => name.trim())
    .filter(Boolean)
    .join(' & ')
}

/**
 * Delete one wedding's guest list in a single batch: the nameless
 * totals land in the same transaction as the delete itself, so a list
 * can never vanish without its totals being kept. The wedding shell
 * (couple, date, venue, settings) stays; the parties, the song
 * requests, the seating chart and the send log go.
 */
async function deleteGuestList(
  wedding: RsvpWedding,
  totals: GuestListTotals,
  today: string,
): Promise<void> {
  const stripped: RsvpWedding = {
    ...wedding,
    parties: [],
    songStatus: {},
    guestListDeletedOn: today,
    version: wedding.version + 1,
    lastSaveId: '',
  }
  await queryBatch([
    {
      sql: `INSERT INTO guest_list_totals
              (slug, wedding_date, deleted_on, guests, parties, attending, declined, meals)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (slug) DO UPDATE SET
              wedding_date = EXCLUDED.wedding_date,
              deleted_on = EXCLUDED.deleted_on,
              guests = EXCLUDED.guests,
              parties = EXCLUDED.parties,
              attending = EXCLUDED.attending,
              declined = EXCLUDED.declined,
              meals = EXCLUDED.meals`,
      params: [
        wedding.slug,
        wedding.eventDate,
        today,
        totals.guests,
        totals.parties,
        totals.attending,
        totals.declined,
        JSON.stringify(totals.meals),
      ],
    },
    {
      sql: 'UPDATE rsvp_weddings SET body = $1 WHERE slug = $2',
      params: [JSON.stringify(stripped), wedding.slug],
    },
    { sql: 'DELETE FROM rsvp_seating WHERE slug = $1', params: [wedding.slug] },
    { sql: 'DELETE FROM rsvp_emails WHERE slug = $1', params: [wedding.slug] },
  ])
}

/**
 * The day-80 reminder to one couple. The stamp lands first, through
 * the guarded update, so a racing run cannot send it twice — the same
 * discipline as the deadline summary. Returns whether it went out.
 */
async function deliverDeletionReminder(
  wedding: RsvpWedding,
  deleteOn: string,
  today: string,
): Promise<boolean> {
  const to = coupleReplyAddress(wedding, await coupleBookings())
  if (!to.includes('@')) return false
  const stamped = await updateRsvpWedding(wedding.slug, (fresh) => {
    if (fresh.guestListReminderOn) return null
    return { ...fresh, guestListReminderOn: today }
  })
  if (!stamped.wrote) return false
  await sendRsvpEmail({
    slug: wedding.slug,
    kind: 'deletion-reminder',
    to,
    email: deletionReminderEmail(
      stamped.wedding,
      deleteOn,
      publicUrl('/rsvp/manage'),
    ),
  })
  await flushFailureAlerts(wedding.slug)
  return true
}

/**
 * One run of the deletion job. In dry-run it reports what it would
 * delete; in live mode it deletes the due lists. Guarded and
 * clock-less lists are reported either way and never deleted.
 */
export async function runGuestListDeletion(
  today: string = torontoToday(),
): Promise<DeletionReport> {
  await ensure()
  await ensureRsvp()
  const mode =
    (await readSiteSetting(MODE_SETTING)) === 'live' ? 'live' : 'dry-run'
  const clocks = await bookingClocks()
  const weddings = await listRsvps()
  const report: DeletionReport = {
    runAt: new Date().toISOString(),
    mode,
    wouldDelete: [],
    deleted: [],
    guarded: [],
    noClock: [],
    reminded: [],
  }
  for (const wedding of weddings) {
    const booking = wedding.bookingSlug
      ? (clocks.get(wedding.bookingSlug) ?? null)
      : null
    const verdict = lifecycleVerdict({
      wedding,
      booking,
      seatingUpdatedAt: await seatingUpdatedAt(wedding.slug),
      lastEmailAt: await lastEmailAt(wedding.slug),
      today,
    })
    if (verdict.kind === 'due') {
      const totals = guestListTotals(wedding)
      const entry: DeletionEntry = {
        slug: wedding.slug,
        couple: coupleName(wedding),
        baseDate: verdict.baseDate,
        deleteOn: verdict.deleteOn,
        guests: totals.guests,
        note: '',
      }
      if (mode === 'live') {
        await deleteGuestList(wedding, totals, today)
        report.deleted.push(entry)
      } else {
        report.wouldDelete.push(entry)
      }
    } else if (verdict.kind === 'guarded') {
      const totals = guestListTotals(wedding)
      report.guarded.push({
        slug: wedding.slug,
        couple: coupleName(wedding),
        baseDate: verdict.baseDate,
        deleteOn: verdict.deleteOn,
        guests: totals.guests,
        note: `Activity on ${verdict.lastActivity} — inside the 30-day guard.`,
      })
    } else if (verdict.kind === 'waiting') {
      // The day-80 reminder (Dec 30, 2026): once the run is inside ten
      // days of the deletion date, the couple gets one email telling
      // them to download their list and seating chart first. It rides
      // this same walk so its date always comes from the same clock
      // the deletion itself uses, and it goes out in both modes — the
      // dry run gates deletions, not the couple's warning.
      if (
        !wedding.guestListReminderOn &&
        today >= reminderDate(verdict.baseDate)
      ) {
        const sent = await deliverDeletionReminder(
          wedding,
          verdict.deleteOn,
          today,
        )
        if (sent) {
          const totals = guestListTotals(wedding)
          report.reminded.push({
            slug: wedding.slug,
            couple: coupleName(wedding),
            baseDate: verdict.baseDate,
            deleteOn: verdict.deleteOn,
            guests: totals.guests,
            note: 'Day-80 download reminder sent.',
          })
        }
      }
    } else if (verdict.kind === 'no-clock') {
      const totals = guestListTotals(wedding)
      report.noClock.push({
        slug: wedding.slug,
        couple: coupleName(wedding),
        baseDate: '',
        deleteOn: '',
        guests: totals.guests,
        note: verdict.reason,
      })
    }
  }
  await query(
    `INSERT INTO deletion_reports (run_at, mode, report) VALUES ($1, $2, $3)
     ON CONFLICT (run_at) DO UPDATE SET mode = EXCLUDED.mode, report = EXCLUDED.report`,
    [report.runAt, report.mode, JSON.stringify(report)],
  )
  return report
}

/** The latest run's report, for the desk glance and the brief. */
export async function latestDeletionReport(): Promise<DeletionReport | null> {
  await ensure()
  const rows = await query<{ report: string }>(
    'SELECT report FROM deletion_reports ORDER BY run_at DESC LIMIT 1',
  )
  if (!rows[0]) return null
  try {
    const report = JSON.parse(rows[0].report) as DeletionReport
    // Reports written before the day-80 reminder landed carry no list.
    report.reminded ??= []
    return report
  } catch {
    return null
  }
}

/** Every kept totals row, for the backup export. */
export async function listGuestListTotals(): Promise<
  {
    slug: string
    weddingDate: string
    deletedOn: string
    guests: number
    parties: number
    attending: number
    declined: number
    meals: Record<string, number>
  }[]
> {
  await ensure()
  const rows = await query<{
    slug: string
    wedding_date: string
    deleted_on: string
    guests: number
    parties: number
    attending: number
    declined: number
    meals: string
  }>('SELECT * FROM guest_list_totals ORDER BY deleted_on, slug')
  return rows.map((row) => {
    let meals: Record<string, number> = {}
    try {
      meals = JSON.parse(row.meals) as Record<string, number>
    } catch {
      meals = {}
    }
    return {
      slug: row.slug,
      weddingDate: row.wedding_date,
      deletedOn: row.deleted_on,
      guests: row.guests,
      parties: row.parties,
      attending: row.attending,
      declined: row.declined,
      meals,
    }
  })
}

/** The nameless totals kept for one wedding, once its list is deleted. */
export async function guestListTotalsFor(
  slug: string,
): Promise<(GuestListTotals & { weddingDate: string; deletedOn: string }) | null> {
  await ensure()
  const rows = await query<{
    wedding_date: string
    deleted_on: string
    guests: number
    parties: number
    attending: number
    declined: number
    meals: string
  }>('SELECT * FROM guest_list_totals WHERE slug = $1', [slug])
  const row = rows[0]
  if (!row) return null
  let meals: Record<string, number> = {}
  try {
    meals = JSON.parse(row.meals) as Record<string, number>
  } catch {
    meals = {}
  }
  return {
    guests: row.guests,
    parties: row.parties,
    attending: row.attending,
    declined: row.declined,
    meals,
    weddingDate: row.wedding_date,
    deletedOn: row.deleted_on,
  }
}
