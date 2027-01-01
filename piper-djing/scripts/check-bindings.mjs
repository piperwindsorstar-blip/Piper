#!/usr/bin/env node
/**
 * Post-deploy bindings check for the piper-djing Worker.
 *
 * Reads the deployed Worker's bindings from the Cloudflare API and asserts
 * the live RSVP_SES_* plain-text set matches the `vars` block in
 * vite.config.ts exactly — same names, same values. Any extra, missing, or
 * different binding fails loudly (exit 1).
 *
 * Why this exists: the generated wrangler config used to carry
 * keep_vars: true, which silently merged live variables back into every
 * deploy, so a switch removed from vite.config.ts stayed live (Dec 17,
 * 2026, twice). keep_vars is now false in the config; this check is the
 * second line of defence and must run after every deploy.
 *
 * Usage:
 *   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
 *     node scripts/check-bindings.mjs
 * (Worker name defaults to "piper-djing"; override with WORKER_NAME.)
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN
const WORKER_NAME = process.env.WORKER_NAME || 'piper-djing'

if (!ACCOUNT_ID || !API_TOKEN) {
  console.error(
    'check-bindings: CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN must be set.',
  )
  process.exit(2)
}

// --- Expected set: the wrangler `vars` block in vite.config.ts -------------
const configPath = fileURLToPath(new URL('../vite.config.ts', import.meta.url))
const configText = await readFile(configPath, 'utf8')
const varsBlock = configText.match(/vars:\s*\{([^}]*)\}/)
if (!varsBlock) {
  console.error('check-bindings: no `vars: { ... }` block found in vite.config.ts.')
  process.exit(2)
}
const expected = {}
for (const m of varsBlock[1].matchAll(/([A-Z0-9_]+)\s*:\s*'([^']*)'/g)) {
  expected[m[1]] = m[2]
}
const expectedSes = Object.fromEntries(
  Object.entries(expected).filter(([name]) => name.startsWith('RSVP_SES_')),
)

// --- Live set: the deployed Worker's bindings ------------------------------
const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers/scripts/${WORKER_NAME}/settings`
const res = await fetch(url, {
  headers: { Authorization: `Bearer ${API_TOKEN}` },
  redirect: 'manual',
})
if (res.status !== 200) {
  console.error(`check-bindings: Cloudflare API returned HTTP ${res.status}.`)
  process.exit(2)
}
const body = await res.json()
if (!body.success) {
  console.error('check-bindings: Cloudflare API reported failure:', body.errors)
  process.exit(2)
}
const liveSes = {}
for (const binding of body.result.bindings || []) {
  if (binding.name?.startsWith('RSVP_SES_')) {
    liveSes[binding.name] =
      binding.type === 'plain_text' ? binding.text : `<${binding.type}>`
  }
}

// --- Compare ----------------------------------------------------------------
const problems = []
for (const [name, value] of Object.entries(expectedSes)) {
  if (!(name in liveSes)) {
    problems.push(`MISSING live: ${name} (config says '${value}')`)
  } else if (liveSes[name] !== value) {
    problems.push(`VALUE differs: ${name} config='${value}' live='${liveSes[name]}'`)
  }
}
for (const name of Object.keys(liveSes)) {
  if (!(name in expectedSes)) {
    problems.push(`EXTRA live: ${name}='${liveSes[name]}' (not in vite.config.ts vars)`)
  }
}

if (problems.length > 0) {
  console.error('check-bindings: FAIL — live RSVP_SES_* bindings do not match vite.config.ts:')
  for (const p of problems) console.error('  - ' + p)
  process.exit(1)
}
console.log(
  `check-bindings: PASS — live RSVP_SES_* bindings match vite.config.ts exactly (${Object.keys(expectedSes).length} vars: ${Object.entries(expectedSes)
    .map(([k, v]) => `${k}='${v}'`)
    .join(', ')}).`,
)
