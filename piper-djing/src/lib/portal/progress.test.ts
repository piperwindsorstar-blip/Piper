import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { blankPlanning, planningFromUnknown } from '../crm/planning.ts'
import {
  answeredLabel,
  daysToWedding,
  daysUntil,
  extrasProgress,
  firstUnanswered,
  momentSummary,
  overallProgress,
  withSkipped,
  questionAnswered,
  sectionProgress,
  sectionStarted,
  shiftIso,
} from './progress.ts'
import { isVisible, sectionQuestions, textValue } from './questions.ts'
import type { MomentEntry, TimelineRow } from '../crm/planning.ts'

const seed = {
  coupleNames: '',
  email: '',
  phone: '',
  weddingDate: '',
  venueName: '',
}

describe('portal progress', () => {
  it('counts visible answers and skips hidden moments and time-only rows', () => {
    const planning = blankPlanning(seed)
    assert.deepEqual(
      sectionQuestions(planning, 'details').map((question) => question.id),
      [
        'weddingDate',
        'coupleNames',
        'lastName',
        'email',
        'phone',
        'guestCount',
        'venueName',
        'ceremonyAddress',
        'receptionSame',
        'receptionAddress',
        'hasPlanner',
        'plannerEmail',
        'bridesmaids',
        'groomsmen',
        'mc',
        'boothSpace',
        'outside',
        'uplightColours',
        'requests',
      ],
    )
    assert.deepEqual(
      sectionQuestions(planning, 'music').map((question) => question.id),
      [
        'genres',
        'guestRequests',
        'dedications',
        'mustPlay',
        'doNotPlay',
        'playlists',
      ],
    )
    assert.equal(sectionProgress(planning, 'timeline').total, 15)
    assert.equal(sectionProgress(planning, 'timeline').answered, 0)
    assert.equal(firstUnanswered(planning)?.id, 'weddingDate')

    const withSong = {
      ...planning,
      mustPlay: 'At Last',
      timeline: planning.timeline.map((row, index) =>
        index === 8
          ? { ...row, link: 'https://open.spotify.com/track/x' }
          : row,
      ),
    }
    const must = sectionQuestions(withSong, 'music').find(
      (question) => question.id === 'mustPlay',
    )
    assert.ok(must)
    assert.equal(questionAnswered(withSong, must), true)
    assert.equal(sectionProgress(withSong, 'timeline').answered, 1)

    const timeOnly = {
      ...planning,
      timeline: planning.timeline.map((row, index) =>
        index === 8 ? { ...row, time: '6:10 pm' } : row,
      ),
    }
    assert.equal(sectionProgress(timeOnly, 'timeline').answered, 0)

    const hidden = {
      ...withSong,
      timeline: withSong.timeline.map((row, index) =>
        index === 8 ? { ...row, hidden: true } : row,
      ),
    }
    assert.equal(sectionProgress(hidden, 'timeline').total, 14)
    assert.equal(sectionProgress(hidden, 'timeline').answered, 0)
    assert.equal(daysUntil('2026-10-11', '2026-10-16'), 5)
    assert.equal(daysUntil('2026-10-11', '2026-10-01'), 0)
    // The portal's countdown box: past weddings count back instead of reading "Today".
    assert.equal(daysToWedding('2026-10-17', '2025-06-14'), -490)
    assert.equal(daysToWedding('2026-10-17', '2026-10-17'), 0)
    assert.equal(daysToWedding('2026-10-17', '2026-10-29'), 12)
    assert.equal(daysToWedding('2026-10-17', ''), null)
    assert.equal(shiftIso('2027-06-14', -5), '2027-06-09')
  })

  it('passes over skipped and optional questions on Continue, and leaves extras out of the count', () => {
    const planning = blankPlanning({
      coupleNames: 'Roxana and Ibu',
      email: '',
      phone: '',
      weddingDate: '2026-10-29',
      venueName: '',
    })
    const first = firstUnanswered(planning)
    assert.ok(first)
    const skipped = withSkipped(planning, first.id)
    assert.notEqual(firstUnanswered(skipped)?.id, first.id)
    assert.equal(
      firstUnanswered(skipped, {}, { includeSkipped: true })?.id,
      first.id,
    )
    assert.equal(withSkipped(skipped, first.id), skipped)
    const all = overallProgress(planning)
    const extras = extrasProgress(planning)
    // Nice-to-haves a blank plan can see: requests, dedications and
    // the one Playlists question. The planner email waits behind its
    // Yes/No gate and the uplight colours behind a booking with
    // uplights. (Was 5 until Dec 15, 2026, when the two playlist
    // boxes merged into the one Playlists question; was 5 again
    // briefly on Dec 16, 2026, while the gift registry link was a
    // portal question — it moved to RSVP Manage the same day and the
    // count dropped back. Was 4 until Dec 20, 2026, when the
    // anniversary playlist question was removed.)
    assert.equal(extras.total, 3)
    assert.ok(all.total > 0)
    const details = sectionProgress(planning, 'details')
    // 19 detail questions, minus the three a blank plan cannot see (the
    // reception address, the gated planner email, the uplight colours),
    // minus the one optional one (requests), minus the couple's names
    // and wedding date, which came over from the inquiry with values.
    assert.equal(details.total, 19 - 3 - 1 - 2)
  })
  it('leaves inquiry answers out of the count only while they hold a value', () => {
    const filled = blankPlanning({
      coupleNames: 'A and B',
      email: 'a@b.example',
      phone: '',
      weddingDate: '2027-01-01',
      venueName: 'The Hall',
    })
    const empty = sectionProgress(blankPlanning(seed), 'details').total
    const withInquiry = sectionProgress(filled, 'details')
    // Names, email, date and venue transferred (4); the empty phone is
    // still a question, so the total drops by exactly those four.
    assert.equal(empty - withInquiry.total, 4)
    assert.equal(withInquiry.answered, 0)
  })
  it('labels required answers first and counts extras on their own', () => {
    const planning = blankPlanning(seed)
    const label = answeredLabel(planning)
    const total = overallProgress(planning).total
    const extras = extrasProgress(planning)
    assert.equal(
      label,
      `0 of ${total} essentials · ${extras.answered} of ${extras.total} nice-to-haves`,
    )
  })
})

describe('portal clean-up', () => {
  const byId = (planning: ReturnType<typeof blankPlanning>, id: string) =>
    sectionQuestions(planning, 'details')
      .concat(sectionQuestions(planning, 'music'))
      .find((question) => question.id === id)

  it('counts the old table and space answers as the booth question', () => {
    const base = blankPlanning(seed)
    const booth = byId(base, 'boothSpace')
    assert.ok(booth)
    assert.equal(questionAnswered(base, booth), false)

    const both = { ...base, tableForDj: 'Yes', spaceForDj: 'Yes' }
    assert.equal(textValue(both, 'boothSpace'), 'Sorted with the venue')
    assert.equal(questionAnswered(both, booth), true)

    const oneNo = { ...base, tableForDj: 'Yes', spaceForDj: 'Not yet' }
    assert.equal(textValue(oneNo, 'boothSpace'), 'Not yet')
    assert.equal(questionAnswered(oneNo, booth), true)

    const fresh = { ...base, boothSpace: 'Not yet', tableForDj: 'Yes' }
    assert.equal(textValue(fresh, 'boothSpace'), 'Not yet')
  })

  it('shows the planner email only once a planner is on the day', () => {
    const base = blankPlanning(seed)
    const plannerEmail = byId(base, 'plannerEmail')
    assert.ok(plannerEmail)
    assert.equal(isVisible(base, plannerEmail), false)
    assert.equal(isVisible({ ...base, hasPlanner: 'No' }, plannerEmail), false)
    assert.equal(isVisible({ ...base, hasPlanner: 'Yes' }, plannerEmail), true)
    // An email already on the plan never disappears behind the gate.
    assert.equal(
      isVisible({ ...base, plannerEmail: 'planner@example.com' }, plannerEmail),
      true,
    )
  })

  it('shows the reception address only for a different place', () => {
    const base = blankPlanning(seed)
    const receptionAddress = byId(base, 'receptionAddress')
    assert.ok(receptionAddress)
    assert.equal(isVisible(base, receptionAddress), false)
    // An inquiry reception address that differs from the ceremony's
    // lands on "Different place" on its own.
    const seeded = {
      ...base,
      ceremonyAddress: '1 Chapel Lane',
      receptionAddress: '9 Barn Road',
    }
    assert.equal(textValue(seeded, 'receptionSame'), 'Different place')
    assert.equal(isVisible(seeded, receptionAddress), true)
    const sameSeed = { ...seeded, receptionAddress: '1 Chapel Lane' }
    assert.equal(textValue(sameSeed, 'receptionSame'), 'Same place')
    assert.equal(isVisible(sameSeed, receptionAddress), false)
    const chosen = { ...base, receptionChoice: 'Different place' }
    assert.equal(isVisible(chosen, receptionAddress), true)
    assert.equal(questionAnswered(chosen, byId(chosen, 'receptionSame')!), true)
  })

  it('keeps the one Playlists question out of the essentials count', () => {
    // The two playlist boxes merged into one question (Dec 15, 2026),
    // inheriting playlistLinks' optional classification: an answer in
    // any of its stored fields marks the ONE question answered, and
    // it counts once among the nice-to-haves however much is filled.
    const base = blankPlanning(seed)
    const playlists = byId(base, 'playlists')
    assert.ok(playlists)
    const before = overallProgress(base)
    const viaLinks = { ...base, playlistLinks: 'https://open.spotify.com/x' }
    assert.equal(questionAnswered(viaLinks, playlists), true)
    assert.equal(overallProgress(viaLinks).answered, before.answered)
    assert.equal(overallProgress(viaLinks).total, before.total)
    assert.equal(extrasProgress(viaLinks).answered, 1)
    const viaSpecial = {
      ...base,
      specialPlaylists:
        'Persian list: https://music.youtube.com/playlist?list=x',
    }
    assert.equal(questionAnswered(viaSpecial, playlists), true)
    const viaPreset = { ...base, dinner: 'https://open.spotify.com/x' }
    assert.equal(questionAnswered(viaPreset, playlists), true)
    const allFilled = { ...viaLinks, ...viaSpecial, ...viaPreset }
    assert.equal(extrasProgress(allFilled).answered, 1)
  })

  it('counts Playlists as activity for the step status, never as an essential', () => {
    // Martin's ruling (Dec 17, 2026, from the imported-plan sweep):
    // the portal home's Music step read "Not started" for a couple
    // who had saved three playlist lines and nothing else. The step
    // status now follows sectionStarted — any saved content counts
    // as activity — while the essentials count stays exactly as it
    // was, so playlists alone can never make the step look done.
    const base = blankPlanning(seed)
    assert.equal(sectionStarted(base, 'music'), false)
    assert.equal(sectionStarted(base, 'timeline'), false)

    const viaPreset = { ...base, dinner: 'https://open.spotify.com/x' }
    assert.equal(sectionStarted(viaPreset, 'music'), true)
    const music = sectionProgress(viaPreset, 'music')
    assert.equal(music.answered, 0)
    assert.equal(music.total, sectionProgress(base, 'music').total)

    const viaSpecial = {
      ...base,
      specialPlaylists: 'Our list: https://music.youtube.com/x',
    }
    assert.equal(sectionStarted(viaSpecial, 'music'), true)
    assert.equal(sectionProgress(viaSpecial, 'music').answered, 0)

    // An essential still starts the step the way it always did.
    const viaEssential = { ...base, mustPlay: 'At Last' }
    assert.equal(sectionStarted(viaEssential, 'music'), true)
    assert.equal(sectionProgress(viaEssential, 'music').answered, 1)

    // For The Aisle, a link in a hidden preset is not activity the
    // couple can see — the step stays unstarted, as the question
    // itself stays unanswered.
    assert.equal(sectionStarted(viaPreset, 'music', {}, true), false)
    const viaCeremony = { ...base, ceremony: 'https://open.spotify.com/x' }
    assert.equal(sectionStarted(viaCeremony, 'music', {}, true), true)
  })

  it('counts timed-moment songs as timeline activity, never as an answer', () => {
    // Fix batch 3 seam (Dec 17, 2026): guest arrival and cocktail
    // hour are answered by their time alone (their songs are a
    // wishlist extra — see arrival-songs.test.ts), but a couple who
    // saved only cocktail songs has still STARTED their timeline,
    // the same distinction the Playlists ruling drew for Music.
    const base = blankPlanning(seed)
    const cocktail = base.timeline.findIndex(
      (item) => item.presetKey === 'cocktail-hour',
    )
    assert.ok(cocktail >= 0)
    const withSongs = {
      ...base,
      timeline: base.timeline.map((row, index) =>
        index === cocktail
          ? {
              ...row,
              entries: [
                {
                  id: 'x1',
                  name: '',
                  time: '',
                  song: 'Blue in Green',
                  artist: 'Miles Davis',
                  link: '',
                },
              ],
            }
          : row,
      ),
    }
    assert.equal(sectionStarted(withSongs, 'timeline'), true)
    assert.equal(
      sectionProgress(withSongs, 'timeline').answered,
      sectionProgress(base, 'timeline').answered,
    )
    const withNotes = {
      ...base,
      timeline: base.timeline.map((row, index) =>
        index === cocktail ? { ...row, notes: 'classy, tasteful music' } : row,
      ),
    }
    assert.equal(sectionStarted(withNotes, 'timeline'), true)
  })

  it('for The Aisle, the Playlists question counts only the groups shown', () => {
    // Martin's ruling (Dec 15, 2026): a ceremony-only couple sees
    // Pre-ceremony + Ceremony + Special. A link stored in a hidden
    // preset (filled before a downgrade) must not mark the question
    // answered for them; a shown group must.
    const base = blankPlanning(seed)
    const playlists = byId(base, 'playlists')
    assert.ok(playlists)
    const hiddenOnly = { ...base, dinner: 'https://open.spotify.com/x' }
    assert.equal(questionAnswered(hiddenOnly, playlists, true), false)
    assert.equal(extrasProgress(hiddenOnly, 'music', {}, true).answered, 0)
    // The same stored plan still counts for a full-day couple.
    assert.equal(questionAnswered(hiddenOnly, playlists, false), true)
    const viaCeremony = { ...base, ceremony: 'https://open.spotify.com/x' }
    assert.equal(questionAnswered(viaCeremony, playlists, true), true)
    assert.equal(extrasProgress(viaCeremony, 'music', {}, true).answered, 1)
    const viaPreCeremony = {
      ...base,
      preCeremony: 'https://open.spotify.com/x',
    }
    assert.equal(questionAnswered(viaPreCeremony, playlists, true), true)
    const viaSpecial = {
      ...base,
      specialPlaylists: 'Persian list: https://music.youtube.com/x',
    }
    assert.equal(questionAnswered(viaSpecial, playlists, true), true)
  })

  it('parses the new fields and drops anything off-list', () => {
    const parsed = planningFromUnknown(
      {
        boothSpace: 'Sorted with the venue',
        hasPlanner: 'Yes',
        receptionChoice: 'Different place',
        playlistLinks: 'https://open.spotify.com/x',
        answerMeta: {
          mc: { by: 'Sam', at: '2026-12-13T00:00:00.000Z' },
          bogus: { by: '', at: '' },
        },
      },
      blankPlanning(seed),
    )
    assert.equal(parsed.boothSpace, 'Sorted with the venue')
    assert.equal(parsed.hasPlanner, 'Yes')
    assert.equal(parsed.receptionChoice, 'Different place')
    assert.equal(parsed.playlistLinks, 'https://open.spotify.com/x')
    assert.deepEqual(parsed.answerMeta, {
      mc: { by: 'Sam', at: '2026-12-13T00:00:00.000Z' },
    })
    const offList = planningFromUnknown(
      { boothSpace: 'Maybe', receptionChoice: 'Dunno' },
      blankPlanning(seed),
    )
    assert.equal(offList.boothSpace, '')
    assert.equal(offList.receptionChoice, '')
  })

  it('gates the uplight colours on the booking having uplights', () => {
    const base = blankPlanning(seed)
    const colours = byId(base, 'uplightColours')
    assert.ok(colours)
    assert.equal(isVisible(base, colours, { uplights: 0 }), false)
    assert.equal(isVisible(base, colours, { uplights: 8 }), true)
    // Colours already picked stay visible whatever the booking says.
    const picked = { ...base, uplightColours: 'Blush and gold' }
    assert.equal(isVisible(picked, colours, { uplights: 0 }), true)
  })
})

describe('moment summaries for the person-first moments (F11)', () => {
  const entry = (partial: Partial<MomentEntry>): MomentEntry => ({
    id: 'custom-1',
    name: '',
    time: '',
    song: '',
    artist: '',
    link: '',
    ...partial,
  })
  const row = (partial: Partial<TimelineRow>): TimelineRow => ({
    id: 'row-1',
    presetKey: 'bridal-party',
    time: '',
    section: '',
    activity: '',
    song: '',
    artist: '',
    notes: '',
    link: '',
    hidden: false,
    label: '',
    people: '',
    entries: [],
    mode: '',
    direct: false,
    ...partial,
  })

  it('invites people before anyone is chosen, not songs', () => {
    assert.equal(momentSummary(row({})), 'Add people')
    assert.equal(
      momentSummary(row({ presetKey: 'entrance-party' })),
      'Add people',
    )
  })

  it('names who is there and asks for their songs', () => {
    assert.equal(
      momentSummary(row({ entries: [entry({ id: 'bridesmaids' })] })),
      'Bridesmaids · pick a song',
    )
    assert.equal(
      momentSummary(
        row({
          entries: [
            entry({ id: 'bridesmaids' }),
            entry({ id: 'groomsmen' }),
            entry({ id: 'custom-9', name: 'Aunt May' }),
            entry({ id: 'custom-10', name: 'Uncle Joe' }),
          ],
        }),
      ),
      'Bridesmaids, Groomsmen, Aunt May +1 more · pick songs',
    )
  })

  it('counts songs once any land, like every other moment', () => {
    assert.equal(
      momentSummary(
        row({
          entries: [
            entry({ id: 'bridesmaids', song: 'Wannabe' }),
            entry({ id: 'groomsmen' }),
          ],
        }),
      ),
      '1 song',
    )
  })

  it("leaves the couple's processional (song-first) summary alone", () => {
    assert.equal(
      momentSummary(row({ presetKey: 'bride-processional' })),
      'Pick a song',
    )
  })
})
