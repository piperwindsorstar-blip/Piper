import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createEventInquiry,
  createInquiry,
  dateOpen,
  listBookings,
  listLeads,
} from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('inquiries', { skip: liveBook }, () => {
  it('saves a lead with the stag and doe choice before any thank-you', async () => {
    const result = await createInquiry({
      partnerOne: 'Casey',
      partnerTwo: 'Drew',
      email: 'casey@example.com',
      phone: '519-555-0100',
      eventDate: '2026-12-20',
      packageId: 'full',
      withStag: true,
      stagDate: '2026-11-08',
      message: 'Outdoor ceremony',
    })
    assert.equal(result.ok, true)
    const leads = await listLeads()
    const lead = leads.find((item) => item.email === 'casey@example.com')
    assert.ok(lead)
    assert.equal(lead.partnerOne, 'Casey')
    assert.equal(lead.partnerTwo, 'Drew')
    assert.equal(lead.phone, '519-555-0100')
    assert.equal(lead.eventDate, '2026-12-20')
    assert.equal(lead.packageId, 'full')
    assert.equal(lead.withStag, true)
    assert.equal(lead.stagDate, '2026-11-08')
    assert.equal(lead.message, 'Outdoor ceremony')
  })

  it('still saves the lead when the date is already held', async () => {
    const first = await createInquiry({
      partnerOne: 'Erin',
      partnerTwo: 'Finn',
      email: 'erin@example.com',
      phone: '',
      eventDate: '2026-12-22',
      packageId: 'ceremony',
      withStag: false,
      stagDate: null,
      message: '',
    })
    assert.equal(first.ok, true)
    const second = await createInquiry({
      partnerOne: 'Gale',
      partnerTwo: 'Harper',
      email: 'gale@example.com',
      phone: '519-555-0199',
      eventDate: '2026-12-22',
      packageId: 'reception',
      withStag: false,
      stagDate: null,
      message: 'Second inquiry',
    })
    assert.equal(second.ok, true)
    const leads = await listLeads()
    const saved = leads.filter((lead) => lead.eventDate === '2026-12-22')
    assert.equal(saved.length, 2)
    assert.equal(
      saved.some((lead) => lead.withStag),
      false,
    )
  })

  it('answers a repeat wedding inquiry as already on file, saving one lead', async () => {
    const input = {
      partnerOne: 'Robin',
      partnerTwo: 'Skyler',
      email: 'robin@example.com',
      phone: '519-555-0142',
      eventDate: '2028-06-16',
      packageId: 'full',
      withStag: false,
      stagDate: null,
      message: 'Lakeside venue',
    }
    const first = await createInquiry(input)
    assert.equal(first.ok, true)
    if (!first.ok) throw new Error('unreachable')
    assert.equal(first.alreadyHaveIt, undefined)
    const second = await createInquiry(input)
    assert.equal(second.ok, true)
    if (!second.ok) throw new Error('unreachable')
    assert.equal(second.alreadyHaveIt, true)
    const leads = await listLeads()
    assert.equal(
      leads.filter((lead) => lead.email === 'robin@example.com').length,
      1,
    )
  })

  it('answers a transferred wedding as already on file, not an error', async () => {
    const result = await createInquiry({
      partnerOne: 'Cobi',
      partnerTwo: 'Cameron',
      email: 'cobi@example.com',
      phone: '',
      eventDate: '2027-07-17',
      packageId: 'full',
      withStag: false,
      stagDate: null,
      message: '',
    })
    assert.equal(result.ok, true)
    if (!result.ok) throw new Error('unreachable')
    assert.equal(result.alreadyHaveIt, true)
    const leads = await listLeads()
    assert.equal(
      leads.some((lead) => lead.email === 'cobi@example.com'),
      false,
    )
  })

  it('answers a repeat event inquiry as already on file, saving one lead', async () => {
    const input = {
      name: 'Robin Ellis',
      email: 'robin-event@example.com',
      phone: '',
      eventDate: '2028-06-17',
      event: 'Birthday party',
      message: 'Backyard party',
    }
    const first = await createEventInquiry(input)
    assert.equal(first.ok, true)
    const second = await createEventInquiry(input)
    assert.equal(second.ok, true)
    if (!second.ok) throw new Error('unreachable')
    assert.equal(second.alreadyHaveIt, true)
    const leads = await listLeads()
    assert.equal(
      leads.filter((lead) => lead.email === 'robin-event@example.com').length,
      1,
    )
  })

  it('saves a wedding inquiry that carries only the required fields', async () => {
    // First names only, no phone, no venue, no second venue: the slimmed
    // wedding form must still land a lead and the draft booking.
    assert.equal(await dateOpen('2028-09-20'), true)
    const result = await createInquiry({
      partnerOne: 'Vows',
      partnerTwo: 'Casey',
      email: 'vows-casey@example.com',
      phone: '',
      eventDate: '2028-09-20',
      packageId: 'full',
      withStag: false,
      stagDate: null,
      message: '',
    })
    assert.equal(result.ok, true)
    if (!result.ok) throw new Error('unreachable')
    assert.equal(result.unavailable, false)
    const leads = await listLeads()
    const lead = leads.find((item) => item.email === 'vows-casey@example.com')
    assert.ok(lead)
    assert.equal(lead.partnerOne, 'Vows')
    assert.equal(lead.partnerTwo, 'Casey')
    assert.equal(lead.phone, '')
    assert.equal(lead.venueName ?? '', '')
    assert.equal(lead.venueStreet ?? '', '')
    // The draft booking was created too, carrying the same bare details.
    const bookings = await listBookings()
    const booking = bookings.find((item) => item.email === 'vows-casey@example.com')
    assert.ok(booking)
    assert.equal(booking.eventDate, '2028-09-20')
    assert.equal(booking.phone, '')
  })

  it('does not save a lead when the inquiry is invalid', async () => {
    const result = await createInquiry({
      partnerOne: 'Ivy',
      partnerTwo: 'Jules',
      email: 'not-an-email',
      phone: '',
      eventDate: '2026-12-28',
      packageId: 'full',
      withStag: false,
      stagDate: null,
      message: '',
    })
    assert.equal(result.ok, false)
    const leads = await listLeads()
    assert.equal(
      leads.some((lead) => lead.partnerOne === 'Ivy'),
      false,
    )
  })
})
