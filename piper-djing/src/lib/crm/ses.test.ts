import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decodeWords } from './mime-header.ts'
import {
  sendSesEmail,
  sesConfig,
  sesRequestBody,
  sesStreamEnabled,
  signV4,
} from './ses.server.ts'

describe('sigv4 signer', () => {
  it('matches the worked example in AWS’s own documentation', async () => {
    // From "Signature Version 4 signing process" (AWS docs): ListUsers
    // on IAM with the documentation credentials, 2015-08-30T12:36:00Z.
    const signed = await signV4({
      method: 'GET',
      host: 'iam.amazonaws.com',
      path: '/',
      query: 'Action=ListUsers&Version=2010-05-08',
      headers: {
        'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
        'x-amz-date': '20150830T123600Z',
      },
      payload: '',
      service: 'iam',
      region: 'us-east-1',
      accessKeyId: 'AKIDEXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
      amzDate: '20150830T123600Z',
    })
    assert.equal(
      signed.signature,
      '5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7',
    )
    assert.equal(signed.signedHeaders, 'content-type;host;x-amz-date')
    assert.match(
      signed.headers.Authorization ?? '',
      /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20150830\/us-east-1\/iam\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=5d672d/u,
    )
  })
})

describe('ses configuration', () => {
  it('needs both keys before SES counts as set up', () => {
    assert.equal(sesConfig({}), null)
    assert.equal(sesConfig({ SES_ACCESS_KEY_ID: 'x' }), null)
    assert.equal(sesConfig({ SES_SECRET_ACCESS_KEY: 'y' }), null)
    assert.deepEqual(
      sesConfig({ SES_ACCESS_KEY_ID: ' x ', SES_SECRET_ACCESS_KEY: ' y ' }),
      { accessKeyId: 'x', secretAccessKey: 'y' },
    )
  })

  it('stream switches default off and only an on-value flips them', () => {
    assert.equal(sesStreamEnabled('CONFIRMATIONS', {}), false)
    assert.equal(
      sesStreamEnabled('CONFIRMATIONS', { RSVP_SES_CONFIRMATIONS: 'off' }),
      false,
    )
    assert.equal(
      sesStreamEnabled('CONFIRMATIONS', { RSVP_SES_CONFIRMATIONS: 'on' }),
      true,
    )
    assert.equal(
      sesStreamEnabled('SIGNIN', { RSVP_SES_SIGNIN: ' TRUE ' }),
      true,
    )
    // One stream's switch never flips another.
    assert.equal(
      sesStreamEnabled('REMINDERS', { RSVP_SES_CONFIRMATIONS: 'on' }),
      false,
    )
  })
})

const KEYS = {
  SES_ACCESS_KEY_ID: 'AKIDTEST',
  SES_SECRET_ACCESS_KEY: 'test-secret',
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('ses send', () => {
  it('reports itself unconfigured instead of sending when keys are absent', async () => {
    let called = false
    const result = await sendSesEmail(
      { to: 'a@example.com', letter: { subject: 'Hi', text: 'Body' } },
      {
        env: {},
        fetch: async () => {
          called = true
          return jsonResponse(200, {})
        },
      },
    )
    assert.equal(called, false)
    assert.equal(result.delivered, false)
    assert.equal(result.transport, 'ses')
    assert.match(result.detail, /not set up/u)
  })

  it('posts a signed simple message and maps success', async () => {
    let seen: { url: string; init: RequestInit } | null = null
    const result = await sendSesEmail(
      {
        to: 'guest@example.com',
        fromName: 'Mark & Mya · RSVP',
        replyTo: ['couple@example.com', 'partner@example.com'],
        letter: { subject: 'Your RSVP is in', text: 'Thanks!', html: '<p>Thanks!</p>' },
      },
      {
        env: KEYS,
        now: new Date('2026-12-17T12:00:00Z'),
        fetch: async (url, init) => {
          seen = { url: String(url), init: init ?? {} }
          return jsonResponse(200, { MessageId: 'abc' })
        },
      },
    )
    assert.equal(result.delivered, true)
    assert.equal(result.detail, 'Sent.')
    assert.ok(seen)
    const call = seen as unknown as { url: string; init: RequestInit }
    assert.equal(call.url, 'https://email.us-east-2.amazonaws.com/v2/email/outbound-emails')
    const headers = (call.init.headers ?? {}) as Record<string, string>
    assert.match(headers.Authorization ?? '', /AWS4-HMAC-SHA256 Credential=AKIDTEST\/20261217\/us-east-2\/ses\/aws4_request/u)
    const body = JSON.parse(String(call.init.body)) as {
      FromEmailAddress: string
      ReplyToAddresses: string[]
      Content: { Simple: { Body: { Html?: unknown; Text: unknown } } }
    }
    assert.match(body.FromEmailAddress, /rsvp@piperpweddingdj\.services/u)
    assert.match(decodeWords(body.FromEmailAddress), /Mark & Mya · RSVP/u)
    assert.deepEqual(body.ReplyToAddresses, [
      'couple@example.com',
      'partner@example.com',
    ])
    assert.ok(body.Content.Simple.Body.Html)
    assert.ok(body.Content.Simple.Body.Text)
  })

  it('carries attachments as a raw MIME message', () => {
    const body = sesRequestBody({
      to: 'couple@example.com',
      letter: {
        subject: 'Final counts',
        text: 'Attached.',
        attachments: [
          { filename: 'caterer.csv', content: 'Name,Meal\nA,Beef', contentType: 'text/csv' },
        ],
      },
    }) as { Content: { Raw: { Data: string } } }
    const raw = Buffer.from(body.Content.Raw.Data, 'base64').toString('utf8')
    assert.match(raw, /Content-Type: multipart\/mixed/u)
    assert.match(raw, /caterer\.csv/u)
    assert.match(raw, /Final counts/u)
  })

  it('maps an SES refusal to the shared failure shape', async () => {
    const result = await sendSesEmail(
      { to: 'bad@example.com', letter: { subject: 'Hi', text: 'Body' } },
      {
        env: KEYS,
        fetch: async () =>
          jsonResponse(400, {
            __type: 'MessageRejected',
            message: 'Email address is not verified.',
          }),
      },
    )
    assert.equal(result.delivered, false)
    assert.equal(result.transport, 'ses')
    assert.match(result.detail, /Email address is not verified/u)
  })

  it('maps a network failure to the shared failure shape', async () => {
    const result = await sendSesEmail(
      { to: 'a@example.com', letter: { subject: 'Hi', text: 'Body' } },
      {
        env: KEYS,
        fetch: async () => {
          throw new Error('socket closed')
        },
      },
    )
    assert.equal(result.delivered, false)
    assert.match(result.detail, /socket closed/u)
  })
})
