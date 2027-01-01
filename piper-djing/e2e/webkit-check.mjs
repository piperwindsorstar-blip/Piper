// An iPhone (WebKit) pass over a local build: the couple portal, the RSVP
// guest reply, and the RSVP couple sign-in — the screens Martin's couples
// and guests actually open, run in the WebKit engine on an iPhone profile
// instead of Chromium. Run by .github/workflows/webkit-check.yml against
// an empty in-memory book (Desk password "piper-local") and a mail sink.
//
// This proves the pages render and the forms work in the WebKit engine.
// It is NOT a real-device pass: no real Safari, no in-app browsers
// (iMessage / Instagram / Messenger webviews), no real touch keyboard.
//
// WEBKIT_HEADED=1 launches headed (the GTK build) — for machines where the
// headless WPE build's system libraries are missing but Xvfb exists.
import { webkit, devices } from 'playwright'
import { createHmac } from 'node:crypto'

/** Authenticator codes for the 2FA steps (RFC 6238, SHA-1, 6 digits). */
function base32(text) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0
  let value = 0
  const out = []
  for (const char of text.replace(/[^A-Z2-7]/gi, '').toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(char)
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}
function totp(secret, step) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', base32(secret)).update(counter).digest()
  const offset = mac[19] & 15
  const n = ((mac[offset] & 127) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3]
  return String(n % 1000000).padStart(6, '0')
}
const nowStep = () => Math.floor(Date.now() / 30000)
let usedStep = 0
async function freshCode(secret) {
  let step = Math.max(nowStep(), usedStep + 1)
  while (step > nowStep() + 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000))
    step = Math.max(nowStep(), usedStep + 1)
  }
  usedStep = step
  return totp(secret, step)
}

/** A YYYY-MM-DD date `days` after today in Toronto. */
function torontoPlus(days) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const get = (type) => Number(parts.find((p) => p.type === type).value)
  const base = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + days))
  return base.toISOString().slice(0, 10)
}

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000'
const SHOTS = process.env.SHOTS_DIR ?? '/tmp/shots'
await import('node:fs').then((fs) => fs.mkdirSync(SHOTS, { recursive: true }))
const results = []
const errors = []

async function step(name, fn) {
  try {
    const detail = await fn()
    results.push({ name, ok: true, detail: detail ?? '' })
  } catch (error) {
    results.push({ name, ok: false, detail: String(error?.message ?? error).split('Call log')[0].slice(0, 400) })
  }
  const last = results.at(-1)
  console.log(`${last.ok ? 'PASS' : 'FAIL'} ${last.name} ${last.detail}`)
}

function expect(cond, message) {
  if (!cond) throw new Error(message)
}

/** A waitFor that names what it was waiting for when it times out. */
async function waitForIt(locator, label, timeout = 12000) {
  try {
    await locator.waitFor({ timeout })
  } catch {
    throw new Error(`Timed out waiting for: ${label}`)
  }
}

/** The WebKit-only failure this pass hunts: a page that scrolls sideways. */
async function noOverflow(page, label) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(wide <= 1, `${label}: page is ${wide}px wider than the screen`)
}

const browser = await webkit.launch({ headless: process.env.WEBKIT_HEADED !== '1' })
const iphone = devices['iPhone 14']

async function iphonePage() {
  const context = await browser.newContext({ ...iphone })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.setDefaultNavigationTimeout(25000)
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}

// --- Desk setup (fixture factory only; the Desk itself is not the subject) --

const desk = await browser.newPage()
desk.setDefaultTimeout(15000)
desk.setDefaultNavigationTimeout(25000)
desk.on('pageerror', (e) => errors.push(`desk: ${e.message}`))
const TWO_FA = { secret: '' }

await step('Setup: Desk login and 2FA setup in WebKit', async () => {
  await desk.goto(BASE + '/login', { waitUntil: 'networkidle' })
  await desk.fill('input[type="password"]', 'piper-local')
  await desk.click('button[type="submit"]')
  await desk.getByText('Set up two-step sign-in').waitFor({ timeout: 15000 })
  TWO_FA.secret = (await desk.locator('[data-2fa-secret]').innerText()).replace(/\s/g, '')
  expect(/^[A-Z2-7]{32}$/.test(TWO_FA.secret), `Secret looks wrong: ${TWO_FA.secret}`)
  await desk.fill('input[name="code"]', await freshCode(TWO_FA.secret))
  await desk.click('button[type="submit"]')
  await desk.getByText('Save your backup codes').waitFor({ timeout: 15000 })
  await desk.getByRole('button', { name: 'I saved them. Open the desk' }).click()
  await desk.waitForURL(/\/desk/, { timeout: 30000 })
  // The Desk home settles through a client redirect; wait it out so the
  // next goto is not interrupted by it.
  await desk.waitForLoadState('networkidle')
  await desk.waitForTimeout(1000)
})

async function makeBooking(one, two, email, date, venue) {
  await desk.goto(BASE + '/desk/bookings', { waitUntil: 'networkidle' })
  await desk.getByRole('button', { name: /New booking/ }).first().click()
  const form = desk.locator('form', { has: desk.getByRole('button', { name: 'Save as open' }) })
  await form.locator('input[name="partnerOne"]').fill(one)
  await form.locator('input[name="partnerTwo"]').fill(two)
  await form.locator('input[name="email"]').fill(email)
  await form.locator('input[name="eventDate"]').fill(date)
  await form.locator('input[name="venueName"]').fill(venue)
  await form.getByRole('button', { name: 'Save as open' }).click()
  // Success closes the form. In headless WebKit the first click can land
  // while the form is mid-preview and get swallowed; click again if the
  // form is still open.
  try {
    await form.waitFor({ state: 'detached', timeout: 8000 })
  } catch {
    await form.getByRole('button', { name: 'Save as open' }).click()
    await form.waitFor({ state: 'detached', timeout: 20000 })
  }
}

const FAR_DATE = torontoPlus(200)
const SOON_DATE = torontoPlus(10)
const RSVP_DATE = torontoPlus(60)

await step('Setup: two bookings (far out, and 10 days out for the handshake)', async () => {
  await makeBooking('Webkit One', 'Webkit Two', 'webkit.couple@example.com', FAR_DATE, 'Webkit Gardens')
  await makeBooking('Webkit Soon', 'Webkit Partner', 'webkit.soon@example.com', SOON_DATE, 'Webkit Hall')
  return `far ${FAR_DATE}, soon ${SOON_DATE}`
})

async function passcodeFor(names) {
  await desk.goto(BASE + '/desk/portals', { waitUntil: 'networkidle' })
  const input = desk
    .locator('article', { hasText: names })
    .first()
    .locator('form', { hasText: 'Passcode' })
    .locator('input')
    .first()
  try {
    // Headless WebKit renders this heavy page slowly; give it room.
    await input.waitFor({ timeout: 45000 })
  } catch {
    // The list can lag a beat behind the booking save; reload once.
    await desk.reload({ waitUntil: 'networkidle' })
    await input.waitFor({ timeout: 30000 })
  }
  const value = await input.inputValue()
  expect(/^[A-Z0-9]{4,12}$/.test(value), `No passcode for ${names}: "${value}"`)
  return value
}

let codeFar = ''
let codeSoon = ''
await step('Setup: passcodes minted for both couples', async () => {
  codeFar = await passcodeFor('Webkit One & Webkit Two')
  codeSoon = await passcodeFor('Webkit Soon & Webkit Partner')
  return `${codeFar}, ${codeSoon}`
})

let rsvpSlug = ''
let rsvpLink = ''
await step('Setup: an RSVP wedding made by hand, and a Desk sign-in link minted', async () => {
  await desk.goto(BASE + '/desk/rsvp', { waitUntil: 'networkidle' })
  await desk.getByText("Make a couple's RSVP site by hand (free)").click()
  const form = desk.locator('form', { has: desk.getByRole('button', { name: 'Make the site' }) })
  await form.locator('input[name="partnerOne"]').fill('Webkit Rsvp')
  await form.locator('input[name="partnerTwo"]').fill('Partner')
  await form.locator('input[name="email"]').fill('webkit.rsvp@example.com')
  await form.locator('input[name="eventDate"]').fill(RSVP_DATE)
  await form.locator('input[name="venue"]').fill('Webkit Barn')
  await form.getByRole('button', { name: 'Make the site' }).click()
  const notice = desk.locator('p.text-emerald-700')
  await notice.filter({ hasText: 'Made /rsvp/' }).waitFor({ timeout: 15000 })
  const made = (await notice.filter({ hasText: 'Made /rsvp/' }).first().innerText()).replace(/\s+/g, ' ')
  rsvpSlug = (made.match(/Made \/rsvp\/([a-z0-9-]+)/i) ?? [])[1] ?? ''
  expect(rsvpSlug, `No slug in the notice: ${made}`)
  // Desk-made weddings are comps: free and paid from creation (the Desk
  // row reads "Free · Paid"), so the guest lookup is open right away.
  // Capture the minted link by standing in for the clipboard.
  await desk.evaluate(() => {
    window.__copied = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { window.__copied = text } },
    })
  })
  const row = desk.locator('li', { hasText: 'Webkit Rsvp' }).first()
  await row.getByRole('button', { name: 'Copy sign-in link' }).click()
  await desk.waitForTimeout(1200)
  rsvpLink = await desk.evaluate(() => window.__copied || '')
  if (!rsvpLink) {
    const text = await desk.locator('p.text-emerald-700').last().innerText().catch(() => '')
    rsvpLink = (text.match(/https?:\/\/\S*\/rsvp\/open\/\S+/) ?? [])[0] ?? ''
  }
  expect(/\/rsvp\/open\//.test(rsvpLink), `No sign-in link captured: "${rsvpLink}"`)
  // The minted link carries the site's public origin; point it at the
  // local build under test.
  rsvpLink = rsvpLink.replace(/^https?:\/\/[^/]+/i, BASE)
  return `${rsvpSlug}; link captured`
})

// --- The couple portal on an iPhone ----------------------------------------

// The gate's passcode and email inputs share the portal-input class; the
// passcode one is the input without a type.
const passcodeInput = (page) => page.locator('input.portal-input:not([type="email"])')

const couple = await iphonePage()

await step('iPhone portal: the sign-in gate renders (passcode + email doors)', async () => {
  await couple.goto(BASE + '/portal', { waitUntil: 'networkidle' })
  await passcodeInput(couple).waitFor({ timeout: 10000 })
  await couple.locator('input[type="email"]').waitFor({ timeout: 5000 })
  await couple.getByRole('button', { name: 'Email me a sign-in link' }).waitFor({ timeout: 5000 })
  await noOverflow(couple, 'portal gate')
  await couple.screenshot({ path: `${SHOTS}/webkit-portal-gate.png` })
})

/** Fill the passcode, prove it stuck (hydration can revert a fast fill), sign in. */
async function portalSignIn(page, code, names) {
  const input = passcodeInput(page)
  await input.waitFor({ timeout: 10000 })
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await input.fill(code)
    await page.waitForTimeout(300)
    const value = (await input.inputValue()).toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (value.includes(code)) break
    if (attempt === 3) throw new Error(`Passcode would not stick: "${value}"`)
  }
  await page.getByRole('button', { name: 'Open the plan' }).click()
  // Poll with evaluate: waitForFunction's injected script is refused by
  // the site's CSP in headless WebKit (script-src has no 'unsafe-eval').
  const deadline = Date.now() + 15000
  for (;;) {
    const text = await page.evaluate(() => document.body.innerText)
    if (text.includes(names)) return
    if (Date.now() > deadline) throw new Error(`Home never showed ${names}`)
    await page.waitForTimeout(400)
  }
}

await step('iPhone portal: passcode sign-in opens the plan', async () => {
  await portalSignIn(couple, codeFar, 'Webkit One')
  await noOverflow(couple, 'portal home')
  return 'home rendered'
})

await step('iPhone portal: a question screen takes typed text and saves it', async () => {
  await couple.goto(BASE + '/portal/details', { waitUntil: 'networkidle' })
  await couple.waitForTimeout(1000)
  // Question bodies render only once opened. "Anything else I should
  // know?" is on every couple's details screen and is a plain text box.
  const question = couple.getByRole('button', { name: /Anything else I should know/ })
  await question.scrollIntoViewIfNeeded()
  await question.tap()
  const field = couple.locator('textarea:visible').first()
  await field.waitFor({ timeout: 10000 })
  await field.tap()
  await field.fill('Webkit check answer')
  await couple.getByText(/All changes saved|Saved/).first().waitFor({ timeout: 12000 })
  await noOverflow(couple, 'details screen')
  await couple.screenshot({ path: `${SHOTS}/webkit-portal-details.png` })
  return 'typed and saved'
})

const soon = await iphonePage()

await step('iPhone portal: the handshake card renders and "Looks right" confirms', async () => {
  await soon.goto(BASE + '/portal', { waitUntil: 'networkidle' })
  await portalSignIn(soon, codeSoon, 'Webkit Soon')
  const card = soon.locator('section[aria-label="Here\'s your day as Martin has it"]')
  await card.waitFor({ timeout: 15000 })
  await card.getByRole('button', { name: 'Looks right' }).waitFor({ timeout: 5000 })
  await noOverflow(soon, 'handshake card')
  await soon.screenshot({ path: `${SHOTS}/webkit-handshake.png` })
  await card.getByRole('button', { name: 'Looks right' }).tap()
  await soon.getByText(/Plan confirmed/).first().waitFor({ timeout: 12000 })
  return 'card rendered; confirmation landed'
})

// --- The RSVP couple side on an iPhone --------------------------------------

const rsvpCouple = await iphonePage()

// The minted link goes first: asking the sign-in page for a link mints a
// fresh token and kills any earlier one (by design), so the page's own
// flow is exercised afterwards, in a fresh context.
await step('iPhone RSVP: the sign-in link opens Manage, and a party can be added', async () => {
  await rsvpCouple.goto(rsvpLink, { waitUntil: 'networkidle' })
  try {
    await rsvpCouple.getByRole('button', { name: 'Sign in to my RSVP' }).waitFor({ timeout: 10000 })
  } catch {
    const text = (await rsvpCouple.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 220)
    throw new Error(`Open page landed at ${rsvpCouple.url()}: ${text}`)
  }
  await rsvpCouple.getByRole('button', { name: 'Sign in to my RSVP' }).tap()
  await rsvpCouple.waitForURL(/\/rsvp\/manage/, { timeout: 15000 })
  await noOverflow(rsvpCouple, 'rsvp manage')
  await rsvpCouple.goto(BASE + '/rsvp/manage/guests', { waitUntil: 'networkidle' })
  await rsvpCouple.locator('#guest-paste').fill('Wanda Guest, Gary Guest')
  await rsvpCouple.getByRole('button', { name: 'Add parties' }).tap()
  try {
    await waitForIt(rsvpCouple.getByText('Wanda Guest').first(), 'the pasted party card', 8000)
  } catch {
    // A tap (or the fill itself) can land before hydration and be lost;
    // fill again and tap again.
    await rsvpCouple.locator('#guest-paste').fill('Wanda Guest, Gary Guest')
    await rsvpCouple.getByRole('button', { name: 'Add parties' }).tap()
    await waitForIt(rsvpCouple.getByText('Wanda Guest').first(), 'the pasted party card', 15000)
  }
  // Pasted parties are drafts ("Save to keep them") until the list is saved.
  await rsvpCouple.getByRole('button', { name: 'Save guest list' }).tap()
  await rsvpCouple.waitForTimeout(2000)
  // Proof the save landed: reload — an unsaved draft would be gone.
  await rsvpCouple.goto(BASE + '/rsvp/manage/guests', { waitUntil: 'networkidle' })
  await waitForIt(rsvpCouple.getByText('Wanda Guest').first(), 'the saved party after a reload')
  await noOverflow(rsvpCouple, 'rsvp guests')
  await rsvpCouple.screenshot({ path: `${SHOTS}/webkit-rsvp-guests.png` })
  return 'party added'
})

await step('iPhone RSVP: the manage sign-in page renders and takes an email', async () => {
  const fresh = await iphonePage()
  await fresh.goto(BASE + '/rsvp/sign-in', { waitUntil: 'networkidle' })
  await fresh.locator('#sign-email').fill('webkit.rsvp@example.com')
  await noOverflow(fresh, 'rsvp sign-in')
  await fresh.getByRole('button', { name: 'Email me a sign-in link' }).tap()
  try {
    await fresh.getByText('If that email has an RSVP, a link is on the way.').waitFor({ timeout: 8000 })
  } catch {
    // A tap that lands before hydration is a no-op; tap again.
    await fresh.getByRole('button', { name: 'Email me a sign-in link' }).tap()
    await fresh.getByText('If that email has an RSVP, a link is on the way.').waitFor({ timeout: 10000 })
  }
})

// --- The guest side on an iPhone ---------------------------------------------

const guest = await iphonePage()

await step('iPhone RSVP: the guest page renders', async () => {
  await guest.goto(BASE + `/rsvp/${rsvpSlug}`, { waitUntil: 'networkidle' })
  await guest.waitForTimeout(1200)
  const text = await guest.evaluate(() => document.body.innerText)
  expect(/Webkit Rsvp/.test(text), `Couple names missing: ${text.slice(0, 200)}`)
  await noOverflow(guest, 'guest page')
  await guest.screenshot({ path: `${SHOTS}/webkit-guest-page.png` })
})

await step('iPhone RSVP: a guest finds their invitation and sends a reply', async () => {
  await guest.goto(BASE + `/rsvp/${rsvpSlug}/find`, { waitUntil: 'networkidle' })
  await guest.locator('#first-name').fill('Wanda')
  await guest.locator('#last-name').fill('Guest')
  await guest.getByRole('button', { name: 'Find my invitation' }).tap()
  try {
    await waitForIt(guest.getByRole('button', { name: /Yes, that's us/ }), "the Yes, that's us match card", 6000)
  } catch {
    // A tap that lands before hydration submits nothing; tap again.
    await guest.getByRole('button', { name: 'Find my invitation' }).tap()
    await waitForIt(guest.getByRole('button', { name: /Yes, that's us/ }), "the Yes, that's us match card", 10000)
  }
  await guest.getByRole('button', { name: /Yes, that's us/ }).tap()
  await guest.waitForURL(/\/p\//, { timeout: 15000 })
  // The invitation opens as an envelope first; the reply form is inside.
  // The envelope carries two "Open your invitation" buttons (the seal and
  // the text button) — try the text one, then the seal.
  const openButtons = guest.getByRole('button', { name: 'Open your invitation' })
  if ((await openButtons.count()) > 0) {
    await openButtons.last().tap()
    await guest.waitForTimeout(800)
  }
  // Both guests in the party answer "Attending" — the form asks for a
  // complete party reply ("Let us know if Gary can make it") — and each
  // attending guest picks a meal when the event asks for one.
  const attendings = guest.getByRole('button', { name: 'Attending', exact: true })
  try {
    await waitForIt(attendings.first(), 'an Attending button on the reply form', 6000)
  } catch {
    if ((await openButtons.count()) > 0) await openButtons.first().tap()
    await waitForIt(attendings.first(), 'an Attending button on the reply form', 10000)
  }
  const guestCount = await attendings.count()
  for (let i = 0; i < guestCount; i += 1) {
    await attendings.nth(i).scrollIntoViewIfNeeded()
    await attendings.nth(i).tap()
    await guest.waitForTimeout(300)
  }
  const meals = guest.getByRole('button', { name: 'Prime rib' })
  const mealCount = await meals.count()
  for (let i = 0; i < mealCount; i += 1) {
    await meals.nth(i).scrollIntoViewIfNeeded()
    await meals.nth(i).tap()
    await guest.waitForTimeout(300)
  }
  const send = guest.getByRole('button', { name: 'Send replies' })
  await waitForIt(send, 'the Send replies button', 10000)
  await send.scrollIntoViewIfNeeded()
  await send.tap()
  try {
    await guest.waitForURL(/\/done/, { timeout: 20000, waitUntil: 'commit' })
  } catch {
    const text = (await guest.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 260)
    throw new Error(`No navigation to the done page. URL ${guest.url()}: ${text}`)
  }
  await guest.getByText("You're on the list!").waitFor({ timeout: 10000 })
  await noOverflow(guest, 'reply done')
  await guest.screenshot({ path: `${SHOTS}/webkit-guest-done.png` })
  return 'reply sent'
})

await step('No page errors in WebKit', async () => {
  // One tolerated pattern: WebKit aborts an in-flight server call when a
  // navigation interrupts it and reports it as a page error ("… due to
  // access control checks"). That is the test rig moving fast, not the
  // site failing; every other page error fails the run.
  const real = errors.filter((e) => !(/_serverFn/.test(e) && /access control checks/.test(e)))
  expect(real.length === 0, real.slice(0, 5).join(' || '))
})

await browser.close()
const lines = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`)
const joined = lines.join(' ## ').replace(/\n/g, ' ')
for (let i = 0; i < joined.length; i += 3500) {
  console.log(`::notice title=webkit part ${i / 3500 + 1}::${joined.slice(i, i + 3500)}`)
}
const failed = results.filter((r) => !r.ok)
console.log(`webkit-check: ${results.length - failed.length}/${results.length} passed`)
if (failed.length > 0) process.exit(1)
