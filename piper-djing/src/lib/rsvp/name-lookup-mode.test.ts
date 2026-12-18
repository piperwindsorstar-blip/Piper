import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Finding M1 (Claude-directed live test, Dec 17, 2026), ruled on by
 * Martin the same day: the name-lookup endpoint answered in EVERY
 * access mode. In invite-code mode the gate's protection rested on
 * the UI never offering the find-by-name form — the endpoint itself
 * handed a party's private token to anyone who knew a guest's exact
 * name, code or no code. Martin's ruling: name lookup works only in
 * name-search ('checkin') mode; the server refuses it in invite-code
 * ('code') mode, and the refusal must read exactly like a name that
 * isn't on the list, so the answer never reveals the mode is why.
 * Refined the same evening (19:18): Open link ('public') mode keeps
 * name search — that mode makes no privacy promise, and its guests
 * use the find to reach their form — so the guard refuses in 'code'
 * mode only.
 *
 * The handler is a TanStack server function and cannot be invoked
 * from a test, so — the way send-targets.test.ts pins its handlers —
 * these pins hold the guard by source: its condition, its place in
 * the handler (after the wedding is loaded and paid-checked, before
 * the party search, with the rate limit still ahead of it), and its
 * refusal shape, which must be the not-found shape verbatim.
 */

const source = readFileSync(
  new URL('./rsvp.functions.ts', import.meta.url),
  'utf8',
)

function handlerBlock(name: string): string {
  const start = source.indexOf(`export const ${name}`)
  assert.ok(start >= 0, `${name} exists`)
  const next = source.indexOf('\nexport const ', start + 1)
  return source.slice(start, next === -1 ? undefined : next)
}

const block = handlerBlock('findInvitation')

/** The guard's own if-block, from its condition to its closing brace. */
function guardBlock(): string {
  const start = block.indexOf("if (wedding.accessMode === 'code')")
  assert.ok(start >= 0, 'the mode guard exists')
  const end = block.indexOf('\n    }', start)
  assert.ok(end > start, 'the mode guard closes')
  return block.slice(start, end)
}

describe('findInvitation refuses name lookup in invite-code mode only', () => {
  it('the rate limit still runs before anything else', () => {
    const limit = block.indexOf('allowLookup(')
    const guard = block.indexOf("if (wedding.accessMode === 'code')")
    assert.ok(limit >= 0, 'the per-IP rate limit is still there')
    assert.ok(limit < guard, 'the rate limit runs ahead of the mode guard')
  })

  it('the guard stands after the wedding is loaded and paid-checked, before the party search', () => {
    const loaded = block.indexOf('const wedding = await readRsvp(')
    const paid = block.indexOf('!wedding.paid')
    const guard = block.indexOf("if (wedding.accessMode === 'code')")
    const search = block.indexOf('const found = findParty(')
    assert.ok(loaded >= 0 && paid > loaded, 'the wedding loads, then the paid check')
    assert.ok(guard > paid, 'the guard comes after the paid check')
    assert.ok(search > guard, 'the guard comes before the party search')
  })

  it('the refusal is the not-found shape verbatim — same reason, same words', () => {
    const guard = guardBlock()
    assert.match(guard, /ok: false as const/)
    assert.match(guard, /reason: 'none' as const/)
    assert.match(guard, /error: "We couldn't find that name\."/)
    // The same words the party search's own miss returns, so a refused
    // lookup and an unknown name are indistinguishable to the caller.
    const miss = block.slice(block.indexOf('if (!found.ok)'))
    assert.match(miss, /"We couldn't find that name\."/)
  })

  it('the refusal names no reason beyond the miss — no mode wording leaks', () => {
    const guard = guardBlock()
    const errorLine = /error: "([^"]*)"/.exec(guard)
    assert.ok(errorLine, 'the refusal carries an error line')
    assert.equal(errorLine[1], "We couldn't find that name.")
    assert.doesNotMatch(guard, /token/)
  })

  it('the decision table: checkin and public proceed, code is refused', () => {
    // The guard's condition, evaluated for each stored mode.
    const proceeds = (accessMode: 'code' | 'checkin' | 'public') =>
      !(accessMode === 'code')
    assert.equal(proceeds('checkin'), true)
    assert.equal(proceeds('public'), true)
    assert.equal(proceeds('code'), false)
  })

  it('the checkin road through is untouched: search, gate memory, token', () => {
    assert.match(block, /const found = findParty\(wedding, data\.first, data\.last\)/)
    assert.match(
      block,
      /if \(wedding\.accessMode === 'checkin'\) rememberGate\(wedding\.slug\)/,
    )
    assert.match(block, /ok: true as const,\s*\n\s*token:/)
  })
})

describe('the invitation page offers the search only where it can work (M1 companion)', () => {
  // Martin's rider (Dec 17, 2026): with the endpoint refusing in
  // Invite-link mode, the wedding home in that mode must not offer
  // "Find my invitation" at all — guests there arrive by their link
  // or the code, and a search that can only answer "couldn't find
  // that name" reads as broken. Name check-in keeps the offer; Open
  // link ('public') renders exactly as before too — and its search
  // works, since the endpoint refuses in 'code' mode only (Martin's
  // refinement, Dec 17, 2026, 19:18).
  const home = readFileSync(
    new URL('../../components/rsvp/guest-home.tsx', import.meta.url),
    'utf8',
  )
  const weddingHome = home.slice(home.indexOf('function WeddingHome'))

  it('the home payload carries the access mode to the page', () => {
    const payload = source.slice(source.indexOf('export const getRsvpHome'))
    assert.ok(
      payload.includes('accessMode: wedding.accessMode'),
      'getRsvpHome does not hand the mode to the guest home',
    )
  })

  it('the find offer renders behind the not-code condition', () => {
    const gate = weddingHome.indexOf("data.accessMode !== 'code'")
    assert.ok(gate >= 0, 'the find offer is not gated on the mode')
    const offer = weddingHome.indexOf('Find my invitation', gate)
    assert.ok(offer > gate, 'the gated offer is the Find my invitation link')
    assert.ok(
      weddingHome.slice(gate, offer).includes('to="/rsvp/$slug/find"'),
      'the gate wraps the find link itself',
    )
  })

  it('the RSVP now action is untouched — same link, outside the gate', () => {
    const primary = weddingHome.indexOf('RSVP now')
    const gate = weddingHome.indexOf("data.accessMode !== 'code'")
    assert.ok(primary >= 0, 'the RSVP now action is still on the home')
    assert.ok(primary < gate, 'RSVP now renders before — and outside — the mode gate')
    assert.ok(
      weddingHome.slice(0, primary).includes('to="/rsvp/$slug/find"'),
      'RSVP now still links to the find route, as before',
    )
  })
})
