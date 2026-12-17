import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  CUSTOM_MOMENT_MAX,
  ENTRY_MAX,
  PAIR_MAX,
  PARTY_OPTIONS,
  addCustomEntry,
  entryHasSong,
  entryName,
  freshCustomId,
  isCustomEntry,
  momentKind,
  pairCount,
  patchEntry,
  removeEntry,
  setEntranceMode,
  setPairCount,
  songRepeatedOnMoment,
  togglePartyEntry,
} from '../../lib/crm/planning.ts'
import type {
  EntranceMode,
  MomentEntry,
  TimelineRow,
} from '../../lib/crm/planning.ts'
import { itemAt, linkPlatform } from '../../lib/portal/questions.ts'
import type { Question } from '../../lib/portal/questions.ts'
import type { SongHit } from '../../lib/portal/song-search.ts'
import { usePortal } from './portal-state.tsx'
import { CouplePicks, MusicIcon, Platform, SongSearch } from './song-pick.tsx'

type Patch = (patch: Partial<TimelineRow>) => void

/** What a moment asks for depends on what the moment is. */
export function MomentEditor({
  question,
  disabled,
  bare = false,
}: {
  question: Question
  disabled: boolean
  /** Bare: editor only — the caller renders its own name field and actions. */
  bare?: boolean
}) {
  const { planning, editTimeline } = usePortal()
  const index = question.timelineIndex ?? 0
  const row = itemAt(planning.timeline, index)
  if (!row) return null
  const patch: Patch = (next) => editTimeline(index, next)
  const kind = momentKind(row.presetKey)
  return (
    <div>
      {kind === 'time' ? (
        <TimeOnly row={row} patch={patch} disabled={disabled} hideTime={bare} />
      ) : kind === 'time-notes' ? (
        <TimeNotesMoment
          row={row}
          patch={patch}
          disabled={disabled}
          hideTime={bare}
        />
      ) : kind === 'speakers' ? (
        <Speakers row={row} patch={patch} disabled={disabled} />
      ) : kind === 'party' ? (
        <BridalParty
          row={row}
          patch={patch}
          disabled={disabled}
          hideTime={bare}
        />
      ) : kind === 'entrance-party' ? (
        <WholePartyEntrance
          row={row}
          patch={patch}
          disabled={disabled}
          hideTime={bare}
        />
      ) : kind === 'entrance-couple' ? (
        <CoupleEntrance
          row={row}
          patch={patch}
          disabled={disabled}
          hideTime={bare}
        />
      ) : (
        <SingleSong
          row={row}
          patch={patch}
          disabled={disabled}
          hideTime={bare}
        />
      )}
      {bare ? null : (
        <>
          {row.presetKey === 'bouquet' ? (
            <AddYourOwn disabled={disabled} />
          ) : null}
          <MomentFooter row={row} patch={patch} disabled={disabled} renamable />
        </>
      )}
    </div>
  )
}

function Field({
  label,
  placeholder,
  value,
  disabled,
  onChange,
  wide,
}: {
  label: string
  placeholder: string
  value: string
  disabled: boolean
  onChange: (value: string) => void
  wide?: boolean
}) {
  return (
    <label className={wide ? 'min-[1024px]:col-span-2' : undefined}>
      <span className="sr-only">{label}</span>
      <input
        className="portal-input"
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

/**
 * People and notes: the same two fields at the foot of every editor,
 * always on show — never behind a disclosure, so an answer a couple
 * already saved can never sit invisible in the new layout.
 */
function PeopleNotes({
  row,
  patch,
  disabled,
  notesPlaceholder = 'Notes: start at, fade out, special edit...',
  peopleLabel = 'People',
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  notesPlaceholder?: string
  peopleLabel?: string
}) {
  return (
    <div className="mt-4 grid gap-3 min-[1024px]:grid-cols-2">
      <Field
        label={peopleLabel}
        placeholder={peopleLabel}
        value={row.people}
        disabled={disabled}
        onChange={(people) => patch({ people })}
      />
      <Field
        label="Notes"
        placeholder={notesPlaceholder}
        value={row.notes}
        disabled={disabled}
        onChange={(notes) => patch({ notes })}
        wide
      />
    </div>
  )
}

function TimeAndNotes({
  row,
  patch,
  disabled,
  placeholder = 'Notes: start at, fade out, special edit...',
  hideTime = false,
  children,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  placeholder?: string
  hideTime?: boolean
  children?: ReactNode
}) {
  return (
    <div>
      {hideTime ? null : (
        <div className="mt-4 grid gap-3 min-[1024px]:grid-cols-2">
          <Field
            label="Time"
            placeholder="Add a time"
            value={row.time}
            disabled={disabled}
            onChange={(time) => patch({ time })}
          />
        </div>
      )}
      {children}
      <PeopleNotes
        row={row}
        patch={patch}
        disabled={disabled}
        notesPlaceholder={placeholder}
      />
    </div>
  )
}

function TimeOnly({
  row,
  patch,
  disabled,
  hideTime = false,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  hideTime?: boolean
}) {
  return (
    <div>
      {hideTime ? null : (
        <div className="grid gap-3 min-[1024px]:grid-cols-2">
          <Field
            label="Time"
            placeholder="Add a time"
            value={row.time}
            disabled={disabled}
            onChange={(time) => patch({ time })}
          />
        </div>
      )}
      <OptionalSongs row={row} patch={patch} disabled={disabled} />
      <PeopleNotes row={row} patch={patch} disabled={disabled} />
    </div>
  )
}

function TimeNotesMoment({
  row,
  patch,
  disabled,
  hideTime = false,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  hideTime?: boolean
}) {
  return (
    <TimeAndNotes
      row={row}
      patch={patch}
      disabled={disabled}
      hideTime={hideTime}
      placeholder="Notes: anything for the room or the MC"
    >
      <OptionalSongs row={row} patch={patch} disabled={disabled} />
    </TimeAndNotes>
  )
}

/**
 * The songs a couple can name for the timed moments — guest arrival
 * and cocktail hour. Real couples name specific songs for both (five
 * named arrival songs on one real form), and until now those had no
 * home but the Playlists text box. The block is the same machinery
 * every song moment uses — search, manual entry, extra songs, other
 * couples' picks — under one prompt, and it is strictly optional:
 * these moments are still answered by their time alone (momentFilled
 * for a timed row reads the time, never the songs), so the songs
 * never count toward progress. They ride the row's own song fields,
 * so the sheet, the song export and the Desk Songs page pick them up
 * like any other moment's songs.
 */
function OptionalSongs({
  row,
  patch,
  disabled,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
}) {
  const { page } = usePortal()
  const pick = (hit: SongHit) =>
    patch({ song: hit.title, artist: hit.artist, link: hit.link })
  return (
    <div className="mt-5">
      <p className="font-bold">Any songs you'd love to hear?</p>
      <div className="mt-3">
        <SongBox
          song={row.song}
          artist={row.artist}
          link={row.link}
          disabled={disabled}
          label="Song or link"
          onLink={(link) => patch({ link })}
          onPick={pick}
          onManual={(next) => patch(next)}
          duplicate={songRepeatedOnMoment(row, row)}
        />
      </div>
      <CouplePicks
        slug={page.slug}
        presetKey={row.presetKey}
        disabled={disabled}
        onPick={pick}
      />
      <ExtraSongs row={row} patch={patch} disabled={disabled} />
    </div>
  )
}

function Speakers({
  row,
  patch,
  disabled,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
}) {
  const entries = row.entries
  // An empty list still shows one speech to fill in.
  const shown: MomentEntry[] =
    entries.length > 0
      ? entries
      : [{ id: freshCustomId(), name: '', time: '', song: '', artist: '', link: '' }]
  function edit(entry: MomentEntry, change: Partial<Omit<MomentEntry, 'id'>>) {
    patch({
      entries: entries.some((item) => item.id === entry.id)
        ? patchEntry(entries, entry.id, change)
        : [{ ...entry, ...change }],
    })
  }
  return (
    <div>
      <ul className="grid gap-2">
        {shown.map((entry, index) => (
          <li key={entry.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Field
                label={`Who is speaking (speech ${index + 1})`}
                placeholder="Person speaking"
                value={entry.name}
                disabled={disabled}
                onChange={(name) => edit(entry, { name })}
              />
            </div>
            <div className="w-[92px] shrink-0">
              <label>
                <span className="sr-only">{`When (speech ${index + 1})`}</span>
                <input
                  className={`portal-input text-center ${
                    entry.time.trim() ? 'font-bold text-[var(--pink-soft)]' : ''
                  }`}
                  placeholder="Add a time"
                  value={entry.time}
                  disabled={disabled}
                  onChange={(event) =>
                    edit(entry, { time: event.target.value })
                  }
                />
              </label>
            </div>
            {entries.length > 0 ? (
              <button
                type="button"
                className="min-h-11 shrink-0 text-sm whitespace-nowrap text-[var(--text-muted)] underline"
                disabled={disabled}
                onClick={() =>
                  patch({ entries: removeEntry(entries, entry.id) })
                }
              >
                Remove
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="mt-3 min-h-11 text-left text-sm text-[var(--pink-soft)]"
        disabled={
          disabled || entries.length === 0 || entries.length >= ENTRY_MAX
        }
        onClick={() => patch({ entries: addCustomEntry(entries) })}
      >
        + Add another speech
      </button>
      {entries.length >= ENTRY_MAX ? (
        <p className="mt-1 text-sm text-[var(--text-muted)]" role="status">
          {`That's ${ENTRY_MAX} speeches — that's the most this list holds. Take one off to add another.`}
        </p>
      ) : null}
      <PeopleNotes row={row} patch={patch} disabled={disabled} />
    </div>
  )
}

function BridalParty({
  row,
  patch,
  disabled,
  hideTime = false,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  hideTime?: boolean
}) {
  const entries = row.entries
  const standard = PARTY_OPTIONS.filter((option) =>
    entries.some((entry) => entry.id === option.id),
  )
  return (
    <div>
      <p className="text-sm text-[var(--text-muted)]">
        Who is walking in? Pick everyone who applies, rename any of them, then
        choose a song for each.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {PARTY_OPTIONS.map((option) => {
          const on = entries.some((entry) => entry.id === option.id)
          return (
            <ToggleChip
              key={option.id}
              on={on}
              disabled={disabled}
              onClick={() =>
                patch({ entries: togglePartyEntry(entries, option.id, !on) })
              }
            >
              {option.name}
            </ToggleChip>
          )
        })}
      </div>
      <EntryList
        entries={entries}
        order={[...standard.map((option) => option.id)]}
        disabled={disabled}
        onChange={(next) => patch({ entries: next })}
        fallback={(entry) =>
          PARTY_OPTIONS.find((option) => option.id === entry.id)?.name ??
          'Someone else'
        }
        renameStandard
        addLabel="+ Add someone else"
      />
      <TimeAndNotes
        row={row}
        patch={patch}
        disabled={disabled}
        hideTime={hideTime}
      />
    </div>
  )
}

const MODES: Array<{ value: EntranceMode; label: string; hint: string }> = [
  { value: 'pairs', label: 'In pairs', hint: 'A song for each pair' },
  {
    value: 'split',
    label: 'In two groups',
    hint: 'A song for each group, named your way',
  },
  { value: 'whole', label: 'Everyone together', hint: 'One song for all' },
]

function WholePartyEntrance({
  row,
  patch,
  disabled,
  hideTime = false,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  hideTime?: boolean
}) {
  const entries = row.entries
  const mode = row.mode
  const pairs = pairCount(entries)
  return (
    <div>
      <p className="text-sm text-[var(--text-muted)]">
        How does the wedding party come in?
      </p>
      <div className="mt-3 grid gap-2 min-[720px]:grid-cols-3">
        {MODES.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={mode === option.value}
            disabled={disabled}
            className={`min-h-11 rounded-[18px] border-[1.5px] px-4 py-3 text-left ${
              mode === option.value
                ? 'border-[var(--pink)] bg-[var(--pink-tint)]'
                : 'border-[var(--border-strong)]'
            }`}
            onClick={() =>
              patch({
                mode: option.value,
                entries: setEntranceMode(entries, option.value, pairs || 2),
              })
            }
          >
            <span className="block font-bold">{option.label}</span>
            <span className="block text-sm text-[var(--text-muted)]">
              {option.hint}
            </span>
          </button>
        ))}
      </div>
      {mode === 'pairs' ? (
        <div className="mt-4">
          <label className="flex items-center gap-3">
            <span className="text-sm">How many pairs?</span>
            <input
              className="portal-input w-24"
              type="number"
              min={1}
              max={PAIR_MAX}
              inputMode="numeric"
              value={pairs}
              disabled={disabled}
              onChange={(event) => {
                const next = Number(event.target.value)
                if (!Number.isFinite(next) || next < 1) return
                patch({ entries: setPairCount(entries, next) })
              }}
            />
          </label>
          {pairs >= PAIR_MAX ? (
            <p className="mt-2 text-sm text-[var(--text-muted)]" role="status">
              {`That's ${PAIR_MAX} pairs — that's the most the entrance holds.`}
            </p>
          ) : null}
        </div>
      ) : null}
      {mode ? (
        <EntryList
          entries={entries}
          order={entries
            .filter((entry) => !isCustomEntry(entry))
            .map((e) => e.id)}
          disabled={disabled}
          onChange={(next) => patch({ entries: next })}
          fallback={(entry) => {
            if (entry.id.startsWith('pair-')) return `Pair ${entry.id.slice(5)}`
            if (entry.id === 'bridesmaids') return 'First group'
            if (entry.id === 'groomsmen') return 'Second group'
            if (entry.id === 'whole') return 'Wedding party'
            return 'Added'
          }}
          renamePairs
          renameStandard
          addLabel="+ Add your own"
        />
      ) : null}
      <TimeAndNotes
        row={row}
        patch={patch}
        disabled={disabled}
        hideTime={hideTime}
      />
    </div>
  )
}

function CoupleEntrance({
  row,
  patch,
  disabled,
  hideTime = false,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  hideTime?: boolean
}) {
  return (
    <div>
      <SingleSong
        row={row}
        patch={patch}
        disabled={disabled}
        hideTime={hideTime}
      />
      <label className="mt-4 flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="h-5 w-5 accent-[var(--pink)]"
          checked={row.direct}
          disabled={disabled}
          onChange={(event) => patch({ direct: event.target.checked })}
        />
        <span>We want to go straight into our first dance</span>
      </label>
    </div>
  )
}

function ToggleChip({
  on,
  disabled,
  onClick,
  children,
}: {
  on: boolean
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      className={`min-h-11 rounded-full border-[1.5px] px-5 text-sm font-bold ${
        on
          ? 'border-[var(--pink)] bg-[var(--pink-tint)]'
          : 'border-[var(--border-strong)]'
      }`}
      onClick={onClick}
    >
      {on ? '✓ ' : ''}
      {children}
    </button>
  )
}

/** Cards for a list of people, each with a song, plus manual extras. */
function EntryList({
  entries,
  order,
  disabled,
  onChange,
  fallback,
  addLabel,
  renamePairs = false,
  renameStandard = false,
}: {
  entries: MomentEntry[]
  order: string[]
  disabled: boolean
  onChange: (next: MomentEntry[]) => void
  fallback: (entry: MomentEntry) => string
  addLabel: string
  renamePairs?: boolean
  /** Let the couple rename the preset groups (Groom, Bridesmaids, ...) too. */
  renameStandard?: boolean
}) {
  const standard = order
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is MomentEntry => Boolean(entry))
  const customs = entries.filter(isCustomEntry)
  return (
    <div>
      <ul className="mt-4 grid gap-4">
        {standard.map((entry) => (
          <li
            key={entry.id}
            className="rounded-[18px] border border-[var(--border-strong)] p-4"
          >
            {renamePairs && entry.id.startsWith('pair-') ? (
              <Field
                label={fallback(entry)}
                placeholder={`${fallback(entry)}: who is walking together`}
                value={entry.name}
                disabled={disabled}
                onChange={(name) =>
                  onChange(patchEntry(entries, entry.id, { name }))
                }
              />
            ) : renameStandard ? (
              <Field
                label="Who is this"
                placeholder={fallback(entry)}
                value={entry.name}
                disabled={disabled}
                onChange={(name) =>
                  onChange(patchEntry(entries, entry.id, { name }))
                }
              />
            ) : (
              <p className="font-bold">{entryName(entry, fallback(entry))}</p>
            )}
            <EntrySong
              entry={entry}
              disabled={disabled}
              onChange={(patch) =>
                onChange(patchEntry(entries, entry.id, patch))
              }
              duplicate={songRepeatedOnMoment(
                { song: '', artist: '', entries },
                entry,
                entry.id,
              )}
            />
          </li>
        ))}
        {customs.map((entry) => (
          <li
            key={entry.id}
            className="rounded-[18px] border border-[var(--border-strong)] p-4"
          >
            <Field
              label="Who is this"
              placeholder="Who is this? (a flower girl, a pet, a parent...)"
              value={entry.name}
              disabled={disabled}
              onChange={(name) =>
                onChange(patchEntry(entries, entry.id, { name }))
              }
            />
            <EntrySong
              entry={entry}
              disabled={disabled}
              onChange={(patch) =>
                onChange(patchEntry(entries, entry.id, patch))
              }
              duplicate={songRepeatedOnMoment(
                { song: '', artist: '', entries },
                entry,
                entry.id,
              )}
            />
            <button
              type="button"
              className="mt-2 min-h-11 text-sm text-[var(--text-muted)] underline"
              disabled={disabled}
              onClick={() => onChange(removeEntry(entries, entry.id))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="mt-3 min-h-11 text-left text-sm text-[var(--pink-soft)]"
        disabled={disabled || entries.length >= ENTRY_MAX}
        onClick={() => onChange(addCustomEntry(entries))}
      >
        {addLabel}
      </button>
      {entries.length >= ENTRY_MAX ? (
        <p className="mt-1 text-sm text-[var(--text-muted)]" role="status">
          {`That's ${ENTRY_MAX} people — that's the most this moment holds. Take one off to add another.`}
        </p>
      ) : null}
    </div>
  )
}

/**
 * The one song box every song answer uses: search or paste a link, see
 * the pick on a Selected card, and type it by hand from a link right
 * under the search when search cannot find it — a live version, an
 * edit, a cousin's band. Hand-typed songs (title only, artist only, no
 * link at all) still land on the Selected card, so a saved answer never
 * reads as blank.
 */
function SongBox({
  song,
  artist,
  link,
  disabled,
  label,
  onPick,
  onLink,
  onManual,
  duplicate = false,
}: {
  song: string
  artist: string
  link: string
  disabled: boolean
  label: string
  onPick: (hit: SongHit) => void
  onLink: (link: string) => void
  onManual: (patch: { song?: string; artist?: string }) => void
  /** The same song is already on this moment — a note, never a block. */
  duplicate?: boolean
}) {
  const platform = linkPlatform(link)
  const picked = entryHasSong({ song, artist, link })
  const [manual, setManual] = useState(
    () => (song.trim() !== '' || artist.trim() !== '') && link.trim() === '',
  )
  const title =
    song.trim() ||
    artist.trim() ||
    (platform ? `${platform} link` : 'Your pick')
  const sub =
    [song.trim() && artist.trim() ? artist.trim() : '', platform]
      .filter(Boolean)
      .join(' · ') || 'Selected'
  return (
    <div>
      <SongSearch
        disabled={disabled}
        label={label}
        onLink={onLink}
        onPick={onPick}
        onUseTyped={(text) => {
          onManual({ song: text })
          setManual(true)
        }}
      />
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Search, or paste a YouTube, Spotify, Apple Music or SoundCloud link.
      </p>
      {link.trim() ? <Platform value={link} /> : null}
      {picked ? (
        <div className="mt-4 flex items-center gap-4 rounded-[18px] border-2 border-[var(--pink)] bg-[var(--pink-tint)] p-3">
          <span className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-2xl bg-[#0d0d0d] text-[var(--pink)]">
            <MusicIcon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{title}</span>
            <span className="block truncate text-sm text-[var(--pink-soft)]">
              {sub}
            </span>
          </span>
          <span className="text-sm text-[var(--pink-soft)]">Selected</span>
        </div>
      ) : null}
      {duplicate ? (
        <p className="mt-2 text-sm text-[var(--text-muted)]" role="status">
          Already on this moment
        </p>
      ) : null}
      <p className="mt-3 text-sm text-[var(--text-muted)]">
        Can&rsquo;t find it?{' '}
        <button
          type="button"
          className="font-bold text-[var(--pink-soft)] underline"
          aria-expanded={manual}
          disabled={disabled}
          onClick={() => setManual((value) => !value)}
        >
          Type the song and artist instead
        </button>
      </p>
      {manual ? (
        <div className="mt-3 grid gap-3 min-[1024px]:grid-cols-2">
          <Field
            label="Song title"
            placeholder="Song title"
            value={song}
            disabled={disabled}
            onChange={(value) => onManual({ song: value })}
          />
          <Field
            label="Artist"
            placeholder="Artist"
            value={artist}
            disabled={disabled}
            onChange={(value) => onManual({ artist: value })}
          />
        </div>
      ) : null}
    </div>
  )
}

function EntrySong({
  entry,
  disabled,
  onChange,
  duplicate = false,
}: {
  entry: MomentEntry
  disabled: boolean
  onChange: (patch: Partial<Omit<MomentEntry, 'id'>>) => void
  duplicate?: boolean
}) {
  return (
    <div className="mt-3">
      <SongBox
        song={entry.song}
        artist={entry.artist}
        link={entry.link}
        disabled={disabled}
        label={`Song or link for ${entry.name || 'this entry'}`}
        onLink={(link) => onChange({ link })}
        onPick={(hit) =>
          onChange({ song: hit.title, artist: hit.artist, link: hit.link })
        }
        onManual={(patch) => onChange(patch)}
        duplicate={duplicate}
      />
    </div>
  )
}

/**
 * More songs under the same moment — a second processional song, a
 * medley, an extra the couple wants played in the same spot. They
 * ride the row's entries, the same list the party moments use, print
 * after the main song on the sheet and follow it in the song export.
 * Adding one never touches the main song, and removing one leaves
 * the rest exactly where they were.
 */
function ExtraSongs({
  row,
  patch,
  disabled,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
}) {
  const entries = row.entries
  return (
    <div className="mt-4">
      {entries.length > 0 ? (
        <ul className="grid gap-4">
          {entries.map((entry, index) => (
            <li
              key={entry.id}
              className="rounded-[18px] border border-[var(--border-strong)] p-4"
            >
              <p className="font-bold">{`Song ${index + 2}`}</p>
              <EntrySong
                entry={entry}
                disabled={disabled}
                onChange={(change) =>
                  patch({ entries: patchEntry(entries, entry.id, change) })
                }
                duplicate={songRepeatedOnMoment(row, entry, entry.id)}
              />
              <button
                type="button"
                className="mt-2 min-h-11 text-sm text-[var(--text-muted)] underline"
                disabled={disabled}
                onClick={() =>
                  patch({ entries: removeEntry(entries, entry.id) })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        className="mt-3 min-h-11 text-left text-sm text-[var(--pink-soft)]"
        disabled={disabled || entries.length >= ENTRY_MAX}
        onClick={() => patch({ entries: addCustomEntry(entries) })}
      >
        + Add another song
      </button>
      {entries.length >= ENTRY_MAX ? (
        <p className="mt-1 text-sm text-[var(--text-muted)]" role="status">
          {`That's ${ENTRY_MAX} songs — that's the most one moment holds. Take one off to add another.`}
        </p>
      ) : null}
    </div>
  )
}

function SingleSong({
  row,
  patch,
  disabled,
  hideTime = false,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  hideTime?: boolean
}) {
  const { page } = usePortal()
  const pick = (hit: SongHit) =>
    patch({ song: hit.title, artist: hit.artist, link: hit.link })
  // On the parent dances the People field asks the question Martin
  // announces from — "Who's dancing?" — and the answer prints with
  // the song on the plan sheet (Martin's ruling, Dec 17, 2026).
  const parentDance =
    row.presetKey === 'mother-son' || row.presetKey === 'father-daughter'
  return (
    <div>
      <SongBox
        song={row.song}
        artist={row.artist}
        link={row.link}
        disabled={disabled}
        label="Song or link"
        onLink={(link) => patch({ link })}
        onPick={pick}
        onManual={(next) => patch(next)}
        duplicate={songRepeatedOnMoment(row, row)}
      />
      <CouplePicks
        slug={page.slug}
        presetKey={row.presetKey}
        disabled={disabled}
        onPick={pick}
      />
      <ExtraSongs row={row} patch={patch} disabled={disabled} />
      {hideTime ? null : (
        <div className="mt-4">
          <Field
            label="Time"
            placeholder="Add a time"
            value={row.time}
            disabled={disabled}
            onChange={(time) => patch({ time })}
          />
        </div>
      )}
      <PeopleNotes
        row={row}
        patch={patch}
        disabled={disabled}
        peopleLabel={parentDance ? "Who's dancing?" : undefined}
      />
    </div>
  )
}

function MomentFooter({
  row,
  patch,
  disabled,
  renamable,
}: {
  row: TimelineRow
  patch: Patch
  disabled: boolean
  renamable: boolean
}) {
  const { removeMoment } = usePortal()
  const custom = row.presetKey === ''
  return (
    <>
      {renamable ? (
        <label className="mt-4 block">
          <span className="sr-only">Rename this moment</span>
          <input
            className="portal-input"
            placeholder={`Rename this moment (${row.activity})`}
            value={row.label}
            disabled={disabled}
            onChange={(event) => patch({ label: event.target.value })}
          />
        </label>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        {custom ? (
          <button
            type="button"
            className="min-h-11 text-sm text-[var(--text-muted)] underline"
            disabled={disabled}
            onClick={() => removeMoment(row.id)}
          >
            Delete this moment
          </button>
        ) : (
          <button
            type="button"
            className="min-h-11 text-sm text-[var(--text-muted)] underline"
            disabled={disabled}
            onClick={() => patch({ hidden: !row.hidden })}
          >
            {row.hidden ? 'Show this moment' : 'Not part of our day'}
          </button>
        )}
      </div>
    </>
  )
}

/** On the bouquet toss: add a moment of the couple's own, right after it. */
function AddYourOwn({ disabled }: { disabled: boolean }) {
  const { planning, addMoment, addMomentAfter } = usePortal()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [added, setAdded] = useState('')
  const customs = planning.timeline.filter((row) => row.presetKey === '').length
  return (
    <div className="mt-6 border-t border-[var(--border)] pt-4">
      {open ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const label = name.trim()
            if (!label) return
            // The same add path as the day line's button: right after
            // the bouquet toss, so a moment added here lands exactly
            // where one added there does — same stored spot, same
            // chapter (the chapter of the moment above it: Dancing).
            const bouquet = planning.timeline.find(
              (row) => row.presetKey === 'bouquet',
            )
            if (bouquet) addMomentAfter(bouquet.id, label)
            else addMoment('Reception', label)
            setAdded(label)
            setName('')
            setOpen(false)
          }}
        >
          <label className="block">
            <span className="sr-only">Name of your moment</span>
            <input
              className="portal-input"
              placeholder="Unity candle, shoe game, anniversary dance..."
              value={name}
              disabled={disabled}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="min-h-11 rounded-full bg-[var(--pink)] px-5 text-sm font-bold text-[#0d0d0d]"
              disabled={disabled || name.trim() === ''}
            >
              Add this moment
            </button>
            <button
              type="button"
              className="min-h-11 text-sm text-[var(--text-muted)] underline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="min-h-11 rounded-full border-[1.5px] border-[var(--pink)] px-5 text-sm font-bold"
          disabled={disabled || customs >= CUSTOM_MOMENT_MAX}
          onClick={() => {
            setAdded('')
            setOpen(true)
          }}
        >
          + Add your own moment
        </button>
      )}
      {customs >= CUSTOM_MOMENT_MAX ? (
        <p className="mt-2 text-sm text-[var(--text-muted)]" role="status">
          {`That's ${CUSTOM_MOMENT_MAX} moments of your own — that's the most the day holds. Take one off to add another.`}
        </p>
      ) : null}
      {added ? (
        <p className="mt-2 text-sm text-[var(--pink-soft)]">{`Added "${added ?? ''}" after the bouquet toss. Find it in the list.`}</p>
      ) : null}
    </div>
  )
}
