import { privateHead } from './seo.ts'

/** A desk page's head. The typefaces come from the root document. */
export function deskHead(title: string) {
  return privateHead(title)
}

/** True when a matched route id belongs to the desk tree (/desk and below). */
export function isDeskRouteId(routeId: string) {
  return routeId === '/desk' || routeId.startsWith('/desk/')
}

/**
 * The web app manifest a rendered page installs from. The desk gets its
 * own manifest, so a home-screen shortcut created in the desk opens the
 * desk — the site-wide manifest's start_url is the public home page.
 * The root document picks from the routes matched for the render, which
 * keeps exactly one manifest link on every page.
 */
export function manifestHref(routeIds: Array<string>) {
  return routeIds.some(isDeskRouteId)
    ? '/desk.webmanifest'
    : '/manifest.webmanifest'
}
