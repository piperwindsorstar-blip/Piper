import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { rsvpCreditHref } from '../../lib/rsvp/credit.ts'
import { skinFor } from '../../lib/rsvp/templates.ts'
import type { RsvpTemplateId } from '../../lib/rsvp/templates.ts'

/** The couple's photo, as the guest pages show it: the whole picture. */
export type GuestPhoto = {
  url: string
  alt: string
  /** The photo's own proportions, so it keeps its shape. */
  width: number
  height: number
}

export type RsvpStyle = {
  theme: 'dark' | 'light'
  template: RsvpTemplateId
  tint: number
  photo: GuestPhoto | null
  /** The wedding whose guest pages these are ('' where there is none). */
  slug: string
}

const RsvpStyleContext = createContext<RsvpStyle>({
  theme: 'dark',
  template: 'ivory',
  tint: 0,
  photo: null,
  slug: '',
})

export function RsvpThemeProvider({
  theme,
  template = 'ivory',
  tint = 0,
  photo = null,
  slug = '',
  children,
}: {
  theme: 'dark' | 'light'
  template?: RsvpTemplateId
  tint?: number
  photo?: GuestPhoto | null
  slug?: string
  children: ReactNode
}) {
  return (
    <RsvpStyleContext.Provider value={{ theme, template, tint, photo, slug }}>
      {children}
    </RsvpStyleContext.Provider>
  )
}

export function useRsvpTheme(): 'dark' | 'light' {
  return useContext(RsvpStyleContext).theme
}

export function useRsvpStyle(): RsvpStyle {
  return useContext(RsvpStyleContext)
}

export const rsvpButton =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--pink)] px-5 text-base font-semibold text-[var(--on-accent,#0D0D0D)] transition hover:brightness-110 active:brightness-90 disabled:opacity-60'
export const rsvpGhost =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-transparent px-5 text-base font-semibold text-[var(--text)] transition hover:border-[var(--pink)] active:brightness-90'
/** The same buttons sized to their label instead of the full width. */
export const rsvpButtonFit = rsvpButton.replace(' w-full', ' w-auto')
export const rsvpGhostFit = rsvpGhost.replace(' w-full', ' w-auto')
export const rsvpField =
  'min-h-12 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--field)] px-4 text-base text-[var(--text)] outline-none'

/**
 * The guest page wears the couple's template: the same paper tint, the same
 * accent, the same display face as the letter, plus their photo at the top.
 */
/**
 * The ink for text on an accent-coloured button: white on a dark accent (the
 * Minimal black, the Kraft green), near-black on a light one (the pinks, the
 * gold). A fixed dark ink made the buttons unreadable on the dark accents.
 */
export function onAccentInk(accent: string | undefined): string {
  const match = /^#([0-9a-f]{6})$/i.exec(accent ?? '')
  if (!match) return '#0D0D0D'
  const value = parseInt(match[1], 16)
  const channel = (shift: number) => {
    const part = ((value >> shift) & 255) / 255
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  }
  const luminance =
    0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
  return luminance < 0.18 ? '#FFFFFF' : '#0D0D0D'
}

export function RsvpFrame({
  children,
  hidePhoto = false,
}: {
  children: ReactNode
  /** The page shows the invitation card, which carries the photo itself. */
  hidePhoto?: boolean
}) {
  const { theme, template, tint, photo, slug } = useRsvpStyle()
  const { skin } = skinFor(template, tint)
  const web = skin.web
  const light = web ? web.light : theme === 'light'
  const backdrop = web
    ? web.backdrop
    : theme === 'light'
      ? undefined
      : 'radial-gradient(ellipse at top, #2A1220 0%, #0D0D0D 45%)'
  return (
    <main
      className={`portal min-h-screen px-4 py-6 ${light ? 'light' : ''}`}
      style={
        {
          ...(web?.vars ?? {}),
          '--display-font': skin.displayFont,
          '--on-accent': onAccentInk(web?.vars['--pink']),
          backgroundImage: backdrop,
        } as React.CSSProperties
      }
    >
      <div className="mx-auto w-full max-w-[430px]">
        {photo && !hidePhoto ? <RsvpPhoto photo={photo} /> : null}
        {children}
      </div>
      <footer className="mx-auto mt-10 w-full max-w-[430px] text-center">
        <p className="text-xs text-[var(--text-muted)]">
          <a
            href={rsvpCreditHref(slug)}
            className="underline underline-offset-2"
          >
            RSVP by DJ Piper P
          </a>{' '}
          · piperpweddingdj.services
        </p>
      </footer>
    </main>
  )
}

/**
 * The couple's photo: the whole picture, full width, at its own proportions.
 * Nothing is ever cropped, whatever a record saved in the past may say.
 */
export function RsvpPhoto({ photo }: { photo: GuestPhoto }) {
  return (
    <img
      src={photo.url}
      alt={photo.alt}
      className="mx-auto mb-6 block h-auto w-full"
      style={{
        maxWidth: '100%',
        borderRadius: '14px',
        ...(photo.width > 0 && photo.height > 0
          ? { aspectRatio: `${photo.width} / ${photo.height}` }
          : {}),
      }}
    />
  )
}

/**
 * The brand mark in the RSVP header. Dark pages read the white-and-pink mark,
 * light pages the ink mark.
 */
export function RsvpLogo({ className = 'h-9 w-auto' }: { className?: string }) {
  const { theme, template, tint } = useRsvpStyle()
  const web = skinFor(template, tint).skin.web
  const light = web ? web.light : theme === 'light'
  return (
    <img
      src={light ? '/photos/logo-inverted.png' : '/brand/dj-piper-p.png'}
      alt="DJ Piper P"
      className={className}
    />
  )
}

export function RsvpHeader({ step }: { step?: string }) {
  return (
    <header className="mb-8 flex items-center justify-between gap-3">
      <RsvpLogo />
      {step ? (
        <span className="text-sm text-[var(--text-muted)]">{step}</span>
      ) : null}
    </header>
  )
}

export function Steps({
  step,
  total = 3,
}: {
  step: 1 | 2 | 3
  total?: 2 | 3
}) {
  return (
    <div
      className="mb-6 grid gap-2"
      style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {Array.from({ length: total }, (_, index) => index + 1).map((item) => (
        <span
          key={item}
          className={`h-1 rounded-full ${item <= step ? 'bg-[var(--pink)]' : 'bg-[var(--border-strong)]'}`}
        />
      ))}
    </div>
  )
}

export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-2">
      <label className="text-sm text-[var(--text-muted)]" htmlFor={id}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-[var(--pink-soft)]">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function downloadText(filename: string, body: string, type: string) {
  const blob = new Blob([body], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
