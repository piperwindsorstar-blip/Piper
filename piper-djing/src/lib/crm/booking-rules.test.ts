import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cancelBooking,
  countedCents,
  dateIsTaken,
  depositCovered,
  figuresFor,
  invoiceBalance,
  invoiceControls,
  markInvoiceSent,
  matchCustom,
  recordMoney,
  releaseBooking,
  voidInvoice,
} from './booking-rules.ts'
import type { BookingState, InvoiceState } from './booking-rules.ts'

const base = (): BookingState => ({
  partnerOne: 'Alex',
  partnerTwo: 'Jordan',
  eventDate: '2027-08-14',
  stagDate: '2027-06-12',
  packageId: 'full',
  withStag: true,
  uplights: 0,
  venueKm: [],
  venueName: 'The Hall',
  venueStreet: '1 King Street',
  sample: false,
  discountCents: 0,
  status: 'open',
  totalCents: 235000,
  depositCents: 50000,
  holdStartedOn: null,
  stagReleased: false,
})

const draft = (): InvoiceState => ({
  status: 'draft',
  totalCents: 235000,
  depositCents: 50000,
  receivedCents: 0,
})

describe('custom weddings', () => {
  it('keeps the four saved totals and deposits', () => {
    const cases = [
      ['CJ', 'Laura', '2027-03-12', 100000, 30000],
      ['Kevin', 'Jasmine', '2027-06-05', 170000, 50000],
      ['Lance', 'Diana', '2027-06-20', 130000, 30000],
      ['Cobi', 'Cameron', '2027-07-17', 140000, 40000],
    ] as const
    for (const [one, two, date, total, deposit] of cases) {
      const figures = figuresFor({
        ...base(),
        partnerOne: one,
        partnerTwo: two,
        eventDate: date,
        withStag: false,
        packageId: 'full',
      })
      assert.equal(figures.totalCents, total)
      assert.equal(figures.depositCents, deposit)
    }
  })

  it('does not treat the same names on another date as an exception', () => {
    assert.equal(matchCustom('CJ', 'Laura', '2027-04-01'), null)
  })
})

describe('status', () => {
  it('starts a hold when a sent invoice has a venue and a street', () => {
    const result = markInvoiceSent(
      base(),
      draft(),
      new Date('2027-01-15T15:00:00.000Z'),
    )
    assert.equal(result.booking.status, 'hold')
    assert.equal(result.booking.holdStartedOn, '2027-01-15')
    assert.equal(result.newlyBooked, false)
  })

  it('does not hold without a street', () => {
    const result = markInvoiceSent(
      { ...base(), venueStreet: '' },
      draft(),
      new Date('2027-01-15T15:00:00.000Z'),
    )
    assert.equal(result.booking.status, 'open')
  })

  it('books only when a sent invoice is above $0 and the deposit is cleared', () => {
    const held = markInvoiceSent(
      base(),
      draft(),
      new Date('2027-01-15T15:00:00.000Z'),
    )
    const paid = recordMoney(held.booking, held.invoice, 50000)
    assert.equal(paid.booking.status, 'booked')
    assert.equal(paid.newlyBooked, true)
  })

  it('a deposit books an open booking (clause 4.5), even on a draft invoice', () => {
    const sent = recordMoney(base(), { ...draft(), status: 'sent' }, 50000)
    assert.equal(sent.booking.status, 'booked')
    assert.equal(sent.newlyBooked, true)
    const drafted = recordMoney(base(), draft(), 50000)
    assert.equal(drafted.booking.status, 'booked')
    assert.equal(drafted.invoice.status, 'sent')
    const short = recordMoney(base(), draft(), 49999)
    assert.equal(short.booking.status, 'open')
    assert.equal(short.invoice.status, 'draft')
    // Already booked with a draft invoice: paying marks it sent too.
    const booked = recordMoney({ ...base(), status: 'booked' }, draft(), 50000)
    assert.equal(booked.invoice.status, 'sent')
    assert.equal(recordMoney(base(), { ...draft(), status: 'void' }, 50000).invoice.status, 'void')
  })

  it('a deposit never books a void invoice or revives a cancelled or released date', () => {
    assert.equal(recordMoney(base(), { ...draft(), status: 'void' }, 50000).booking.status, 'open')
    assert.equal(recordMoney({ ...base(), status: 'cancelled' }, draft(), 50000).booking.status, 'cancelled')
    assert.equal(recordMoney({ ...base(), status: 'released' }, draft(), 50000).booking.status, 'released')
  })

  it('a sample booking books too (it stays off the calendar)', () => {
    const paid = recordMoney({ ...base(), sample: true }, draft(), 50000)
    assert.equal(paid.booking.status, 'booked')
    assert.equal(dateIsTaken([paid.booking], paid.booking.eventDate, '2026-10-13'), false)
  })

  it('books a stag only after the flat $400 deposit', () => {
    const booking: BookingState = {
      ...base(),
      packageId: 'stag',
      withStag: false,
      stagDate: null,
      totalCents: 81000,
      depositCents: 40000,
      status: 'hold',
      holdStartedOn: '2027-01-01',
    }
    const invoice: InvoiceState = {
      status: 'sent',
      totalCents: 81000,
      depositCents: 40000,
      receivedCents: 0,
    }
    const short = recordMoney(booking, invoice, 20000)
    assert.equal(short.newlyBooked, false)
    assert.equal(short.booking.status, 'hold')
    const covered = recordMoney(booking, invoice, 40000)
    assert.equal(covered.newlyBooked, true)
    assert.equal(covered.booking.status, 'booked')
  })

  it('does not book a $0 total', () => {
    const held = markInvoiceSent(
      base(),
      { ...draft(), totalCents: 0, depositCents: 0 },
      new Date('2027-01-15T15:00:00.000Z'),
    )
    const paid = recordMoney(held.booking, held.invoice, 50000)
    assert.equal(paid.booking.status, 'hold')
    assert.equal(paid.newlyBooked, false)
  })

  it('does not set newlyBooked on a date that is already booked', () => {
    const booked = {
      ...base(),
      status: 'booked' as const,
      holdStartedOn: '2027-01-01',
    }
    const again = recordMoney(
      booked,
      { ...draft(), status: 'sent', receivedCents: 50000 },
      1000,
    )
    assert.equal(again.newlyBooked, false)
    assert.equal(again.booking.status, 'booked')
  })

  it('does not unbook when money is refunded', () => {
    const booked = { ...base(), status: 'booked' as const }
    const refunded = recordMoney(
      booked,
      { ...draft(), status: 'sent', receivedCents: 50000 },
      -50000,
    )
    assert.equal(refunded.booking.status, 'booked')
    assert.equal(refunded.invoice.receivedCents, 0)
  })

  it('gives a void invoice a zero balance and keeps what was received', () => {
    const voided = voidInvoice(base(), {
      ...draft(),
      status: 'sent',
      receivedCents: 20000,
    })
    assert.equal(invoiceBalance(voided.invoice), 0)
    assert.equal(voided.invoice.receivedCents, 20000)
    assert.equal(voided.booking.status, 'open')
  })

  it('releases and cancels without booking', () => {
    assert.equal(releaseBooking(base(), draft()).booking.status, 'released')
    assert.equal(cancelBooking(base(), draft()).newlyBooked, false)
  })
})

describe('the public date check', () => {
  it('treats a live hold and a booking as taken', () => {
    const today = '2027-01-20'
    const hold: BookingState = {
      ...base(),
      status: 'hold',
      holdStartedOn: '2027-01-10',
    }
    const booked: BookingState = {
      ...base(),
      status: 'booked',
      eventDate: '2027-09-01',
    }
    assert.equal(dateIsTaken([hold], '2027-08-14', today), true)
    assert.equal(dateIsTaken([booked], '2027-09-01', today), true)
  })

  it('ignores samples and a released stag date', () => {
    const sample: BookingState = { ...base(), sample: true, status: 'booked' }
    const releasedStag: BookingState = {
      ...base(),
      status: 'booked',
      stagReleased: true,
    }
    assert.equal(dateIsTaken([sample], '2027-08-14', '2027-01-20'), false)
    assert.equal(dateIsTaken([releasedStag], '2027-06-12', '2027-01-20'), false)
    assert.equal(dateIsTaken([releasedStag], '2027-08-14', '2027-01-20'), true)
  })

  it('offers send and void only while an invoice is still live', () => {
    assert.deepEqual(invoiceControls(null), {
      send: false,
      canVoid: false,
      blocked: 'That booking has no invoice.',
    })
    assert.equal(invoiceControls('void').blocked, 'A void invoice stays void.')
    assert.equal(invoiceControls('void').send, false)
    assert.equal(invoiceControls('draft').send, true)
    assert.equal(invoiceControls('draft').canVoid, true)
    assert.equal(invoiceControls('sent').canVoid, true)
    assert.equal(invoiceControls('sent').blocked, null)
  })

  it('leaves samples out of the totals', () => {
    assert.equal(
      countedCents([{ ...base(), sample: true, totalCents: 999 }, base()]),
      235000,
    )
  })
})

describe('a booking with no deposit', () => {
  const event = (): BookingState => ({
    ...base(),
    partnerOne: 'Kelly',
    partnerTwo: '',
    packageId: 'custom',
    withStag: false,
    stagDate: null,
    totalCents: 27500,
    depositCents: 0,
  })
  const sent = (): InvoiceState => ({
    status: 'sent',
    totalCents: 27500,
    depositCents: 0,
    receivedCents: 0,
  })

  it('counts a $0 deposit as covered with nothing received', () => {
    assert.equal(depositCovered(0, 0), true)
    assert.equal(depositCovered(50000, 49999), false)
    assert.equal(depositCovered(50000, 50000), true)
  })

  it('books when its invoice is sent, with nothing received', () => {
    const result = markInvoiceSent(
      event(),
      { ...sent(), status: 'draft' },
      new Date('2026-11-30T15:00:00.000Z'),
    )
    assert.equal(result.booking.status, 'booked')
    assert.equal(result.newlyBooked, true)
    assert.equal(result.invoice.status, 'sent')
    assert.equal(result.invoice.receivedCents, 0)
  })

  it('books on a no-money recheck of a sent invoice (an edit save)', () => {
    const result = recordMoney(event(), sent(), 0)
    assert.equal(result.booking.status, 'booked')
    assert.equal(result.newlyBooked, true)
  })

  it('a deposit still has to clear when one is asked', () => {
    const booking = { ...event(), depositCents: 10000 }
    const invoice = { ...sent(), depositCents: 10000 }
    const short = recordMoney(booking, invoice, 9999)
    assert.equal(short.booking.status, 'open')
    assert.equal(short.newlyBooked, false)
    const covered = recordMoney(booking, invoice, 10000)
    assert.equal(covered.booking.status, 'booked')
    assert.equal(covered.newlyBooked, true)
  })

  it('never books a void invoice, a cancelled date or a $0 total', () => {
    assert.equal(
      recordMoney(event(), { ...sent(), status: 'void' }, 0).booking.status,
      'open',
    )
    assert.equal(
      recordMoney({ ...event(), status: 'cancelled' }, sent(), 0).booking
        .status,
      'cancelled',
    )
    assert.equal(
      recordMoney(event(), { ...sent(), totalCents: 0 }, 0).booking.status,
      'open',
    )
  })
})

describe('non-wedding events', () => {
  const base = {
    partnerOne: 'Dana Quinn',
    partnerTwo: '',
    eventDate: '2026-12-18',
    stagDate: null,
    packageId: 'custom' as const,
    withStag: false,
    uplights: 0,
    venueKm: [],
    venueName: '',
    venueStreet: '',
    sample: false,
  }
  it('with no deposit set, take 30% of the price, to the nearest $25', () => {
    const figures = figuresFor({ ...base, customTotalCents: 90000, nonWedding: true })
    assert.equal(figures.totalCents, 90000)
    assert.equal(figures.depositCents, 27500)
  })
  it('a small price takes 30% of it, not a flat figure', () => {
    assert.equal(figuresFor({ ...base, customTotalCents: 25000, nonWedding: true }).depositCents, 7500)
  })
  it('the 30% never takes more than a discount leaves', () => {
    const figures = figuresFor({ ...base, customTotalCents: 30000, discountCents: 25000, nonWedding: true })
    assert.equal(figures.totalCents, 5000)
    assert.equal(figures.depositCents, 5000)
  })
})

describe('non-wedding custom deposit', () => {
  const base = {
    partnerOne: 'Dana Quinn', partnerTwo: '', eventDate: '2026-12-18', stagDate: null,
    packageId: 'custom' as const, withStag: false, uplights: 0, venueKm: [],
    venueName: '', venueStreet: '', sample: false, nonWedding: true,
  }
  it('Piper can set it', () => {
    assert.equal(figuresFor({ ...base, customTotalCents: 90000, customDepositCents: 20000 }).depositCents, 20000)
  })
  it('never more than the price', () => {
    assert.equal(figuresFor({ ...base, customTotalCents: 30000, customDepositCents: 50000 }).depositCents, 30000)
  })
})

describe('custom event deposit stays at 30%', () => {
  const base = {
    partnerOne: 'Dana Quinn', partnerTwo: '', eventDate: '2026-12-18', stagDate: null,
    packageId: 'custom' as const, withStag: false, uplights: 0, venueKm: [],
    venueName: '', venueStreet: '', sample: false,
  }
  it('an unset custom deposit is 30% of the total, to the nearest $25', () => {
    const figures = figuresFor({ ...base, customTotalCents: 100000 })
    assert.equal(figures.totalCents, 100000)
    assert.equal(figures.depositCents, 30000)
    assert.equal(figures.depositCents + (figures.totalCents - figures.depositCents), figures.totalCents)
  })
})

describe('wedding deposit is a flat $400', () => {
  const base = {
    partnerOne: 'Dana Quinn', partnerTwo: 'Sam Lee', eventDate: '2027-09-18', stagDate: null,
    withStag: false, uplights: 0, venueKm: [],
    venueName: '', venueStreet: '', sample: false,
  }
  it('the full wedding day deposits $400 of $1,650', () => {
    const figures = figuresFor({ ...base, packageId: 'full' as const })
    assert.equal(figures.totalCents, 165000)
    assert.equal(figures.depositCents, 40000)
  })
  it('the reception deposits $400 of $1,550', () => {
    const figures = figuresFor({ ...base, packageId: 'reception' as const })
    assert.equal(figures.totalCents, 155000)
    assert.equal(figures.depositCents, 40000)
  })
  it('The Aisle deposits its full $350 and no more', () => {
    const figures = figuresFor({ ...base, packageId: 'ceremony' as const })
    assert.equal(figures.totalCents, 35000)
    assert.equal(figures.depositCents, 35000)
  })
  it('the stag and doe on its own deposits $400 of $700', () => {
    const figures = figuresFor({ ...base, packageId: 'stag' as const })
    assert.equal(figures.totalCents, 70000)
    assert.equal(figures.depositCents, 40000)
    assert.equal(figures.depositCents + (figures.totalCents - figures.depositCents), figures.totalCents)
  })
  it('a full day plus a stag deposits $500 of $2,350', () => {
    const figures = figuresFor({ ...base, packageId: 'full' as const, withStag: true })
    assert.equal(figures.totalCents, 235000)
    assert.equal(figures.depositCents, 50000)
    assert.equal(figures.depositCents + (figures.totalCents - figures.depositCents), figures.totalCents)
  })
})
