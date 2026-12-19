/**
 * The invite page's `?code=` search param. The code is optional: most
 * guest links carry it, the plain /rsvp/<slug> address does not.
 * Returning `{}` (not `{ code: '' }`) when no code rides along keeps
 * code-less links code-less; the page coalesces the missing value to
 * '' for the guest home, exactly as it did when the search type
 * declared the code required and the validator fabricated ''.
 */
export function rsvpInviteSearch(search: Record<string, unknown>): {
  code?: string
} {
  const code = typeof search.code === 'string' ? search.code.slice(0, 20) : ''
  return code ? { code } : {}
}
