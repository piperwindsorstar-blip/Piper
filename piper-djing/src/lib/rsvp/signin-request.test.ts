import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { requestRsvpSignInLink } from './signin-request.server.ts'
import {
  createRsvpWedding,
  deleteRsvp,
  openRsvpSignInToken,
  peekRsvpSignInToken,
  readRsvp,
  updateRsvpWedding,
} from './store.server.ts'

/**
 * The RSVP sign-in request cap (Dec 15, 2026). requestRsvpSignIn
 * used to have no limit at all: anyone who knew a couple's email
 * could ask for link after link — filling the couple's inbox, and,
 * because issuing replaces the wedding's stored token, killing the
 * link the couple already held with every new request. The request
 * core now counts five-in-fifteen two ways (caller address, email
 * asked for), and a capped request sends nothing and writes
 * nothing, so the link that was live when the cap tripped is the
 * link that still opens after the flood.
 */
const liveBook = Boolean(process.env.DATABASE_URL)

async function weddingWithEmail(email: string): Promise<string> {
  const wedding = await createRsvpWedding({
    partnerOne: 'Cap',
    partnerTwo: 'Trial',
    email,
    eventDate: '2030-11-11',
    venue: 'The Hall',
  })
  return wedding.slug
}

describe('rsvp sign-in requests: the cap', { skip: liveBook }, () => {
  it('a malformed address is invalid, and an unknown one is a miss', async () => {
    assert.deepEqual(await requestRsvpSignInLink('not-an-email', 'ip-z1', ''), {
      answer: 'invalid',
    })
    assert.deepEqual(
      await requestRsvpSignInLink('nobody-cap@example.com', 'ip-z1', ''),
      { answer: 'miss' },
    )
  })

  it('the email cap trips across rotating caller addresses — and a capped flood leaves the live link working', async () => {
    const slug = await weddingWithEmail('cap-email@example.com')
    let lastToken = ''
    // Five requests, each from a DIFFERENT address: the per-address
    // count never reaches five for any of them, so only the email
    // count can trip — and it must.
    for (let index = 1; index <= 5; index += 1) {
      const request = await requestRsvpSignInLink(
        'cap-email@example.com',
        `ip-e${index}`,
        '',
      )
      assert.equal(request.answer, 'issued')
      if (request.answer === 'issued') lastToken = request.token
    }
    assert.ok(lastToken)
    assert.equal((await readRsvp(slug))?.signInToken, lastToken)

    // Past the cap: refused, from yet another fresh address.
    for (let index = 6; index <= 8; index += 1) {
      assert.deepEqual(
        await requestRsvpSignInLink('cap-email@example.com', `ip-e${index}`, ''),
        { answer: 'capped', own: false },
      )
    }

    // The capped requests wrote nothing: the token that was live
    // when the cap tripped is still the stored one, it still
    // peeks — and it still opens. This is the preservation the cap
    // exists for.
    assert.equal((await readRsvp(slug))?.signInToken, lastToken)
    assert.equal(await peekRsvpSignInToken(lastToken), slug)
    assert.equal(await openRsvpSignInToken(lastToken), slug)

    await deleteRsvp(slug)
  })

  it('the address cap trips across rotating emails — and never touches the other wedding', async () => {
    const slugX = await weddingWithEmail('cap-ip-x@example.com')
    const slugY = await weddingWithEmail('cap-ip-y@example.com')
    for (let index = 0; index < 5; index += 1) {
      const request = await requestRsvpSignInLink(
        'cap-ip-x@example.com',
        'ip-shared',
        '',
      )
      assert.equal(request.answer, 'issued')
    }

    // The same address asking for a DIFFERENT wedding's email: the
    // email count for Y is zero, so only the address count can
    // refuse this — and Y must be left exactly as it was.
    assert.deepEqual(
      await requestRsvpSignInLink('cap-ip-y@example.com', 'ip-shared', ''),
      { answer: 'capped', own: false },
    )
    assert.equal((await readRsvp(slugY))?.signInToken, '')

    // A fresh address asking for Y is served: it was the address
    // that was capped, never Y.
    const served = await requestRsvpSignInLink(
      'cap-ip-y@example.com',
      'ip-fresh',
      '',
    )
    assert.equal(served.answer, 'issued')

    await deleteRsvp(slugX)
    await deleteRsvp(slugY)
  })

  it('the own-address caller is flagged — served as own, and told the truth when capped', async () => {
    const slug = await weddingWithEmail('cap-own@example.com')
    const first = await requestRsvpSignInLink('cap-own@example.com', 'ip-o1', slug)
    assert.equal(first.answer, 'issued')
    if (first.answer === 'issued') assert.equal(first.own, true)

    const stranger = await requestRsvpSignInLink(
      'cap-own@example.com',
      'ip-o2',
      'someone-else',
    )
    assert.equal(stranger.answer, 'issued')
    if (stranger.answer === 'issued') assert.equal(stranger.own, false)

    // Three more requests trip the email cap (five counted)…
    for (let index = 3; index <= 5; index += 1) {
      await requestRsvpSignInLink('cap-own@example.com', `ip-o${index}`, '')
    }
    // …and the capped answer still names the own-address caller,
    // so the handler can tell THEM — and only them — what happened.
    assert.deepEqual(
      await requestRsvpSignInLink('cap-own@example.com', 'ip-o6', slug),
      { answer: 'capped', own: true },
    )

    await deleteRsvp(slug)
  })
})

describe('rsvp sign-in requests: the partner email', { skip: liveBook }, () => {
  it("the partner's email is issued a link that opens the wedding — and a stranger still gets nothing", async () => {
    const slug = await weddingWithEmail('partner-primary@example.com')
    await updateRsvpWedding(slug, (fresh) => ({
      ...fresh,
      partnerEmail: 'Partner-Pal@Example.com',
    }))
    assert.equal((await readRsvp(slug))?.partnerEmail, 'Partner-Pal@Example.com')

    // The partner asks, in different case than the couple typed:
    // issued, for this wedding, and the link opens it.
    const partner = await requestRsvpSignInLink(
      'partner-pal@example.com',
      'ip-pp1',
      '',
    )
    assert.equal(partner.answer, 'issued')
    if (partner.answer === 'issued') {
      assert.equal(partner.wedding.slug, slug)
      assert.equal(await openRsvpSignInToken(partner.token), slug)
    }

    // The primary address still works exactly as before.
    const primary = await requestRsvpSignInLink(
      'partner-primary@example.com',
      'ip-pp2',
      '',
    )
    assert.equal(primary.answer, 'issued')
    if (primary.answer !== 'issued') return
    const liveToken = primary.token

    // A stranger's email is a miss — the same answer the handler
    // turns into the same ok reply — and it writes nothing: the
    // link the primary just received is still the stored one.
    assert.deepEqual(
      await requestRsvpSignInLink('partner-stranger@example.com', 'ip-pp3', ''),
      { answer: 'miss' },
    )
    assert.equal((await readRsvp(slug))?.signInToken, liveToken)

    await deleteRsvp(slug)
  })

  it('removing the partner email closes that road — the primary keeps working', async () => {
    const slug = await weddingWithEmail('revoke-primary@example.com')
    await updateRsvpWedding(slug, (fresh) => ({
      ...fresh,
      partnerEmail: 'revoke-pal@example.com',
    }))
    const whileSet = await requestRsvpSignInLink(
      'revoke-pal@example.com',
      'ip-rp1',
      '',
    )
    assert.equal(whileSet.answer, 'issued')

    await updateRsvpWedding(slug, (fresh) => ({ ...fresh, partnerEmail: '' }))
    assert.deepEqual(
      await requestRsvpSignInLink('revoke-pal@example.com', 'ip-rp2', ''),
      { answer: 'miss' },
    )
    const primary = await requestRsvpSignInLink(
      'revoke-primary@example.com',
      'ip-rp3',
      '',
    )
    assert.equal(primary.answer, 'issued')

    await deleteRsvp(slug)
  })
})

describe('rsvp sign-in requests: the handler turns answers into replies', () => {
  const source = readFileSync(
    new URL('./rsvp.functions.ts', import.meta.url),
    'utf8',
  )
  const handler = source.slice(
    source.indexOf('export const requestRsvpSignIn'),
    source.indexOf('export const checkRsvpSignIn'),
  )

  it('the handler block was found', () => {
    assert.ok(handler.length > 0)
    assert.ok(handler.includes('requestRsvpSignInLink('))
  })

  it('the handler asks the core, with the caller address and the session', () => {
    assert.ok(handler.includes('clientKey()'))
    assert.ok(handler.includes('rsvpSlugFromCookie()'))
  })

  it('the token write moved to the core — the handler never writes one', () => {
    assert.ok(!handler.includes('signInToken'))
  })

  it('a capped anonymous caller gets the same answer as always', () => {
    const cappedAt = handler.indexOf("request.answer === 'capped'")
    assert.ok(cappedAt !== -1)
    const capped = handler.slice(cappedAt)
    assert.ok(
      capped.includes('return { ok: true as const }'),
      'capped and anonymous still answers ok — the cap itself must not leak',
    )
  })

  it('a capped own-address caller is told the truth, in the shared words', () => {
    assert.ok(handler.includes('capped: true as const'))
    assert.ok(
      handler.includes(
        'Too many link requests just now — wait a few minutes and try again.',
      ),
    )
  })

  it('a miss answers exactly like a send', () => {
    assert.ok(
      handler.includes("request.answer === 'miss') return { ok: true as const }"),
    )
  })
})

describe('the rsvp dead-link page offers the way back in', () => {
  const page = readFileSync(
    new URL('../../routes/rsvp/open/$token.tsx', import.meta.url),
    'utf8',
  )

  it('the spent-link error carries an Open my RSVP link to the dashboard', () => {
    assert.ok(page.includes('Open my RSVP'))
    assert.ok(page.includes('to="/rsvp/manage"'))
  })
})
