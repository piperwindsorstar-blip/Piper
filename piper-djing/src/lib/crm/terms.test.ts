import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { reviseTerms, TERMS_BODY } from './terms.ts'

const HOLD =
  'A date moves from open, to a hold, to booked. It does not move backward. A hold starts when the invoice is sent and the booking has a venue name and a street. The hold date is that day in Toronto. The hold runs 30 days, counting the day it starts.'

const DEPOSIT_NO_CUSTOM =
  'A wedding or a reception on its own is deposited at 30% of the total, to the nearest $25. A remainder that lands exactly halfway rounds down. The Pre-Party, a stag and doe on its own, is a flat $350 deposit. Ceremony only, The Aisle, is $350 paid in full. A full wedding day booked with a stag and doe is one booking, and the deposit for that booking is $500.'

const TRAVEL =
  'Wired uplights are $15 each. One-way driving distance from 39 Butcher Crescent, Brantford. Under 50 km is included. From 50 km to 100 km is $110. Over 100 km, up to 200 km, is $250. Over 200 km is $250 plus a hotel. The Aisle, ceremony only, includes travel.'

const VENUE =
  'If the ceremony is at a separate venue from the reception, a flat $75 second-venue fee applies. Two venues is the maximum; a third venue is not offered.'

const PAYMENT =
  'You can pay by e-transfer to PiperPWeddingDJ@gmail.com, by cash, or by card. Card payments toward the balance carry 13% HST on the amount paid by card. Deposits, e-transfer and cash carry no HST.'

const FEE_PAYMENT =
  'You can pay by e-transfer to PiperPWeddingDJ@gmail.com, by cash, or by card. Card payments carry a 3% card fee on the amount paid by card. E-transfer and cash carry no fee.'

const NO_FEE_PAYMENT =
  'You can pay by e-transfer to PiperPWeddingDJ@gmail.com, by cash, or by card. Card payments carry no extra fee.'

const AGREEMENT =
  '4.5 Sending the deposit, or paying Ceremony only in full, is agreement to these terms. A signature is extra proof of that agreement. A signature by itself does not hold and does not book a date.'

const BOOKED =
  'Once a date is booked, later payments, refunds, and edits do not release it. Only a cancellation or a release changes that status.'

/** The very first document, before distance travel or the Custom event. */
const PREVIOUS = `Piper DJing

${HOLD}

The deposit is 30% of the total, to the nearest $25. A remainder that lands exactly halfway rounds down. Ceremony only is paid in full. A full wedding day booked with a stag and doe is one booking, and the deposit for that booking is $500.

Wired uplights are $15 each. Travel is calculated from the kilometres to each venue. Two venues is the maximum.

${BOOKED}`

/** Distances came in, and the old travel copy ended with "Two venues is the maximum." */
const AT_DISTANCE_TRAVEL = `Piper DJing

${HOLD}

${DEPOSIT_NO_CUSTOM}

${TRAVEL} Two venues is the maximum.

${BOOKED}`

/**
 * The live document, read off piperpweddingdj.services before this change. The
 * venue clause carries a stranded "Two venues is the maximum." and the deposit
 * still predates the Custom event.
 */
const LIVE = `Piper DJing

${HOLD}

${DEPOSIT_NO_CUSTOM}

${TRAVEL}

${VENUE} Two venues is the maximum.

${PAYMENT}

${AGREEMENT}

${BOOKED}`

/** The current document as it was saved while the agreement clause still read "4.5". */
const PREVIOUS_NUMBERED = TERMS_BODY.replace(
  AGREEMENT.slice('4.5 '.length),
  AGREEMENT,
)

describe('terms', () => {
  it('drops the stray "4.5" from the agreement clause', () => {
    assert.doesNotMatch(TERMS_BODY, /4\.5/)
    assert.match(TERMS_BODY, /^Sending the deposit, or paying Ceremony only in full/m)
    assert.equal(reviseTerms(PREVIOUS_NUMBERED), TERMS_BODY)
  })

  it('replaces the oldest deposit and travel sentences', () => {
    assert.equal(reviseTerms(PREVIOUS), TERMS_BODY)
    assert.match(TERMS_BODY, /deposited at a flat \$400/)
    assert.doesNotMatch(TERMS_BODY, /nearest \$25/)
    assert.match(TERMS_BODY, /One-way driving distance from Brantford\./)
    assert.doesNotMatch(TERMS_BODY, /Butcher/)
    assert.match(TERMS_BODY, /\$250 plus a hotel/)
    assert.doesNotMatch(TERMS_BODY, /first 20/)
  })

  it('brings the live document forward', () => {
    assert.equal(reviseTerms(LIVE), TERMS_BODY)
  })

  it('brings a document from the distance-travel era forward', () => {
    assert.equal(reviseTerms(AT_DISTANCE_TRAVEL), TERMS_BODY)
  })

  it('states the packages and the venue fee once each', () => {
    assert.match(
      TERMS_BODY,
      /The Main Event, a full wedding day, is \$1,650\. The After Party, reception only, is \$1,550\. The Pre-Party, a stag and doe, is \$700\. The Aisle, ceremony only, is \$350 paid in full\. The Main Event and The Pre-Party booked together are \$250 off\. Every package covers the night up to 1:00 a\.m\. Overtime after 1:00 a\.m\. is \$250 an hour\./,
    )
    assert.equal(TERMS_BODY.match(/Two venues is the maximum/g)?.length, 1)
    assert.equal(TERMS_BODY.match(/a third venue is not offered/g)?.length, 1)
    assert.doesNotMatch(
      TERMS_BODY,
      /A separate ceremony venue is \$75\. A third venue is not offered\./,
    )
  })

  it('leaves a rewritten document alone', () => {
    const custom = `${TERMS_BODY}\n\nExtra note.`
    assert.equal(reviseTerms(custom), custom)
  })

  it('repairs the doubled payment paragraph and clause 4.5 from the HST wording change', () => {
    const OLD =
      'You can pay by e-transfer to PiperPWeddingDJ@gmail.com, by cash, or by card. Card adds 13% HST, which is charged on the balance, not the deposit.'
    const NEW =
      'You can pay by e-transfer to PiperPWeddingDJ@gmail.com, by cash, or by card. Card payments toward the balance carry 13% HST on the amount paid by card. Deposits, e-transfer and cash carry no HST.'
    const beforeChange = TERMS_BODY.replace(NEW, OLD)
    assert.equal(reviseTerms(beforeChange), TERMS_BODY)
    // What the live book held after one start: the old paragraph, then both again.
    const doubled = PREVIOUS_NUMBERED.replace(NO_FEE_PAYMENT, `${OLD}\n\n${AGREEMENT}\n\n${NEW}`)
    assert.equal(doubled.split('4.5 ').length - 1, 2)
    assert.equal(reviseTerms(doubled), TERMS_BODY)
    assert.equal(reviseTerms(TERMS_BODY), TERMS_BODY)
  })
})

/** The deposit paragraph of the flat-$350 era, as the seed carried it. */
const DEPOSIT_FLAT350 =
  'A wedding or a reception on its own is deposited at 30% of the total, to the nearest $25. A remainder that lands exactly halfway rounds down. The Pre-Party, a stag and doe on its own, is a flat $350 deposit. Ceremony only, The Aisle, is $350 paid in full. A full wedding day booked with a stag and doe is one booking, and the deposit for that booking is $500. A Custom event is deposited at 30% of the agreed price unless Piper sets another deposit. A non-wedding event takes the same terms as the Pre-Party: a flat $350 deposit, or the full price if it is less, unless Piper sets another deposit.'

/** The deposit paragraph as charged since Dec 2026. */
const DEPOSIT_FLAT400 =
  'A wedding or a reception on its own is deposited at a flat $400. The Pre-Party, a stag and doe on its own, is a flat $400 deposit. Ceremony only, The Aisle, is $350 paid in full. A full wedding day booked with a stag and doe is one booking, and the deposit for that booking is $500. A Custom event is deposited at 30% of the agreed price unless Piper sets another deposit. A non-wedding event is priced per event, and Piper sets the deposit when he quotes it.'

describe('flat $400 deposit wording (Dec 22, 2026)', () => {
  it('the current terms state the flat $400 deposit', () => {
    assert.ok(TERMS_BODY.includes(DEPOSIT_FLAT400))
    assert.ok(!TERMS_BODY.includes('nearest $25'))
  })

  it('the flat-$350 paragraph becomes the flat-$400 paragraph', () => {
    const older = TERMS_BODY.replace(DEPOSIT_FLAT400, DEPOSIT_FLAT350)
    assert.notEqual(older, TERMS_BODY)
    assert.equal(reviseTerms(older), TERMS_BODY)
  })

  it("the stored variant's extra discretion sentence goes with it", () => {
    const stored = TERMS_BODY.replace(
      DEPOSIT_FLAT400,
      `${DEPOSIT_FLAT350} A non-wedding event deposit is set at Piper's discretion.`,
    )
    assert.equal(reviseTerms(stored), TERMS_BODY)
  })

  it("the old contract's processing-fee sentence is removed and its HST sentence stays", () => {
    const paragraph =
      'Payment may be made by Electronic Funds Transfer (E-Transfer) to PiperPWeddingDJ@gmail.com, by cash, or by credit card. No Harmonized Sales Tax (HST) is charged on any payment. Credit card payments are subject to a standard third-party processing fee, which will be disclosed prior to processing.'
    const doc = `${TERMS_BODY}\n\nPayment Terms\n\n${paragraph}`
    const revised = reviseTerms(doc)
    assert.doesNotMatch(revised, /processing fee/)
    assert.match(
      revised,
      /No Harmonized Sales Tax \(HST\) is charged on any payment\./,
    )
    assert.equal(
      revised,
      doc.replace(
        ' Credit card payments are subject to a standard third-party processing fee, which will be disclosed prior to processing.',
        '',
      ),
    )
  })
})

describe('card fee wording', () => {
  it('the current terms state no extra fee on card payments', () => {
    assert.ok(TERMS_BODY.includes(NO_FEE_PAYMENT))
    assert.ok(!TERMS_BODY.includes('3% card fee'))
    assert.ok(!TERMS_BODY.includes('HST'))
  })

  it('the 3% card fee sentence becomes the no-fee sentence, once', () => {
    const older = TERMS_BODY.replace(NO_FEE_PAYMENT, FEE_PAYMENT)
    assert.equal(reviseTerms(older), TERMS_BODY)
    assert.equal(reviseTerms(older).split(NO_FEE_PAYMENT).length, 2)
  })

  it('the HST payment sentence becomes the no-fee sentence, once', () => {
    const older = TERMS_BODY.replace(NO_FEE_PAYMENT, PAYMENT)
    assert.equal(reviseTerms(older), TERMS_BODY)
  })
})

describe('non-wedding deposit wording, day two', () => {
  it('the earlier non-wedding sentence (no "unless" clause) comes forward too', () => {
    const eventEra = `${DEPOSIT_FLAT350.replace(', unless Piper sets another deposit.', '.')}`
    const before = TERMS_BODY.replace(DEPOSIT_FLAT400, eventEra)
    assert.notEqual(before, TERMS_BODY)
    assert.equal(reviseTerms(before), TERMS_BODY)
  })
})
