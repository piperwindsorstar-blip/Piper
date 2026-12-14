import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PUBLIC_EMAIL } from '../crm/defaults.ts'
import { questionLetter, replyAuthorLabel } from './questions.ts'

describe('couple questions', () => {
  it('puts the RSVP id, couple, text, and time in the owner email', () => {
    assert.equal(PUBLIC_EMAIL, 'PiperPWeddingDJ@gmail.com')
    const letter = questionLetter({
      rsvpId: 'sarah-and-michael',
      couple: 'Sarah & Michael',
      text: 'Can the first dance be September?',
      askedAt: '2026-10-11T21:00:00.000Z',
    })
    assert.equal(letter.subject, 'Question from Sarah & Michael')
    assert.match(letter.text, /sarah-and-michael/)
    assert.match(letter.text, /Sarah & Michael/)
    assert.match(letter.text, /Can the first dance be September\?/)
    assert.match(letter.text, /2026-10-11T21:00:00.000Z/)
  })
})

describe('reply author label', () => {
  it("says Martin replied only for a reply recorded as Martin's", () => {
    assert.equal(
      replyAuthorLabel({ reply: 'Yes, 7pm works.', replyAuthor: 'martin' }),
      'Martin replied',
    )
  })
  it('labels team replies as the team’s', () => {
    assert.equal(
      replyAuthorLabel({ reply: 'Sorted!', replyAuthor: 'team' }),
      'Piper P team replied',
    )
  })
  it('uses a neutral label — never a guess — when no sender was stored', () => {
    for (const replyAuthor of ['system', '']) {
      assert.equal(
        replyAuthorLabel({ reply: 'Sorted!', replyAuthor }),
        'Replied',
      )
    }
    assert.equal(replyAuthorLabel({ reply: '', replyAuthor: 'martin' }), '')
  })
})
