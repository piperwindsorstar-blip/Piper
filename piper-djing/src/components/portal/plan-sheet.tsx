import type { ReactNode } from 'react'
import { dayChapters, djArrivalTime } from '../../lib/crm/planning.ts'
import type { Planning, TimelineRow } from '../../lib/crm/planning.ts'
import { boothSpaceAnswer, songsOf } from '../../lib/portal/questions.ts'
import { pairNames } from '../../lib/crm/names.ts'
import {
  playlistModel,
  playlistPresetsFor,
} from '../../lib/portal/playlists.ts'
import { playlistRowText } from '../../lib/portal/playlist-rows.ts'
import {
  momentLines,
  safeHref,
  sheetChapters,
  songText,
} from '../../lib/portal/sheet-lines.ts'

export function PlanSheet({
  partnerOne,
  partnerTwo,
  eventDate,
  packageName,
  venueName,
  planning,
  percent,
  prepared,
  actions,
  ceremonyOnly = false,
}: {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  packageName: string
  venueName: string
  planning: Planning
  percent: number
  prepared: string
  actions?: ReactNode
  /** The Aisle: the run of show is the ceremony and nothing after it. */
  ceremonyOnly?: boolean
}) {
  const venue = planning.venueName.trim() || venueName.trim()
  const guests = planning.guestCount.trim()
  // The DJ setup section prints only what the couple recorded: an
  // unrecorded field leaves no "Booth space · —" pill behind, and a
  // couple who recorded nothing gets no section at all (Martin's
  // ruling, Dec 17, 2026, from the live test — the polish batch
  // cleaned the header's dashes but not these).
  const boothSpace = boothSpaceAnswer(planning)
  const hasSetup = Boolean(
    boothSpace ||
      planning.power.trim() ||
      planning.outside.trim() ||
      planning.uplightColours.trim(),
  )
  const chapters = sheetChapters(planning.timeline, ceremonyOnly)
  // "Not part of our day" lists only moments inside the chapters this
  // sheet shows — a ceremony-only sheet never mentions the rest of a
  // day the couple did not book.
  // The sheet reads the same combined model the portal's Playlists
  // question edits, so the two can never disagree: presets in their
  // slots, the folded legacy lines and the special entries together
  // under Special, each playlist exactly once. The groups render
  // inside the Songs section, at its end, and the preset slots are
  // the package's own — The Aisle's sheet shows Pre-ceremony and
  // Ceremony, a full day shows the rest of the day instead.
  const playlistGroups = playlistModel(planning, ceremonyOnly)
  // The header line names only what the couple has set: an unset
  // venue or guest count leaves no dash placeholder behind in the
  // running text (Martin's ruling, Dec 17, 2026, from the
  // imported-plan sweep — the line read "·— ·— guests").
  const dateText = planDate(eventDate)
  const headerParts = [
    ...(dateText !== '—' ? [dateText] : []),
    ...(venue ? [venue] : []),
    ...(guests ? [`${guests} guests`] : []),
  ]
  // A playlist part the couple left empty does not print at all —
  // no "Cocktail—" rows (same ruling).
  const filledPresets = playlistPresetsFor(ceremonyOnly).filter(
    ({ field }) => playlistGroups.presets[field].trim(),
  )
  const notes = noteCopy(planning)
  const rowChapters = dayChapters(planning.timeline)
  const hidden = planning.timeline
    .filter(
      (row, index) =>
        row.hidden && (!ceremonyOnly || rowChapters[index] === 'Ceremony'),
    )
    .map((row) => row.label.trim() || row.activity)
  return (
    <div className="plan-page px-4 py-8">
      {actions ? (
        <div className="no-print mx-auto mb-4 flex max-w-[820px] flex-wrap justify-end gap-2">
          {actions}
        </div>
      ) : null}
      <article className="plan-sheet mx-auto max-w-[820px] bg-white px-6 py-8 text-[#161616] shadow-sm min-[720px]:px-10 min-[720px]:py-10">
        <p className="text-[11px] font-bold tracking-[0.16em] text-[#C2185B] uppercase">
          DJ Piper P · Wedding plan
        </p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="plan-display text-[32px] leading-[1.05] min-[720px]:text-[40px]">
              {`${pairNames(partnerOne, partnerTwo, '&')}`}
            </h1>
            <p className="mt-2 text-sm text-[#3a3a40]">
              {headerParts.join(' · ')}
            </p>
          </div>
          <p className="text-right text-sm text-[#3a3a40]">
            {`Prepared ${preparedOn(prepared) ?? ''}`}
            <span className="mt-1 block font-bold text-[#C2185B]">
              {`${percent ?? ''}% complete`}
            </span>
          </p>
        </div>

        <Section title="Key details">
          <dl className="grid gap-x-8 gap-y-3 min-[720px]:grid-cols-2">
            <Pair label="Date" value={planDate(eventDate)} />
            <Pair label="Venue" value={venue} />
            <Pair label="Ceremony" value={planning.ceremonyAddress} />
            <Pair
              label="Reception"
              value={
                planning.receptionSame
                  ? 'Same as ceremony'
                  : planning.receptionAddress
              }
            />
            <Pair
              label="Email · Phone"
              value={joinPair(planning.email, planning.phone)}
            />
            <Pair
              label="Planner"
              value={withBy(planning, 'plannerEmail', planning.plannerEmail)}
            />
            <Pair label="MC" value={withBy(planning, 'mc', planning.mc)} />
            <Pair
              label="Told to find DJ at cocktail hour"
              value={toldLabel(planning.mcToldFindDj)}
            />
            <Pair
              label="Bridesmaids · Groomsmen"
              value={joinPair(planning.bridesmaids, planning.groomsmen)}
            />
            <Pair label="Last name to be taken" value={planning.lastName} />
            <Pair label="Guest count" value={planning.guestCount} />
            <Pair
              label="DJ arrival"
              value={djArrivalTime(planning) || '3 hours before the ceremony'}
            />
            <Pair label="Package" value={packageName} />
          </dl>
        </Section>

        {hasSetup ? (
          <Section title="DJ setup">
            <div className="flex flex-wrap gap-2">
              {boothSpace ? (
                <Pill label="Booth space" value={boothSpace} />
              ) : null}
              {planning.power.trim() ? (
                <Pill label="Power" value={planning.power} />
              ) : null}
              {planning.outside.trim() ? (
                <Pill label="Outdoors" value={planning.outside} />
              ) : null}
            </div>
            {planning.uplightColours.trim() ? (
              <p className="mt-3 text-sm">
                {`Uplights · ${planning.uplightColours.trim()}`}
              </p>
            ) : null}
          </Section>
        ) : null}

        <Section title="Run of show">
          {chapters.map(({ chapter, rows }) => {
            return (
              <div key={chapter} className="plan-phase mt-5">
                <h3 className="plan-keep text-base font-bold">{chapter}</h3>
                <table className="plan-table mt-2 w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="text-[11px] tracking-[0.12em] text-[#6b6b73] uppercase">
                      <th className="w-[18%] py-2 font-semibold">Time</th>
                      <th className="w-[32%] py-2 font-semibold">Moment</th>
                      <th className="w-[28%] py-2 font-semibold">
                        Song — Artist
                      </th>
                      <th className="py-2 font-semibold">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr className="plan-row border-t border-[#ececf0]">
                        <td className="py-2" colSpan={4}>
                          —
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => <MomentRow key={row.id} row={row} />)
                    )}
                  </tbody>
                </table>
                <div className="plan-cards mt-2 grid gap-3">
                  {rows.length === 0 ? (
                    <p>—</p>
                  ) : (
                    rows.map((row) => <MomentCard key={row.id} row={row} />)
                  )}
                </div>
              </div>
            )
          })}
          {hidden.length > 0 ? (
            <p className="mt-3 text-sm text-[#6b6b73]">
              {`Not part of our day: ${hidden.join(', ') ?? ''}`}
            </p>
          ) : null}
        </Section>

        <Section title="Music">
          {planning.genreChips.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {planning.genreChips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-[#C2185B] px-3 py-1 text-sm text-[#C2185B]"
                >
                  {chip}
                </span>
              ))}
            </div>
          ) : null}
          {planning.genres.trim() ? (
            <p className="mt-3 text-sm">{`Vibe: ${planning.genres.trim()}`}</p>
          ) : null}
          {planning.guestRequests.trim() ? (
            <p className="mt-1 text-sm text-[#C2185B]">
              {`Requests: ${planning.guestRequests.trim()}`}
            </p>
          ) : null}
        </Section>

        <Section title="Notes">
          {notes ? <p className="text-sm">{notes}</p> : null}
        </Section>

        <Section title="Songs">
          <div className="plan-lists grid gap-6 min-[720px]:grid-cols-2">
            <SongColumn
              title="Must play"
              items={songsOf(planning.mustPlayItems, planning.mustPlay)}
            />
            <SongColumn
              title="Do not play"
              items={songsOf(planning.doNotPlayItems, planning.doNotPlay)}
            />
          </div>
          {filledPresets.length > 0 ? (
            <div className="mt-4 text-sm">
              <p>Playlists:</p>
              <ul className="mt-1 grid gap-1">
                {filledPresets.map(({ field, label }) => (
                  <li key={field} className="plan-playlist-item">
                    <Playlist
                      label={label}
                      href={playlistGroups.presets[field]}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {playlistGroups.special.length > 0 ? (
            <div className="mt-2 text-sm">
              <p>Special:</p>
              <div className="mt-1 grid gap-1">
                {playlistGroups.special.map((row, index) => (
                  <p key={index}>{playlistRowText(row)}</p>
                ))}
              </div>
            </div>
          ) : null}
        </Section>

        <footer className="plan-screen-footer mt-10 flex justify-between border-t border-[#ececf0] pt-4 text-xs text-[#6b6b73]">
          <span>DJ Piper P · piperpweddingdj.services</span>
          <span>Page 1 of 1</span>
        </footer>
      </article>
      <p className="plan-print-footer hidden">
        DJ Piper P · piperpweddingdj.services
      </p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-[11px] font-bold tracking-[0.16em] text-[#C2185B] uppercase">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** Appends "— Sam" when the couple said who filled that answer in. */
function withBy(planning: Planning, id: string, value: string): string {
  const by = planning.answerMeta[id]?.by ?? ''
  if (!by || !value.trim()) return value
  return `${value} — ${by}`
}

function Pair({ label, value }: { label: string; value: string }) {
  // A detail the couple has not set leaves no row behind — no bare
  // dash standing in for it in the block (Dec 17, 2026, sweep
  // ruling; missing details are chased by the portal home's Next-up
  // prompt, not by dashes on the sheet).
  if (!value.trim()) return null
  return (
    <div className="border-b border-[#f0f0f3] pb-2">
      <dt className="text-xs text-[#6b6b73]">{label}</dt>
      <dd className="mt-0.5 text-sm">{value.trim()}</dd>
    </div>
  )
}

function Pill({ label, value }: { label: string; value: string }) {
  const tone = value === 'Yes' ? 'yes' : value === 'Not sure' ? 'unsure' : 'no'
  const text = value.trim() || '—'
  return (
    <span className={`plan-pill plan-pill-${tone}`}>
      {label}
      {` · ${text ?? ''}`}
    </span>
  )
}

function MomentLines({ row }: { row: TimelineRow }) {
  const lines = momentLines(row)
  if (lines.length === 0) return <>—</>
  return (
    <>
      {lines.map((line, index) => (
        <span
          key={index}
          className={`plan-line block ${line.choice ? 'plan-choice' : ''}`}
        >
          {line.name ? (
            <strong className={line.nameBlock ? 'block' : undefined}>
              {line.name}
              {line.nameBlock ? null : ' '}
            </strong>
          ) : null}
          {line.href ? (
            <a
              href={line.href}
              target="_blank"
              rel="noreferrer"
              className="text-[#C2185B] underline"
            >
              {line.text}
            </a>
          ) : (
            line.text
          )}
        </span>
      ))}
    </>
  )
}

/**
 * The who's-dancing answer on a parent dance, printed WITH the
 * song: Martin announces the dancers' names when he announces the
 * dance, so the names ride on the song lines, not in a corner of
 * the sheet (Martin's ruling, Dec 17, 2026). The two slots are just
 * First and Second now — who each dance is with is also what tells
 * them apart. The People field on every other moment stays
 * editor-only, as it has always been.
 */
function parentDancePeople(row: TimelineRow): string {
  if (row.presetKey !== 'mother-son' && row.presetKey !== 'father-daughter')
    return ''
  return row.people.trim()
}

function MomentRow({ row }: { row: TimelineRow }) {
  const people = parentDancePeople(row)
  return (
    <tr className="plan-row border-t border-[#ececf0]">
      <td className="py-2 font-bold text-[#C2185B]">{timeLabel(row.time)}</td>
      <td className="py-2">
        {row.label.trim() || row.activity}
        {row.presetKey === '' ? <Added /> : null}
      </td>
      <td className="py-2">
        {people ? (
          <span className="block text-[#3a3a40]">{people}</span>
        ) : null}
        <MomentLines row={row} />
      </td>
      <td className="py-2">{shown(row.notes)}</td>
    </tr>
  )
}

function MomentCard({ row }: { row: TimelineRow }) {
  const lines = momentLines(row)
  const people = parentDancePeople(row)
  return (
    <article className="plan-card rounded-xl border border-[#ececf0] p-3 text-sm">
      <p>
        <span className="font-bold text-[#C2185B]">{timeLabel(row.time)}</span>
        {` ${row.label.trim() || row.activity}`}
        {row.presetKey === '' ? <Added /> : null}
      </p>
      {people ? <p className="mt-1 text-[#3a3a40]">{people}</p> : null}
      {lines.length > 0 ? (
        <p className="mt-1">
          <MomentLines row={row} />
        </p>
      ) : null}
      {row.notes.trim() ? (
        <p className="mt-1 text-[#3a3a40]">{row.notes.trim()}</p>
      ) : null}
    </article>
  )
}

function SongColumn({
  title,
  items,
}: {
  title: string
  items: Array<{ song: string; artist: string; link: string }>
}) {
  const filled = items.filter(
    (item) => item.song.trim() || item.artist.trim() || item.link.trim(),
  )
  return (
    <div>
      <h3 className="font-bold">{title}</h3>
      {filled.length === 0 ? (
        <p className="mt-2 text-sm">—</p>
      ) : (
        <ol className="mt-2 grid gap-1 text-sm">
          {filled.map((item, index) => {
            const href = safeHref(item.link)
            const text = `${index + 1}. ${songText(item.song, item.artist, item.link).text ?? ''}`
            return (
              <li key={`${item.song}-${index}`}>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#C2185B] underline"
                  >
                    {text}
                  </a>
                ) : (
                  text
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

function Playlist({ label, href }: { label: string; href: string }) {
  const value = href.trim()
  // The value itself prints beside the label — the link a couple
  // pasted, or the words they typed ("See shared apple music
  // playlist") — exactly what the Playlists question shows them, so
  // the sheet Martin runs the night from carries the playlist, not
  // just its name (Dec 17, 2026, from the Jessica & Brett test
  // portal, where text values vanished off the sheet entirely).
  // Only filled rows reach this component: a part the couple left
  // empty is skipped by the caller instead of printing its name
  // beside a bare dash (Dec 17, 2026, the sweep ruling that
  // followed later the same day).
  const safe = /^https?:\/\//i.test(value) ? value : ''
  if (!safe) return <span>{`${label} — ${value}`}</span>
  return (
    <span>
      {`${label} — `}
      <a href={safe} className="text-[#C2185B] underline">
        {value}
      </a>
    </span>
  )
}

function Added() {
  return (
    <span className="ml-2 text-[10px] font-bold tracking-[0.08em] text-[#C2185B] uppercase">
      Added
    </span>
  )
}

function toldLabel(value: string): string {
  if (value === 'Yes' || value === 'No') return value
  if (value === 'Yes, they know') return 'Yes'
  if (value === "Not yet, I'll tell them") return 'Not yet'
  return ''
}

function joinPair(left: string, right: string): string {
  // Only the sides the couple set, joined: an unset side leaves no
  // dash behind ("— · —" read as two missing answers in one value).
  return [left.trim(), right.trim()].filter(Boolean).join(' · ')
}

function shown(value: string): string {
  const next = value.trim()
  return next || '—'
}

function timeLabel(value: string): string {
  const next = value.trim()
  if (!next) return '—'
  if (next.startsWith('[')) return next
  return `[${next}]`
}

function noteCopy(planning: Planning): string {
  const parts = [planning.requests.trim(), planning.dedications.trim()].filter(
    Boolean,
  )
  return parts.join(' ')
}

function planDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return '—'
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function preparedOn(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return '—'
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
