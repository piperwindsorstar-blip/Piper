import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DJ_INTEREST_SERVICE,
  createDjInterest,
  listLeads,
} from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('portal-for-djs interest', { skip: liveBook }, () => {
  it('saves a lead under its own service label, with the extra fields in the message', async () => {
    const result = await createDjInterest({
      name: 'Sam Rivers',
      business: 'Riverside DJ Co',
      area: 'London, Ontario',
      email: 'sam@riversidedj.example.com',
      weddingsPerYear: '25',
    })
    assert.equal(result.ok, true)
    const leads = await listLeads()
    const lead = leads.find(
      (item) => item.email === 'sam@riversidedj.example.com',
    )
    assert.ok(lead)
    assert.equal(lead.partnerOne, 'Sam Rivers')
    // The label is the lead's package_id, shown verbatim in the Ladder —
    // never a couple package, so DJ interest never mixes with enquiries.
    assert.equal(lead.packageId, DJ_INTEREST_SERVICE)
    assert.equal(lead.packageId, 'Portal for DJs — interest')
    assert.equal(lead.packageName, 'Portal for DJs — interest')
    // No wedding date: the lead carries none.
    assert.equal(lead.eventDate, null)
    assert.match(lead.message, /Business: Riverside DJ Co/)
    assert.match(lead.message, /Area: London, Ontario/)
    assert.match(lead.message, /Weddings a year: 25/)
  })

  it('answers a repeat registration as already on file, saving one lead', async () => {
    const input = {
      name: 'Jo Field',
      business: 'Field Sound',
      area: 'Kingston',
      email: 'jo@fieldsound.example.com',
      weddingsPerYear: '12',
    }
    const first = await createDjInterest(input)
    assert.equal(first.ok, true)
    const second = await createDjInterest(input)
    assert.equal(second.ok, true)
    if (!second.ok) throw new Error('unreachable')
    assert.equal(second.alreadyHaveIt, true)
    const leads = await listLeads()
    assert.equal(
      leads.filter((lead) => lead.email === 'jo@fieldsound.example.com').length,
      1,
    )
  })

  it('does not save a lead when the email is not plausible', async () => {
    const result = await createDjInterest({
      name: 'Pat Vale',
      business: 'Vale DJ',
      area: 'Ottawa',
      email: 'not-an-email',
      weddingsPerYear: '8',
    })
    assert.equal(result.ok, false)
    const leads = await listLeads()
    assert.equal(
      leads.some((lead) => lead.partnerOne === 'Pat Vale'),
      false,
    )
  })

  it('does not save a lead without an area', async () => {
    const result = await createDjInterest({
      name: 'Rue Lane',
      business: 'Lane Events',
      area: '',
      email: 'rue@laneevents.example.com',
      weddingsPerYear: '',
    })
    assert.equal(result.ok, false)
    const leads = await listLeads()
    assert.equal(
      leads.some((lead) => lead.email === 'rue@laneevents.example.com'),
      false,
    )
  })
})
