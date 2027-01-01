import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decodeWords } from '../crm/mime-header.ts'
import { sendSesEmail, sesRequestBody } from '../crm/ses.server.ts'
import { sampleWedding } from './demo.ts'
import {
  confirmationEmail,
  deadlineSummaryEmail,
  reminderEmail,
  replyNoticeEmail,
} from './emails.ts'
import { catererCsv, overviewStats } from './model.ts'

/**
 * Wire-format tests for the SES road, at the transport boundary.
 *
 * SES v2's Simple content takes RAW text — Data is the subject and body
 * themselves, in the named charset, and SES composes the MIME message
 * (and its header encoding) itself. The SMTP road is the opposite: it
 * writes real MIME headers, where RFC 2047 encoded-words belong. Batch
 * S2 exists because the Simple road was fed encoded-words: a subject
 * long enough to need two of them carries a literal CRLF fold inside
 * Subject.Data, and the composed message came out corrupted — Gmail
 * showed the reminder's MIME source as its body and left half the
 * subject as a dangling "=?UTF-8?B?…?=" fragment (live, Dec 17, 2026).
 * These tests pin what actually goes on the wire for every letter
 * shape the RSVP mailer can hand the transport.
 */

const url = 'https://piperpweddingdj.services/rsvp/vows-and-tester/p/abc'

/** The live fixture: the test wedding whose reminder garbled. */
function vowsAndTester() {
  const wedding = sampleWedding()
  wedding.slug = 'vows-and-tester'
  wedding.partnerOne = 'Vows'
  wedding.partnerTwo = 'Tester'
  wedding.deadline = '2027-05-29'
  const party = wedding.parties[0]
  assert.ok(party)
  party.name = 'Reminder Probe'
  return { wedding, party }
}

type SimpleBody = {
  FromEmailAddress: string
  Content: {
    Simple: {
      Subject: { Data: string; Charset: string }
      Body: {
        Text: { Data: string }
        Html?: { Data: string }
      }
    }
  }
}

function simpleBody(letter: Parameters<typeof sesRequestBody>[0]['letter'], fromName?: string): SimpleBody {
  return sesRequestBody({
    to: 'guest@example.com',
    fromName,
    letter,
  }) as unknown as SimpleBody
}

/** No encoded-words and no raw line breaks may ride in an API field. */
function assertRawField(value: string, label: string) {
  assert.ok(!value.includes('=?'), `${label} carries an encoded-word: ${JSON.stringify(value)}`)
  assert.ok(!/[\r\n]/u.test(value), `${label} carries a line break: ${JSON.stringify(value)}`)
}

describe('ses wire format — simple road', () => {
  it('sends the reminder subject as the plain subject, not encoded-words', () => {
    const { wedding, party } = vowsAndTester()
    const letter = reminderEmail(wedding, party, url)
    // The exact subject that garbled live.
    assert.equal(
      letter.subject,
      'A gentle reminder · RSVP for Vows & Tester by May 29',
    )
    const body = simpleBody(letter, letter.fromName)
    assert.equal(
      body.Content.Simple.Subject.Data,
      'A gentle reminder · RSVP for Vows & Tester by May 29',
    )
    assertRawField(body.Content.Simple.Subject.Data, 'Subject.Data')
    assertRawField(body.FromEmailAddress, 'FromEmailAddress')
    assert.equal(
      body.FromEmailAddress,
      'Vows & Tester · RSVP <rsvp@piperpweddingdj.services>',
    )
    // The body on the wire is the letter's own text — never a nested
    // MIME document (that is what Gmail ended up displaying live).
    assert.equal(body.Content.Simple.Body.Text.Data, letter.text)
    assert.ok(!body.Content.Simple.Body.Text.Data.includes('MIME-Version'))
    assert.ok(!body.Content.Simple.Body.Text.Data.includes('Content-Type:'))
    assert.ok(!body.Content.Simple.Body.Text.Data.includes('=_Part_'))
    assert.equal(body.Content.Simple.Body.Html?.Data, letter.html)
  })

  it('sends a non-ASCII reply-notice subject as raw text too', () => {
    const { wedding, party } = vowsAndTester()
    const letter = replyNoticeEmail(
      wedding,
      party,
      overviewStats(wedding, Date.now()),
      url,
    )
    assert.ok(letter.subject.includes('·'))
    const body = simpleBody(letter, letter.fromName)
    assert.equal(body.Content.Simple.Subject.Data, letter.subject)
    assertRawField(body.Content.Simple.Subject.Data, 'Subject.Data')
  })

  it('keeps the ASCII confirmation subject exactly as written (control)', () => {
    const { wedding, party } = vowsAndTester()
    const letter = confirmationEmail(wedding, party, url)
    const body = simpleBody(letter, letter.fromName)
    assert.equal(body.Content.Simple.Subject.Data, letter.subject)
    assert.equal(body.Content.Simple.Body.Text.Data, letter.text)
  })

  it('never folds a long non-ASCII From name into encoded-words', () => {
    // A display name past encodeWords' 45-byte chunk folds into
    // several encoded-words joined by CRLF — the same corruption
    // class as the reminder subject, one field over.
    const body = simpleBody(
      { subject: 'Hi', text: 'Body' },
      'Alexandria Featherstonehaugh & Maximilian · RSVP',
    )
    assertRawField(body.FromEmailAddress, 'FromEmailAddress')
    assert.equal(
      body.FromEmailAddress,
      'Alexandria Featherstonehaugh & Maximilian · RSVP <rsvp@piperpweddingdj.services>',
    )
  })

  it('puts the same clean payload on the wire through sendSesEmail', async () => {
    const { wedding, party } = vowsAndTester()
    const letter = reminderEmail(wedding, party, url)
    let seen: { init: RequestInit } | null = null
    const result = await sendSesEmail(
      {
        to: 'guest@example.com',
        fromName: letter.fromName,
        replyTo: ['couple@example.com'],
        letter,
      },
      {
        env: {
          SES_ACCESS_KEY_ID: 'AKIDTEST',
          SES_SECRET_ACCESS_KEY: 'test-secret',
        },
        fetch: async (_url, init) => {
          seen = { init: init ?? {} }
          return new Response(JSON.stringify({ MessageId: 'x' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        },
      },
    )
    assert.equal(result.delivered, true)
    assert.ok(seen)
    const call = seen as unknown as { init: RequestInit }
    const payload = JSON.parse(String(call.init.body)) as SimpleBody & {
      ReplyToAddresses: string[]
    }
    assert.equal(
      payload.Content.Simple.Subject.Data,
      'A gentle reminder · RSVP for Vows & Tester by May 29',
    )
    assertRawField(payload.Content.Simple.Subject.Data, 'Subject.Data')
    assertRawField(payload.FromEmailAddress, 'FromEmailAddress')
    assert.deepEqual(payload.ReplyToAddresses, ['couple@example.com'])
  })
})

describe('ses wire format — raw road (attachments)', () => {
  it('wraps the deadline summary in exactly one well-formed MIME message', () => {
    const wedding = sampleWedding()
    const letter = deadlineSummaryEmail(
      wedding,
      overviewStats(wedding, Date.now()),
      catererCsv(wedding),
    )
    assert.ok((letter.attachments ?? []).length > 0)
    const body = sesRequestBody({
      to: 'couple@example.com',
      fromName: letter.fromName,
      letter,
    }) as unknown as { Content: { Raw: { Data: string } } }
    const raw = Buffer.from(body.Content.Raw.Data, 'base64').toString('utf8')
    // One message: each structural header appears exactly once, and
    // decoding the subject header returns the intended subject.
    assert.equal((raw.match(/^Subject:/gmu) ?? []).length, 1)
    assert.equal((raw.match(/^From:/gmu) ?? []).length, 1)
    assert.equal((raw.match(/^MIME-Version:/gmu) ?? []).length, 1)
    const subjectLine = raw.match(/^Subject: (.+)$/mu)?.[1] ?? ''
    assert.equal(decodeWords(subjectLine), letter.subject)
    // The CSV rides as an attachment part, intact.
    const attachment = (letter.attachments ?? [])[0]
    assert.ok(attachment)
    assert.ok(raw.includes(`filename="${attachment.filename}"`))
    assert.ok(raw.includes('Content-Type: multipart/mixed'))
    // No second MIME document nested inside the text part.
    const textPart = raw.split('\r\n\r\n')[1] ?? ''
    assert.ok(!textPart.startsWith('From:'))
  })
})
