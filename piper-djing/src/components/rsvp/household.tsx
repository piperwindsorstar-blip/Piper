import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useEffect, useRef, useState } from 'react'
import { GETTING_HOME_OPTIONS, adultMealOptions } from '../../lib/rsvp/model.ts'
import { mapLink } from '../../lib/rsvp/invite.ts'
import type { RsvpStatus } from '../../lib/rsvp/model.ts'
import {
  getRsvpCalendar,
  saveHouseholdReply,
} from '../../lib/rsvp/rsvp.functions.ts'
import type { getHousehold } from '../../lib/rsvp/rsvp.functions.ts'
import { ActionButton } from '../action-button.tsx'
import type { RunResult } from '../action-button.tsx'
import {
  Field,
  RsvpFrame,
  RsvpHeader,
  Steps,
  downloadText,
  rsvpButton,
  rsvpField,
  rsvpGhost,
} from './shell.tsx'
import { TheDay } from './timeline.tsx'
import { refusalStands } from './refusals.ts'
import type { RefusalForm } from './refusals.ts'
import {
  EnvelopeInvitation,
  InviteActions,
  RegistryCard,
} from './invitation.tsx'

export type HouseholdData = NonNullable<
  Awaited<ReturnType<typeof getHousehold>>
>

function tallyGuests(
  events: { id: string }[],
  guests: { replies: Record<string, RsvpStatus | undefined> }[],
) {
  let attending = 0
  let declined = 0
  for (const guest of guests) {
    const coming = events.some(
      (event) => guest.replies[event.id] === 'attending',
    )
    const no = events.some((event) => guest.replies[event.id] === 'declined')
    if (coming) attending += 1
    else if (no) declined += 1
  }
  return { attending, declined }
}

export function HouseholdForm({ data }: { data: HouseholdData }) {
  const save = useServerFn(saveHouseholdReply)
  const router = useRouter()
  // A saved draft is the guest's own latest form state: it pre-fills
  // the form ahead of everything else, so a half-finished reply is
  // picked up exactly where it was left.
  const savedDraft = data.party.draft
  const [guests, setGuests] = useState(() => initialGuests(data))
  const [email, setEmail] = useState(savedDraft?.email ?? data.party.email)
  const [note, setNote] = useState(savedDraft?.note ?? data.party.note)
  const [seatingNote, setSeatingNote] = useState(
    savedDraft?.seatingNote ?? data.party.seatingNote,
  )
  const [gettingHome, setGettingHome] = useState(
    savedDraft?.gettingHome ?? data.party.gettingHome,
  )
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState<{
    revision: number
    current: { name: string; detail: string }[]
  } | null>(null)

  const hosts = guests.filter((guest) => !guest.isPlusOne)
  const tally = tallyGuests(data.events, guests)
  const [plus, setPlus] = useState(() => initialPlus(data))

  // The seed this mount was filled from. A return navigation (the
  // "Change my reply" link after a send is the common one) first
  // renders this form from the router's cached loader payload —
  // the pre-send answers, draft and all — and the fresh payload
  // arrives a beat later as a new `data` prop. The state above was
  // seeded once, at mount, and never re-derives from props, so
  // without the bookkeeping here the form goes on showing the
  // cached answers indefinitely (Batch E3, Dec 17, 2026 — the
  // "sent reply reopens on the unsent draft" defect: the server
  // record was right after every send; the resurrected draft was
  // this mount's own seed). Three guards, one per road the stale
  // seed could take:
  //
  //  - Every save from this mount names the SEEDED revision (see
  //    patch), never the live prop's. A stale mount's autosave is
  //    then a draft against a superseded revision, which the model
  //    drops (Batch E2), and its send meets the conflict panel
  //    instead of silently replacing the reply that landed since.
  //  - The autosave signature is computed from that same seeded
  //    revision, so a fresh payload arriving under a mounted form
  //    no longer changes the signature by itself — before this, the
  //    revision moving inside the patch body was enough to make
  //    the stale form re-save its pre-send answers as a genuine
  //    current-revision draft, resurrecting them on the server
  //    where even a full reload then showed them.
  //  - The reseed effect below: when a payload that differs from
  //    the seed arrives and the guest has not changed anything
  //    since seeding, the form is re-seeded from it — the return
  //    visit shows the reply actually on file. A guest mid-edit is
  //    never re-seeded: their work stays, and their send names the
  //    seeded revision and meets the conflict panel.
  const seedRevision = useRef(data.party.replyRevision)
  const seedFingerprint = useRef(partyFingerprint(data))
  const seedSignature = useRef('')

  function canBring(hostId: string) {
    const host = hosts.find((guest) => guest.id === hostId)
    if (!host) return false
    if (host.plusOneAllowed) return true
    if (!data.party.plusOneAllowed) return false
    if (hosts.some((guest) => guest.plusOneAllowed)) return false
    return hosts[0]?.id === hostId
  }

  function patch(
    final: boolean,
    draft = false,
    baseRevision = seedRevision.current,
  ) {
    return {
      data: {
        slug: data.slug,
        token: data.party.token,
        email,
        note,
        seatingNote,
        gettingHome,
        final,
        draft,
        baseRevision,
        guests: hosts.map((guest) => ({
          id: guest.id,
          replies: guest.replies,
          meal: guest.meal,
          dietary: guest.dietary,
          dietaryNote: guest.dietaryNote,
          song: guest.song,
          plusOneName: '',
        })),
        removePlusOneIds: [],
        addPlusOne: null,
        plusOnes: hosts.flatMap((guest) => {
          const draftPlus = plus[guest.id]
          const coming = data.events.some(
            (event) => guest.replies[event.id] === 'attending',
          )
          if (!draftPlus.bringing || !coming || !canBring(guest.id)) return []
          return [
            {
              id: draftPlus.id,
              hostId: guest.id,
              name: draftPlus.name,
              meal: draftPlus.meal,
              dietary: draftPlus.dietary,
              dietaryNote: draftPlus.dietaryNote,
            },
          ]
        }),
      },
    }
  }

  // Draft autosave: the form keeps a copy of the answers on the
  // server as the guest fills it in, so closing the tab loses
  // nothing — ahead of a first reply, and over a reply already on
  // file, where an edit stays a draft until Send and the reply on
  // file stands untouched meanwhile (Batch E). It runs in the style
  // of the couple-side autosavers — debounced, serialized through
  // one chain — but silent: a failed draft save shows nothing and
  // is simply tried again on the next change, and a guest never
  // sees a conflict over a draft. Once a send is attempted it
  // stops AND drains (see sendReply), so this form's own autosave
  // can never land after the reply its send just landed — a draft
  // that crossed its send in flight once resurrected itself over
  // the sent reply (Batch E2).
  const canDraft = !data.locked
  const draftChain = useRef<Promise<unknown>>(Promise.resolve())
  const draftTimer = useRef<number | null>(null)
  const draftBaseline = useRef('')
  const draftStopped = useRef(false)
  useEffect(() => {
    if (!canDraft || draftStopped.current) return
    const body = patch(false, true)
    const signature = JSON.stringify(body.data)
    if (!draftBaseline.current) {
      draftBaseline.current = signature
      seedSignature.current = signature
      return
    }
    if (signature === draftBaseline.current) return
    const timer = window.setTimeout(() => {
      if (draftStopped.current) return
      draftTimer.current = null
      draftChain.current = draftChain.current.then(async () => {
        try {
          const result = await save(body)
          if (result.ok) draftBaseline.current = signature
        } catch {
          // Silent: the next change tries again.
        }
      })
    }, 900)
    draftTimer.current = timer
    return () => {
      window.clearTimeout(timer)
      if (draftTimer.current === timer) draftTimer.current = null
    }
  })

  // Reseed on a fresher payload (Batch E3): when the party under a
  // mounted form no longer matches the seed — the fresh loader
  // payload arriving after a return navigation's cached one is the
  // common case — and the guest has changed nothing since seeding
  // (their form state still serializes exactly as it did at seed
  // time, the signature the draft effect first records), the mount
  // is showing a snapshot the server has moved past: re-seed from
  // the fresh payload, so what the guest sees is the reply actually
  // on file. A guest who HAS changed something is never re-seeded:
  // their work stands, and because their saves name the seeded
  // revision, a send meets the conflict panel instead of replacing
  // the newer reply.
  useEffect(() => {
    const fingerprint = partyFingerprint(data)
    if (fingerprint === seedFingerprint.current) return
    if (!seedSignature.current) return
    const signature = JSON.stringify(patch(false, true).data)
    if (signature !== seedSignature.current) return
    const freshDraft = data.party.draft
    setGuests(initialGuests(data))
    setEmail(freshDraft?.email ?? data.party.email)
    setNote(freshDraft?.note ?? data.party.note)
    setSeatingNote(freshDraft?.seatingNote ?? data.party.seatingNote)
    setGettingHome(freshDraft?.gettingHome ?? data.party.gettingHome)
    setPlus(initialPlus(data))
    setError('')
    setConflict(null)
    if (draftTimer.current !== null) {
      window.clearTimeout(draftTimer.current)
      draftTimer.current = null
    }
    seedRevision.current = data.party.replyRevision
    seedFingerprint.current = fingerprint
    seedSignature.current = ''
    draftBaseline.current = ''
    draftStopped.current = false
  })

  // A refusal clears the moment the guest fixes what it named: the
  // form re-checks a shown refusal against the answers as they now
  // stand on every change, instead of leaving it up until the next
  // send press. Refusals that are not about a field (a closed RSVP)
  // are untouched — refusalStands keeps them.
  useEffect(() => {
    if (!error) return
    const form: RefusalForm = {
      eventIds: data.events.map((event) => event.id),
      mealEventIds: data.events
        .filter((event) => event.asksMeal)
        .map((event) => event.id),
      hasMeals: data.meals.length > 0,
      guests: hosts.map((guest) => ({
        replies: guest.replies,
        meal: guest.meal,
        isChild: guest.isChild,
      })),
      plusOnes: hosts.map((guest) => {
        const draftPlus = plus[guest.id]
        const coming = data.events.some(
          (event) => guest.replies[event.id] === 'attending',
        )
        return {
          bringing: Boolean(draftPlus?.bringing),
          active: coming && canBring(guest.id),
          name: draftPlus?.name ?? '',
          meal: draftPlus?.meal ?? '',
        }
      }),
    }
    if (!refusalStands(error, form)) setError('')
  })

  // One send path for both send buttons: the form's own, and the
  // conflict panel's "replace it with mine", which differs only in
  // the revision it names — the one the reply on file now carries.
  async function sendReply(baseRevision: number): Promise<RunResult> {
    const missing = hosts.find((guest) => {
      const draftPlus = plus[guest.id]
      const coming = data.events.some(
        (event) => guest.replies[event.id] === 'attending',
      )
      if (!draftPlus.bringing || !coming || !canBring(guest.id)) return false
      if (!draftPlus.name.trim()) return true
      return data.meals.length > 0 && !draftPlus.meal
    })
    if (missing) {
      const draftPlus = plus[missing.id]
      const message = draftPlus.name.trim()
        ? `Choose a meal for ${draftPlus.name.trim().split(/\s+/)[0]}.`
        : "Enter the plus-one's name."
      setError(message)
      // The form's own line is the refusal's one display: the button
      // gets no message of its own, so nothing stale can linger
      // under it after the guest fixes the problem.
      return { ok: false, message: '' }
    }
    setError('')
    // The draft pipeline stops and drains before the final save
    // goes out: cancel the queued autosave and wait for any draft
    // save already in flight to land, so the final save is the
    // last write from this form and spends whatever draft landed —
    // a draft save crossing the send could otherwise land after
    // it and reappear over the sent reply (Batch E2).
    draftStopped.current = true
    if (draftTimer.current !== null) {
      window.clearTimeout(draftTimer.current)
      draftTimer.current = null
    }
    await draftChain.current
    const result = await save(patch(true, false, baseRevision))
    if (!result.ok) {
      if ('conflict' in result && result.conflict) {
        // Someone else in the household (or the couple, by hand)
        // got a reply in first. Nothing of this guest's was written
        // over it — they get the reply on file and the choice.
        setConflict({ revision: result.revision, current: result.current })
        return { ok: false, message: '' }
      }
      draftStopped.current = false
      setError(result.error)
      return { ok: false, message: '' }
    }
    // The reply is saved before any email goes out, so a missing
    // confirmation email never turns a sent RSVP into a failure.
    await router.navigate({
      to: '/rsvp/$slug/p/$token/done',
      params: { slug: data.slug, token: data.party.token },
      search: { sent: result.mailed ? '1' : '' },
    })
    return { ok: true, message: 'Sent.' }
  }

  // Once the wedding itself has happened, the reply form is gone: a calm
  // thank-you instead. (After the deadline but before the day, the form
  // stays open — see the notice by the send button.)
  if (data.afterWedding) {
    return (
      <RsvpFrame>
        <RsvpHeader />
        <h1 className="portal-display text-4xl">The wedding has happened</h1>
        <p className="mt-4 text-[var(--text-muted)]">
          {`Thank you for celebrating with ${data.couple}. Replies are closed now — if anything about the day is still on your mind, reach the couple directly.`}
        </p>
        {data.guestPhotos ? (
          <section className="mt-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="portal-display text-2xl">
              Got photos from the day?
            </h2>
            <p className="mt-2 text-[var(--text-muted)]">
              {data.couple} would love to see the day through your eyes.
              {data.photoAlbumUrl
                ? ' Add yours to their guest album — just your name, no app and no sign-up.'
                : ' Use the photo QR code from the wedding to add yours — just your name, no app and no sign-up. The album stays up for a year.'}
            </p>
            {data.photoAlbumUrl ? (
              <a
                href={data.photoAlbumUrl}
                target="_blank"
                rel="noreferrer"
                className={`${rsvpButton} mt-4`}
              >
                Share your photos
              </a>
            ) : null}
          </section>
        ) : null}
        <TheDay moments={data.day} />
      </RsvpFrame>
    )
  }

  // The live summary that replaced the old review screen: what the couple
  // will see, kept current as the guest taps.
  const summary = (() => {
    const meals = new Map<string, number>()
    const diets = new Map<string, number>()
    const songs: string[] = []
    const bump = (map: Map<string, number>, key: string) =>
      map.set(key, (map.get(key) ?? 0) + 1)
    for (const guest of hosts) {
      const coming = data.events.some(
        (event) => guest.replies[event.id] === 'attending',
      )
      if (!coming) continue
      if (guest.meal) bump(meals, guest.meal)
      for (const diet of guest.dietary) bump(diets, diet)
      if (guest.song.trim()) songs.push(guest.song.trim())
      const draft = plus[guest.id]
      if (draft?.bringing && canBring(guest.id)) {
        if (draft.meal) bump(meals, draft.meal)
        for (const diet of draft.dietary) bump(diets, diet)
      }
    }
    const parts: string[] = [`${tally.attending} coming`]
    for (const [meal, count] of meals) parts.push(`${meal} ×${count}`)
    for (const [diet, count] of diets) parts.push(`${diet} ×${count}`)
    if (tally.declined > 0) parts.push(`${tally.declined} can't make it`)
    return { line: parts.join(' · '), songs }
  })()

  function setReply(id: string, eventId: string, status: RsvpStatus) {
    setGuests((current) =>
      current.map((guest) =>
        guest.id === id
          ? { ...guest, replies: { ...guest.replies, [eventId]: status } }
          : guest,
      ),
    )
  }

  return (
    <RsvpFrame hidePhoto>
      <RsvpHeader step="Step 2 of 2" />
      <h1 className="sr-only">{`Invitation for ${data.party.name ?? ''}`}</h1>
      <EnvelopeInvitation
        view={data.invite}
        rememberAs={`${data.slug}:${data.party.token}`}
      >
        <InviteActions view={data.invite} />
        <RegistryCard couple={data.couple} url={data.registryUrl} />
        <div id="reply" className="mt-10 scroll-mt-6">
          <Steps step={2} total={2} />
          <p className="text-xs tracking-[0.16em] text-[var(--text-muted)]">
            REPLYING FOR
          </p>
          <h2 className="portal-display text-4xl">{data.party.name}</h2>
          {canDraft ? (
            <p className="mt-2 text-sm text-[var(--text-faint)]">
              Your answers save as you go — you can close this and pick up where
              you left off.
            </p>
          ) : null}
          <div className="mt-6 grid gap-4">
            {hosts.map((guest) => {
              const coming = data.events.some(
                (event) => guest.replies[event.id] === 'attending',
              )
              const mealEvent = data.events.some(
                (event) =>
                  event.asksMeal && guest.replies[event.id] === 'attending',
              )
              return (
                <article
                  key={guest.id}
                  className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    {guest.isPlusOne ? (
                      <input
                        className={rsvpField}
                        aria-label="Plus-one name"
                        value={`${guest.firstName} ${guest.lastName}`.trim()}
                        onChange={(event) => {
                          const parts = event.target.value.trim().split(/\s+/)
                          const firstName = parts[0] ?? ''
                          const lastName = parts.slice(1).join(' ')
                          setGuests((current) =>
                            current.map((item) =>
                              item.id === guest.id
                                ? { ...item, firstName, lastName }
                                : item,
                            ),
                          )
                        }}
                      />
                    ) : (
                      <h2 className="text-xl font-semibold">
                        {`${guest.firstName ?? ''} ${guest.lastName ?? ''}`}
                      </h2>
                    )}
                    {guest.isChild ? (
                      <span className="rounded-full bg-amber-900/60 px-2 py-1 text-xs text-amber-200 [.light_&]:bg-amber-100 [.light_&]:text-amber-900">
                        Child
                      </span>
                    ) : null}
                    {guest.isPlusOne ? (
                      <span className="rounded-full bg-[var(--pink-tint)] px-2 py-1 text-xs text-[var(--pink-soft)]">
                        Plus-one
                      </span>
                    ) : null}
                  </div>
                  {data.events.map((event) => (
                    <fieldset key={event.id} className="mt-4">
                      <legend className="text-sm text-[var(--text-muted)]">
                        <span className="font-semibold text-[var(--text)]">
                          {event.name}
                        </span>
                        {eventWhen(event) ? (
                          <span className="block">{eventWhen(event)}</span>
                        ) : null}
                      </legend>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          aria-pressed={guest.replies[event.id] === 'attending'}
                          className={choiceClass(
                            guest.replies[event.id] === 'attending',
                          )}
                          onClick={() =>
                            setReply(guest.id, event.id, 'attending')
                          }
                        >
                          Attending
                        </button>
                        <button
                          type="button"
                          aria-pressed={guest.replies[event.id] === 'declined'}
                          className={choiceClass(
                            guest.replies[event.id] === 'declined',
                            true,
                          )}
                          onClick={() =>
                            setReply(guest.id, event.id, 'declined')
                          }
                        >
                          Can&apos;t make it
                        </button>
                      </div>
                    </fieldset>
                  ))}
                  {mealEvent && !guest.isChild ? (
                    <fieldset className="mt-4">
                      <legend className="text-sm text-[var(--text-muted)]">
                        Meal
                      </legend>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {adultMealOptions(data.meals).map((meal) => {
                          const on = guest.meal === meal
                          return (
                            <button
                              key={meal}
                              type="button"
                              aria-pressed={on}
                              className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                              onClick={() =>
                                setGuests((current) =>
                                  current.map((item) =>
                                    item.id === guest.id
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
                      <fieldset className="mt-4">
                        <legend className="text-sm text-[var(--text-muted)]">
                          Dietary preference
                        </legend>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {data.dietary
                            .filter(
                              (diet) => !data.dietaryAllergies.includes(diet),
                            )
                            .map((diet) => {
                              const on = guest.dietary.includes(diet)
                              return (
                                <button
                                  key={diet}
                                  type="button"
                                  aria-pressed={on}
                                  className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                                  onClick={() =>
                                    setGuests((current) =>
                                      current.map((item) =>
                                        item.id === guest.id
                                          ? {
                                              ...item,
                                              dietary: on
                                                ? item.dietary.filter(
                                                    (name) => name !== diet,
                                                  )
                                                : [...item.dietary, diet],
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                >
                                  {diet}
                                </button>
                              )
                            })}
                        </div>
                      </fieldset>
                      <fieldset className="mt-4">
                        <legend className="text-sm text-[var(--text-muted)]">
                          Allergies
                        </legend>
                        {data.dietaryAllergies.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {data.dietary
                              .filter((diet) =>
                                data.dietaryAllergies.includes(diet),
                              )
                              .map((diet) => {
                                const on = guest.dietary.includes(diet)
                                return (
                                  <button
                                    key={diet}
                                    type="button"
                                    aria-pressed={on}
                                    className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                                    onClick={() =>
                                      setGuests((current) =>
                                        current.map((item) =>
                                          item.id === guest.id
                                            ? {
                                                ...item,
                                                dietary: on
                                                  ? item.dietary.filter(
                                                      (name) => name !== diet,
                                                    )
                                                  : [...item.dietary, diet],
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                  >
                                    {diet}
                                  </button>
                                )
                              })}
                          </div>
                        ) : null}
                        <label
                          className="mt-3 block text-sm text-[var(--text-muted)]"
                          htmlFor={`${guest.id}-note`}
                        >
                          Tell the caterer about any allergies — every allergy
                          is treated as serious.
                        </label>
                        <textarea
                          id={`${guest.id}-note`}
                          className={`${rsvpField} mt-2 min-h-20 py-3`}
                          value={guest.dietaryNote}
                          onChange={(event) =>
                            setGuests((current) =>
                              current.map((item) =>
                                item.id === guest.id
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
                  {coming && data.song ? (
                    <div className="mt-4">
                      <Field
                        id={`${guest.id}-song`}
                        label="What song gets you on the dance floor?"
                      >
                        <input
                          id={`${guest.id}-song`}
                          className={rsvpField}
                          placeholder="Song – Artist"
                          value={guest.song}
                          onChange={(event) =>
                            setGuests((current) =>
                              current.map((item) =>
                                item.id === guest.id
                                  ? { ...item, song: event.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </Field>
                    </div>
                  ) : null}
                  {coming && canBring(guest.id) ? (
                    <PlusOneFields
                      hostId={guest.id}
                      draft={
                        plus[guest.id] ?? {
                          bringing: false,
                          name: '',
                          meal: '',
                          dietary: [],
                          dietaryNote: '',
                          id: '',
                        }
                      }
                      meals={data.meals}
                      preferences={data.dietary.filter(
                        (diet) => !data.dietaryAllergies.includes(diet),
                      )}
                      onChange={(draft) =>
                        setPlus((current) => ({
                          ...current,
                          [guest.id]: draft,
                        }))
                      }
                    />
                  ) : null}
                </article>
              )
            })}
          </div>
          <div className="mt-6 grid gap-4">
            <Field
              id="confirm-email"
              label="Email for a confirmation (optional)"
            >
              <input
                id="confirm-email"
                type="email"
                autoComplete="email"
                className={rsvpField}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field id="couple-note" label="Note to the couple (optional)">
              <input
                id="couple-note"
                className={rsvpField}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
          </div>
          {tally.attending > 0 ? (
            <div className="mt-6 grid gap-4">
              <div>
                <Field
                  id="seating-note"
                  label="Anything about seating? (optional)"
                >
                  <textarea
                    id="seating-note"
                    className={`${rsvpField} min-h-20 py-3`}
                    placeholder="Away from the speakers, near an exit, step-free access — anything that helps."
                    value={seatingNote}
                    onChange={(event) => setSeatingNote(event.target.value)}
                  />
                </Field>
              </div>
              <fieldset>
                <legend className="text-sm text-[var(--text-muted)]">
                  How are you getting home? (optional)
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {GETTING_HOME_OPTIONS.map((option) => {
                    const on = gettingHome === option
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={on}
                        className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                        onClick={() => setGettingHome(on ? '' : option)}
                      >
                        {option}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            </div>
          ) : null}
          {error ? (
            <p className="mt-4 text-sm text-[var(--pink-soft)]" role="alert">
              {error}
            </p>
          ) : null}
          <div
            aria-live="polite"
            className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
          >
            <p className="font-semibold">{summary.line}</p>
            {summary.songs.length > 0 ? (
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {summary.songs.length === 1
                  ? `Song: ${summary.songs[0]}`
                  : `Songs: ${summary.songs.join(' · ')}`}
              </p>
            ) : null}
          </div>
          {data.pastDeadline ? (
            <p
              className="mt-4 rounded-2xl border border-amber-400/60 px-4 py-3 text-sm"
              role="status"
            >
              {`The reply deadline (${data.deadline || 'the date on the invitation'}) has passed. You can still send your reply — the couple will see that it came in late.`}
            </p>
          ) : null}
          {conflict ? (
            <section
              className="mt-5 rounded-3xl border border-amber-400/60 bg-[var(--surface)] px-4 py-4"
              role="alert"
            >
              <h3 className="text-lg font-semibold">
                A reply is already in for your party
              </h3>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                While you were filling this in, a reply was sent for your party
                — by someone else in your household, or marked by the couple
                from a phone call or a paper card. Here is the reply on file:
              </p>
              <ul className="mt-3 grid gap-1.5 text-sm">
                {conflict.current.map((line, index) => (
                  <li
                    key={index}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="font-medium">{line.name}</span>
                    <span className="text-right text-[var(--text-muted)]">
                      {line.detail}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid gap-2">
                <ActionButton
                  className={rsvpButton}
                  wrapperClassName="grid"
                  busy="Sending…"
                  done="Sent"
                  surface="dark"
                  onRun={() => sendReply(conflict.revision)}
                >
                  Replace it with my answers
                </ActionButton>
                <button
                  type="button"
                  className={rsvpGhost}
                  onClick={() => window.location.reload()}
                >
                  Keep the reply on file
                </button>
              </div>
              <p className="mt-2 text-sm text-[var(--text-faint)]">
                If you replace it, the couple sees your answers instead.
              </p>
            </section>
          ) : null}
          <ActionButton
            className={`${rsvpButton} mt-3`}
            wrapperClassName="grid"
            busy="Sending…"
            done="Sent"
            surface="dark"
            disabled={data.locked}
            disabledHint="Replies are closed."
            onRun={() => sendReply(seedRevision.current)}
          >
            Send replies
          </ActionButton>
          <p className="mt-3 text-center text-sm text-[var(--text-faint)]">
            {data.pastDeadline
              ? 'Changed your mind? You can still update your answers here — the couple sees every change.'
              : `Changed your mind? You can update your answers until ${data.deadline || 'the deadline'} — just open this link again.`}
          </p>
          {data.showContact && data.contactPhone ? (
            <p className="mt-2 text-center text-sm text-[var(--text-faint)]">
              {`Stuck? Text ${data.contactName} at ${data.contactPhone}.`}
            </p>
          ) : null}
          <TheDay moments={data.day} />
        </div>
      </EnvelopeInvitation>
    </RsvpFrame>
  )
}

type PlusDraft = {
  bringing: boolean
  name: string
  meal: string
  dietary: string[]
  dietaryNote: string
  id: string
}

/**
 * The identity of the payload a form mount was seeded with. The
 * party record is everything the form's starting state derives
 * from — the saved answers, the guest's own draft over them, the
 * party's email and notes, the revision — so its serialized shape
 * changing under a mounted form means the record has moved past
 * the seed (Batch E3).
 */
function partyFingerprint(data: HouseholdData): string {
  return JSON.stringify(data.party)
}

/**
 * The form's starting guests: the party's saved answers, with the
 * guest's own unsent draft laid over them when there is one — the
 * draft is the newer work, so its answers win field by field.
 */
function initialGuests(data: HouseholdData) {
  const draft = data.party.draft
  if (!draft) return data.party.guests
  return data.party.guests.map((guest) => {
    const saved = draft.guests.find((item) => item.id === guest.id)
    if (!saved) return guest
    return {
      ...guest,
      replies: { ...saved.replies },
      meal: saved.meal,
      dietary: [...saved.dietary],
      dietaryNote: saved.dietaryNote,
      song: saved.song,
    }
  })
}

function initialPlus(data: HouseholdData): Record<string, PlusDraft> {
  const hosts = data.party.guests.filter((guest) => !guest.isPlusOne)
  // A saved draft is the guest's latest form state, plus-ones
  // included: a host the draft does not name is not bringing one.
  if (data.party.draft) {
    const state: Record<string, PlusDraft> = {}
    for (const host of hosts) {
      const extra = data.party.draft.plusOnes.find(
        (item) => item.hostId === host.id,
      )
      state[host.id] = extra
        ? {
            bringing: true,
            name: extra.name,
            meal: extra.meal,
            dietary: [...(extra.dietary ?? [])],
            dietaryNote: extra.dietaryNote,
            id: extra.id,
          }
        : {
            bringing: false,
            name: '',
            meal: '',
            dietary: [],
            dietaryNote: '',
            id: '',
          }
    }
    return state
  }
  const extras = data.party.guests.filter((guest) => guest.isPlusOne)
  const legacy =
    !hosts.some((guest) => guest.plusOneAllowed) && data.party.plusOneAllowed
  const first = hosts[0]?.id
  const state: Record<string, PlusDraft> = {}
  for (const host of hosts) {
    const existing =
      extras.find((guest) => guest.plusOneOf === host.id) ??
      (legacy && host.id === first
        ? extras.find((guest) => !guest.plusOneOf)
        : undefined)
    state[host.id] = existing
      ? {
          bringing: true,
          name: `${existing.firstName} ${existing.lastName}`.trim(),
          meal: existing.meal,
          dietary: [...existing.dietary],
          dietaryNote: existing.dietaryNote,
          id: existing.id,
        }
      : {
          bringing: false,
          name: '',
          meal: '',
          dietary: [],
          dietaryNote: '',
          id: '',
        }
  }
  return state
}

function PlusOneFields({
  hostId,
  draft,
  meals,
  preferences,
  onChange,
}: {
  hostId: string
  draft: PlusDraft
  meals: string[]
  /** The couple's dietary-preference pills — the same field a named guest gets. */
  preferences: string[]
  onChange: (draft: PlusDraft) => void
}) {
  return (
    <div className="mt-4 rounded-2xl border border-[var(--border)] p-3">
      <p className="text-sm font-semibold">Bringing a plus-one?</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={draft.bringing}
          className={choiceClass(draft.bringing)}
          onClick={() => onChange({ ...draft, bringing: true })}
        >
          Yes
        </button>
        <button
          type="button"
          aria-pressed={!draft.bringing}
          className={choiceClass(!draft.bringing, true)}
          onClick={() => onChange({ ...draft, bringing: false })}
        >
          No
        </button>
      </div>
      {draft.bringing ? (
        <div className="mt-3 grid gap-3">
          <Field id={`${hostId}-plus-name`} label="Plus-one's name">
            <input
              id={`${hostId}-plus-name`}
              className={rsvpField}
              value={draft.name}
              onChange={(event) =>
                onChange({ ...draft, name: event.target.value })
              }
            />
          </Field>
          {meals.length > 0 ? (
            <fieldset>
              <legend className="text-sm text-[var(--text-muted)]">Meal</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {adultMealOptions(meals).map((meal) => {
                  const on = draft.meal === meal
                  return (
                    <button
                      key={meal}
                      type="button"
                      aria-pressed={on}
                      className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                      onClick={() =>
                        onChange({ ...draft, meal: on ? '' : meal })
                      }
                    >
                      {meal}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ) : null}
          {preferences.length > 0 ? (
            <fieldset>
              <legend className="text-sm text-[var(--text-muted)]">
                Dietary preference
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {preferences.map((diet) => {
                  const on = draft.dietary.includes(diet)
                  return (
                    <button
                      key={diet}
                      type="button"
                      aria-pressed={on}
                      className={`min-h-11 rounded-full border px-3 text-sm ${on ? 'border-[var(--pink)] text-[var(--pink-soft)]' : 'border-[var(--border-strong)] text-[var(--text-muted)]'}`}
                      onClick={() =>
                        onChange({
                          ...draft,
                          dietary: on
                            ? draft.dietary.filter((name) => name !== diet)
                            : [...draft.dietary, diet],
                        })
                      }
                    >
                      {diet}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ) : null}
          <label
            className="text-sm text-[var(--text-muted)]"
            htmlFor={`${hostId}-plus-note`}
          >
            Allergies — every allergy is treated as serious
          </label>
          <textarea
            id={`${hostId}-plus-note`}
            className={`${rsvpField} min-h-20 py-3`}
            value={draft.dietaryNote}
            onChange={(event) =>
              onChange({ ...draft, dietaryNote: event.target.value })
            }
          />
        </div>
      ) : null}
    </div>
  )
}

function choiceClass(on: boolean, decline = false) {
  const base = 'min-h-12 rounded-2xl border text-sm font-semibold transition'
  if (!on) {
    return `${base} border-[var(--border-strong)] text-[var(--text-muted)]`
  }
  if (decline) {
    return `${base} border-rose-400 bg-rose-400/15 text-rose-200 [.light_&]:text-rose-800`
  }
  return `${base} border-emerald-400 bg-emerald-400/15 text-emerald-200 [.light_&]:text-emerald-800`
}

export function ReplyDone({
  data,
  sent,
}: {
  data: HouseholdData
  sent: boolean
}) {
  const calendar = useServerFn(getRsvpCalendar)
  const tally = tallyGuests(data.events, data.party.guests)
  const songs = data.party.guests.filter((guest) => guest.song).length
  // No venue or address on the record means no map button at all —
  // never a link with an empty search.
  const maps = mapLink({ venue: data.venue, address: data.address })
  return (
    <RsvpFrame>
      <RsvpHeader />
      <div className="mx-auto mt-6 grid h-16 w-16 place-items-center rounded-full border border-emerald-400 text-2xl text-emerald-300 [.light_&]:text-emerald-700">
        ✓
      </div>
      <h1 className="portal-display mt-4 text-center text-4xl">
        You&apos;re on the list!
      </h1>
      <p className="mt-3 text-center text-[var(--text-muted)]">
        {`Thanks, ${data.party.guests[0]?.firstName || 'there'}. ${data.couple ?? ''} will see your reply right away.`}
        {sent && data.party.email
          ? ` A copy is on its way to ${data.party.email}.`
          : ''}
      </p>
      <section className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="text-lg font-semibold">{`${tally.attending ?? ''} attending`}</p>
        <p className="text-sm text-[var(--text-muted)]">
          {tally.declined} can&apos;t make it
          {songs > 0
            ? ` · ${songs} song request${songs === 1 ? '' : 's'} for DJ Piper P`
            : ''}
        </p>
      </section>
      <div className={`mt-4 grid gap-2 ${maps ? 'grid-cols-2' : ''}`}>
        <button
          type="button"
          className={rsvpGhost}
          onClick={() => {
            void calendar({
              data: { slug: data.slug, token: data.party.token },
            }).then((body) => {
              if (body) downloadText('wedding.ics', body, 'text/calendar')
            })
          }}
        >
          Add to calendar
        </button>
        {maps ? (
          <a
            className={rsvpGhost}
            href={maps}
            target="_blank"
            rel="noopener noreferrer"
          >
            Map &amp; directions
          </a>
        ) : null}
      </div>
      <Link
        to="/rsvp/$slug/p/$token"
        params={{ slug: data.slug, token: data.party.token }}
        className={`${rsvpGhost} mt-2`}
      >
        Change my reply
      </Link>
      <p className="mt-4 text-center text-sm text-[var(--text-faint)]">
        {sent
          ? 'The email also has a private link to change your reply later — no searching needed.'
          : 'To change your reply later, find your name on the invitation again, or keep this page.'}
      </p>
      <TheDay moments={data.day} />
    </RsvpFrame>
  )
}

/** "Sunday, June 13 · 9:00 AM · Brantford Golf" under an event's name. */
function eventWhen(event: {
  dateLabel?: string
  time: string
  location: string
}): string {
  return [event.dateLabel, event.time, event.location]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' · ')
}
