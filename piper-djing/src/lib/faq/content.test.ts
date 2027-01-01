import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FAQ_CLOSING, FAQ_INTRO, FAQ_SECTIONS, faqJsonLd } from './content.ts'

describe('faq page', () => {
  it('has all twenty questions from the draft in five sections', () => {
    assert.equal(FAQ_SECTIONS.length, 5)
    assert.equal(FAQ_SECTIONS.flatMap((s) => s.items).length, 20)
    assert.equal(JSON.parse(faqJsonLd()).mainEntity.length, 20)
  })

  it('gives the deposit by package, in the visible answer and the structured data', () => {
    const answer = FAQ_SECTIONS.flatMap((s) => s.items).find((item) => item.q === 'What is the deposit?')?.a
    // Every case a couple can hit, stated plainly: no flat claim stands alone.
    assert.match(String(answer), /For The Main Event or The After Party, the deposit is a flat \$400\./)
    assert.match(String(answer), /The Aisle is \$350\. That is its full price, paid in full\./)
    assert.match(String(answer), /A stag and doe on its own is a \$400 deposit\./)
    assert.match(String(answer), /Add a stag and doe to a full wedding day and the deposit is \$500\./)
    assert.match(String(answer), /A custom event is 30% of the agreed price/)
    assert.match(String(answer), /A non-wedding event is priced per event/)
    const ld = JSON.parse(faqJsonLd()).mainEntity.find((q: { name: string }) => q.name === 'What is the deposit?')
    assert.equal(ld.acceptedAnswer.text, answer)
  })

  it('never claims insurance', () => {
    const all = JSON.stringify([FAQ_INTRO, FAQ_SECTIONS, FAQ_CLOSING])
    assert.doesNotMatch(all, /insur|liability|certificate/i)
  })
})
