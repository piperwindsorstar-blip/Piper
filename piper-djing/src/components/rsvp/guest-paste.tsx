import { ActionButton } from '../action-button.tsx'
import type { RunResult } from '../action-button.tsx'
import { useRouter, Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useWeddingSave } from './wedding-save.ts'
import { useRef, useState } from 'react'
import {
  adultMealOptions,
  countingDietaryNote,
  defaultPillKind,
  dietaryNoteCounts,
  foldName,
  handMarkAttribution,
  handMarkOverwriteNotice,
} from '../../lib/rsvp/model.ts'
import type { PillKind } from '../../lib/rsvp/model.ts'
import type { RsvpEvent, RsvpParty } from '../../lib/rsvp/model.ts'
import {
  GUEST_LIST_MAX,
  partyLabel,
  splitPartyPasteDetailed,
} from '../../lib/rsvp/guest-list.ts'
import {
  emailRsvpInvitations,
  markRsvpReply,
  removeRsvpParty,
  restoreRsvpHandMark,
  saveRsvpGuestList,
  sendRsvpReminders,
} from '../../lib/rsvp/rsvp.functions.ts'
import {
  rsvpButton,
  rsvpButtonFit,
  rsvpField,
  rsvpGhost,
  rsvpGhostFit,
  useRsvpTheme,
} from './shell.tsx'

type Row = {
  key: string
  id: string
  name: string
  partyKey: string
  plusOneAllowed: boolean
  isChild: boolean
  altNames: string
}

type PartyDraft = {
  email: string
  eventIds: string[]
}

/**
 * The one guest editor. Everything a couple can do to a party lives in its
 * card here: names, nicknames, child and plus-one flags, the reminder
 * email, which events they are invited to, marking a reply by hand,
 * emailing the invitation, the party's own link, and removing the party.
 * The old party drawer is gone — this list replaced it.
 */
export function GuestPaste({
  parties,
  publicLink,
  events,
  meals,
  diets,
  allergyDiets,
  invited,
  visiblePartyIds,
  reminder,
}: {
  parties: RsvpParty[]
  publicLink: string
  events: RsvpEvent[]
  meals: string[]
  /** The couple's dietary pill set, for the hand-mark editor's two dietary fields. */
  diets: string[]
  /** The allergy-classified subset of the pill set, by the couple's configured kinds. */
  allergyDiets: string[]
  invited: Record<string, string>
  /** When given, only these saved parties render (search/filter on the Guests page). Draft parties always render. */
  visiblePartyIds?: string[] | null
  /** When given, waiting parties carry the manual reminder button (Guests page only). */
  reminder?: {
    allowed: boolean
    lastAt: string
    waitingCount: number
    /** Of the waiting parties, how many a round can reach (email on file). */
    reachableCount: number
  }
}) {
  const save = useWeddingSave(useServerFn(saveRsvpGuestList))
  const removeParty = useWeddingSave(useServerFn(removeRsvpParty))
  const router = useRouter()
  const surface = useRsvpTheme()
  const draft = useRef(0)
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(parties))
  const [partyDrafts, setPartyDrafts] = useState<Record<string, PartyDraft>>(
    () => draftsFrom(parties, events),
  )
  const [paste, setPaste] = useState('')
  // Parties already saved start folded, so a long list stays short. New ones open.
  const [closed, setClosed] = useState<string[]>(() =>
    parties.map((party) => party.id),
  )
  const [notice, setNotice] = useState('')
  // Party cards open clean — names and the two checkboxes. The rest
  // (nicknames, reminder email, invited-to, link, mark reply, remove)
  // sits behind one "More for this party" toggle per card.
  const [moreOpen, setMoreOpen] = useState<string[]>([])
  const [copiedKey, setCopiedKey] = useState('')
  // The email each party had the last time the list saved successfully.
  // The Email invitation button reads this first: its enabled state should
  // not have to wait for the page data to refresh after a save.
  const [savedEmails, setSavedEmails] = useState<Record<string, string>>({})
  const [removeArmed, setRemoveArmed] = useState('')
  const [removing, setRemoving] = useState('')
  const removeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const enabledIds = events.filter((event) => event.enabled).map((e) => e.id)
  const byId = new Map(parties.map((party) => [party.id, party]))

  function nextKey(prefix: string) {
    draft.current += 1
    return `${prefix}-${draft.current}`
  }

  function openDraft(partyKey: string) {
    setPartyDrafts((current) =>
      current[partyKey]
        ? current
        : { ...current, [partyKey]: { email: '', eventIds: enabledIds } },
    )
  }

  function patchDraft(partyKey: string, patch: Partial<PartyDraft>) {
    setPartyDrafts((current) => ({
      ...current,
      [partyKey]: {
        email: current[partyKey]?.email ?? '',
        eventIds: current[partyKey]?.eventIds ?? enabledIds,
        ...patch,
      },
    }))
  }

  function addParties(raw: string) {
    const { parties: lines, truncated } = splitPartyPasteDetailed(raw)
    if (lines.length === 0) {
      setNotice(
        'Type one party per line. Put commas between people who share an RSVP.',
      )
      return
    }
    const seen = new Set(
      rows.map((row) => foldName(row.name)).filter((key) => key !== ''),
    )
    const added: Row[] = []
    const newKeys: string[] = []
    let skipped = 0
    let partiesAdded = 0
    // The cap counts named guests — the same rows the save counts —
    // so blank draft rows never trip it early.
    const namedCount = rows.filter((row) => row.name.trim() !== '').length
    // The paste or the list itself ran into the size limit: the
    // notice below says so, so nobody thinks every name landed.
    let capped = truncated
    for (const names of lines) {
      const partyKey = nextKey('group')
      let inParty = 0
      for (const name of names) {
        const key = foldName(name)
        if (!key || seen.has(key)) {
          skipped += 1
          continue
        }
        if (namedCount + added.length >= GUEST_LIST_MAX) {
          capped = true
          break
        }
        seen.add(key)
        added.push({
          key: nextKey('new'),
          id: '',
          name,
          partyKey,
          plusOneAllowed: false,
          isChild: false,
          altNames: '',
        })
        inParty += 1
      }
      if (inParty > 0) {
        partiesAdded += 1
        newKeys.push(partyKey)
      }
    }
    setRows([...rows, ...added])
    for (const key of newKeys) openDraft(key)
    setPaste('')
    setNotice(
      [
        partiesAdded
          ? `${partiesAdded} ${partiesAdded === 1 ? 'party' : 'parties'} added (${added.length} ${added.length === 1 ? 'guest' : 'guests'}). Save to keep them.`
          : 'Those names are already on the list.',
        skipped ? `${skipped} already listed, left out.` : '',
        capped
          ? `That's ${GUEST_LIST_MAX} names, the most the guest list holds. The rest weren't added.`
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    )
  }

  /** The list's total, reached: adding by hand stops here, out loud. */
  function listFull(): boolean {
    if (rows.filter((row) => row.name.trim() !== '').length < GUEST_LIST_MAX)
      return false
    setNotice(
      `That's ${GUEST_LIST_MAX} names, the most the guest list holds. Take one off to add another.`,
    )
    return true
  }

  function addBlankParty() {
    if (listFull()) return
    const partyKey = nextKey('group')
    openDraft(partyKey)
    setRows((current) => [
      ...current,
      {
        key: nextKey('new'),
        id: '',
        name: '',
        partyKey,
        plusOneAllowed: false,
        isChild: false,
        altNames: '',
      },
    ])
  }

  function addNameTo(partyKey: string) {
    if (listFull()) return
    setRows((current) => [
      ...current,
      {
        key: nextKey('new'),
        id: '',
        name: '',
        partyKey,
        plusOneAllowed: false,
        isChild: false,
        altNames: '',
      },
    ])
  }

  function patchRow(key: string, patch: Partial<Row>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  function dropParty(partyKey: string) {
    setRows((current) => current.filter((item) => item.partyKey !== partyKey))
    setPartyDrafts((current) => {
      const next = { ...current }
      delete next[partyKey]
      return next
    })
  }

  function removeSavedParty(partyKey: string) {
    if (removeArmed !== partyKey) {
      setRemoveArmed(partyKey)
      if (removeTimer.current) clearTimeout(removeTimer.current)
      removeTimer.current = setTimeout(() => setRemoveArmed(''), 4000)
      return
    }
    if (removeTimer.current) clearTimeout(removeTimer.current)
    setRemoveArmed('')
    setRemoving(partyKey)
    void removeParty({ id: partyKey }).then(async () => {
      setRemoving('')
      await router.invalidate()
    })
  }

  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const list = groups.get(row.partyKey) ?? []
    list.push(row)
    groups.set(row.partyKey, list)
  }

  return (
    <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="font-semibold">Add your guests</h2>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Type or paste one party per line. Put a comma between people who share
        an RSVP, like <em>Liz Miller, David Miller, Nora Miller</em>. Each party
        gets its own card and one link, and anyone in it can answer for the
        others. Open a party&apos;s card to change anything about it.
      </p>
      <label className="mt-4 block text-sm" htmlFor="guest-paste">
        One party per line
        <textarea
          id="guest-paste"
          className={`${rsvpField} mt-1 min-h-28 py-3`}
          value={paste}
          placeholder={
            'Liz Miller, David Miller, Nora Miller\nChidi Okafor, Ada Okafor\nWilliam Thompson'
          }
          onChange={(event) => setPaste(event.target.value)}
          onPaste={(event) => {
            const raw = event.clipboardData.getData('text')
            if (!raw.trim()) return
            event.preventDefault()
            addParties(raw)
          }}
        />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={`${rsvpButton} !w-auto`}
          onClick={() => addParties(paste)}
        >
          Add parties
        </button>
        <button
          type="button"
          className={`${rsvpGhost} !w-auto`}
          onClick={addBlankParty}
        >
          + Add a party by hand
        </button>
      </div>
      {notice ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]" role="status">
          {notice}
        </p>
      ) : null}
      <div className="mt-5 grid gap-3">
        {[...groups.entries()].map(([partyKey, members]) => {
          const saved = byId.get(partyKey)
          if (
            saved &&
            visiblePartyIds != null &&
            !visiblePartyIds.includes(partyKey)
          ) {
            return null
          }
          const open = !closed.includes(partyKey)
          const title =
            partyLabel(members.map((row) => row.name)) ||
            saved?.name ||
            'New party'
          const count = members.filter((row) => row.name.trim()).length
          const partyDraft = partyDrafts[partyKey] ?? {
            email: '',
            eventIds: enabledIds,
          }
          const more = moreOpen.includes(partyKey)
          const waiting = Boolean(saved) && !saved?.lastRepliedAt
          return (
            <article
              key={partyKey}
              className={`rounded-2xl border ${
                waiting
                  ? 'border-[var(--border)] border-l-4 border-l-amber-400'
                  : 'border-[var(--border)]'
              }`}
            >
              <button
                type="button"
                aria-expanded={open}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left"
                onClick={() =>
                  setClosed((current) =>
                    open
                      ? [...current, partyKey]
                      : current.filter((key) => key !== partyKey),
                  )
                }
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{title}</span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {`${count ?? ''} ${count === 1 ? 'guest' : 'guests'}`}
                    {saved && invited[partyKey]
                      ? ` · ✓ Invitation sent ${shortWhen(invited[partyKey] ?? '')}`
                      : ''}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {saved ? (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        saved.lastRepliedAt
                          ? saved.phoneReply
                            ? 'bg-sky-400/15 text-sky-300 [.light_&]:text-sky-700'
                            : 'bg-emerald-400/15 text-emerald-300 [.light_&]:text-emerald-700'
                          : 'bg-amber-400/15 text-amber-300 [.light_&]:text-amber-700'
                      }`}
                    >
                      {saved.lastRepliedAt
                        ? saved.phoneReply
                          ? 'Marked by you'
                          : 'Replied'
                        : 'Still waiting'}
                    </span>
                  ) : null}
                  <span
                    aria-hidden="true"
                    className={`text-[var(--text-muted)] transition ${open ? 'rotate-180' : ''}`}
                  >
                    ▾
                  </span>
                </span>
              </button>
              {waiting && reminder ? (
                <div className="px-4 pb-3">
                  <ReminderButton
                    allowed={reminder.allowed}
                    lastAt={reminder.lastAt}
                    waitingCount={reminder.waitingCount}
                    reachableCount={reminder.reachableCount}
                    email={saved?.email ?? ''}
                    partyLink={`${publicLink}/p/${saved?.token ?? ''}`}
                  />
                </div>
              ) : null}
              {open ? (
                <div className="border-t border-[var(--border)] px-4 pb-4 pt-3">
                  {saved?.phoneReply ? (
                    <div className="mb-3">
                      <p className="text-sm text-[var(--text-muted)]">
                        {handMarkAttribution(saved)}
                      </p>
                      <p className="mt-1.5 text-sm text-[var(--text-faint)]">
                        No email was sent
                      </p>
                    </div>
                  ) : null}
                  {saved && handMarkOverwriteNotice(saved) ? (
                    <div
                      className="mb-3 rounded-2xl border border-amber-400/60 px-3 py-2"
                      role="status"
                    >
                      <p className="text-sm">
                        {handMarkOverwriteNotice(saved)}
                      </p>
                      {saved.handMarkSnapshot ? (
                        <KeepMineButton partyId={saved.id} />
                      ) : null}
                    </div>
                  ) : null}
                  {saved?.lateReplyAt && !saved.phoneReply ? (
                    <p className="mb-3 text-sm text-amber-500" role="status">
                      {`This reply came in after the deadline${replyDay(saved.lateReplyAt) ? ` on ${replyDay(saved.lateReplyAt)}` : ''} — it counts, and it's flagged here so you see it.`}
                    </p>
                  ) : null}
                  <ul className="grid gap-3">
                    {members.map((row, index) => (
                      <li key={row.key} className="grid gap-1">
                        <div className="flex items-center gap-2">
                          <input
                            className={rsvpField}
                            aria-label={`Guest ${index + 1} in ${title}`}
                            placeholder="First and last name"
                            value={row.name}
                            onChange={(event) =>
                              patchRow(row.key, { name: event.target.value })
                            }
                          />
                          <button
                            type="button"
                            aria-label={`Remove ${row.name || 'this name'}`}
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--text-muted)] hover:text-[var(--pink)]"
                            onClick={() =>
                              setRows((current) =>
                                current.filter((item) => item.key !== row.key),
                              )
                            }
                          >
                            ✕
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-x-5">
                          <label className="flex min-h-9 items-center gap-2 pl-1 text-sm text-[var(--text-muted)]">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-[var(--pink)]"
                              checked={row.isChild}
                              onChange={(event) =>
                                patchRow(row.key, {
                                  isChild: event.target.checked,
                                })
                              }
                            />
                            Child
                          </label>
                          <label className="flex min-h-9 items-center gap-2 pl-1 text-sm text-[var(--text-muted)]">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-[var(--pink)]"
                              checked={row.plusOneAllowed}
                              onChange={(event) =>
                                patchRow(row.key, {
                                  plusOneAllowed: event.target.checked,
                                })
                              }
                            />
                            Allow a plus-one
                          </label>
                        </div>
                        {more ? (
                          <input
                            className={`${rsvpField} mt-1`}
                            aria-label={`Other names for ${row.name || 'this guest'}`}
                            placeholder="Also finds them by — Bill, Will"
                            value={row.altNames}
                            onChange={(event) =>
                              patchRow(row.key, {
                                altNames: event.target.value,
                              })
                            }
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {saved ? (
                    <PartyAnswers
                      party={saved}
                      diets={diets}
                      allergyDiets={allergyDiets}
                    />
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-x-5">
                    <button
                      type="button"
                      className="min-h-11 text-sm font-semibold text-[var(--pink-soft)]"
                      onClick={() => addNameTo(partyKey)}
                    >
                      + Add a name
                    </button>
                    <button
                      type="button"
                      className="min-h-11 text-sm text-[var(--text-muted)] underline"
                      aria-expanded={more}
                      onClick={() =>
                        setMoreOpen((current) =>
                          more
                            ? current.filter((key) => key !== partyKey)
                            : [...current, partyKey],
                        )
                      }
                    >
                      {more ? 'Less for this party' : 'More for this party'}
                    </button>
                  </div>
                  {more ? (
                    <>
                      <label
                        className="mt-2 block text-sm"
                        htmlFor={`party-email-${partyKey}`}
                      >
                        Email for reminders
                        <input
                          id={`party-email-${partyKey}`}
                          type="email"
                          className={`${rsvpField} mt-1`}
                          value={partyDraft.email}
                          onChange={(event) =>
                            patchDraft(partyKey, { email: event.target.value })
                          }
                        />
                      </label>
                      {events.length > 1 ? (
                        <fieldset className="mt-3">
                          <legend className="text-sm text-[var(--text-muted)]">
                            Invited to
                          </legend>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {events.map((event) => {
                              const on = partyDraft.eventIds.includes(event.id)
                              return (
                                <button
                                  key={event.id}
                                  type="button"
                                  aria-pressed={on}
                                  className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                                  onClick={() =>
                                    patchDraft(partyKey, {
                                      eventIds: on
                                        ? partyDraft.eventIds.filter(
                                            (id) => id !== event.id,
                                          )
                                        : [...partyDraft.eventIds, event.id],
                                    })
                                  }
                                >
                                  {event.name}
                                </button>
                              )
                            })}
                          </div>
                        </fieldset>
                      ) : null}
                      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
                        {saved ? (
                          <>
                            <a
                              className="min-h-11 content-center text-sm text-[var(--text-muted)] underline"
                              href={`${publicLink}/p/${saved.token}`}
                            >
                              This party&apos;s link
                            </a>
                            <button
                              type="button"
                              className="min-h-11 text-sm text-[var(--text-muted)] underline"
                              onClick={() => {
                                void navigator.clipboard
                                  .writeText(`${publicLink}/p/${saved.token}`)
                                  .then(() => setCopiedKey(partyKey))
                              }}
                            >
                              {copiedKey === partyKey ? 'Copied' : 'Copy link'}
                            </button>
                          </>
                        ) : null}
                        {saved ? (
                          <button
                            type="button"
                            className="min-h-11 text-sm font-semibold text-[var(--pink-soft)]"
                            disabled={removing === partyKey}
                            onClick={() => removeSavedParty(partyKey)}
                          >
                            {removing === partyKey
                              ? 'Removing…'
                              : removeArmed === partyKey
                                ? 'Tap again to remove this party'
                                : 'Remove party'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="min-h-11 text-sm text-[var(--text-muted)] underline"
                            onClick={() => dropParty(partyKey)}
                          >
                            Remove party
                          </button>
                        )}
                      </div>
                      {saved ? (
                        <EmailPartyButton
                          partyId={saved.id}
                          email={savedEmails[saved.id] ?? saved.email}
                          invitedAt={invited[saved.id] ?? ''}
                        />
                      ) : null}
                    </>
                  ) : null}
                  {saved ? (
                    <MarkReply
                      party={saved}
                      events={events}
                      meals={meals}
                      diets={diets}
                      allergyDiets={allergyDiets}
                    />
                  ) : null}
                </div>
              ) : null}
            </article>
          )
        })}
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No guests yet.</p>
        ) : null}
      </div>
      <div className="mt-5">
        <p className="text-sm text-[var(--text-muted)]">
          Meal choices live on{' '}
          <Link
            to="/rsvp/manage/design"
            className="font-semibold text-[var(--pink-soft)] underline"
          >
            Your page
          </Link>{' '}
          now — that&apos;s where you add or rename them. Each guest who says
          yes picks their own meal; a party does not share one meal.
        </p>
      </div>
      <ActionButton
        className={`${rsvpButtonFit} mt-4`}
        wrapperClassName="inline-grid w-auto"
        busy="Saving…"
        done="Saved"
        surface={surface}
        onRun={async (): Promise<RunResult> => {
          const partyPayload = Object.entries(partyDrafts)
            .filter(([partyKey]) =>
              rows.some((row) => row.partyKey === partyKey),
            )
            .map(([id, partyDraft]) => ({
              id,
              email: partyDraft.email,
              eventIds: partyDraft.eventIds,
            }))
          const result = await save({
            guests: rows.map((row) => ({
              id: row.id,
              name: row.name,
              partyId: row.partyKey,
              plusOneAllowed: row.plusOneAllowed,
              isChild: row.isChild,
              altNames: row.altNames
                .split(',')
                .map((name) => name.trim())
                .filter(Boolean),
            })),
            parties: partyPayload,
          })
          if (!result.ok) {
            const message =
              'error' in result ? result.error : 'Could not save the list.'
            return { ok: false, message }
          }
          setSavedEmails((current) => ({
            ...current,
            ...Object.fromEntries(
              partyPayload.map((party) => [party.id, party.email]),
            ),
          }))
          await router.invalidate()
          return { ok: true, message: 'Saved.' }
        }}
      >
        Save guest list
      </ActionButton>
    </section>
  )
}

/**
 * What the party told the couple, printed on the open card (stage 3 of
 * the reorganization — the mockup's Guests screen): each guest's meal,
 * dietary needs and song pick, then the party's seating note and
 * getting-home answer. Read-only: these are the guests' own answers,
 * and the couple changes them only by marking a reply. The seating
 * note and getting-home lines used to sit behind "More for this
 * party"; they print on the card now, as they always did in the
 * exports — nothing shown anywhere is dropped.
 */
/**
 * A pill's kind on the couple's surfaces: the configured kind when
 * the pill is in the couple's set, the default mapping for a pill a
 * guest picked that has since been renamed or removed (the answer
 * still renders, never weaker than it did).
 */
function kindFor(
  diets: string[],
  allergyDiets: string[],
  label: string,
): PillKind {
  if (allergyDiets.includes(label)) return 'allergy'
  if (diets.includes(label)) return 'preference'
  return defaultPillKind(label)
}

function PartyAnswers({
  party,
  diets,
  allergyDiets,
}: {
  party: RsvpParty
  diets: string[]
  allergyDiets: string[]
}) {
  const answered = party.guests.filter(
    (guest) =>
      guest.meal.trim() !== '' ||
      guest.dietary.length > 0 ||
      dietaryNoteCounts(guest.dietaryNote) ||
      guest.songTitle.trim() !== '',
  )
  if (answered.length === 0 && !party.gettingHome && !party.seatingNote) {
    return null
  }
  return (
    <div className="mt-4 grid gap-3 border-t border-[var(--border)] pt-3">
      {answered.map((guest) => {
        const prefs = guest.dietary.filter(
          (pill) => kindFor(diets, allergyDiets, pill) === 'preference',
        )
        const allergies = [
          ...guest.dietary.filter(
            (pill) => kindFor(diets, allergyDiets, pill) === 'allergy',
          ),
          countingDietaryNote(guest.dietaryNote),
        ].filter(Boolean)
        return (
          <div key={guest.id} className="grid gap-1">
            <p className="text-sm font-medium">
              {`${guest.firstName} ${guest.lastName}`.trim() || 'Plus-one'}
            </p>
            {guest.meal || prefs.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {guest.meal ? (
                  <span className="rounded-full bg-[var(--field)] px-2.5 py-0.5 text-xs font-semibold">
                    {guest.meal}
                  </span>
                ) : null}
                {prefs.map((pill) => (
                  <span
                    key={pill}
                    className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 [.light_&]:text-amber-700"
                  >
                    {`⚠ ${pill}`}
                  </span>
                ))}
              </div>
            ) : null}
            {allergies.length > 0 ? (
              <p className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-bold text-white">
                  ⚠ ALLERGY
                </span>
                <span className="font-semibold">{allergies.join(' · ')}</span>
              </p>
            ) : null}
            {guest.songTitle ? (
              <p className="text-sm text-[var(--text-muted)]">
                {`♪ Song: ${guest.songTitle}${guest.songArtist ? ` · ${guest.songArtist}` : ''}`}
              </p>
            ) : null}
          </div>
        )
      })}
      {party.seatingNote || party.gettingHome ? (
        <div className="grid gap-1 text-sm">
          {party.seatingNote ? (
            <p>
              <span className="text-[var(--text-muted)]">Seating: </span>
              {party.seatingNote}
            </p>
          ) : null}
          {party.gettingHome ? (
            <p>
              <span className="text-[var(--text-muted)]">Getting home: </span>
              {party.gettingHome}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function rowsFrom(parties: RsvpParty[]): Row[] {
  const rows: Row[] = []
  for (const party of parties) {
    for (const guest of party.guests) {
      if (guest.isPlusOne) continue
      rows.push({
        key: guest.id,
        id: guest.id,
        name: `${guest.firstName} ${guest.lastName}`.trim(),
        partyKey: party.id,
        plusOneAllowed: guest.plusOneAllowed,
        isChild: guest.isChild,
        altNames: guest.altNames.join(', '),
      })
    }
  }
  return rows
}

function draftsFrom(
  parties: RsvpParty[],
  events: RsvpEvent[],
): Record<string, PartyDraft> {
  const enabled = events.filter((event) => event.enabled).map((e) => e.id)
  const drafts: Record<string, PartyDraft> = {}
  for (const party of parties) {
    drafts[party.id] = {
      email: party.email,
      eventIds: party.eventIds.length > 0 ? [...party.eventIds] : enabled,
    }
  }
  return drafts
}

type Reply = 'attending' | 'declined' | 'pending'

/**
 * For a phone call or a paper card: the couple marks each guest's reply
 * (and dinner) themselves, dietary answers included — edited as the
 * guest form's two fields, preference pills and the allergy text.
 * Saves straight to the list; no email is sent.
 */
function MarkReply({
  party,
  events,
  meals,
  diets,
  allergyDiets,
}: {
  party: RsvpParty
  events: RsvpEvent[]
  meals: string[]
  diets: string[]
  allergyDiets: string[]
}) {
  const mark = useWeddingSave(useServerFn(markRsvpReply))
  const router = useRouter()
  const surface = useRsvpTheme()
  const invited = events.filter((event) => party.eventIds.includes(event.id))
  const [open, setOpen] = useState(false)
  const [guests, setGuests] = useState(() =>
    party.guests.map((guest) => ({
      id: guest.id,
      name: `${guest.firstName} ${guest.lastName}`.trim() || 'Guest',
      isChild: guest.isChild,
      meal: guest.meal,
      dietary: [...guest.dietary],
      dietaryNote: guest.dietaryNote,
      replies: Object.fromEntries(
        invited.map((event) => {
          const value = guest.replies[event.id]
          return [
            event.id,
            (value === 'attending' || value === 'declined'
              ? value
              : 'pending') as Reply,
          ]
        }),
      ) as Record<string, Reply>,
    })),
  )
  if (invited.length === 0 || party.guests.length === 0) return null
  const setReply = (index: number, eventId: string, value: Reply) =>
    setGuests((current) =>
      current.map((guest, at) =>
        at === index
          ? { ...guest, replies: { ...guest.replies, [eventId]: value } }
          : guest,
      ),
    )
  const toggleDiet = (index: number, diet: string) =>
    setGuests((current) =>
      current.map((guest, at) =>
        at === index
          ? {
              ...guest,
              dietary: guest.dietary.includes(diet)
                ? guest.dietary.filter((name) => name !== diet)
                : [...guest.dietary, diet],
            }
          : guest,
      ),
    )
  const dietButtons = (index: number, options: string[]) => (
    <div className="mt-2 flex flex-wrap gap-2">
      {options.map((diet) => {
        const on = guests[index]?.dietary.includes(diet) ?? false
        return (
          <button
            key={diet}
            type="button"
            aria-pressed={on}
            className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
            onClick={() => toggleDiet(index, diet)}
          >
            {diet}
          </button>
        )
      })}
    </div>
  )
  return (
    <section className="mt-5 rounded-2xl border border-[var(--border)] p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Mark their reply</h3>
        <button
          type="button"
          className="min-h-11 px-2 text-sm text-[var(--pink-soft)] underline underline-offset-4"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Hide' : party.phoneReply ? 'Change' : 'Mark reply'}
        </button>
      </div>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        Got their answer by phone or a paper card? Mark it here. No email is
        sent.
      </p>
      {open ? (
        <div className="mt-3 grid gap-3">
          {guests.map((guest, index) => {
            const wantsMeal =
              !guest.isChild &&
              meals.length > 0 &&
              invited.some(
                (event) =>
                  event.asksMeal && guest.replies[event.id] === 'attending',
              )
            const coming = invited.some(
              (event) => guest.replies[event.id] === 'attending',
            )
            return (
              <div
                key={guest.id}
                className="grid gap-2 rounded-xl border border-[var(--border)] p-3"
              >
                <p className="font-semibold">{guest.name}</p>
                {invited.map((event) => (
                  <fieldset key={event.id} className="grid gap-1">
                    <legend className="text-sm text-[var(--text-muted)]">
                      {invited.length > 1 ? event.name : 'Coming?'}
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ['attending', 'Attending'],
                          ['declined', 'Not attending'],
                          ['pending', 'No reply'],
                        ] as const
                      ).map(([value, label]) => {
                        const on = guest.replies[event.id] === value
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={on}
                            className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)]'}`}
                            onClick={() => setReply(index, event.id, value)}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                ))}
                {wantsMeal ? (
                  <fieldset>
                    <legend className="text-sm text-[var(--text-muted)]">
                      Meal
                    </legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {adultMealOptions(meals).map((meal) => {
                        const on = guest.meal === meal
                        return (
                          <button
                            key={meal}
                            type="button"
                            aria-pressed={on}
                            className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                            onClick={() =>
                              setGuests((current) =>
                                current.map((item, at) =>
                                  at === index
                                    ? { ...item, meal: on ? '' : meal }
                                    : item,
                                ),
                              )
                            }
                          >
                            {meal}
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                ) : null}
                {coming ? (
                  <>
                    <fieldset>
                      <legend className="text-sm text-[var(--text-muted)]">
                        Dietary preference
                      </legend>
                      {dietButtons(
                        index,
                        diets.filter((diet) => !allergyDiets.includes(diet)),
                      )}
                    </fieldset>
                    <fieldset>
                      <legend className="text-sm text-[var(--text-muted)]">
                        Allergies
                      </legend>
                      {allergyDiets.length > 0
                        ? dietButtons(
                            index,
                            diets.filter((diet) => allergyDiets.includes(diet)),
                          )
                        : null}
                      <textarea
                        aria-label={`Allergies for ${guest.name}`}
                        className={`${rsvpField} mt-2 min-h-20 py-3`}
                        value={guest.dietaryNote}
                        onChange={(event) =>
                          setGuests((current) =>
                            current.map((item, at) =>
                              at === index
                                ? {
                                    ...item,
                                    dietaryNote: event.target.value,
                                  }
                                : item,
                            ),
                          )
                        }
                      />
                    </fieldset>
                  </>
                ) : null}
              </div>
            )
          })}
          <ActionButton
            className={rsvpButton}
            wrapperClassName="grid"
            busy="Saving…"
            done="Saved"
            surface={surface}
            onRun={async (): Promise<RunResult> => {
              const result = await mark({
                partyId: party.id,
                guests: guests.map((guest) => ({
                  id: guest.id,
                  replies: guest.replies,
                  meal: guest.meal,
                  dietary: guest.dietary,
                  dietaryNote: guest.dietaryNote,
                })),
              })
              if (!result.ok) {
                return {
                  ok: false,
                  message:
                    'error' in result
                      ? result.error
                      : 'Could not save that reply.',
                }
              }
              await router.invalidate()
              return { ok: true, message: 'Reply saved. No email was sent.' }
            }}
          >
            Save reply
          </ActionButton>
        </div>
      ) : null}
    </section>
  )
}

/** "tomorrow at 3:24 PM" / "today at 6:02 PM" — when a control frees up. */
function nextTimeLabel(iso: string): string {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return 'tomorrow'
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: TORONTO,
    hour: 'numeric',
    minute: '2-digit',
  }).format(then)
  const stamp = dayStamp(then)
  if (stamp === dayStamp(new Date())) return `today at ${time}`
  if (stamp === dayStamp(new Date(Date.now() + 86_400_000))) {
    return `tomorrow at ${time}`
  }
  return `${new Intl.DateTimeFormat('en-US', {
    timeZone: TORONTO,
    month: 'short',
    day: 'numeric',
  }).format(then)} at ${time}`
}

/** "Keep mine": one tap puts the couple's hand-marked answers back. */
function KeepMineButton({ partyId }: { partyId: string }) {
  const restore = useWeddingSave(useServerFn(restoreRsvpHandMark))
  const router = useRouter()
  const surface = useRsvpTheme()
  return (
    <ActionButton
      className={`${rsvpGhostFit} mt-2`}
      busy="Putting yours back…"
      done="Restored"
      surface={surface}
      onRun={async (): Promise<RunResult> => {
        const result = await restore({ partyId })
        if (result.ok) await router.invalidate()
        return {
          ok: result.ok,
          message: result.ok ? 'Your answer is back in place.' : result.error,
        }
      }}
    >
      Keep mine
    </ActionButton>
  )
}

/**
 * The manual reminder, on each waiting party's card: one send covers every
 * waiting party with an email, one round every 24 hours at most — the limit is
 * per wedding, held by the server, so every waiting card enables and
 * disables together.
 * A party with no email gets no dead button: the honest reason, and their
 * own link to send by text instead.
 */
function ReminderButton({
  allowed,
  lastAt,
  waitingCount,
  reachableCount,
  email,
  partyLink,
}: {
  allowed: boolean
  lastAt: string
  waitingCount: number
  reachableCount: number
  email: string
  partyLink: string
}) {
  const remind = useServerFn(sendRsvpReminders)
  const router = useRouter()
  const surface = useRsvpTheme()
  const [copied, setCopied] = useState(false)
  if (!email.includes('@')) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-sm text-[var(--text-muted)]">
          No email on file for this party — a reminder can&apos;t reach them.
          Send their link by text instead:
        </span>
        <button
          type="button"
          className="min-h-11 text-sm font-semibold text-[var(--pink-soft)] underline"
          onClick={() => {
            void navigator.clipboard
              .writeText(partyLink)
              .then(() => setCopied(true))
          }}
        >
          {copied ? 'Copied' : 'Copy this party\u2019s link'}
        </button>
      </div>
    )
  }
  const nextAt = lastAt
    ? new Date(Date.parse(lastAt) + 86_400_000).toISOString()
    : ''
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <ActionButton
        className={rsvpGhostFit}
        busy="Sending…"
        done="Sent"
        surface={surface}
        disabled={!allowed}
        disabledHint={
          nextAt
            ? `One already went out — you can send another ${nextTimeLabel(nextAt)}.`
            : 'A manual reminder already went out in the last 24 hours.'
        }
        lastUsed={lastAt ? `Sent ${shortWhen(lastAt)}` : ''}
        confirmMessage={
          reachableCount >= waitingCount
            ? `Email the reminder to ${waitingCount} ${waitingCount === 1 ? 'party' : 'parties'} still waiting?`
            : `Email the reminder to ${reachableCount} of the ${waitingCount} parties still waiting — the ones with an email on file?`
        }
        confirmLabel="Send reminder"
        confirmFocus="confirm"
        onRun={async (): Promise<RunResult> => {
          const result = await remind({ data: { now: true } })
          await router.invalidate()
          return {
            ok: result.ok,
            message: result.detail || 'The email was not sent.',
          }
        }}
      >
        Email a reminder
      </ActionButton>
      <span className="text-xs text-[var(--text-faint)]">
        Goes to every waiting party with an email — one round every 24 hours.
      </span>
    </div>
  )
}

function EmailPartyButton({
  partyId,
  email,
  invitedAt,
}: {
  partyId: string
  email: string
  invitedAt: string
}) {
  const send = useServerFn(emailRsvpInvitations)
  const router = useRouter()
  const surface = useRsvpTheme()
  const [sentAt, setSentAt] = useState(invitedAt)
  const hasEmail = email.includes('@')
  const last = sentAt || invitedAt
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <ActionButton
        className={`${rsvpGhostFit}`}
        busy="Sending…"
        done="Sent"
        surface={surface}
        disabled={!hasEmail}
        disabledHint="Add an email for this party first."
        onRun={async (): Promise<RunResult> => {
          try {
            const result = await send({ data: { partyId } })
            if (result.ok && result.sentAt) setSentAt(result.sentAt)
            await router.invalidate()
            return { ok: result.ok, message: result.detail }
          } catch {
            return { ok: false, message: 'The invitation did not send.' }
          }
        }}
      >
        Email invitation
      </ActionButton>
      {last ? (
        <span className="text-sm text-emerald-500" role="status">
          {`✓ Sent ${shortWhen(last) ?? ''}`}
        </span>
      ) : null}
    </div>
  )
}

const TORONTO = 'America/Toronto'

/** "Oct 10" — the day a hand-marked reply came in. */
function replyDay(iso: string): string {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TORONTO,
    month: 'short',
    day: 'numeric',
  }).format(then)
}

function dayStamp(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TORONTO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function shortWhen(iso: string): string {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  const now = new Date()
  const stamp = dayStamp(then)
  if (stamp === dayStamp(now)) {
    return `today ${new Intl.DateTimeFormat('en-US', {
      timeZone: TORONTO,
      hour: 'numeric',
      minute: '2-digit',
    }).format(then)}`
  }
  if (stamp === dayStamp(new Date(now.getTime() - 86_400_000))) {
    return `yesterday ${new Intl.DateTimeFormat('en-US', {
      timeZone: TORONTO,
      hour: 'numeric',
      minute: '2-digit',
    }).format(then)}`
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TORONTO,
    month: 'short',
    day: 'numeric',
  }).format(then)
}
