/**
 * Amazon SES v2 transport: SendEmail over HTTPS with a hand-rolled AWS
 * SigV4 signer (no AWS SDK in the bundle). This is the second road out
 * of the site beside the Gmail SMTP path in mail.server.ts — it exists
 * because a standard Gmail account caps at 500 sends a day, and a busy
 * RSVP deadline week can eat that on its own.
 *
 * The domain identity piperpweddingdj.services is verified in us-east-2
 * with DKIM and a custom MAIL FROM, and production access is granted
 * (50,000 sends/day). Sends come from rsvp@piperpweddingdj.services via
 * the IAM user piper-rsvp-ses-sender, whose key pair lives only in the
 * Worker secrets SES_ACCESS_KEY_ID / SES_SECRET_ACCESS_KEY. When those
 * secrets are absent, sesConfigured() is false and every caller stays
 * on the Gmail path — SES being unconfigured must never break a send.
 *
 * Nothing here flips a stream on: per-stream switches (below) default
 * OFF, and the flips land as separate, later steps.
 */
import type { Letter } from './mail-copy.ts'
import type { MailResult } from './mail.server.ts'
import { addressHeader } from './mime-header.ts'
import { smtpData } from './smtp-edge.ts'

export const SES_FROM_ADDRESS = 'rsvp@piperpweddingdj.services'
export const SES_REGION = 'us-east-2'
const SES_HOST = `email.${SES_REGION}.amazonaws.com`
const SES_PATH = '/v2/email/outbound-emails'

export type SesConfig = { accessKeyId: string; secretAccessKey: string }

export function sesConfig(
  env: Record<string, string | undefined> = process.env,
): SesConfig | null {
  const accessKeyId = env.SES_ACCESS_KEY_ID?.trim() ?? ''
  const secretAccessKey = env.SES_SECRET_ACCESS_KEY?.trim() ?? ''
  if (!accessKeyId || !secretAccessKey) return null
  return { accessKeyId, secretAccessKey }
}

export function sesConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return sesConfig(env) !== null
}

/** The mail streams that can be switched between Gmail and SES. */
export type SesStream =
  | 'CONFIRMATIONS'
  | 'REPLY_NOTICES'
  | 'REMINDERS'
  | 'INVITATIONS'
  | 'SIGNIN'

const STREAM_ENV: Record<SesStream, string> = {
  CONFIRMATIONS: 'RSVP_SES_CONFIRMATIONS',
  REPLY_NOTICES: 'RSVP_SES_REPLY_NOTICES',
  REMINDERS: 'RSVP_SES_REMINDERS',
  INVITATIONS: 'RSVP_SES_INVITATIONS',
  SIGNIN: 'RSVP_SES_SIGNIN',
}

/** A stream ships OFF: only an explicit on-value in the Worker env flips it. */
export function sesStreamEnabled(
  stream: SesStream,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const value = (env[STREAM_ENV[stream]] ?? '').trim().toLowerCase()
  return value === '1' || value === 'true' || value === 'on' || value === 'yes'
}

export function sesStreamEnvName(stream: SesStream): string {
  return STREAM_ENV[stream]
}

/* ------------------------------------------------------------------ */
/* SigV4 signing                                                       */
/* ------------------------------------------------------------------ */

const encoder = new TextEncoder()

function hex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return [...view].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sha256Hex(data: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(data)))
}

async function hmac(key: BufferSource, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data))
}

async function signingKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string,
): Promise<ArrayBuffer> {
  const kDate = await hmac(encoder.encode(`AWS4${secretAccessKey}`), dateStamp)
  const kRegion = await hmac(kDate, region)
  const kService = await hmac(kRegion, service)
  return hmac(kService, 'aws4_request')
}

export type SignV4Input = {
  method: string
  host: string
  path: string
  /** Raw query string, already encoded, without the leading '?'. */
  query?: string
  headers: Record<string, string>
  payload: string
  service: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  /** 'YYYYMMDDTHHMMSSZ'. */
  amzDate: string
}

export type SignV4Result = {
  headers: Record<string, string>
  signature: string
  canonicalRequest: string
  signedHeaders: string
}

/**
 * Signs one request. Header names are matched case-insensitively and
 * signed in sorted order; the host header is added when absent. Pinned
 * against the worked example in AWS's own SigV4 documentation.
 */
export async function signV4(input: SignV4Input): Promise<SignV4Result> {
  const dateStamp = input.amzDate.slice(0, 8)
  const all: Record<string, string> = {}
  for (const [name, value] of Object.entries(input.headers)) {
    all[name.toLowerCase()] = value.trim().replace(/\s+/gu, ' ')
  }
  if (!all.host) all.host = input.host
  const names = Object.keys(all).sort()
  const canonicalHeaders = names.map((name) => `${name}:${all[name]}\n`).join('')
  const signedHeaders = names.join(';')
  const payloadHash = await sha256Hex(input.payload)
  const canonicalRequest = [
    input.method.toUpperCase(),
    input.path,
    input.query ?? '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')
  const scope = `${dateStamp}/${input.region}/${input.service}/aws4_request`
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    input.amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join('\n')
  const key = await signingKey(
    input.secretAccessKey,
    dateStamp,
    input.region,
    input.service,
  )
  const signature = hex(await hmac(key, stringToSign))
  const headers: Record<string, string> = { ...input.headers }
  headers.Authorization =
    `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`
  return { headers, signature, canonicalRequest, signedHeaders }
}

function amzDateNow(now: Date): string {
  return now
    .toISOString()
    .replace(/[-:]/gu, '')
    .replace(/\.\d{3}/u, '')
}

/* ------------------------------------------------------------------ */
/* Sending                                                             */
/* ------------------------------------------------------------------ */

export type SesSendInput = {
  to: string | string[]
  letter: Letter
  /** Display name for the From header; the address is always the SES one. */
  fromName?: string
  /** Reply-To addresses, in order. Left out, SES sets none. */
  replyTo?: string[]
  /**
   * SES configuration set for this send, when one applies. Rescue-job
   * guest mail rides its own set (piper-rescue, Dec 30, 2026) so its
   * bounces and complaints stay contained.
   */
  configurationSet?: string
}

export type SesResult = MailResult & { transport: 'ses' }

function base64Of(text: string): string {
  const bytes = encoder.encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * The FromEmailAddress for the Simple road: the display name as RAW
 * text. SES v2's API fields take the message itself, not wire headers —
 * SES composes the MIME and does its own RFC 2047 encoding. Feeding it
 * encoded-words (addressHeader's output, which is built for the raw
 * MIME the SMTP road writes) double-encodes: a name long enough to
 * fold into several words carries a literal CRLF into the field, the
 * same corruption the reminder subject suffered (Batch S2). A name
 * with header specials is quoted instead; line breaks never survive.
 */
function sesFromAddress(name: string | undefined): string {
  const display = (name ?? '').replace(/[\r\n]+/gu, ' ').trim()
  const shown = display || 'DJ Piper P'
  if (/[()<>[\]:;@\\,."]/u.test(shown)) {
    return `"${shown.replace(/["\\]/gu, (char) => `\\${char}`)}" <${SES_FROM_ADDRESS}>`
  }
  return `${shown} <${SES_FROM_ADDRESS}>`
}

/** The JSON body for one SES v2 SendEmail call. Exported for the tests. */
export function sesRequestBody(input: SesSendInput): Record<string, unknown> {
  const to = (Array.isArray(input.to) ? input.to : [input.to]).filter(Boolean)
  const replyTo = (input.replyTo ?? []).filter((item) => item.includes('@'))
  const base: Record<string, unknown> = {
    FromEmailAddress: sesFromAddress(input.fromName),
    Destination: { ToAddresses: to },
    ...(replyTo.length > 0 ? { ReplyToAddresses: replyTo } : {}),
    ...(input.configurationSet
      ? { ConfigurationSetName: input.configurationSet }
      : {}),
  }
  const files = input.letter.attachments ?? []
  if (files.length > 0) {
    // Attachments travel as a raw MIME message — the same composer the
    // Gmail edge path sends through SMTP, so the two roads carry the
    // same letter byte for byte. Inside a real MIME header the
    // encoded-word form is the correct one, so this road keeps it.
    const raw = smtpData({
      from: addressHeader(
        input.fromName?.trim() || 'DJ Piper P',
        SES_FROM_ADDRESS,
      ),
      to: to.join(', '),
      replyTo: replyTo.length > 0 ? replyTo.join(', ') : null,
      letter: input.letter,
    })
    return { ...base, Content: { Raw: { Data: base64Of(raw) } } }
  }
  return {
    ...base,
    Content: {
      Simple: {
        // Raw subject text, never encoded-words: SES encodes the
        // header itself when it composes the message. A pre-encoded
        // subject long enough to fold (the RSVP reminder's) put a
        // literal CRLF in this field and the composed message came
        // out garbled — subject half-decoded, MIME source as the body.
        Subject: {
          Data: input.letter.subject.replace(/[\r\n]+/gu, ' ').trim(),
          Charset: 'UTF-8',
        },
        Body: {
          Text: { Data: input.letter.text, Charset: 'UTF-8' },
          ...(input.letter.html
            ? { Html: { Data: input.letter.html, Charset: 'UTF-8' } }
            : {}),
        },
      },
    },
  }
}

/**
 * Sends one letter through SES. Every refusal — a bad address, a
 * suppressed destination, a throttling error — comes back as
 * { delivered: false, detail } in the same shape the SMTP path uses,
 * so callers and the Desk log never have to know which road refused.
 */
export async function sendSesEmail(
  input: SesSendInput,
  deps: {
    env?: Record<string, string | undefined>
    fetch?: typeof fetch
    now?: Date
  } = {},
): Promise<SesResult> {
  const config = sesConfig(deps.env)
  if (!config) {
    return {
      delivered: false,
      transport: 'ses',
      detail:
        'Amazon SES is not set up on the server yet (the SES keys are missing), so this send stayed on the Gmail path.',
    }
  }
  const payload = JSON.stringify(sesRequestBody(input))
  const now = deps.now ?? new Date()
  const amzDate = amzDateNow(now)
  const signed = await signV4({
    method: 'POST',
    host: SES_HOST,
    path: SES_PATH,
    headers: {
      'content-type': 'application/json',
      'x-amz-date': amzDate,
    },
    payload,
    service: 'ses',
    region: SES_REGION,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    amzDate,
  })
  const send = deps.fetch ?? fetch
  let response: Response
  try {
    response = await send(`https://${SES_HOST}${SES_PATH}`, {
      method: 'POST',
      headers: signed.headers,
      body: payload,
    })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'The request did not go out.'
    return { delivered: false, transport: 'ses', detail: message.slice(0, 500) }
  }
  if (response.ok) return { delivered: true, transport: 'ses', detail: 'Sent.' }
  let detail = `Amazon SES refused the message (HTTP ${response.status}).`
  try {
    const body = (await response.json()) as {
      message?: string
      Message?: string
      __type?: string
    }
    const message = body.message ?? body.Message ?? ''
    if (message) detail = `Amazon SES: ${message}`
  } catch {
    // A non-JSON refusal keeps the HTTP wording above.
  }
  return { delivered: false, transport: 'ses', detail: detail.slice(0, 500) }
}
