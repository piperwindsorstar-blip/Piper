/** Brand bridge: the ring-and-record mark from the wedding pages,
 *  carried once into the homepage footer so the two brand faces
 *  visibly connect (Martin's ruling, Dec 30, 2026). The mark ships
 *  on cream, so — like the partner badges — it rides on its own
 *  cream card and is never keyed out. It links to /weddings, where
 *  the ring logo is the face. Variant 1 (the tight card) is the
 *  approved shape. */
import { Link } from '@tanstack/react-router'

export function RingBadge() {
  return (
    <Link
      to="/weddings"
      title="Piper P Wedding DJ — weddings"
      className="inline-flex shrink-0 transition hover:opacity-90"
    >
      <picture>
        <source srcSet="/brand/ring-mark-card.webp" type="image/webp" />
        <img
          src="/brand/ring-mark-card.png"
          alt="Piper P Wedding DJ"
          width={608}
          height={385}
          loading="lazy"
          decoding="async"
          className="h-[52px] w-auto rounded-lg shadow-sm"
        />
      </picture>
    </Link>
  )
}
