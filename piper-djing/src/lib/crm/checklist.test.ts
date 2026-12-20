import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { checklistLetter } from './mail-copy.ts'
import {
  CHECKLIST_SERVICE,
  createChecklistRequest,
  listLeads,
} from './store.server.ts'

const liveBook = Boolean(process.env.DATABASE_URL)

describe('rsvp chase checklist', { skip: liveBook }, () => {
  it('saves a lead under its own service label, with no name and no date', async () => {
    const result = await createChecklistRequest({
      email: 'casey@example.com',
    })
    assert.equal(result.ok, true)
    const leads = await listLeads()
    const lead = leads.find((item) => item.email === 'casey@example.com')
    assert.ok(lead)
    // The label is the lead's package_id, shown verbatim in the Ladder —
    // never a couple package, so downloads never mix with enquiries.
    assert.equal(lead.packageId, CHECKLIST_SERVICE)
    assert.equal(lead.packageId, 'RSVP Chase Checklist')
    assert.equal(lead.packageName, 'RSVP Chase Checklist')
    // The form asks for an email and nothing else.
    assert.equal(lead.partnerOne, '')
    assert.equal(lead.eventDate, null)
    assert.match(lead.message, /RSVP Chase Checklist/)
  })

  it('answers a repeat download as already on file, saving one lead', async () => {
    const first = await createChecklistRequest({
      email: 'drew@example.com',
    })
    assert.equal(first.ok, true)
    const second = await createChecklistRequest({
      email: 'Drew@Example.com',
    })
    assert.equal(second.ok, true)
    if (!second.ok) throw new Error('unreachable')
    assert.equal(second.alreadyHaveIt, true)
    const leads = await listLeads()
    assert.equal(
      leads.filter((lead) => lead.email.toLowerCase() === 'drew@example.com')
        .length,
      1,
    )
  })

  it('does not save a lead when the email is not plausible', async () => {
    const result = await createChecklistRequest({ email: 'not-an-email' })
    assert.equal(result.ok, false)
    const leads = await listLeads()
    assert.equal(
      leads.some((lead) => lead.email === 'not-an-email'),
      false,
    )
  })
})

describe('rsvp chase checklist email', () => {
  it('carries the download link for the PDF on the site', () => {
    const letter = checklistLetter()
    assert.equal(letter.subject, 'Your RSVP Chase Checklist')
    assert.match(
      letter.text,
      /https:\/\/piperpweddingdj\.services\/rsvp-chase-checklist\.pdf/,
    )
    assert.match(letter.text, /Martin\nDJ Piper P — Piper P Wedding DJ/)
  })
})

describe('rsvp chase checklist wiring', () => {
  const page = readFileSync(
    new URL('../../routes/guest-list-rescue.tsx', import.meta.url),
    'utf8',
  )
  const functions = readFileSync(
    new URL('./public.functions.ts', import.meta.url),
    'utf8',
  )

  it('puts the approved capture block on the rescue page', () => {
    assert.match(page, /Chasing RSVPs\? Start here\./)
    assert.match(page, /Send me the checklist →/)
    assert.match(page, /One email with the PDF, then two more/)
    assert.match(page, /No spam, ever\./)
    assert.match(page, /Got it — the checklist is on its way to your inbox\./)
  })

  it('drops a filled honeypot before any lead is saved', () => {
    const honeypot = functions.indexOf(
      'if (data.company?.trim()) return { ok: true as const }',
      functions.indexOf('sendChecklistRequest'),
    )
    const create = functions.indexOf(
      'createChecklistRequest({ email: data.email })',
    )
    assert.ok(honeypot > -1)
    assert.ok(create > honeypot)
    assert.match(page, /name="company"/)
  })

  it('emails the requester the checklist and notes the owner', () => {
    const start = functions.indexOf('sendChecklistRequest')
    const slice = functions.slice(start, start + 2600)
    assert.match(
      slice,
      /emailLetter\(data\.email\.trim\(\), checklistLetter\(\)\)/,
    )
    assert.match(slice, /emailOwner\(/)
    assert.match(slice, /RSVP Chase Checklist/)
  })
})

describe('guest-list rescue page pause (Dec 20, 2026)', () => {
  const page = readFileSync(
    new URL('../../routes/guest-list-rescue.tsx', import.meta.url),
    'utf8',
  )
  const sitemap = readFileSync(
    new URL('../../routes/sitemap[.]xml.ts', import.meta.url),
    'utf8',
  )
  const rsvpPage = readFileSync(
    new URL('../../routes/rsvp/index.tsx', import.meta.url),
    'utf8',
  )

  it('redirects the public page to /rsvp at the route level', () => {
    assert.match(page, /beforeLoad: \(\) => \{\s*throw redirect\(\{ to: '\/rsvp' \}\)/)
  })

  it('keeps the page and its capture form intact under the redirect', () => {
    assert.match(page, /Chasing RSVPs\? Start here\./)
    assert.match(page, /Start your rescue/)
  })

  it('is out of the sitemap and unlinked from the RSVP page', () => {
    assert.ok(!sitemap.includes("publicUrl('/guest-list-rescue')"))
    assert.ok(!rsvpPage.includes('to="/guest-list-rescue"'))
  })
})
