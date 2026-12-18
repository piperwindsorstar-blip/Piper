import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import {
  applyCoupleReply,
  applyHousehold,
  catererCsv,
  overviewStats,
  parseWedding,
  replyOnFileLines,
  restoreHandMark,
} from './model.ts'
import type { HouseholdPatch, RsvpParty, RsvpWedding } from './model.ts'

/**
 * Pass E (Dec 17, 2026): the guest household form keeps a draft and
 * can no longer be silently overwritten by a second sender.
 *
 * Claim 17: the form used to save only on "Send replies" — a guest
 * who filled half of it and closed the tab lost everything. A draft
 * autosave now keeps the answers on the party as a draft: not a
 * reply, no status, no counts, no stamps, no revision.
 *
 * Claim 18: two people in one household sending from two phones
 * used to replace each other's reply wholesale. The party now
 * carries a reply revision; a final send names the revision it was
 * filled in against, and a stale one is refused with the reply on
 * file instead of overwriting it.
 *
 * Batch E (Dec 17, 2026) — Claim 19: a guest EDITING a reply
 * already on file used to get no autosave at all: the draft path
 * stopped at the first reply, so an edit in progress lived only in
 * the open tab. Martin's ruling: edits stay drafts until Send,
 * same as a new reply. A draft save now lands on a replied party
 * too, as an edit-draft over the confirmed reply — the confirmed
 * reply, its counts and its stamps do not move, and no email goes
 * out, until the guest presses Send and the edit is promoted.
 */

const NOW = '2026-10-11T23:00:00.000Z'
const STATS_AT = Date.parse(NOW)

function thompson(wedding: RsvpWedding): RsvpParty {
  const party = wedding.parties.find((item) => item.id === 'thompson')
  assert.ok(party)
  return party
}

function patch(overrides: Partial<HouseholdPatch> = {}): HouseholdPatch {
  return {
    email: 'william@example.com',
    note: '',
    seatingNote: '',
    gettingHome: '',
    final: true,
    today: '2026-10-11',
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
    plusOnes: [],
    ...overrides,
  }
}

describe('a draft save is not a reply', () => {
  it('stores the answers as a draft and changes nothing else', () => {
    const wedding = sampleWedding()
    const before = structuredClone(thompson(wedding))
    const statsBefore = overviewStats(wedding, STATS_AT)
    const result = applyHousehold(
      wedding,
      'thompson',
      patch({
        draft: true,
        final: false,
        email: 'bill@example.com',
        note: 'Half done',
        guests: [
          {
            id: 'william',
            replies: { ceremony: 'attending' },
            meal: 'Wild salmon',
            dietary: [],
            dietaryNote: '',
            song: 'September – Earth, Wind & Fire',
            plusOneName: '',
          },
        ],
      }),
    )
    assert.ok(result.ok)
    const party = thompson(result.wedding)
    // The draft holds the in-progress answers…
    assert.equal(party.draftReply?.email, 'bill@example.com')
    assert.equal(party.draftReply?.note, 'Half done')
    assert.equal(party.draftReply?.guests[0]?.meal, 'Wild salmon')
    assert.equal(party.draftReply?.guests[0]?.replies.ceremony, 'attending')
    // …and nothing else moved: the stored guests, the party's own
    // email and note, every stamp, and the revision are untouched.
    assert.deepEqual(party.guests, before.guests)
    assert.equal(party.email, before.email)
    assert.equal(party.note, before.note)
    assert.equal(party.lastRepliedAt, '')
    assert.equal(party.lateReplyAt, '')
    assert.equal(party.phoneReply, false)
    assert.equal(party.replyRevision, 0)
    assert.deepEqual(overviewStats(result.wedding, STATS_AT), statsBefore)
    // The draft survives a save/load round trip.
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(result.wedding)),
      result.wedding.slug,
    )
    assert.ok(parsed)
    assert.equal(thompson(parsed).draftReply?.note, 'Half done')
    assert.equal(thompson(parsed).replyRevision, 0)
  })

  it('stamps nothing even after the deadline', () => {
    const result = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ draft: true, final: false, today: '2027-05-09' }),
    )
    assert.ok(result.ok)
    const party = thompson(result.wedding)
    assert.equal(party.lastRepliedAt, '')
    assert.equal(party.lateReplyAt, '')
    assert.ok(party.draftReply)
  })

  it('a draft autosave after a reply landed is kept as an edit-draft (Batch E)', () => {
    const sent = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(sent.ok)
    const landedGuests = JSON.stringify(thompson(sent.wedding).guests)
    const editDraft = applyHousehold(
      sent.wedding,
      'thompson',
      patch({ draft: true, final: false, note: 'Changing my mind' }),
    )
    assert.ok(editDraft.ok)
    const party = thompson(editDraft.wedding)
    // The edit is on file as a draft…
    assert.equal(party.draftReply?.note, 'Changing my mind')
    // …and the reply it edits stands exactly as sent: same guests,
    // same stamps, same revision.
    assert.equal(JSON.stringify(party.guests), landedGuests)
    assert.equal(party.replyRevision, 1)
    assert.equal(party.lastRepliedAt, NOW)
  })

  it('a final send clears the draft and moves the revision', () => {
    const drafted = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ draft: true, final: false, note: 'Half done' }),
    )
    assert.ok(drafted.ok)
    const sent = applyHousehold(
      drafted.wedding,
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(sent.ok)
    const party = thompson(sent.wedding)
    assert.equal(party.draftReply, null)
    assert.equal(party.replyRevision, 1)
    assert.equal(party.lastRepliedAt, NOW)
  })
})

describe('two household members, one reply', () => {
  it('refuses the stale send and hands back the reply on file, byte-intact', () => {
    const first = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(first.ok)
    const landedGuests = JSON.stringify(thompson(first.wedding).guests)
    // The second phone still holds the form as loaded (revision 0)
    // and answers differently: declined, no dinner.
    const stale = applyHousehold(
      first.wedding,
      'thompson',
      patch({
        baseRevision: 0,
        guests: [
          {
            id: 'william',
            replies: { ceremony: 'declined' },
            meal: '',
            dietary: [],
            dietaryNote: '',
            song: '',
            plusOneName: '',
          },
        ],
      }),
    )
    assert.equal(stale.ok, false)
    if (stale.ok || !('conflict' in stale)) assert.fail('expected a conflict')
    assert.equal(stale.error, 'A reply for your party is already in.')
    assert.equal(stale.party.replyRevision, 1)
    // The summary the guest is shown is the first sender's reply.
    assert.deepEqual(replyOnFileLines(stale.party), [
      { name: 'William Thompson', detail: 'Attending · Prime rib' },
    ])
    // And the reply on file is exactly the first sender's, untouched.
    assert.equal(JSON.stringify(thompson(first.wedding).guests), landedGuests)
    assert.equal(thompson(first.wedding).replyRevision, 1)
  })

  it('replace it with mine: a send naming the current revision lands', () => {
    const first = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(first.ok)
    const replaced = applyHousehold(
      first.wedding,
      'thompson',
      patch({
        baseRevision: 1,
        guests: [
          {
            id: 'william',
            replies: { ceremony: 'declined' },
            meal: '',
            dietary: [],
            dietaryNote: '',
            song: '',
            plusOneName: '',
          },
        ],
      }),
    )
    assert.ok(replaced.ok)
    const party = thompson(replaced.wedding)
    assert.equal(party.replyRevision, 2)
    assert.equal(party.guests[0]?.replies.ceremony, 'declined')
    assert.equal(party.lastRepliedAt, NOW)
  })

  it('a send that names no revision still lands, the way older clients always did', () => {
    const first = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(first.ok)
    const unchecked = applyHousehold(first.wedding, 'thompson', patch())
    assert.ok(unchecked.ok)
    assert.equal(thompson(unchecked.wedding).replyRevision, 2)
  })

  it('draft saves never move the revision, even between two senders', () => {
    const drafted = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ draft: true, final: false }),
    )
    assert.ok(drafted.ok)
    const sent = applyHousehold(
      drafted.wedding,
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(sent.ok)
    assert.equal(thompson(sent.wedding).replyRevision, 1)
  })
})

describe('the revision follows the couple’s hand-marks too', () => {
  it('a hand-mark moves the revision, spends the draft, and a stale guest send conflicts', () => {
    const drafted = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ draft: true, final: false, note: 'Half done' }),
    )
    assert.ok(drafted.ok)
    const marked = applyCoupleReply(
      drafted.wedding,
      'thompson',
      [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
        },
      ],
      NOW,
    )
    assert.ok(marked.ok)
    assert.equal(marked.party.replyRevision, 1)
    assert.equal(marked.party.draftReply, null)
    assert.equal(marked.party.phoneReply, true)
    // The guest's still-open form (loaded at revision 0) is refused…
    const stale = applyHousehold(
      marked.wedding,
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.equal(stale.ok, false)
    // …and a send that names the mark's revision replaces it the
    // way a guest reply always replaced a hand-mark, snapshot kept.
    const sent = applyHousehold(
      marked.wedding,
      'thompson',
      patch({ baseRevision: 1 }),
    )
    assert.ok(sent.ok)
    assert.equal(sent.party.replyRevision, 2)
    assert.equal(sent.party.phoneReply, false)
    assert.ok(sent.party.handMarkSnapshot)
  })

  it('clearing a hand-mark back to waiting does not move the revision', () => {
    const marked = applyCoupleReply(
      sampleWedding(),
      'thompson',
      [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
        },
      ],
      NOW,
    )
    assert.ok(marked.ok)
    const cleared = applyCoupleReply(
      marked.wedding,
      'thompson',
      [{ id: 'william', replies: {}, meal: '' }],
      NOW,
    )
    assert.ok(cleared.ok)
    assert.equal(cleared.party.lastRepliedAt, '')
    assert.equal(cleared.party.phoneReply, false)
    assert.equal(cleared.party.replyRevision, 1)
  })

  it('putting a hand-mark back moves the revision again', () => {
    const marked = applyCoupleReply(
      sampleWedding(),
      'thompson',
      [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Prime rib',
        },
      ],
      NOW,
    )
    assert.ok(marked.ok)
    const sent = applyHousehold(
      marked.wedding,
      'thompson',
      patch({ baseRevision: 1 }),
    )
    assert.ok(sent.ok)
    const restored = restoreHandMark(sent.wedding, 'thompson')
    assert.ok(restored.ok)
    const party = thompson(restored.wedding)
    assert.equal(party.replyRevision, 3)
    assert.equal(party.phoneReply, true)
  })
})

describe('the handler keeps the post-wedding refusal ahead of both new paths', () => {
  const functionsSource = readFileSync(
    new URL('./rsvp.functions.ts', import.meta.url),
    'utf8',
  )
  const handler = functionsSource.slice(
    functionsSource.indexOf('export const saveHouseholdReply'),
    functionsSource.indexOf('export const getRsvpCalendar'),
  )

  it('refuses after the wedding before any patch is applied', () => {
    const refusal = handler.indexOf(
      "rsvpPhase(wedding, torontoToday()) === 'after'",
    )
    const applied = handler.indexOf('applyHousehold(fresh, token, patch)')
    assert.ok(refusal > -1 && applied > -1)
    assert.ok(refusal < applied)
  })

  it('a landed draft returns before any email is sent', () => {
    const draftReturn = handler.indexOf('if (patch.draft)')
    const firstEmail = handler.indexOf('sendRsvpEmail')
    assert.ok(draftReturn > -1 && firstEmail > -1)
    assert.ok(draftReturn < firstEmail)
  })

  it('the payload carries the revision and the draft to the form', () => {
    assert.ok(functionsSource.includes('replyRevision: party.replyRevision'))
    assert.ok(functionsSource.includes('draft: party.draftReply'))
  })
})

describe('Batch E: an edit to a sent reply autosaves as a draft', () => {
  const EDIT_NOW = '2026-10-12T15:30:00.000Z'
  const editPatch = (overrides: Partial<HouseholdPatch> = {}) =>
    patch({
      draft: true,
      final: false,
      now: EDIT_NOW,
      note: 'Edited note',
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal: 'Wild salmon',
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
      ...overrides,
    })

  function repliedWedding() {
    const sent = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(sent.ok)
    return sent.wedding
  }

  it('stores the edit as a draft over the confirmed reply, which does not move', () => {
    const wedding = repliedWedding()
    const before = thompson(wedding)
    const statsBefore = overviewStats(wedding, STATS_AT)
    const csvBefore = catererCsv(wedding)
    const result = applyHousehold(wedding, 'thompson', editPatch())
    assert.ok(result.ok)
    const party = thompson(result.wedding)
    // The draft carries the edit…
    assert.equal(party.draftReply?.note, 'Edited note')
    assert.equal(party.draftReply?.guests[0]?.meal, 'Wild salmon')
    // …while the confirmed reply is byte-for-byte the one that was
    // sent: guests, party fields, stamps and revision all stand.
    assert.deepEqual(party.guests, before.guests)
    assert.equal(party.email, before.email)
    assert.equal(party.note, before.note)
    assert.equal(party.lastRepliedAt, NOW)
    assert.equal(party.replyRevision, 1)
    // And no couple-facing surface can see the edit yet: the
    // counts and the caterer sheet still read the sent reply
    // (Prime rib), not the draft's Wild salmon.
    assert.deepEqual(overviewStats(result.wedding, STATS_AT), statsBefore)
    assert.equal(catererCsv(result.wedding), csvBefore)
    assert.match(csvBefore, /Prime rib/)
    // The draft survives a save/load round trip.
    const parsed = parseWedding(
      JSON.parse(JSON.stringify(result.wedding)),
      result.wedding.slug,
    )
    assert.ok(parsed)
    assert.equal(thompson(parsed).draftReply?.note, 'Edited note')
  })

  it('a second edit-draft save updates the draft, not the reply', () => {
    const first = applyHousehold(repliedWedding(), 'thompson', editPatch())
    assert.ok(first.ok)
    const second = applyHousehold(
      first.wedding,
      'thompson',
      editPatch({ note: 'Edited again' }),
    )
    assert.ok(second.ok)
    const party = thompson(second.wedding)
    assert.equal(party.draftReply?.note, 'Edited again')
    assert.equal(party.guests[0]?.meal, 'Prime rib')
    assert.equal(party.replyRevision, 1)
    assert.equal(party.lastRepliedAt, NOW)
  })

  it('Send promotes the edit: the reply becomes it and the draft clears', () => {
    const drafted = applyHousehold(repliedWedding(), 'thompson', editPatch())
    assert.ok(drafted.ok)
    const sent = applyHousehold(
      drafted.wedding,
      'thompson',
      patch({
        baseRevision: 1,
        now: EDIT_NOW,
        note: 'Edited note',
        guests: [
          {
            id: 'william',
            replies: { ceremony: 'attending' },
            meal: 'Wild salmon',
            dietary: [],
            dietaryNote: '',
            song: '',
            plusOneName: '',
          },
        ],
      }),
    )
    assert.ok(sent.ok)
    const party = thompson(sent.wedding)
    assert.equal(party.guests[0]?.meal, 'Wild salmon')
    assert.equal(party.note, 'Edited note')
    assert.equal(party.draftReply, null)
    assert.equal(party.replyRevision, 2)
    assert.equal(party.lastRepliedAt, EDIT_NOW)
  })

  it('the conflict panel still fires in the edit case: the couple marked meanwhile', () => {
    // The guest opens the reply (revision 1), starts editing, and
    // the draft autosaves over the reply on file.
    const drafted = applyHousehold(repliedWedding(), 'thompson', editPatch())
    assert.ok(drafted.ok)
    // The couple then marks the party by hand from a phone call:
    // the revision moves and the guest's draft is spent.
    const marked = applyCoupleReply(
      drafted.wedding,
      'thompson',
      [
        {
          id: 'william',
          replies: { ceremony: 'declined' },
          meal: '',
        },
      ],
      EDIT_NOW,
    )
    assert.ok(marked.ok)
    assert.equal(marked.party.replyRevision, 2)
    assert.equal(marked.party.draftReply, null)
    // The guest's Send still names the revision their form loaded
    // (1): refused, with the reply now on file handed back for the
    // panel — the couple's mark is what they would be replacing.
    const stale = applyHousehold(
      marked.wedding,
      'thompson',
      patch({ baseRevision: 1, now: EDIT_NOW }),
    )
    assert.equal(stale.ok, false)
    if (stale.ok || !('conflict' in stale)) assert.fail('expected a conflict')
    assert.equal(stale.party.replyRevision, 2)
    assert.deepEqual(replyOnFileLines(stale.party), [
      { name: 'William Thompson', detail: "Can't make it" },
    ])
    // Nothing of the guest's was written over the couple's mark.
    assert.equal(
      thompson(marked.wedding).guests[0]?.replies.ceremony,
      'declined',
    )
    assert.equal(thompson(marked.wedding).replyRevision, 2)
  })

  it('the form autosaves edits too: canDraft no longer stops at a reply on file', () => {
    const formSource = readFileSync(
      new URL('../../components/rsvp/household.tsx', import.meta.url),
      'utf8',
    )
    assert.ok(formSource.includes('const canDraft = !data.locked'))
    assert.ok(!formSource.includes('!data.party.lastRepliedAt && !data.locked'))
    // The save-as-you-go line rides the same gate, so it now shows
    // on the edit form as well — and stays off a locked wedding,
    // where the handler refuses every patch, drafts included,
    // before any of them is applied (pinned above).
    assert.match(
      formSource,
      /\{canDraft \? \(\s*<p[^>]*>\s*Your answers save as you go/,
    )
  })
})

describe('Batch E2: a draft written before a send cannot reappear over it', () => {
  // The defect (live on the test wedding, Dec 17, 2026): a guest
  // edited a sent reply (Chicken → Vegetarian), the edit autosaved
  // as a draft, they changed it back and pressed Send — the reply
  // on file became Chicken and the send stamped, yet the form kept
  // reopening on Vegetarian. A draft save initiated BEFORE the send
  // (in flight or queued behind the form's debounce while the send
  // — with its two emails — was still travelling) landed AFTER it,
  // on the fresh post-send record, and resurrected the pre-send
  // draft over the just-sent reply. Before Batch E the draft
  // branch dropped any draft over a reply on file, which made the
  // race harmless; Batch E let edit-drafts land and took the guard
  // with it. The restored rule is narrower: a draft written
  // against the CURRENT reply revision is a genuine edit and
  // lands; a draft naming an older revision than the reply now on
  // file was written before that reply landed and is dropped.
  const SEND_NOW = '2026-10-12T16:00:00.000Z'

  function repliedWedding() {
    const sent = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(sent.ok)
    return sent.wedding
  }

  const draftPatch = (meal: string, baseRevision?: number): HouseholdPatch =>
    patch({
      draft: true,
      final: false,
      baseRevision,
      now: SEND_NOW,
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal,
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
    })

  const finalPatch = (meal: string, baseRevision?: number): HouseholdPatch =>
    patch({
      baseRevision,
      now: SEND_NOW,
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal,
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
    })

  it('the reported sequence: edit-draft, change back, Send — a late copy of the edit-draft is dropped', () => {
    // Confirmed reply on file: Prime rib, revision 1.
    const wedding = repliedWedding()
    // The guest edits to Wild salmon; the edit autosaves as a draft
    // written against revision 1.
    const drafted = applyHousehold(
      wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.ok(drafted.ok)
    assert.equal(
      thompson(drafted.wedding).draftReply?.guests[0]?.meal,
      'Wild salmon',
    )
    // They change their mind back to Prime rib and press Send: the
    // reply on file is Prime rib again, the revision moves, and the
    // draft is spent.
    const sent = applyHousehold(
      drafted.wedding,
      'thompson',
      finalPatch('Prime rib', 1),
    )
    assert.ok(sent.ok)
    const afterSend = thompson(sent.wedding)
    assert.equal(afterSend.guests[0]?.meal, 'Prime rib')
    assert.equal(afterSend.draftReply, null)
    assert.equal(afterSend.replyRevision, 2)
    assert.equal(afterSend.lastRepliedAt, SEND_NOW)
    // The pre-send draft save now lands late (it was in flight when
    // Send was pressed). It names revision 1 — the reply it was
    // written against no longer stands — so it is dropped: no
    // draft reappears over the sent reply.
    const late = applyHousehold(
      sent.wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.equal(late.ok, false)
    const standing = thompson(sent.wedding)
    assert.equal(standing.draftReply, null)
    assert.equal(standing.guests[0]?.meal, 'Prime rib')
    assert.equal(standing.replyRevision, 2)
    // And a fresh form load therefore shows exactly the confirmed
    // reply: the payload's draft is the party's draftReply, null.
    assert.equal(standing.draftReply, null)
  })

  it('send the edit itself: the late pre-send draft is dropped the same way', () => {
    const wedding = repliedWedding()
    const drafted = applyHousehold(
      wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.ok(drafted.ok)
    const sent = applyHousehold(
      drafted.wedding,
      'thompson',
      finalPatch('Wild salmon', 1),
    )
    assert.ok(sent.ok)
    const afterSend = thompson(sent.wedding)
    assert.equal(afterSend.guests[0]?.meal, 'Wild salmon')
    assert.equal(afterSend.draftReply, null)
    assert.equal(afterSend.replyRevision, 2)
    const late = applyHousehold(
      sent.wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.equal(late.ok, false)
    assert.equal(thompson(sent.wedding).draftReply, null)
    assert.equal(thompson(sent.wedding).guests[0]?.meal, 'Wild salmon')
  })

  it('a genuine edit after the send drafts against the new revision and lands', () => {
    const wedding = repliedWedding()
    const sent = applyHousehold(wedding, 'thompson', finalPatch('Prime rib', 1))
    assert.ok(sent.ok)
    const drafted = applyHousehold(
      sent.wedding,
      'thompson',
      draftPatch('Wild salmon', 2),
    )
    assert.ok(drafted.ok)
    assert.equal(
      thompson(drafted.wedding).draftReply?.guests[0]?.meal,
      'Wild salmon',
    )
    assert.equal(thompson(drafted.wedding).guests[0]?.meal, 'Prime rib')
  })

  it('a draft naming no revision still lands over a reply, the way older clients always did', () => {
    const wedding = repliedWedding()
    const drafted = applyHousehold(
      wedding,
      'thompson',
      draftPatch('Wild salmon'),
    )
    assert.ok(drafted.ok)
    assert.equal(
      thompson(drafted.wedding).draftReply?.guests[0]?.meal,
      'Wild salmon',
    )
  })

  it('a late draft over a couple hand-mark is dropped too', () => {
    const wedding = repliedWedding()
    const drafted = applyHousehold(
      wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.ok(drafted.ok)
    // The couple marks the party by hand: revision 2, draft spent.
    const marked = applyCoupleReply(
      drafted.wedding,
      'thompson',
      [{ id: 'william', replies: { ceremony: 'declined' }, meal: '' }],
      SEND_NOW,
    )
    assert.ok(marked.ok)
    assert.equal(marked.party.draftReply, null)
    // The guest's in-flight draft, written against revision 1,
    // lands now — over the couple's mark it must not reappear.
    const late = applyHousehold(
      marked.wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.equal(late.ok, false)
    assert.equal(thompson(marked.wedding).draftReply, null)
    assert.equal(
      thompson(marked.wedding).guests[0]?.replies.ceremony,
      'declined',
    )
  })

  it('the form drains its draft pipeline before a send and rechecks the stop inside the timer', () => {
    const formSource = readFileSync(
      new URL('../../components/rsvp/household.tsx', import.meta.url),
      'utf8',
    )
    // The pending debounce is tracked so a send can cancel it…
    assert.ok(formSource.includes('draftTimer'))
    // …the timer callback re-checks the stop before saving…
    assert.match(
      formSource,
      /setTimeout\(\(\) => \{\s*if \(draftStopped\.current\) return/,
    )
    // …and sendReply waits for any in-flight draft save to land
    // before the final save goes out, so the two can never cross.
    assert.ok(formSource.includes('await draftChain.current'))
  })
})

describe('the guest form names the revision and offers the choice', () => {
  const formSource = readFileSync(
    new URL('../../components/rsvp/household.tsx', import.meta.url),
    'utf8',
  )

  it('sends the loaded revision and autosaves drafts', () => {
    assert.ok(formSource.includes('baseRevision'))
    assert.ok(formSource.includes('patch(false, true)'))
    assert.ok(formSource.includes('Your answers save as you go'))
  })

  it('shows the reply on file with both choices', () => {
    assert.ok(formSource.includes('A reply is already in for your party'))
    assert.ok(formSource.includes('Replace it with my answers'))
    assert.ok(formSource.includes('Keep the reply on file'))
  })
})

describe('Batch E3: the resurrecting draft was the return mount’s own seed', () => {
  // The defect, second live reproduction (Dec 17, 2026): Batch E2's
  // guards held at the model — every save the sending form made was
  // correct — yet the sent reply still reopened on the unsent draft.
  // A browser harness driving the REAL form against a local build,
  // logging every wire write in order, found the road: no write
  // after a send ever carried the draft. The sequence the client
  // actually produced in the failing phase was —
  //
  //   draft(B)@rev1 → draft(A)@rev1 → final(A)@rev1 → [send lands:
  //   confirmed A, revision 2, draft spent] → getHousehold answers
  //   the return navigation with revision 2, draft null, guests A.
  //
  // The resurrection happened entirely inside the RETURN mount: the
  // router first rendered the form from its cached pre-send loader
  // payload, the form seeded its state from that snapshot (draft B
  // over the reply), and the fresh payload arriving as a new prop
  // never re-seeded it. Worse, two writes could follow from that
  // mount, because patch() named the LIVE prop's revision: the
  // revision moving inside the patch body changed the autosave
  // signature by itself, so a lingering guest's stale form re-saved
  // its pre-send answers as a current-revision draft (which even a
  // full reload then showed), and an untouched Send on that mount
  // sent the stale answers naming the fresh revision and replaced
  // the reply just sent. The fix is in the form (seeded revision +
  // pristine reseed — pinned below); this block pins the model half
  // of the contract the fix relies on: replaying the captured
  // sequence, the record after the send is exactly the sent reply,
  // and anything a stale mount can still name — its seeded
  // revision — is refused or met with the conflict panel.
  const SEND_NOW = '2026-10-12T18:00:00.000Z'

  const draftPatch = (meal: string, baseRevision?: number): HouseholdPatch =>
    patch({
      draft: true,
      final: false,
      baseRevision,
      now: SEND_NOW,
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal,
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
    })

  const finalPatch = (meal: string, baseRevision?: number): HouseholdPatch =>
    patch({
      baseRevision,
      now: SEND_NOW,
      guests: [
        {
          id: 'william',
          replies: { ceremony: 'attending' },
          meal,
          dietary: [],
          dietaryNote: '',
          song: '',
          plusOneName: '',
        },
      ],
    })

  it('the captured sequence leaves exactly the sent reply standing', () => {
    // A reply is already on file: Prime rib, revision 1.
    const first = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(first.ok)
    // The guest edits to Wild salmon; the edit autosaves (draft B).
    const drafted = applyHousehold(
      first.wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.ok(drafted.ok)
    // They change back to Prime rib; that autosaves too (draft A) —
    // the harness captured this save, so the change-back is not a
    // silent no-op on the client.
    const backAgain = applyHousehold(
      drafted.wedding,
      'thompson',
      draftPatch('Prime rib', 1),
    )
    assert.ok(backAgain.ok)
    assert.equal(
      thompson(backAgain.wedding).draftReply?.guests[0]?.meal,
      'Prime rib',
    )
    // They press Send: the reply on file is Prime rib, the revision
    // moves, the draft is spent. Nothing in this sequence — the
    // whole write history of the defect — leaves a draft behind.
    const sent = applyHousehold(
      backAgain.wedding,
      'thompson',
      finalPatch('Prime rib', 1),
    )
    assert.ok(sent.ok)
    const party = thompson(sent.wedding)
    assert.equal(party.guests[0]?.meal, 'Prime rib')
    assert.equal(party.draftReply, null)
    assert.equal(party.replyRevision, 2)
    assert.equal(party.lastRepliedAt, SEND_NOW)
  })

  it('a stale mount naming its seeded revision can neither draft nor send over the reply', () => {
    const first = applyHousehold(
      sampleWedding(),
      'thompson',
      patch({ baseRevision: 0 }),
    )
    assert.ok(first.ok)
    const drafted = applyHousehold(
      first.wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.ok(drafted.ok)
    const sent = applyHousehold(
      drafted.wedding,
      'thompson',
      finalPatch('Prime rib', 1),
    )
    assert.ok(sent.ok)
    // The return mount, seeded from the cached pre-send payload,
    // still names revision 1 in everything it saves (Batch E3 locks
    // the form to its seed). Its autosave of the pre-send answers
    // is a stale draft: dropped.
    const staleDraft = applyHousehold(
      sent.wedding,
      'thompson',
      draftPatch('Wild salmon', 1),
    )
    assert.equal(staleDraft.ok, false)
    // Its untouched Send of those answers is not a silent
    // replacement either: it meets the conflict refusal, with the
    // reply on file handed back.
    const staleSend = applyHousehold(
      sent.wedding,
      'thompson',
      finalPatch('Wild salmon', 1),
    )
    assert.equal(staleSend.ok, false)
    if (staleSend.ok || !('conflict' in staleSend)) {
      assert.fail('expected the conflict refusal')
    }
    assert.equal(thompson(sent.wedding).guests[0]?.meal, 'Prime rib')
    assert.equal(thompson(sent.wedding).draftReply, null)
    assert.equal(thompson(sent.wedding).replyRevision, 2)
  })

  it('the form locks its saves to the seeded revision and reseeds when pristine', () => {
    const formSource = readFileSync(
      new URL('../../components/rsvp/household.tsx', import.meta.url),
      'utf8',
    )
    // patch() defaults to the revision the mount was seeded with,
    // not the live prop's — so a payload arriving under a mounted
    // form can neither rename its saves nor change the autosave
    // signature by itself.
    assert.ok(formSource.includes('baseRevision = seedRevision.current'))
    // The Send button names that same seeded revision; only the
    // conflict panel's replace names a newer one, explicitly.
    assert.ok(formSource.includes('sendReply(seedRevision.current)'))
    assert.ok(formSource.includes('sendReply(conflict.revision)'))
    // The seed is fingerprinted and the pristine form re-seeds from
    // a fresher payload: state re-derives from the new data, and
    // the seed bookkeeping moves with it.
    assert.ok(formSource.includes('partyFingerprint(data)'))
    assert.ok(formSource.includes('seedSignature'))
    assert.ok(formSource.includes('setGuests(initialGuests(data))'))
    assert.ok(
      formSource.includes('seedRevision.current = data.party.replyRevision'),
    )
  })
})
