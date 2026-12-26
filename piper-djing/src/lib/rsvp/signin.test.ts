import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createRsvpWedding,
  deleteRsvp,
  openRsvpSignInToken,
  peekRsvpSignInToken,
  readRsvp,
  writeRsvp,
} from './store.server.ts'

/**
 * The emailed RSVP sign-in link. It used to be spent by the page
 * load itself — the /rsvp/open loader opened it — so a mail scanner
 * fetching the link (Outlook Safe Links and its kin) used up the
 * couple's one-time sign-in before they ever tapped it. Now the
 * load only peeks; the token is spent by the Sign in button's open,
 * exactly once — the same treatment the portal link already had.
 */
const liveBook = Boolean(process.env.DATABASE_URL)

async function weddingWithToken(
  email: string,
  token: string,
  expires: string,
): Promise<string> {
  const wedding = await createRsvpWedding({
    partnerOne: 'Link',
    partnerTwo: 'Trial',
    email,
    eventDate: '2030-11-11',
    venue: 'The Hall',
  })
  wedding.signInToken = token
  wedding.signInExpires = expires
  await writeRsvp(wedding)
  return wedding.slug
}

const weekFromNow = () => new Date(Date.now() + 7 * 86_400_000).toISOString()

describe('rsvp sign-in link: peek does not spend, open spends once', {
  skip: liveBook,
}, () => {
  it('a bare fetch of the link leaves the token live; the open spends it exactly once', async () => {
    const slug = await weddingWithToken(
      'peek-rsvp@example.com',
      'peek-token-1',
      weekFromNow(),
    )

    // The scanner's fetch, and the page load behind it: peeks only.
    assert.equal(await peekRsvpSignInToken('peek-token-1'), slug)
    assert.equal(await peekRsvpSignInToken('peek-token-1'), slug)

    // The button's open spends it — once.
    assert.equal(await openRsvpSignInToken('peek-token-1'), slug)
    assert.equal(await openRsvpSignInToken('peek-token-1'), null)
    assert.equal(await peekRsvpSignInToken('peek-token-1'), null)

    // And the wedding record itself no longer holds a token.
    assert.equal((await readRsvp(slug))?.signInToken, '')

    await deleteRsvp(slug)
  })

  it('an expired link neither peeks nor opens', async () => {
    const slug = await weddingWithToken(
      'expired-rsvp@example.com',
      'expired-token-1',
      '2020-01-01T00:00:00.000Z',
    )
    assert.equal(await peekRsvpSignInToken('expired-token-1'), null)
    assert.equal(await openRsvpSignInToken('expired-token-1'), null)
    await deleteRsvp(slug)
  })

  it('an unknown or empty token neither peeks nor opens', async () => {
    const slug = await weddingWithToken(
      'blank-rsvp@example.com',
      '',
      weekFromNow(),
    )
    assert.equal(await peekRsvpSignInToken('no-such-token'), null)
    assert.equal(await openRsvpSignInToken('no-such-token'), null)
    // A wedding holding no token must never match an empty lookup.
    assert.equal(await peekRsvpSignInToken(''), null)
    assert.equal(await openRsvpSignInToken(''), null)
    await deleteRsvp(slug)
  })
})
