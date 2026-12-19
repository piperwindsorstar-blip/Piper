/**
 * The guest-page footer credit: "RSVP by DJ Piper P" links to the
 * standalone RSVP page through a first-party redirect (/rsvp/by) that
 * counts the tap per wedding, so the credit can be judged by whether
 * guests ever follow it. These are the road's two pure pieces — the
 * href the footer renders, and the slug the redirect is willing to
 * count.
 */

/** The footer credit's href for one wedding ('' slug on slug-less pages). */
export function rsvpCreditHref(slug: string): string {
  const clean = footerCreditSlug(slug)
  return clean ? `/rsvp/by?w=${encodeURIComponent(clean)}` : '/rsvp/by'
}

/**
 * A wedding slug is lowercase letters, digits and dashes (coupleSlug's
 * alphabet). Anything else is not a slug and counts as no wedding.
 */
export function footerCreditSlug(raw: string | null | undefined): string {
  const clean = (raw ?? '').trim().toLowerCase()
  return clean.length <= 120 && /^[a-z0-9][a-z0-9-]*$/.test(clean) ? clean : ''
}
