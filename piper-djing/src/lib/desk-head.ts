import { privateHead } from './seo.ts'

/** A desk page's head. The typefaces come from the root document. */
export function deskHead(title: string) {
  return privateHead(title)
}

/** True when a matched route id belongs to the desk tree (/desk and below). */
export function isDeskRouteId(routeId: string) {
  return routeId === '/desk' || routeId.startsWith('/desk/')
}

/** True when a matched route id belongs to the couple portal tree. */
export function isPortalRouteId(routeId: string) {
  return (
    routeId === '/portal' ||
    routeId === '/portal/' ||
    routeId.startsWith('/portal/') ||
    routeId === '/portal_/open/$token'
  )
}

/** True when a matched route id belongs to the RSVP tree (guests + manage). */
export function isRsvpRouteId(routeId: string) {
  return (
    routeId === '/rsvp' || routeId === '/rsvp/' || routeId.startsWith('/rsvp/')
  )
}

/** The installable surface a render belongs to, desk first (its tree nests an /rsvp child). */
export function installSurface(routeIds: Array<string>) {
  if (routeIds.some(isDeskRouteId)) return 'desk' as const
  if (routeIds.some(isPortalRouteId)) return 'portal' as const
  if (routeIds.some(isRsvpRouteId)) return 'rsvp' as const
  return 'site' as const
}

/**
 * The web app manifest a rendered page installs from. Each surface gets
 * its own manifest, so a home-screen shortcut created in the portal opens
 * the portal and one created on an RSVP page opens the RSVP — the
 * site-wide manifest's start_url is the public home page. The root
 * document picks from the routes matched for the render, which keeps
 * exactly one manifest link on every page.
 */
export function manifestHref(routeIds: Array<string>) {
  switch (installSurface(routeIds)) {
    case 'desk':
      return '/desk.webmanifest'
    case 'portal':
      return '/portal.webmanifest'
    case 'rsvp':
      return '/rsvp.webmanifest'
    default:
      return '/manifest.webmanifest'
  }
}

/**
 * The home-screen name, theme colour and status-bar style a surface
 * installs with. iOS reads these from the page's meta tags (it ignores
 * the manifest), so the root document sets them per surface: a couple's
 * saved portal reads "Wedding Plan", not the business name.
 */
export function installMeta(routeIds: Array<string>) {
  switch (installSurface(routeIds)) {
    case 'portal':
      return {
        appTitle: 'Wedding Plan',
        themeColor: '#0D0D0D',
        statusBarStyle: 'black',
      } as const
    case 'rsvp':
      return {
        appTitle: 'Wedding RSVP',
        themeColor: '#0D0D0D',
        statusBarStyle: 'black',
      } as const
    default:
      return {
        appTitle: 'DJ Piper P',
        themeColor: '#f4f1ec',
        statusBarStyle: 'black',
      } as const
  }
}
