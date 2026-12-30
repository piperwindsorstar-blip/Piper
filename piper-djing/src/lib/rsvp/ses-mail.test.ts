import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PUBLIC_EMAIL } from '../crm/defaults.ts'
import { torontoToday } from '../piper/rules.ts'
import { sampleWedding } from './demo.ts'
import {
  alertStreamForKind,
  flushFailureAlerts,
  listMailFailureAlerts,
  listRsvpEmails,
  noteMailFailure,
  sendRsvpEmail,
  sesAddressing,
  streamForKind,
} from './mailer.server.ts'
import { shiftDate } from './model.ts'
import { writeRsvp } from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('ses stream mapping', () => {
  it('gives each switched stream its kind, and leaves the rest on Gmail', () => {
    assert.equal(streamForKind('confirmation'), 'CONFIRMATIONS')
    assert.equal(streamForKind('reply-notice'), 'REPLY_NOTICES')
    assert.equal(streamForKind('reminder'), 'REMINDERS')
    assert.equal(streamForKind('deadline-summary'), 'REMINDERS')
    assert.equal(streamForKind('deletion-reminder'), 'REMINDERS')
    assert.equal(streamForKind('invitation'), 'INVITATIONS')
    assert.equal(streamForKind('sign-in'), 'SIGNIN')
    assert.equal(streamForKind('welcome'), null)
    assert.equal(streamForKind('piper-signup'), null)
    assert.equal(streamForKind('piper-payment'), null)
    assert.equal(streamForKind('piper-question'), null)
    assert.equal(streamForKind('test'), null)
  })

  it('alerts only on the automatic kinds', () => {
    assert.equal(alertStreamForKind('confirmation'), 'guest confirmations')
    assert.equal(alertStreamForKind('reply-notice'), 'reply notices')
    assert.equal(alertStreamForKind('reminder'), 'reminders')
    assert.equal(alertStreamForKind('deadline-summary'), 'deadline summary')
    assert.equal(alertStreamForKind('deletion-reminder'), 'deletion reminders')
    assert.equal(alertStreamForKind('invitation'), null)
    assert.equal(alertStreamForKind('sign-in'), null)
    assert.equal(alertStreamForKind('welcome'), null)
  })
})

describe('ses addressing', () => {
  const wedding = { email: 'one@example.com', partnerEmail: 'two@example.com' }
  const letter = { subject: 's', text: 't', fromName: 'A & B · RSVP' }

  it('guest-facing mail replies to the couple, partner included', () => {
    for (const kind of ['invitation', 'reminder', 'confirmation'] as const) {
      const addressed = sesAddressing(kind, wedding, letter)
      assert.deepEqual(addressed.replyTo, [
        'one@example.com',
        'two@example.com',
      ])
      assert.equal(addressed.fromName, 'A & B · RSVP')
    }
  })

  it('rescue guest mail rides the rescue configuration set', () => {
    const rescueWedding = { ...wedding, rescue: true }
    for (const kind of ['invitation', 'reminder', 'confirmation'] as const) {
      assert.equal(
        sesAddressing(kind, rescueWedding, letter).configurationSet,
        'piper-rescue',
      )
    }
    // House mail and ordinary weddings stay off the set.
    assert.equal(
      sesAddressing('reply-notice', rescueWedding, letter).configurationSet,
      undefined,
    )
    assert.equal(
      sesAddressing('invitation', wedding, letter).configurationSet,
      undefined,
    )
  })

  it('house mail replies to Martin', () => {
    for (const kind of ['reply-notice', 'deadline-summary', 'sign-in'] as const) {
      assert.deepEqual(sesAddressing(kind, wedding, letter).replyTo, [
        PUBLIC_EMAIL,
      ])
    }
  })

  it('falls back to Martin when the couple has no usable email', () => {
    assert.deepEqual(
      sesAddressing('confirmation', { email: '', partnerEmail: '' }, letter)
        .replyTo,
      [PUBLIC_EMAIL],
    )
    assert.deepEqual(sesAddressing('confirmation', null, letter).replyTo, [
      PUBLIC_EMAIL,
    ])
  })

  it('dedupes the partner email against the main one', () => {
    assert.deepEqual(
      sesAddressing(
        'reminder',
        { email: 'One@Example.com', partnerEmail: 'one@example.com' },
        letter,
      ).replyTo,
      ['One@Example.com'],
    )
  })
})

/** Runs work with a replaced fetch and mail env, restoring both after. */
async function withMailEnv<T>(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch,
  work: () => Promise<T>,
): Promise<T> {
  const keys = [
    'SES_ACCESS_KEY_ID',
    'SES_SECRET_ACCESS_KEY',
    'RSVP_SES_CONFIRMATIONS',
    'RSVP_SES_REMINDERS',
    'PIPER_SMTP_PASS',
  ]
  const saved = new Map(keys.map((key) => [key, process.env[key]]))
  const realFetch = globalThis.fetch
  for (const key of keys) {
    if (env[key] === undefined) delete process.env[key]
    else process.env[key] = env[key]
  }
  globalThis.fetch = fetchImpl
  try {
    return await work()
  } finally {
    globalThis.fetch = realFetch
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

const SES_KEYS = {
  SES_ACCESS_KEY_ID: 'AKIDTEST',
  SES_SECRET_ACCESS_KEY: 'test-secret',
}

function sesOk(): typeof fetch {
  return async () =>
    new Response(JSON.stringify({ MessageId: 'x' }), { status: 200 })
}

function sesRefused(): typeof fetch {
  return async () =>
    new Response(
      JSON.stringify({ __type: 'MessageRejected', message: 'Refused for the test.' }),
      { status: 400 },
    )
}

describe('rsvp ses routing', { skip: liveBook }, () => {
  it('sends a confirmation over SES when its switch is on, and logs the road', async () => {
    const wedding = sampleWedding()
    wedding.slug = 'ses-confirmation'
    wedding.partnerEmail = 'michael@example.com'
    await writeRsvp(wedding)
    let body: Record<string, unknown> | null = null
    const fetchImpl: typeof fetch = async (_url, init) => {
      body = JSON.parse(String(init?.body)) as Record<string, unknown>
      return new Response(JSON.stringify({ MessageId: 'x' }), { status: 200 })
    }
    const result = await withMailEnv(
      { ...SES_KEYS, RSVP_SES_CONFIRMATIONS: 'on' },
      fetchImpl,
      () =>
        sendRsvpEmail({
          slug: wedding.slug,
          kind: 'confirmation',
          to: 'guest@example.com',
          email: {
            subject: 'Your RSVP is in',
            text: 'Thanks!',
            fromName: 'Sarah & Michael · RSVP',
          },
        }),
    )
    assert.equal(result.delivered, true)
    assert.equal(result.transport, 'ses')
    assert.ok(body)
    const sent = body as unknown as {
      FromEmailAddress: string
      ReplyToAddresses: string[]
    }
    assert.match(sent.FromEmailAddress, /rsvp@piperpweddingdj\.services/u)
    assert.deepEqual(sent.ReplyToAddresses, [
      'sarah.m@example.com',
      'michael@example.com',
    ])
    const log = await listRsvpEmails(wedding.slug)
    assert.equal(log.length, 1)
    assert.equal(log[0]?.transport, 'ses')
    assert.equal(log[0]?.detail, 'Sent.')
  })

  it('stays on Gmail when the switch is off, and when the keys are absent', async () => {
    const wedding = sampleWedding()
    wedding.slug = 'ses-stays-gmail'
    await writeRsvp(wedding)
    let called = false
    const fetchImpl: typeof fetch = async () => {
      called = true
      return new Response('{}', { status: 200 })
    }
    const off = await withMailEnv({ ...SES_KEYS }, fetchImpl, () =>
      sendRsvpEmail({
        slug: wedding.slug,
        kind: 'confirmation',
        to: 'guest@example.com',
        email: { subject: 'Hi', text: 'Body' },
      }),
    )
    assert.equal(called, false)
    assert.equal(off.transport, 'gmail')
    const noKeys = await withMailEnv(
      { RSVP_SES_CONFIRMATIONS: 'on' },
      fetchImpl,
      () =>
        sendRsvpEmail({
          slug: wedding.slug,
          kind: 'confirmation',
          to: 'guest@example.com',
          email: { subject: 'Hi again', text: 'Body' },
        }),
    )
    assert.equal(called, false)
    assert.equal(noKeys.transport, 'gmail')
    const log = await listRsvpEmails(wedding.slug)
    assert.equal(log.length, 2)
    assert.ok(log.every((row) => row.transport === 'gmail'))
  })
})

describe('mail failure alerts', { skip: liveBook }, () => {
  it('folds a round of failures into one alert, then stays quiet', async () => {
    const wedding = sampleWedding()
    wedding.slug = 'ses-alert-round'
    await writeRsvp(wedding)
    await withMailEnv(
      { ...SES_KEYS, RSVP_SES_REMINDERS: 'on' },
      sesRefused(),
      async () => {
        for (let index = 0; index < 3; index += 1) {
          const result = await sendRsvpEmail({
            slug: wedding.slug,
            kind: 'reminder',
            to: `guest${index}@example.com`,
            email: { subject: 'Reminder', text: 'Reply please.' },
          })
          assert.equal(result.delivered, false)
        }
      },
    )
    // Nothing alerted yet: a round alerts once, at its end.
    let rows = await listMailFailureAlerts(wedding.slug)
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.stream, 'reminders')
    assert.equal(rows[0]?.failures, 3)
    assert.equal(rows[0]?.alerted, false)
    assert.match(rows[0]?.firstDetail ?? '', /Refused for the test/u)

    const letters: { subject: string; text: string }[] = []
    const send = async (letter: { subject: string; text: string }) => {
      letters.push(letter)
      return { delivered: true, detail: 'Sent.' }
    }
    await flushFailureAlerts(wedding.slug, send)
    assert.equal(letters.length, 1)
    assert.match(letters[0]?.subject ?? '', /Reminder/u)
    assert.match(letters[0]?.text ?? '', /Failed today: 3 sends/u)
    assert.match(letters[0]?.text ?? '', /Refused for the test/u)
    rows = await listMailFailureAlerts(wedding.slug)
    assert.equal(rows[0]?.alerted, true)

    // A second failure the same day is counted, not re-alerted.
    await noteMailFailure({
      slug: wedding.slug,
      kind: 'reminder',
      detail: 'Refused again.',
    })
    await flushFailureAlerts(wedding.slug, send)
    assert.equal(letters.length, 1)
    rows = await listMailFailureAlerts(wedding.slug)
    assert.equal(rows[0]?.failures, 4)
  })

  it('counts a new day on a new row, so the next day alerts again', async () => {
    const slug = 'ses-alert-next-day'
    const yesterday = shiftDate(torontoToday(), -1)
    await noteMailFailure({ slug, kind: 'reminder', detail: 'Old.', day: yesterday })
    await noteMailFailure({ slug, kind: 'reminder', detail: 'Fresh.' })
    const rows = await listMailFailureAlerts(slug)
    assert.equal(rows.length, 2)
    const today = rows.find((row) => row.day === torontoToday())
    assert.equal(today?.failures, 1)
    assert.equal(today?.firstDetail, 'Fresh.')
    assert.equal(today?.alerted, false)
  })

  it('a confirmation failure flushes at once, and a dead Gmail path never throws', async () => {
    const wedding = sampleWedding()
    wedding.slug = 'ses-alert-confirmation'
    await writeRsvp(wedding)
    // No SMTP password in the test env: the alert's own road is down,
    // exactly the case the alert must survive without breaking the send.
    const result = await withMailEnv({}, sesOk(), () =>
      sendRsvpEmail({
        slug: wedding.slug,
        kind: 'confirmation',
        to: 'guest@example.com',
        email: { subject: 'Hi', text: 'Body' },
      }),
    )
    assert.equal(result.delivered, false)
    const rows = await listMailFailureAlerts(wedding.slug)
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.stream, 'guest confirmations')
    assert.equal(rows[0]?.failures, 1)
    assert.equal(rows[0]?.alerted, false)
    assert.ok((rows[0]?.alertDetail ?? '').length > 0)
  })

  it('never counts couple-triggered or duplicate sends', async () => {
    const slug = 'ses-alert-boundary'
    await noteMailFailure({ slug, kind: 'invitation', detail: 'Nope.' })
    await noteMailFailure({ slug, kind: 'sign-in', detail: 'Nope.' })
    const rows = await listMailFailureAlerts(slug)
    assert.equal(rows.length, 0)
  })
})
