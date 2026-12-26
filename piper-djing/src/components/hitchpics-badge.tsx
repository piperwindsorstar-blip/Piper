/** Partner badge: the HitchPics logo with tagline, linking to hitchpics.com.
 *  Sits beside the CPDJA member badge wherever that badge appears. The logo
 *  ships on white, so — like the CPDJA badge — it rides on a white card and
 *  is never keyed out. */
export const HITCHPICS_URL = 'https://hitchpics.com'

export function HitchpicsBadge() {
  return (
    <a
      href={HITCHPICS_URL}
      target="_blank"
      rel="noreferrer"
      title="Guest photos by HitchPics — Capture Every Moment"
      className="inline-flex shrink-0 rounded-lg bg-white px-2.5 py-1.5 shadow-sm transition hover:opacity-90"
    >
      <picture>
        <source srcSet="/brand/hitchpics-logo-tagline.webp" type="image/webp" />
        <img
          src="/brand/hitchpics-logo-tagline.png"
          alt="HitchPics — Capture Every Moment"
          width={1086}
          height={362}
          loading="lazy"
          decoding="async"
          className="h-11 w-auto"
        />
      </picture>
    </a>
  )
}
