/**
 * The desk's map after the Nov 27, 2026 simplification (Option D, Martin's
 * pick): four daily places plus Studio. Everything that used to be its own
 * small link lives under Studio — still one tap from the Studio page or
 * the phone menu, just not in the daily nav.
 */
export type MainPath = '/desk' | '/desk/bookings' | '/desk/money' | '/desk/rsvp'

export type StudioPath =
  | '/desk/songs'
  | '/desk/packages'
  | '/desk/terms'
  | '/desk/questions'
  | '/desk/reviews'
  | '/desk/media'
  | '/desk/vendors'
  | '/desk/brands'
  | '/desk/gear'
  | '/desk/notes'
  | '/desk/bots'
  | '/desk/settings'
  | '/desk/security'

export const MAIN: { name: string; to: MainPath; icon: 'home' | 'calendar' | 'wallet' | 'mail' }[] = [
  { name: 'Today', to: '/desk', icon: 'home' },
  { name: 'Bookings', to: '/desk/bookings', icon: 'calendar' },
  { name: 'Money', to: '/desk/money', icon: 'wallet' },
  { name: 'RSVP', to: '/desk/rsvp', icon: 'mail' },
]

export const STUDIO_PATH = '/desk/studio'

export const STUDIO_GROUPS: {
  name: string
  links: { name: string; to: StudioPath; desc: string }[]
}[] = [
  {
    name: 'Your offer',
    links: [
      { name: 'Packages', to: '/desk/packages', desc: 'What you sell, and what it costs' },
      { name: 'Terms', to: '/desk/terms', desc: 'The terms every booking agrees to' },
      { name: 'Questions', to: '/desk/questions', desc: 'Portal question wording, for every couple' },
    ],
  },
  {
    name: 'Guests & music',
    links: [
      { name: 'Playlist Index', to: '/desk/songs', desc: 'Song picks and requests across couples' },
    ],
  },
  {
    name: 'Website',
    links: [
      { name: 'Reviews', to: '/desk/reviews', desc: 'Google reviews and the quotes on the site' },
      { name: 'Media', to: '/desk/media', desc: 'Photos and video the site can use' },
      { name: 'Vendors', to: '/desk/vendors', desc: 'The vendor list on the website' },
      { name: 'Brands', to: '/desk/brands', desc: 'Logos and brand artwork' },
    ],
  },
  {
    name: 'Business',
    links: [
      { name: 'Gear', to: '/desk/gear', desc: 'Your kit list, values and serials' },
      { name: 'Notes', to: '/desk/notes', desc: 'What Vows has learned — your copy, in the Desk' },
    ],
  },
  {
    name: 'System',
    links: [
      { name: 'Bots', to: '/desk/bots', desc: 'API access for automations' },
      { name: 'Settings', to: '/desk/settings', desc: 'Desk settings' },
      { name: 'Security', to: '/desk/security', desc: 'Sign-in and two-factor' },
    ],
  },
]

export const STUDIO_LINKS = STUDIO_GROUPS.flatMap((group) => group.links)
