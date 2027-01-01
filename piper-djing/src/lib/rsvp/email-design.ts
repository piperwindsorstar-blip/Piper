/**
 * The email-card design system: the five colour themes and six border
 * options a couple picks for their RSVP emails (approved set v2,
 * Dec 18, 2026 — mockups and measurements in
 * ~/workspace/piper-p/email-mockups/FINDINGS.md).
 *
 * This system is for the EMAILS only. The invitation template/tint on
 * the wedding record still dresses the web invitation; the letters a
 * guest or couple receives are set in the theme and border chosen
 * here. A wedding with no choice stored reads as the defaults —
 * Ivory, No border, no photo — so every letter sent before the picker
 * existed renders exactly as the base design.
 *
 * Everything is pure: colours, the motif and border artwork (small
 * SVG background images, drawn from the theme accent at render time),
 * and the frame constructions. Email clients that drop background
 * images lose only decoration: the motif is designed to vanish, and
 * each drawn border carries an Outlook fallback (see frameWrap in
 * emails.ts and the build table in FINDINGS Round 5).
 */

export type EmailThemeId = 'ivory' | 'sage' | 'blush' | 'slate' | 'terracotta'

export const EMAIL_THEME_IDS: EmailThemeId[] = [
  'ivory',
  'sage',
  'blush',
  'slate',
  'terracotta',
]

export const DEFAULT_EMAIL_THEME: EmailThemeId = 'ivory'

export function parseEmailTheme(value: unknown): EmailThemeId {
  return typeof value === 'string' &&
    (EMAIL_THEME_IDS as string[]).includes(value)
    ? (value as EmailThemeId)
    : DEFAULT_EMAIL_THEME
}

export type EmailBorderId =
  | 'none'
  | 'double-rule'
  | 'pearl-dot'
  | 'deco-corners'
  | 'vine-corners'
  | 'arch-top'

export const EMAIL_BORDER_IDS: EmailBorderId[] = [
  'none',
  'double-rule',
  'pearl-dot',
  'deco-corners',
  'vine-corners',
  'arch-top',
]

export const DEFAULT_EMAIL_BORDER: EmailBorderId = 'none'

export function parseEmailBorder(value: unknown): EmailBorderId {
  return typeof value === 'string' &&
    (EMAIL_BORDER_IDS as string[]).includes(value)
    ? (value as EmailBorderId)
    : DEFAULT_EMAIL_BORDER
}

/** The border options under their picker names. */
export const EMAIL_BORDER_NAMES: Record<EmailBorderId, string> = {
  none: 'No Border',
  'double-rule': 'Double Rule',
  'pearl-dot': 'Pearl Dot',
  'deco-corners': 'Deco Corners',
  'vine-corners': 'Vine Corners',
  'arch-top': 'Arch Top',
}

type MotifKind = 'laurel' | 'eucalyptus' | 'rose' | 'arch' | 'pampas'

export type EmailTheme = {
  id: EmailThemeId
  name: string
  /** The page behind the card. */
  backdrop: string
  /** The tinted field the fact panels sit on. */
  panel: string
  /** Card edge, panel edge and the hairlines between rows. */
  border: string
  /** Labels, eyebrows, buttons and the attending pill. */
  accent: string
  motif: MotifKind
  /**
   * The accent lightened for dark-mode clients (a 55% mix toward
   * white). Force-dark transforms darken the card and panels but
   * leave brand accents alone, which sinks the accent text to under
   * 2.3:1; this tint holds 6.5:1 or better on the simulated dark
   * palettes in FINDINGS Round 5. Applied through the
   * prefers-color-scheme style block in the letter's head.
   */
  darkLabel: string
  /** The panel hairline lightened for the same dark block. */
  darkLine: string
}

function hexMix(a: string, b: string, amount: number): string {
  const parse = (hex: string) => {
    const match = /^#([0-9a-f]{6})$/i.exec(hex)
    const value = match ? parseInt(match[1], 16) : 0
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  }
  const x = parse(a)
  const y = parse(b)
  const out = x.map((channel, index) =>
    Math.round(channel + (y[index] - channel) * amount),
  )
  return `#${out
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`
}

function defineTheme(
  id: EmailThemeId,
  name: string,
  backdrop: string,
  panel: string,
  border: string,
  accent: string,
  motif: MotifKind,
): EmailTheme {
  return {
    id,
    name,
    backdrop,
    panel,
    border,
    accent,
    motif,
    darkLabel: hexMix(accent, '#FFFFFF', 0.55),
    darkLine: hexMix(border, '#FFFFFF', 0.25),
  }
}

/** The five themes, colour only — structure, fields and order never change. */
export const EMAIL_THEMES: EmailTheme[] = [
  defineTheme(
    'ivory',
    'Ivory',
    '#EEE6D6',
    '#FBF6EC',
    '#E3D5BB',
    '#7E6131',
    'laurel',
  ),
  defineTheme(
    'sage',
    'Sage',
    '#DFE5D8',
    '#F2F5EC',
    '#C9D4BC',
    '#44543A',
    'eucalyptus',
  ),
  defineTheme(
    'blush',
    'Blush',
    '#F3E0DC',
    '#FBF1EE',
    '#E5C6BF',
    '#7C4038',
    'rose',
  ),
  defineTheme(
    'slate',
    'Slate',
    '#DDE1E7',
    '#F0F2F5',
    '#C3CAD4',
    '#3E4A5C',
    'arch',
  ),
  defineTheme(
    'terracotta',
    'Terracotta',
    '#F0DED2',
    '#FAF0E8',
    '#E0C2AC',
    '#7E3F22',
    'pampas',
  ),
]

export function emailThemeFor(id: unknown): EmailTheme {
  const wanted = parseEmailTheme(id)
  return EMAIL_THEMES.find((item) => item.id === wanted) ?? EMAIL_THEMES[0]
}

/** Type shared by every email card, whatever the theme. */
export const CARD_SERIF =
  "'Cormorant Garamond',Garamond,Georgia,'Times New Roman',serif"
export const CARD_SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif"
export const CARD_INK = '#2E2A25'
export const CARD_BODY = '#4F4840'
export const CARD_QUIET = '#6F665B'
/** The declined pill, the same in every theme (6.09:1). */
export const DECLINED_BG = '#E9E4DE'
export const DECLINED_INK = '#59524A'
/** The ring logo's own cream — its card is never any other colour. */
export const LOGO_CARD_BG = '#FAF7F2'

// --- artwork ---------------------------------------------------------------
/**
 * The artwork ships as SVG background images drawn from the theme
 * accent, exactly as the approved mockups draw them (FINDINGS Rounds
 * 3–6). Clients that drop background images show the clean card or
 * the border's fallback frame; no information rides on the art.
 */

/** Percent-encode an SVG for a data URI, as the mockups' builder does. */
function svgUri(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  )}`
}

/**
 * The corner safe-zone (viewBox 200×200): the card's padding bands
 * plus the corner triangle, enforced by a clipPath, so a motif stroke
 * can never reach text. Top-right, and bottom-left flipped.
 */
const CLIP_TR =
  '<rect x="0" y="0" width="200" height="28"/><rect x="172" y="0" width="28" height="200"/>' +
  '<polygon points="200,0 104,0 200,96"/>'
const CLIP_BL =
  '<rect x="0" y="172" width="200" height="28"/><rect x="0" y="0" width="28" height="200"/>' +
  '<polygon points="0,200 96,200 0,104"/>'

const LEAF = 'M0 0 Q11 -7 24 0 Q11 7 0 0 Z'
const STEM_TR = 'M4 16 Q92 4 158 9 Q190 12 190 54 Q190 100 183 146'

function leaf(x: number, y: number, rot: number, s: number): string {
  return `<path d="${LEAF}" transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"/>`
}

function motifInner(kind: MotifKind): string {
  switch (kind) {
    case 'laurel': {
      const leaves: [number, number, number, number][] = [
        [34, 13, -34, 0.85],
        [34, 13, 30, 0.85],
        [76, 9, -30, 0.85],
        [76, 9, 34, 0.85],
        [118, 8, -28, 0.8],
        [118, 8, 36, 0.8],
        [190, 58, 122, 0.8],
        [190, 58, 58, 0.8],
        [189, 96, 118, 0.8],
        [189, 96, 64, 0.75],
        [185, 132, 110, 0.7],
        [183, 146, 96, 0.6],
      ]
      return `<path d="${STEM_TR}"/>${leaves
        .map(([x, y, r, s]) => leaf(x, y, r, s))
        .join('')}`
    }
    case 'eucalyptus': {
      const circles: [number, number, number][] = [
        [34, 12, 8.5],
        [74, 8, 9],
        [114, 7.5, 8],
        [152, 9, 7.5],
        [190, 50, 8.5],
        [189, 88, 8],
        [186, 124, 7],
      ]
      return `<path d="${STEM_TR}"/>${circles
        .map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`)
        .join('')}`
    }
    case 'rose': {
      const cx = 174
      const cy = 20
      const parts = [
        '<path d="M168 13 Q120 3 70 9"/>',
        '<path d="M176 36 Q191 66 187 108"/>',
      ]
      const leaves: [number, number, number, number][] = [
        [118, 7, -32, 0.6],
        [118, 7, 28, 0.6],
        [84, 8, -30, 0.6],
        [84, 8, 30, 0.6],
        [188, 72, 118, 0.7],
        [188, 72, 60, 0.7],
      ]
      for (const [x, y, r, s] of leaves) parts.push(leaf(x, y, r, s))
      for (let k = 0; k < 6; k++) {
        const angle = (Math.PI / 3) * k
        const px = Math.round(cx + 14 * Math.cos(angle))
        const py = Math.round(cy + 14 * Math.sin(angle))
        parts.push(
          `<ellipse cx="${px}" cy="${py}" rx="12" ry="6.5" transform="rotate(${60 * k + 90} ${px} ${py})"/>`,
        )
      }
      const points: string[] = []
      for (let i = 0; i < 40; i++) {
        const th = 0.14 * i
        const r = 1.2 + 1.1 * th
        points.push(
          `${Math.round(cx + r * Math.cos(th))} ${Math.round(cy + r * Math.sin(th))}`,
        )
      }
      parts.push(`<path d="M${points.join(' L')}"/>`)
      return parts.join('')
    }
    case 'arch': {
      const parts: string[] = []
      for (const r of [24, 42, 60]) {
        parts.push(`<path d="M${200 - r} 0 A${r} ${r} 0 0 0 200 ${r}"/>`)
      }
      parts.push('<circle cx="178" cy="22" r="5"/>')
      parts.push('<path d="M150 3 L157 10 L150 17 L143 10 Z"/>')
      return parts.join('')
    }
    case 'pampas':
      return [
        '<path d="M88 26 Q92 6 138 4 Q192 3 191 48 Q190 96 184 138"/>',
        '<path d="M104 26 Q107 12 140 10 Q184 9 184 50 Q183 90 179 124"/>',
        '<path d="M184 120 Q186 40 108 10"/>',
        '<path d="M108 10 Q98 16 88 18"/><path d="M108 10 Q116 18 122 26"/>',
        '<path d="M185 118 Q190 34 140 6"/>',
        '<path d="M140 6 Q128 12 118 16"/><path d="M140 6 Q150 12 156 20"/>',
        '<path d="M186 116 Q192 40 168 8"/>',
        '<path d="M168 8 Q156 12 146 18"/><path d="M168 8 Q178 14 184 24"/>',
        '<path d="M184 130 Q194 84 190 40"/>',
        '<path d="M190 40 Q178 44 170 52"/><path d="M190 40 Q196 52 192 66"/>',
        '<path d="M183 132 Q192 104 188 78"/>',
        '<path d="M188 78 Q182 88 180 100"/><path d="M188 78 Q196 88 194 102"/>',
      ].join('')
  }
}

function motifUri(theme: EmailTheme, flip: boolean): string {
  const clip = flip ? CLIP_BL : CLIP_TR
  const cid = flip ? 'czf' : 'cz'
  const inner = motifInner(theme.motif)
  const art = flip
    ? `<g transform="translate(200 200) rotate(180)">${inner}</g>`
    : inner
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">` +
    `<defs><clipPath id="${cid}">${clip}</clipPath></defs>` +
    `<g clip-path="url(#${cid})"><g fill="none" stroke="${theme.accent}" ` +
    `stroke-opacity="0.12" stroke-width="2" stroke-linecap="round">${art}</g></g></svg>`
  return svgUri(svg)
}

/**
 * The card cell's background style for the motif: two corner images,
 * top-right and bottom-left, over the white card. Only ever applied
 * when the couple picked No border — the step-aside rule (Martin,
 * Dec 18, 2026): a chosen border retires the corner motif.
 */
export function motifStyle(theme: EmailTheme): string {
  const topRight = motifUri(theme, false)
  const bottomLeft = motifUri(theme, true)
  return (
    `background-image:url('${topRight}'),url('${bottomLeft}');` +
    'background-position:top right,bottom left;background-repeat:no-repeat;' +
    'background-size:190px 190px;'
  )
}

/** One corner ornament of a drawn border, flipped into its corner. */
function cornerUri(
  inner: string,
  color: string,
  size: number,
  corner: 'tl' | 'tr' | 'bl' | 'br',
): string {
  const transforms: Record<string, string> = {
    tl: '',
    tr: `translate(${size} 0) scale(-1 1)`,
    bl: `translate(0 ${size}) scale(1 -1)`,
    br: `translate(${size} ${size}) scale(-1 -1)`,
  }
  const tf = transforms[corner]
  const g = tf ? `<g transform="${tf}">${inner}</g>` : inner
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
    `<g fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round">${g}</g></svg>`
  return svgUri(svg)
}

function cornersStyle(inner: string, color: string, size: number): string {
  const images = (['tl', 'tr', 'bl', 'br'] as const)
    .map((corner) => `url('${cornerUri(inner, color, size, corner)}')`)
    .join(',')
  return (
    `background-image:${images};` +
    'background-position:top left,top right,bottom left,bottom right;' +
    `background-repeat:no-repeat;background-size:${size}px ${size}px;`
  )
}

/** Vine Corners' sprig: a stem, three leaves and a berry, per corner. */
export function vineCornersStyle(accent: string): string {
  const inner =
    '<path d="M4 40 Q6 14 34 5"/>' +
    leaf(9, 30, -100, 0.55) +
    leaf(16, 14, -55, 0.55) +
    leaf(30, 7, -15, 0.5) +
    `<circle cx="18" cy="20" r="2.2" fill="${accent}" stroke="none"/>`
  return cornersStyle(inner, accent, 58)
}

/** Deco Corners' bracket: two L strokes and a diamond, per corner. */
export function decoCornersStyle(accent: string): string {
  const inner =
    '<path d="M5 30 L5 12 Q5 5 12 5 L30 5"/>' +
    '<path d="M11 32 L11 17 Q11 11 17 11 L32 11"/>' +
    '<path d="M18 13 L23 18 L18 23 L13 18 Z"/>'
  return cornersStyle(inner, accent, 46)
}

/**
 * Arch Top's arch: one shallow curve landing exactly on the strip's
 * bottom corners, with the finial dot at its peak — drawn at the same
 * 1-unit stroke in the same accent as the frame's side lines.
 */
export function archStripStyle(accent: string): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 40" preserveAspectRatio="none">' +
    `<g fill="none" stroke="${accent}" stroke-width="1"><path d="M0.5 40 Q200 -22 399.5 40"/></g>` +
    `<circle cx="200" cy="11" r="2" fill="${accent}" stroke="none"/></svg>`
  return (
    `background-image:url('${svgUri(svg)}');` +
    'background-position:top center;background-repeat:no-repeat;' +
    'background-size:100% 40px;'
  )
}

/** Pearl Dot's tile: one dot, repeated into the string of pearls. */
export function pearlDotStyle(accent: string): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14">' +
    `<circle cx="7" cy="7" r="2.4" fill="${accent}"/></svg>`
  const dot = `url('${svgUri(svg)}')`
  return (
    `background-image:${dot},${dot},${dot},${dot};` +
    'background-position:top left,bottom left,top left,top right;' +
    'background-repeat:repeat-x,repeat-x,repeat-y,repeat-y;' +
    'background-size:14px 14px;'
  )
}
