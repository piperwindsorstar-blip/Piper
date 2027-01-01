/**
 * Guest-facing RSVP emails. Two layouts live here:
 *
 * - The invitation, reminder, confirmation and reply notice are set
 *   in the email-card design (approved set v2, Dec 18, 2026): a white
 *   card on the theme's backdrop, facts in tinted panels with a
 *   small-caps label column, the ring logo on its cream card below.
 *   The couple's theme and border come from the wedding record (see
 *   email-design.ts); the send path never sees the difference.
 * - The remaining letters (welcome, deadline summary, the notices to
 *   Piper, sign-in) keep the invitation-template layout: a cream
 *   card, a thin border, a serif display face, driven by the
 *   template skin.
 *
 * Everything is inline CSS on tables, so Gmail, Outlook and Apple
 * Mail all show the same card and no web font has to load. These
 * builders are pure: pass a wedding and a party, get a letter back.
 */

import type { LetterAttachment } from '../crm/mail-copy.ts'
import { PUBLIC_EMAIL } from '../crm/defaults.ts'
import {
  allergyParts,
  countedParties,
  coupleTitle,
  dietaryLine,
  invitedEvents,
  preferencePills,
  priceLabel,
  replyFor,
  shortMonthDay,
} from './model.ts'
import type {
  OverviewStats,
  RsvpGuest,
  RsvpParty,
  RsvpWedding,
} from './model.ts'
import { emailPhotoBox, photoPath, skinFor, templateFor } from './templates.ts'
import {
  CARD_BODY,
  CARD_INK,
  CARD_QUIET,
  CARD_SANS,
  CARD_SERIF,
  DECLINED_BG,
  DECLINED_INK,
  LOGO_CARD_BG,
  archStripStyle,
  decoCornersStyle,
  emailThemeFor,
  motifStyle,
  parseEmailBorder,
  pearlDotStyle,
  vineCornersStyle,
} from './email-design.ts'
import type { EmailTheme } from './email-design.ts'
import { inviteDate, placedLines } from './invite-words.ts'
import type { TextBox } from './invite-words.ts'
import type { RsvpSkin } from './templates.ts'

export type RsvpEmailKind =
  | 'invitation'
  | 'confirmation'
  | 'reminder'
  | 'reply-notice'
  | 'welcome'
  | 'deadline-summary'
  | 'deletion-reminder'
  | 'piper-question'
  | 'piper-signup'
  | 'piper-payment'
  | 'sign-in'
  | 'test'

export type RsvpEmail = {
  kind: RsvpEmailKind
  subject: string
  text: string
  html: string
  attachments?: LetterAttachment[]
  /** The From name. Owner notices leave it out and keep the usual sender. */
  fromName?: string
}

/** Couple-facing emails: reply notices, the welcome receipt, summaries, sign-in. */
export const COUPLE_SENDER = 'RSVP by DJ Piper P'

/**
 * The welcome's spam-folder line, shared by both bodies. It names
 * the sender exactly as the mail code composes it — the From name
 * above on the house address — because that is what the couple
 * sees in their inbox list when a sign-in link arrives.
 */
export const SPAM_HINT = `If this email landed in spam or Promotions, mark it as not spam — your sign-in links come from the same sender, ${COUPLE_SENDER} (${PUBLIC_EMAIL}).`

/**
 * Guest-facing emails come from the couple: "Mark & Mya · RSVP". Without
 * names it is simply "RSVP".
 */
export function guestSender(wedding: {
  partnerOne: string
  partnerTwo: string
}): string {
  const names = [wedding.partnerOne, wedding.partnerTwo]
    .map((name) => name.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  return names.length > 0 ? `${names.join(' & ')} · RSVP` : 'RSVP'
}

export const SITE_HOST = 'piperpweddingdj.services'
const LOGO_URL = `https://${SITE_HOST}/brand/dj-piper-p.png`

/** The couple's style and colourway drive every colour, rule and face in the template-layout letters. */
function skinOf(wedding: RsvpWedding): RsvpSkin {
  return skinFor(wedding.template, wedding.tint).skin
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** Wednesday, January 13, 2027: days and years as numbers. */
export function formalDate(iso: string): string {
  return inviteDate(iso)?.full ?? ''
}

/** January 13, 2027 */
export function shortDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  return `${shortMonthDay(iso)}, ${iso.slice(0, 4)}`
}

export function ceremonyTime(wedding: RsvpWedding): string {
  const event = wedding.events.find(
    (item) => item.enabled && item.time.trim() !== '',
  )
  if (event) return clean(event.time)
  const first = wedding.schedule.find((item) => item.time.trim() !== '')
  return first ? clean(first.time) : ''
}

export function venueParts(wedding: { venue: string; address: string }): {
  name: string
  town: string
} {
  const venue = clean(wedding.venue)
  if (venue.includes(',')) {
    const [name, ...rest] = venue.split(',')
    return { name: clean(name), town: clean(rest.join(',')) }
  }
  const address = clean(wedding.address)
  if (address.includes(',')) {
    const parts = address.split(',')
    return { name: venue, town: clean(parts[parts.length - 1]) }
  }
  return { name: venue, town: '' }
}

export function partyNames(party: RsvpParty): string {
  const names = party.guests
    .map((guest) => `${guest.firstName} ${guest.lastName}`.trim())
    .filter((name) => name !== '')
  if (names.length === 0) return party.name
  if (names.length === 1) return names[0]
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}

function guestFullName(guest: RsvpGuest): string {
  return `${guest.firstName} ${guest.lastName}`.trim() || 'Guest'
}

function replyWord(wedding: RsvpWedding, party: RsvpParty, guest: RsvpGuest) {
  const events = invitedEvents(wedding, party)
  const yes = events.filter(
    (event) => replyFor(guest, event.id) === 'attending',
  )
  const no = events.filter((event) => replyFor(guest, event.id) === 'declined')
  if (yes.length > 0 && no.length === 0) return 'Attending'
  if (yes.length > 0) return 'Attending part of the day'
  if (no.length > 0) return "Can't make it"
  return 'No reply yet'
}

function guestLine(
  wedding: RsvpWedding,
  party: RsvpParty,
  guest: RsvpGuest,
  withSong = false,
): string {
  const bits = [replyWord(wedding, party, guest)]
  if (guest.meal) bits.push(guest.meal)
  const dietary = dietaryLine(guest, wedding, ', ')
  if (dietary) bits.push(dietary)
  if (withSong) {
    const song = songLine(wedding, party, guest)
    if (song) bits.push(song)
  }
  return bits.join(' · ')
}

/**
 * The guest's song request as the confirmation repeats it back —
 * "Title – Artist" — so the guest can see the DJ has it. Only for a
 * guest who is coming; a song left on a declined reply is not read
 * back as if it counted.
 */
function songValue(
  wedding: RsvpWedding,
  party: RsvpParty,
  guest: RsvpGuest,
): string {
  const title = guest.songTitle.trim()
  if (!title) return ''
  const attending = invitedEvents(wedding, party).some(
    (event) => replyFor(guest, event.id) === 'attending',
  )
  if (!attending) return ''
  const artist = guest.songArtist.trim()
  return artist ? `${title} – ${artist}` : title
}

function songLine(
  wedding: RsvpWedding,
  party: RsvpParty,
  guest: RsvpGuest,
): string {
  const value = songValue(wedding, party, guest)
  return value ? `Song: ${value}` : ''
}

type Block =
  | { t: 'eyebrow'; text: string }
  | { t: 'names'; text: string }
  | { t: 'line'; text: string }
  | { t: 'note'; text: string }
  | { t: 'divider' }
  | { t: 'button'; label: string; href: string }
  | { t: 'code'; text: string }
  | { t: 'guest'; name: string; detail: string }
  | { t: 'row'; label: string; value: string }
  | { t: 'space' }
  | { t: 'heading'; text: string }
  | { t: 'art'; url: string; width: number; height: number }
  | { t: 'monogram'; text: string }
  | { t: 'small'; text: string }
  | {
      t: 'photo'
      url: string
      alt: string
      width: number
      height: number
    }

/**
 * The couple's photo sits at the top of the card when they have one. It is the
 * whole picture, scaled to the card at the proportions they uploaded, so it is
 * never stretched or trimmed — in any of the letters and every template.
 */
export function photoBlock(wedding: RsvpWedding): Block[] {
  const photo = wedding.photo
  if (!photo) return []
  const url = photoPath(wedding.slug, photo)
  if (!url) return []
  const box = emailPhotoBox(photo.width, photo.height)
  return [
    {
      t: 'photo',
      url: `https://${SITE_HOST}${url}`,
      alt: `${coupleTitle(wedding)} photo`,
      width: box.width,
      height: box.height,
    },
  ]
}

function dividerFor(skin: RsvpSkin): string {
  switch (skin.divider) {
    case 'hairline':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:30px 0;"><div style="border-top:1px solid ${skin.accent};font-size:0;line-height:0;">&nbsp;</div></td></tr></table>`
    case 'floral':
      return `<div style="margin:28px auto 26px;width:220px;font-size:15px;letter-spacing:0.42em;color:${skin.accent};">&#8212;&#10047;&#8212;</div>`
    case 'deckle':
      return `<div style="margin:30px 0 26px;border-top:2px dashed ${skin.hairline};font-size:0;line-height:0;">&nbsp;</div>`
    case 'gold-rule':
      return `<div style="margin:30px auto 10px;width:120px;border-top:1px solid ${skin.accent};font-size:0;line-height:0;">&nbsp;</div><div style="font-size:11px;line-height:1;color:${skin.accent};">&#9670;</div>`
    default:
      return `<div style="margin:28px auto 24px;width:64px;border-top:1px solid ${skin.hairline};"><div style="position:relative;top:-9px;font-size:12px;color:${skin.accent};">&#10022;</div></div>`
  }
}

function renderBlock(block: Block, skin: RsvpSkin): string {
  switch (block.t) {
    case 'eyebrow':
      return `<p style="margin:0 0 18px;font-family:${skin.displayFont};font-size:12px;letter-spacing:${skin.labelLetter};text-transform:${skin.labelTransform};font-style:${skin.labelStyle};color:${skin.accent};">${esc(block.text)}</p>`
    case 'heading':
      return `<p style="margin:0 0 14px;font-family:${skin.displayFont};font-weight:${skin.headingWeight};font-size:20px;color:${skin.ink};">${esc(block.text)}</p>`
    case 'names':
      return `<p style="margin:0;font-family:${skin.displayFont};font-weight:${skin.nameWeight};font-style:${skin.scriptNames ? 'italic' : 'normal'};font-size:${skin.nameSize};line-height:1.3;color:${skin.ink};">${esc(block.text)}</p>`
    case 'line':
      return `<p style="margin:14px 0 0;font-family:${skin.bodyFont};font-size:16px;line-height:1.7;color:${skin.body};">${block.text}</p>`
    case 'note':
      return `<p style="margin:18px 0 0;font-family:${skin.bodyFont};font-size:15px;font-style:italic;line-height:1.6;color:${skin.quiet};">${esc(block.text)}</p>`
    case 'divider':
      return dividerFor(skin)
    case 'button':
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:26px auto 0;"><tr><td bgcolor="${skin.button.bg}" style="border-radius:${skin.button.radius};border:${skin.button.border};"><a href="${esc(block.href)}" style="display:inline-block;padding:14px 40px;font-family:${skin.displayFont};font-size:16px;letter-spacing:0.04em;color:${skin.button.fg};text-decoration:none;border-radius:${skin.button.radius};">${esc(block.label)}</a></td></tr></table>`
    case 'code':
      return `<p style="margin:22px 0 0;font-family:'Courier New',Courier,monospace;font-size:13px;letter-spacing:0.14em;color:${skin.quiet};">${esc(block.text)}</p>`
    case 'guest':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;text-align:left;"><tr><td style="padding:13px 0;border-top:1px solid ${skin.hairline};"><p style="margin:0;font-family:${skin.displayFont};font-size:16px;color:${skin.ink};">${esc(block.name)}</p><p style="margin:4px 0 0;font-family:${skin.bodyFont};font-size:14px;line-height:1.6;color:${skin.quiet};">${esc(block.detail)}</p></td></tr></table>`
    case 'row':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="text-align:left;"><tr><td style="padding:9px 0;border-top:1px solid ${skin.hairline};font-family:${skin.bodyFont};font-size:15px;color:${skin.body};">${esc(block.label)}</td><td style="padding:9px 0;border-top:1px solid ${skin.hairline};font-family:${skin.bodyFont};font-size:15px;color:${skin.ink};text-align:right;">${esc(block.value)}</td></tr></table>`
    case 'art':
      return `<img src="${esc(block.url)}" alt="" width="${block.width}" height="${block.height}" style="display:block;margin:0 auto 22px;width:${block.width}px;max-width:100%;height:auto;border:0;">`
    case 'small':
      return `<p style="margin:14px 0 0;font-family:${skin.bodyFont};font-size:13px;line-height:1.6;color:${skin.quiet};">${esc(block.text).replace(/\n/g, '<br>')}</p>`
    case 'monogram':
      return `<p style="margin:0 0 14px;font-family:${skin.displayFont};font-style:${skin.scriptNames ? 'italic' : 'normal'};font-size:26px;letter-spacing:0.06em;color:${skin.accent};">${esc(block.text)}</p>`
    case 'space':
      return `<div style="height:14px;line-height:14px;">&nbsp;</div>`
    case 'photo':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 30px;"><tr><td align="center"><img src="${esc(block.url)}" alt="${esc(block.alt)}" width="${block.width}" height="${block.height}" style="display:block;width:${block.width}px;max-width:100%;height:auto;border:0;"><div style="height:30px;line-height:30px;">&nbsp;</div></td></tr></table>`
  }
}

function layout(input: {
  title: string
  preheader: string
  skin: RsvpSkin
  blocks: Block[]
  footerNote?: string
}): string {
  const skin = input.skin
  const body = input.blocks.map((block) => renderBlock(block, skin)).join('\n')
  const inner = skin.innerRule
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border:${skin.innerRule};border-radius:${skin.cardRadius};padding:34px 26px;">${body}</td></tr></table>`
    : body
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<title>${esc(input.title)}</title>
</head>
<body style="margin:0;padding:0;background:${skin.backdrop};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${skin.backdrop};">
<tr><td align="center" style="padding:30px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;">
<tr><td style="background:${skin.card};border:${skin.cardBorder};border-radius:${skin.cardRadius};padding:52px 44px 46px;font-family:${skin.bodyFont};text-align:center;${skin.texture}">
${inner}
</td></tr>
</table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;">
<tr><td align="center" style="padding:22px 12px 8px;">
<img src="${LOGO_URL}" width="72" alt="DJ Piper P" style="display:block;margin:0 auto 10px;width:72px;height:auto;border:0;">
<p style="margin:0;font-family:${skin.bodyFont};font-size:12px;letter-spacing:0.08em;color:${skin.footerInk};">${esc(input.footerNote ?? `RSVP by DJ Piper P · ${SITE_HOST}`)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

// --- the email-card design (approved set v2, Dec 18, 2026) ------------------
/**
 * The four guest/couple letters — invitation, reminder, confirmation,
 * reply notice — are built here as card content: a header, fact
 * panels and a button, set in the couple's email theme and border.
 * layoutCard() wraps the content in the white card, the motif (No
 * border only), the chosen border's frame and the ring-logo footer.
 * Geometry follows the approved mockups: unframed cards take the
 * wide label column; a chosen border narrows the insets and the
 * label column so the date still fits on one line inside the frame.
 */

const CARD_LOGO_URL = `https://${SITE_HOST}/brand/logo-ring-card.png`

type CardDesign = {
  theme: EmailTheme
  framed: boolean
  labelWidth: number
  sectionPad: string
  guestPad: string
}

function cardDesign(wedding: RsvpWedding): CardDesign {
  const framed = parseEmailBorder(wedding.emailBorder) !== 'none'
  return {
    theme: emailThemeFor(wedding.emailTheme),
    framed,
    labelWidth: framed ? 76 : 118,
    sectionPad: framed ? '6px 12px' : '6px 18px',
    guestPad: framed ? '14px 12px 8px' : '14px 18px 8px',
  }
}

function labelCss(theme: EmailTheme, tracking: string): string {
  return `font-family:${CARD_SANS};font-size:11px;font-weight:700;letter-spacing:${tracking};text-transform:uppercase;color:${theme.accent};`
}

function cardEyebrow(design: CardDesign, text: string): string {
  return `<p class="ec-label" style="margin:0 0 10px;${labelCss(design.theme, '0.22em')}">${esc(text)}</p>`
}

function cardHeading(text: string): string {
  return `<p style="margin:0;font-family:${CARD_SERIF};font-weight:500;font-size:27px;line-height:1.25;color:${CARD_INK};">${esc(text)}</p>`
}

/** A lead line under the heading; the caller escapes and may bold the couple's names. */
function cardLead(html: string): string {
  return `<p style="margin:8px 0 0;font-family:${CARD_SANS};font-size:15px;line-height:1.6;color:${CARD_BODY};">${html}</p>`
}

function cardHelper(text: string): string {
  return `<p style="margin:20px 0 0;font-family:${CARD_SANS};font-size:14px;line-height:1.6;color:${CARD_QUIET};">${esc(text)}</p>`
}

type FactRow = { label: string; value: string }

function factRowHtml(design: CardDesign, row: FactRow, last: boolean): string {
  const { theme } = design
  const edge = last ? '' : `border-bottom:1px solid ${theme.border};`
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td class="ec-label ec-line" width="${design.labelWidth}" valign="top" style="padding:11px 12px 11px 0;${edge}${labelCss(theme, '0.14em')}">${esc(row.label)}</td>` +
    `<td class="ec-line" valign="top" style="padding:9px 0;${edge}font-family:${CARD_SANS};font-size:15px;line-height:1.5;color:${CARD_INK};">${esc(row.value)}</td>` +
    `</tr></table>`
  )
}

function factRows(design: CardDesign, rows: FactRow[]): string {
  return rows
    .map((row, index) => factRowHtml(design, row, index === rows.length - 1))
    .join('')
}

/**
 * The notice's Running totals: the three counts, then — when any
 * meal has a count — a Meals heading and one row per meal, the meal
 * name and its count in the value column. (The one-line middot
 * string the notice used to carry wrapped against its label.)
 */
function totalsRowsHtml(
  design: CardDesign,
  totals: FactRow[],
  meals: { label: string; count: number }[],
): string {
  if (meals.length === 0) return factRows(design, totals)
  const { theme } = design
  const heading =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td colspan="2" class="ec-label" style="padding:14px 0 2px;${labelCss(theme, '0.2em')}">Meals</td>` +
    `</tr></table>`
  const mealRows = factRows(
    design,
    meals.map((meal) => ({
      label: '',
      value: `${meal.label} × ${meal.count}`,
    })),
  )
  return (
    totals.map((row) => factRowHtml(design, row, false)).join('') +
    heading +
    mealRows
  )
}

function cardSection(
  design: CardDesign,
  title: string,
  innerHtml: string,
): string {
  const { theme } = design
  return (
    `<p class="ec-label" style="margin:26px 0 0;${labelCss(theme, '0.2em')}">${esc(title)}</p>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 0;text-align:left;"><tr>` +
    `<td class="ec-panel" style="background:${theme.panel};border:1px solid ${theme.border};border-radius:8px;padding:${design.sectionPad};">${innerHtml}</td>` +
    `</tr></table>`
  )
}

/**
 * A VML shape for Outlook's Word engine, which ignores the styled
 * table cell the other clients get: the same label, filled with the
 * same colour, drawn as a rounded rectangle.
 */
function vmlShape(input: {
  bg: string
  fg: string
  label: string
  height: number
  width: number
  arcsize: number
  href?: string
  fontSize: number
  letterSpacing?: string
}): string {
  const href = input.href ? ` href="${esc(input.href)}"` : ''
  const spacing = input.letterSpacing
    ? `letter-spacing:${input.letterSpacing};`
    : ''
  return (
    `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml"${href} ` +
    `style="height:${input.height}px;v-text-anchor:middle;width:${input.width}px;" ` +
    `arcsize="${input.arcsize}%" fillcolor="${input.bg}" strokecolor="${input.bg}">` +
    `<v:textbox inset="0,0,0,0"><center style="font-family:${CARD_SANS};font-size:${input.fontSize}px;` +
    `font-weight:bold;${spacing}color:${input.fg};">${esc(input.label)}</center></v:textbox></v:roundrect><![endif]-->`
  )
}

/** The reply-state pill: accent for attending, warm grey for declined — never gold on a decline. */
function statusPill(design: CardDesign, status: string): string {
  const { theme } = design
  const attending =
    status === 'Attending' || status === 'Attending part of the day'
  const bg = attending ? theme.accent : DECLINED_BG
  const fg = attending ? '#FFFFFF' : DECLINED_INK
  const vml = vmlShape({
    bg,
    fg,
    label: status.toUpperCase(),
    height: 22,
    width: Math.round(status.length * 7.4) + 26,
    arcsize: 50,
    fontSize: 11,
    letterSpacing: '0.08em',
  })
  const cell =
    `<!--[if !mso]><!--><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td bgcolor="${bg}" style="border-radius:999px;padding:4px 12px;font-family:${CARD_SANS};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${fg};">${esc(status)}</td>` +
    `</tr></table><!--<![endif]-->`
  return vml + cell
}

function cardButton(design: CardDesign, label: string, href: string): string {
  const { theme } = design
  const vml = vmlShape({
    bg: theme.accent,
    fg: '#FFFFFF',
    label,
    height: 44,
    width: Math.round(label.length * 8.6) + 62,
    arcsize: 18,
    href,
    fontSize: 15,
  })
  const cell =
    `<!--[if !mso]><!--><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td bgcolor="${theme.accent}" style="border-radius:8px;padding:13px 30px;">` +
    `<a href="${esc(href)}" style="font-family:${CARD_SANS};font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;">${esc(label)}</a>` +
    `</td></tr></table><!--<![endif]-->`
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 0;"><tr><td>${vml}${cell}</td></tr></table>`
}

/**
 * A guest's facts as panel rows. A declined guest carries no rows —
 * their meal does not count and the panel is the name and the pill.
 * Dietary preferences and allergies are separate rows, allergies
 * first-class and calmly cased, never one shouted string.
 */
function guestFacts(
  wedding: RsvpWedding,
  party: RsvpParty,
  guest: RsvpGuest,
  withSong: boolean,
): FactRow[] {
  if (replyWord(wedding, party, guest) === "Can't make it") return []
  const rows: FactRow[] = []
  if (guest.meal) rows.push({ label: 'Meal', value: guest.meal })
  const dietary = preferencePills(guest, wedding).join(', ')
  if (dietary) rows.push({ label: 'Dietary', value: dietary })
  const allergies = allergyParts(guest, wedding).join(', ')
  if (allergies) {
    rows.push({
      label: 'Allergies',
      value: allergies.charAt(0).toUpperCase() + allergies.slice(1),
    })
  }
  if (withSong) {
    const song = songValue(wedding, party, guest)
    if (song) rows.push({ label: 'Song', value: song })
  }
  return rows
}

function guestPanel(
  design: CardDesign,
  wedding: RsvpWedding,
  party: RsvpParty,
  guest: RsvpGuest,
  withSong: boolean,
): string {
  const { theme } = design
  const status = replyWord(wedding, party, guest)
  const rows = guestFacts(wedding, party, guest, withSong)
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 0;text-align:left;"><tr>` +
    `<td class="ec-panel" style="background:${theme.panel};border:1px solid ${theme.border};border-radius:8px;padding:${design.guestPad};">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td style="font-family:${CARD_SERIF};font-size:19px;color:${CARD_INK};">${esc(guestFullName(guest))}</td>` +
    `<td align="right">${statusPill(design, status)}</td></tr></table>` +
    (rows.length > 0 ? factRows(design, rows) : '') +
    `</td></tr></table>`
  )
}

/** The when-and-where panel every card letter carries. */
function daySection(design: CardDesign, wedding: RsvpWedding): string {
  const rows: FactRow[] = []
  const date = formalDate(wedding.eventDate)
  if (date) rows.push({ label: 'Date', value: date })
  const time = ceremonyTime(wedding)
  if (time) rows.push({ label: 'Time', value: time })
  const { name, town } = venueParts(wedding)
  const venue = [name, town].filter(Boolean).join(', ')
  if (venue) rows.push({ label: 'Venue', value: venue })
  return rows.length > 0
    ? cardSection(design, 'The day', factRows(design, rows))
    : ''
}

/**
 * The couple's photo, on the invitation only: centred under the
 * header in a mat of the theme's panel colour, at the slot's fixed
 * 4:3 size with alt text, so a client that blocks images holds the
 * space. With no photo the slot collapses completely — no frame, no
 * gap. (The picker's 4:3 crop step is Pass 2; until a couple crops,
 * a stored photo of another shape keeps its own height in the mat.)
 */
function cardPhotoSlot(wedding: RsvpWedding, design: CardDesign): string {
  const photo = wedding.photo
  if (!photo) return ''
  const path = photoPath(wedding.slug, photo)
  if (!path) return ''
  const { theme } = design
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:22px auto 2px;"><tr>` +
    `<td style="background:${theme.panel};border:1px solid ${theme.border};border-radius:10px;padding:8px;">` +
    `<img src="https://${SITE_HOST}${path}" width="352" height="264" alt="The couple’s photo" style="display:block;width:352px;max-width:100%;height:auto;border:0;border-radius:5px;">` +
    `</td></tr></table>`
  )
}

/** The couple's own wording lines, set in the card's type at the size they chose. */
function wordingHtml(
  design: CardDesign,
  wedding: RsvpWedding,
  place: TextBox['place'],
): string {
  const { theme } = design
  return placedLines(wedding.wording, place)
    .map((box) => {
      const text = esc(box.text).replace(/\n/g, '<br>')
      switch (box.size) {
        case 'label':
          return `<p class="ec-label" style="margin:12px 0 0;${labelCss(theme, '0.22em')}">${text}</p>`
        case 'large':
          return `<p style="margin:12px 0 0;font-family:${CARD_SERIF};font-weight:500;font-size:22px;line-height:1.3;color:${CARD_INK};">${text}</p>`
        case 'italic':
          return `<p style="margin:10px 0 0;font-family:${CARD_SERIF};font-style:italic;font-size:17px;line-height:1.55;color:${CARD_BODY};">${text}</p>`
        case 'small':
          return `<p style="margin:10px 0 0;font-family:${CARD_SANS};font-size:13px;line-height:1.6;color:${CARD_QUIET};">${text}</p>`
        default:
          return `<p style="margin:10px 0 0;font-family:${CARD_SANS};font-size:15px;line-height:1.6;color:${CARD_BODY};">${text}</p>`
      }
    })
    .join('')
}

/**
 * The chosen border's frame around the card content, per the build
 * table in FINDINGS Round 5. Drawn borders also return the CSS for
 * the Outlook-only style block: the Word engine drops background
 * images, so Deco Corners and Arch Top get a plain accent frame
 * there and Pearl Dot's dots become a dotted cell border, which the
 * Word engine draws natively. Vine Corners' hairline is a real cell
 * border and survives as-is; Double Rule is pure cell borders.
 */
function frameWrap(
  design: CardDesign,
  wedding: RsvpWedding,
  content: string,
): { html: string; msoCss: string } {
  const { theme } = design
  const accent = theme.accent
  const open =
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
  switch (parseEmailBorder(wedding.emailBorder)) {
    case 'double-rule':
      return {
        html:
          `${open}<tr><td style="border:1px solid ${accent};padding:4px;">` +
          `${open}<tr><td style="border:1px solid ${accent};padding:22px 14px;">${content}</td></tr></table>` +
          `</td></tr></table>`,
        msoCss: '',
      }
    case 'pearl-dot':
      return {
        html: `${open}<tr><td class="ec-frame" style="${pearlDotStyle(accent)}padding:22px 16px;">${content}</td></tr></table>`,
        msoCss: `.ec-frame{border:3px dotted ${accent} !important;}`,
      }
    case 'deco-corners':
      return {
        html: `${open}<tr><td class="ec-frame" style="${decoCornersStyle(accent)}padding:30px 16px 22px;">${content}</td></tr></table>`,
        msoCss: `.ec-frame{border:1px solid ${accent} !important;}`,
      }
    case 'vine-corners':
      return {
        html: `${open}<tr><td style="border:1px solid ${theme.border};${vineCornersStyle(accent)}padding:30px 16px 22px;">${content}</td></tr></table>`,
        msoCss: '',
      }
    case 'arch-top':
      return {
        html:
          `${open}<!--[if !mso]><!--><tr><td height="40" style="height:40px;padding:0;font-size:0;line-height:0;${archStripStyle(accent)}">&nbsp;</td></tr><!--<![endif]-->` +
          `<tr><td class="ec-frame" style="border-left:1px solid ${accent};border-right:1px solid ${accent};border-bottom:1px solid ${accent};padding:14px 16px 20px;">${content}</td></tr></table>`,
        msoCss: `.ec-frame{border-top:1px solid ${accent} !important;}`,
      }
    default:
      return { html: content, msoCss: '' }
  }
}

/**
 * The card shell: backdrop, white card (motif only when No border is
 * chosen — the step-aside rule), the frame, and the footer with the
 * ring logo on its own cream card. The head carries the dark-mode
 * block: a prefers-color-scheme swap of the accent text and panel
 * hairlines to the theme's lightened tints, the fix recorded in
 * FINDINGS Round 5. (Gmail's own force-dark on Android recolours
 * beyond author CSS and is out of this block's reach.)
 */
function layoutCard(input: {
  title: string
  preheader: string
  wedding: RsvpWedding
  content: string
}): string {
  const design = cardDesign(input.wedding)
  const { theme } = design
  const { html: framed, msoCss } = frameWrap(
    design,
    input.wedding,
    input.content,
  )
  const motif = design.framed ? '' : motifStyle(theme)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(input.title)}</title>
<style>@media (prefers-color-scheme: dark){.ec-label{color:${theme.darkLabel} !important;}.ec-panel{border-color:${theme.darkLine} !important;}.ec-line{border-color:${theme.darkLine} !important;}}</style>
${msoCss ? `<!--[if mso]><style type="text/css">${msoCss}</style><![endif]-->` : ''}
</head>
<body style="margin:0;padding:0;background:${theme.backdrop};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${esc(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${theme.backdrop};">
<tr><td align="center" style="padding:24px 10px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;">
<tr><td style="background-color:#FFFFFF;${motif}border:1px solid ${theme.border};border-radius:10px;padding:${design.framed ? '16px' : '34px 30px 30px'};font-family:${CARD_SANS};text-align:left;">
${framed}
</td></tr>
</table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:18px auto 0;">
<tr><td align="center" style="background:${LOGO_CARD_BG};border-radius:10px;padding:10px 14px;">
<img src="${CARD_LOGO_URL}" width="95" alt="DJ Piper P" style="display:block;width:95px;height:auto;border:0;">
</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:10px auto 0;">
<tr><td align="center">
<p class="ec-label" style="margin:0;font-family:${CARD_SANS};font-size:12px;letter-spacing:0.06em;color:${theme.accent};">RSVP by DJ Piper P · ${SITE_HOST}</p>
</td></tr></table>
</td></tr>
</table>
</body>
</html>`
}

function addressLines(wedding: RsvpWedding): string[] {
  const rows: string[] = []
  const date = formalDate(wedding.eventDate)
  if (date) rows.push(date)
  const time = ceremonyTime(wedding)
  if (time) rows.push(time)
  const { name, town } = venueParts(wedding)
  if (name || town) rows.push([name, town].filter(Boolean).join(', '))
  return rows
}

// --- the invitation card --------------------------------------------------

function invitationPreheader(wedding: RsvpWedding): string {
  const title = coupleTitle(wedding)
  const date = formalDate(wedding.eventDate)
  const { name } = venueParts(wedding)
  const deadline = shortMonthDay(wedding.deadline)
  let head = `${title} would love you there`
  if (date) head += ` — ${date}${name ? ` at ${name}` : ''}`
  return deadline ? `${head}. Kindly reply by ${deadline}.` : `${head}.`
}

export function invitationEmail(
  wedding: RsvpWedding,
  party: RsvpParty,
  url: string,
): RsvpEmail {
  const design = cardDesign(wedding)
  const title = coupleTitle(wedding)
  const deadline = shortMonthDay(wedding.deadline)
  const forLine = partyNames(party)
  const gtk: FactRow[] = []
  const replyBy = shortDate(wedding.deadline)
  if (replyBy) gtk.push({ label: 'Reply by', value: replyBy })
  if (wedding.accessMode === 'code' && wedding.inviteCode)
    gtk.push({ label: 'Invitation code', value: wedding.inviteCode })
  gtk.push({ label: 'Invited party', value: forLine })
  const content = [
    cardEyebrow(design, "You're invited"),
    wordingHtml(design, wedding, 'top'),
    cardHeading(title),
    wordingHtml(design, wedding, 'names'),
    cardPhotoSlot(wedding, design),
    daySection(design, wedding),
    wordingHtml(design, wedding, 'details'),
    cardSection(design, 'Good to know', factRows(design, gtk)),
    wordingHtml(design, wedding, 'bottom'),
    cardButton(design, 'Open your invitation', url),
  ]
    .filter((part) => part !== '')
    .join('')
  return {
    kind: 'invitation',
    fromName: guestSender(wedding),
    subject:
      `You're invited · ${title} · ${shortDate(wedding.eventDate)}`.trim(),
    text: invitationText(wedding, forLine, deadline, url),
    html: layoutCard({
      title: `You're invited · ${title}`,
      preheader: invitationPreheader(wedding),
      wedding,
      content,
    }),
  }
}

function invitationText(
  wedding: RsvpWedding,
  forLine: string,
  deadline: string,
  url: string,
): string {
  const date = formalDate(wedding.eventDate)
  const time = ceremonyTime(wedding)
  const { name, town } = venueParts(wedding)
  const replyBy = shortDate(wedding.deadline)
  return [
    ...placedLines(wedding.wording, 'top').map((box) => box.text),
    coupleTitle(wedding),
    ...placedLines(wedding.wording, 'names').map((box) => box.text),
    '',
    date,
    time,
    [name, town].filter(Boolean).join(', '),
    ...placedLines(wedding.wording, 'details').map((box) => box.text),
    '',
    ...placedLines(wedding.wording, 'bottom').map((box) => box.text),
    replyBy ? `Reply by ${replyBy}.` : deadline ? `Reply by ${deadline}.` : '',
    `RSVP: ${url}`,
    wedding.accessMode === 'code' && wedding.inviteCode
      ? `Invitation code ${wedding.inviteCode}`
      : '',
    `For: ${forLine}`,
    '',
    `RSVP by DJ Piper P · ${SITE_HOST}`,
  ]
    .filter((line) => line !== '')
    .join('\n')
}

// --- confirmation ---------------------------------------------------------

export function confirmationEmail(
  wedding: RsvpWedding,
  party: RsvpParty,
  editUrl: string,
): RsvpEmail {
  const design = cardDesign(wedding)
  const title = coupleTitle(wedding)
  const lead = party.guests.find((guest) => !guest.isPlusOne) ?? party.guests[0]
  const parts = [
    cardEyebrow(design, 'Your RSVP'),
    cardHeading(`Thank you, ${lead.firstName || 'there'}!`),
    cardLead(`Here is what we have for <strong>${esc(title)}</strong>.`),
    ...party.guests.map((guest) =>
      guestPanel(design, wedding, party, guest, true),
    ),
    daySection(design, wedding),
    cardHelper(
      'Changed your mind? Reply again with the button below — your private link works until the wedding day.',
    ),
  ]
  if (party.note) parts.push(cardHelper(`Your note: ${party.note}`))
  parts.push(cardButton(design, 'Change your reply', editUrl))
  return {
    kind: 'confirmation',
    fromName: guestSender(wedding),
    subject: `Your RSVP for ${title} is in`,
    text: confirmationText(wedding, party, lead.firstName, editUrl),
    html: layoutCard({
      title: `Your RSVP for ${title} is in`,
      preheader: `Your reply for ${title} is in — here is what we have for your party, and how to change it.`,
      wedding,
      content: parts.filter((part) => part !== '').join(''),
    }),
  }
}

function confirmationText(
  wedding: RsvpWedding,
  party: RsvpParty,
  firstName: string,
  editUrl: string,
): string {
  const title = coupleTitle(wedding)
  const lines = party.guests.map((guest) => {
    const detail = guestLine(wedding, party, guest, true)
    return `${guestFullName(guest)} — ${detail}`
  })
  return [
    `Thank you, ${firstName || 'there'}!`,
    '',
    `Here is what we have for ${title}:`,
    ...lines,
    '',
    ...addressLines(wedding),
    party.note ? `Your note: ${party.note}` : '',
    '',
    `Change your reply: ${editUrl}`,
    `This private link works until the wedding day — a late reply still counts.`,
    '',
    `RSVP by DJ Piper P · ${SITE_HOST}`,
  ]
    .filter((line) => line !== '')
    .join('\n')
}

// --- reminder -------------------------------------------------------------

export function reminderEmail(
  wedding: RsvpWedding,
  party: RsvpParty,
  url: string,
  today = '',
): RsvpEmail {
  const design = cardDesign(wedding)
  const title = coupleTitle(wedding)
  const deadline = shortMonthDay(wedding.deadline)
  // A reminder that goes out once the reply date has passed — a
  // manual round after the deadline (Pass B) — must not tell guests
  // to reply by a date that's gone. The rule is the date comparison,
  // not the sending path: any reminder built for a day after the
  // deadline swaps its pressure lines for late wording. Before the
  // date (and for callers that pass no day) every line is exactly as
  // it has always been.
  const late =
    /^\d{4}-\d{2}-\d{2}$/.test(wedding.deadline) && today > wedding.deadline
  const lateNote = 'The reply date has passed — please reply as soon as you can'
  const gtk: FactRow[] = []
  const replyBy = shortDate(wedding.deadline)
  if (!late && replyBy) gtk.push({ label: 'Reply by', value: replyBy })
  gtk.push({ label: 'Invited party', value: partyNames(party) })
  const parts = [
    cardEyebrow(design, 'A gentle reminder'),
    cardHeading(title),
    cardLead('are still hoping to hear from you.'),
    daySection(design, wedding),
    cardSection(design, 'Good to know', factRows(design, gtk)),
    late ? cardHelper(lateNote) : '',
    cardButton(design, 'RSVP now', url),
  ]
  return {
    kind: 'reminder',
    fromName: guestSender(wedding),
    subject: late
      ? `A gentle reminder · RSVP for ${title}`
      : `A gentle reminder · RSVP for ${title} by ${deadline || 'the deadline'}`,
    text: [
      `Dear ${party.name},`,
      '',
      `${title} are still hoping to hear from you.`,
      '',
      late
        ? `The reply date has passed, but please reply as soon as you can: ${url}`
        : `Reply by ${replyBy || deadline || 'the deadline'}: ${url}`,
      '',
      ...addressLines(wedding),
      '',
      `RSVP by DJ Piper P · ${SITE_HOST}`,
    ].join('\n'),
    html: layoutCard({
      title: `A gentle reminder · ${title}`,
      preheader: late
        ? lateNote
        : `A gentle reminder from ${title} — they are still hoping to hear from you.${
            deadline ? ` Kindly reply by ${deadline}.` : ''
          }`,
      wedding,
      content: parts.filter((part) => part !== '').join(''),
    }),
  }
}

// --- reply notice to the couple ------------------------------------------

export function replyNoticeEmail(
  wedding: RsvpWedding,
  party: RsvpParty,
  stats: OverviewStats,
  dashboardUrl: string,
): RsvpEmail {
  const design = cardDesign(wedding)
  const title = coupleTitle(wedding)
  const guests = party.guests.map((guest) => ({
    name: guestFullName(guest),
    detail: guestLine(wedding, party, guest),
  }))
  const meals = stats.meals
    .map((meal) => `${meal.label} × ${meal.count}`)
    .join(' · ')
  const totals: FactRow[] = [
    { label: 'Attending', value: String(stats.attending) },
    { label: "Can't make it", value: String(stats.declined) },
    { label: 'Still waiting', value: String(stats.waitingGuests) },
  ]
  const totalsHtml = totalsRowsHtml(design, totals, stats.meals)
  const parts = [
    cardEyebrow(design, 'A reply came in'),
    cardHeading(`${party.name} replied`),
    cardLead(`for <strong>${esc(title)}</strong>`),
    ...party.guests.map((guest) =>
      guestPanel(design, wedding, party, guest, false),
    ),
  ]
  if (party.note) parts.push(cardHelper(`Their note: ${party.note}`))
  parts.push(
    cardSection(design, 'Running totals', totalsHtml),
    cardButton(design, 'Open the dashboard', dashboardUrl),
  )
  return {
    kind: 'reply-notice',
    fromName: COUPLE_SENDER,
    subject: `${party.name} replied · ${title}`,
    text: [
      `${party.name} replied for ${title}.`,
      '',
      ...guests.map((guest) => `${guest.name} — ${guest.detail}`),
      party.note ? `Their note: ${party.note}` : '',
      '',
      `Attending: ${stats.attending}`,
      `Can't make it: ${stats.declined}`,
      `Still waiting: ${stats.waitingGuests}`,
      meals ? `Meals: ${meals}` : '',
      '',
      `Dashboard: ${dashboardUrl}`,
      '',
      `RSVP by DJ Piper P · ${SITE_HOST}`,
    ]
      .filter((line) => line !== '')
      .join('\n'),
    html: layoutCard({
      title: `${party.name} replied · ${title}`,
      preheader: `${party.name} replied for ${title} — the running totals are inside.`,
      wedding,
      content: parts.filter((part) => part !== '').join(''),
    }),
  }
}

// --- welcome / receipt ----------------------------------------------------

export function welcomeEmail(
  wedding: RsvpWedding,
  input: {
    amountLabel: string
    dashboardUrl: string
    guestUrl: string
    tutorialUrl?: string
  },
): RsvpEmail {
  const skin = skinOf(wedding)
  const title = coupleTitle(wedding)
  const { name, town } = venueParts(wedding)
  const blocks: Block[] = [
    ...photoBlock(wedding),
    { t: 'eyebrow', text: 'Your RSVP page is live' },
    { t: 'names', text: title },
    { t: 'line', text: 'Thank you — your RSVP page is open.' },
    { t: 'row', label: 'Paid', value: input.amountLabel },
    { t: 'space' },
    { t: 'heading', text: "What's next" },
    {
      t: 'line',
      text: 'Add your guest list, then share the link. Guests reply on their own page.',
    },
    ...(input.tutorialUrl
      ? [
          {
            t: 'line' as const,
            text: `New here? <a href="${esc(input.tutorialUrl)}" style="color:${skin.accent};text-decoration:underline;">The tutorial</a> walks you through it.`,
          },
        ]
      : []),
  ]
  if (name || town)
    blocks.push({
      t: 'line',
      text: esc([name, town].filter(Boolean).join(', ')),
    })
  blocks.push(
    { t: 'button', label: 'Open the dashboard', href: input.dashboardUrl },
    { t: 'code', text: `Guest link  ${input.guestUrl}` },
    {
      t: 'line',
      text: SPAM_HINT,
    },
  )
  return {
    kind: 'welcome',
    fromName: COUPLE_SENDER,
    subject: `Your RSVP page is live · ${title}`,
    text: [
      `Thank you — your RSVP page for ${title} is live.`,
      '',
      `Paid: ${input.amountLabel}`,
      '',
      "What's next:",
      'Add your guest list, then share the link. Guests reply on their own page.',
      ...(input.tutorialUrl
        ? [
            `New here? The tutorial walks you through it (${input.tutorialUrl}).`,
          ]
        : []),
      '',
      `Dashboard: ${input.dashboardUrl}`,
      `Guest link: ${input.guestUrl}`,
      '',
      SPAM_HINT,
      '',
      `RSVP by DJ Piper P · ${SITE_HOST}`,
    ].join('\n'),
    html: layout({
      title: `Your RSVP page is live · ${title}`,
      preheader: `Paid ${input.amountLabel}`,
      skin,
      blocks,
    }),
  }
}

// --- deadline summary to the couple ---------------------------------------

export function deadlineSummaryEmail(
  wedding: RsvpWedding,
  stats: OverviewStats,
  catererCsv: string,
): RsvpEmail {
  const skin = skinOf(wedding)
  const title = coupleTitle(wedding)
  const waiting = countedParties(wedding).filter(
    (party) => party.email.includes('@') && !party.lastRepliedAt,
  )
  const dietary: { name: string; note: string }[] = []
  for (const party of countedParties(wedding)) {
    for (const guest of party.guests) {
      const line = dietaryLine(guest, wedding, ', ')
      if (!line) continue
      dietary.push({ name: guestFullName(guest), note: line })
    }
  }
  const meals = stats.meals
    .map((meal) => `${meal.label} × ${meal.count}`)
    .join(' · ')
  const blocks: Block[] = [
    { t: 'eyebrow', text: 'RSVP deadline today' },
    { t: 'names', text: title },
    { t: 'heading', text: 'Final numbers' },
    { t: 'row', label: 'Attending', value: String(stats.attending) },
    { t: 'row', label: "Can't make it", value: String(stats.declined) },
    { t: 'row', label: 'Still waiting', value: String(stats.waitingGuests) },
  ]
  if (meals) blocks.push({ t: 'row', label: 'Meals', value: meals })
  blocks.push({ t: 'divider' }, { t: 'heading', text: 'Dietary notes' })
  if (dietary.length === 0) {
    blocks.push({ t: 'line', text: 'No dietary notes were left.' })
  } else {
    for (const note of dietary)
      blocks.push({ t: 'guest', name: note.name, detail: note.note })
  }
  blocks.push({ t: 'divider' }, { t: 'heading', text: 'Still waiting to hear' })
  if (waiting.length === 0) {
    blocks.push({ t: 'line', text: 'Everyone has replied.' })
  } else {
    for (const party of waiting)
      blocks.push({ t: 'guest', name: party.name, detail: party.email })
  }
  blocks.push({ t: 'note', text: 'The caterer report is attached as a CSV.' })
  return {
    kind: 'deadline-summary',
    fromName: COUPLE_SENDER,
    subject: `RSVP deadline today · ${title}`,
    text: [
      `RSVP deadline today for ${title}.`,
      '',
      `Attending: ${stats.attending}`,
      `Can't make it: ${stats.declined}`,
      `Still waiting: ${stats.waitingGuests}`,
      meals ? `Meals: ${meals}` : '',
      '',
      'Dietary notes:',
      ...(dietary.length === 0
        ? ['  None left.']
        : dietary.map((note) => `  ${note.name}: ${note.note}`)),
      '',
      'Still waiting to hear:',
      ...(waiting.length === 0
        ? ['  Everyone has replied.']
        : waiting.map((party) => `  ${party.name} <${party.email}>`)),
      '',
      'The caterer report is attached as a CSV.',
      '',
      `RSVP by DJ Piper P · ${SITE_HOST}`,
    ]
      .filter((line) => line !== '')
      .join('\n'),
    html: layout({
      title: `RSVP deadline today · ${title}`,
      preheader: `${stats.attending} attending`,
      skin,
      blocks,
    }),
    attachments: [
      {
        filename: `caterer-report-${wedding.eventDate || 'rsvp'}.csv`,
        content: catererCsv,
        contentType: 'text/csv; charset=utf-8',
      },
    ],
  }
}

// --- guest-list deletion reminder -----------------------------------------

/**
 * The day-80 heads-up (Martin's ruling, Dec 30, 2026): ten days before
 * the 90-day deletion, the couple is told to download their guest list
 * and seating chart while they still can. The date in the email is the
 * deletion date computed from the wedding (or the cancellation), never
 * typed by hand.
 */
export function deletionReminderEmail(
  wedding: RsvpWedding,
  deleteOn: string,
  dashboardUrl: string,
): RsvpEmail {
  const skin = skinOf(wedding)
  const title = coupleTitle(wedding)
  const when = formalDate(deleteOn) || deleteOn
  return {
    kind: 'deletion-reminder',
    fromName: COUPLE_SENDER,
    subject: `Your guest list comes down on ${when} · ${title}`,
    text: [
      `A heads-up about your guest list, ${title}.`,
      '',
      `Your guest list is deleted 90 days after your wedding, and backup copies are erased within 30 days after that. For your wedding that deletion date is ${when}.`,
      '',
      'If you want to keep your list and your seating chart, download them from your dashboard before that date. After it, only your totals stay on file, with no names.',
      '',
      `Dashboard: ${dashboardUrl}`,
      '',
      `RSVP by DJ Piper P · ${SITE_HOST}`,
    ].join('\n'),
    html: layout({
      title: `Your guest list comes down on ${when} · ${title}`,
      preheader: 'Download your list and seating chart before then',
      skin,
      blocks: [
        { t: 'eyebrow', text: 'Guest list' },
        { t: 'names', text: title },
        { t: 'heading', text: 'Your list comes down soon' },
        {
          t: 'line',
          text: `Your guest list is deleted 90 days after your wedding, and backup copies are erased within 30 days after that. For your wedding that deletion date is ${when}.`,
        },
        {
          t: 'line',
          text: 'If you want to keep your list and your seating chart, download them from your dashboard before that date. After it, only your totals stay on file, with no names.',
        },
        { t: 'divider' },
        { t: 'button', label: 'Open the dashboard', href: dashboardUrl },
      ],
    }),
  }
}

// --- notices to Piper -----------------------------------------------------

function piperFooter(): string {
  return `Sent by the RSVP desk · ${SITE_HOST}`
}

export function piperQuestionEmail(question: {
  rsvpId: string
  couple: string
  text: string
  askedAt: string
}): RsvpEmail {
  const skin = templateFor('ivory').skin
  return {
    kind: 'piper-question',
    subject: `Question from ${question.couple}`,
    text: [
      `${question.couple} asked a question on their RSVP.`,
      '',
      `RSVP: ${question.rsvpId}`,
      `Time: ${question.askedAt}`,
      `Reply from the desk: https://${SITE_HOST}/desk/questions`,
      '',
      question.text,
      '',
      piperFooter(),
    ].join('\n'),
    html: layout({
      title: `Question from ${question.couple}`,
      preheader: question.text.slice(0, 80),
      skin,
      footerNote: piperFooter(),
      blocks: [
        { t: 'eyebrow', text: 'RSVP question' },
        { t: 'names', text: question.couple },
        { t: 'line', text: esc(question.text) },
        { t: 'divider' },
        { t: 'row', label: 'RSVP', value: question.rsvpId },
        {
          t: 'row',
          label: 'Asked',
          value: question.askedAt.slice(0, 16).replace('T', ' '),
        },
        {
          t: 'button',
          label: 'Open the desk',
          href: `https://${SITE_HOST}/desk/questions`,
        },
      ],
    }),
  }
}

export function piperSignupEmail(wedding: RsvpWedding): RsvpEmail {
  const skin = skinOf(wedding)
  const title = coupleTitle(wedding)
  const price = priceLabel(wedding.priceCents)
  return {
    kind: 'piper-signup',
    subject: `New RSVP signup · ${title}`,
    text: [
      `${title} started an RSVP page.`,
      '',
      `RSVP: ${wedding.slug}`,
      `Email: ${wedding.email}`,
      `Date: ${wedding.eventDate}`,
      `Price: ${price}`,
      `Live: ${wedding.paid ? 'yes' : 'not yet'}`,
      '',
      `Desk: https://${SITE_HOST}/desk/rsvp`,
      '',
      piperFooter(),
    ].join('\n'),
    html: layout({
      title: `New RSVP signup · ${title}`,
      preheader: `${wedding.email} · ${wedding.eventDate}`,
      skin,
      footerNote: piperFooter(),
      blocks: [
        { t: 'eyebrow', text: 'New RSVP signup' },
        { t: 'names', text: title },
        { t: 'row', label: 'Email', value: wedding.email },
        { t: 'row', label: 'Date', value: wedding.eventDate },
        { t: 'row', label: 'Price', value: price },
        {
          t: 'button',
          label: 'Open the desk',
          href: `https://${SITE_HOST}/desk/rsvp`,
        },
      ],
    }),
  }
}

export function piperPaymentEmail(
  wedding: RsvpWedding,
  amountLabel: string,
): RsvpEmail {
  const skin = skinOf(wedding)
  const title = coupleTitle(wedding)
  return {
    kind: 'piper-payment',
    subject: `RSVP paid · ${title}`,
    text: [
      `${title} paid for their RSVP page.`,
      '',
      `RSVP: ${wedding.slug}`,
      `Amount: ${amountLabel}`,
      `Email: ${wedding.email}`,
      'The guest link is on.',
      '',
      `Desk: https://${SITE_HOST}/desk/rsvp`,
      '',
      piperFooter(),
    ].join('\n'),
    html: layout({
      title: `RSVP paid · ${title}`,
      preheader: `${amountLabel} received`,
      skin,
      footerNote: piperFooter(),
      blocks: [
        { t: 'eyebrow', text: 'RSVP payment' },
        { t: 'names', text: title },
        { t: 'row', label: 'Amount', value: amountLabel },
        { t: 'row', label: 'Email', value: wedding.email },
        { t: 'line', text: 'The guest link is on.' },
        {
          t: 'button',
          label: 'Open the desk',
          href: `https://${SITE_HOST}/desk/rsvp`,
        },
      ],
    }),
  }
}

// --- sign-in link ---------------------------------------------------------

export function signInEmail(url: string): RsvpEmail {
  const skin = templateFor('ivory').skin
  return {
    kind: 'sign-in',
    fromName: COUPLE_SENDER,
    subject: 'Your Piper RSVP sign-in link',
    text: [
      'Here is your one-time sign-in link. It works for 7 days.',
      '',
      url,
      '',
      'If you did not ask for this, you can ignore it.',
      '',
      `RSVP by DJ Piper P · ${SITE_HOST}`,
    ].join('\n'),
    html: layout({
      title: 'Your Piper RSVP sign-in link',
      preheader: 'Your one-time sign-in link',
      skin,
      blocks: [
        { t: 'eyebrow', text: 'Sign in' },
        { t: 'heading', text: 'Your sign-in link' },
        {
          t: 'line',
          text: 'This one-time link opens your RSVP dashboard. It works for 7 days.',
        },
        { t: 'divider' },
        { t: 'button', label: 'Open my RSVP', href: url },
        { t: 'note', text: 'If you did not ask for this, you can ignore it.' },
      ],
    }),
  }
}
