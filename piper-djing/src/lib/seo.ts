import {
  PACKAGE_BUTTON_COPY,
  PUBLIC_EMAIL,
  INSTAGRAM_URL,
  FACEBOOK_PAGE_URL,
} from './crm/defaults.ts'
import { PACKAGE_CENTS } from './piper/rules.ts'
import { publicUrl } from './crm/safe-origin.ts'
import site from './og/site.json' with { type: 'json' }

const SAME_AS = [INSTAGRAM_URL, FACEBOOK_PAGE_URL].filter(Boolean)

/** The other names the business answers to — it performs as DJ Piper P. */
const ALTERNATE_NAMES = ['DJ Piper P', 'Piper DJing']

/**
 * The one business entity (Martin's ruling, Dec 25, 2026): every schema
 * node that describes the business carries this @id and the name
 * "Piper P Wedding DJ", so search and AI engines merge the per-page
 * nodes into a single business instead of meeting it under two names.
 */
export const BUSINESS_ID = `${site.url}/#business`

/** Martin's number, published in the schema at his ruling (Dec 25, 2026). */
export const BUSINESS_TELEPHONE = '+1-519-755-1134'

/** Every public package price as one schema.org priceRange: "$350–$1,650". */
const PRICE_RANGE = (() => {
  const priced = Object.values(PACKAGE_CENTS).filter((cents) => cents > 0)
  const fmt = (cents: number) => `$${(cents / 100).toLocaleString('en-CA')}`
  return `${fmt(Math.min(...priced))}–${fmt(Math.max(...priced))}`
})()

function lockedUrl(path: string): string {
  const base = site.url.replace(/\/$/, '')
  if (path === '/') return `${base}/`
  return `${base}${path}`
}

export const HOME_DESCRIPTION =
  'Brantford wedding DJ Piper P is a warm, well-planned, flexible DJ for weddings, private events, charity and community events in Brantford, Ontario and the surrounding area.'

export const WEDDING_DESCRIPTION =
  'Custom playlists, premium sound and lighting, and stress-free coordination for weddings in Brantford, Paris, Hamilton, Cambridge, and nearby Ontario.'

export const WEDDING_OG_IMAGE = `${site.url}/og-card.jpg`

/**
 * The homepage's link preview image (Martin's ruling, Dec 18, 2026): the
 * OG booth photo of Martin, whole and uncropped — the same photo the NP2
 * homepage runs as its cover. 720 × 961.
 */
export const HOME_OG_IMAGE = `${site.url}/photos/dj-piper-at-the-booth.jpg`

export function publicHead(opts: {
  path:
    | '/'
    | '/book'
    | '/weddings'
    | '/terms'
    | '/contact'
    | '/wedding-vendors'
    | '/faq'
    | '/choosing-a-wedding-dj'
    | '/rivers-edge-wedding-dj'
    | '/rsvp'
    | '/guest-list-rescue'
    | '/for-djs'
    | '/dj-cancelled'
    | '/guest-photos'
    | '/privacy'
    | '/promos'
    | '/weekday'
    | '/hamilton-wedding-dj'
    | '/cambridge-wedding-dj'
    | '/paris-wedding-dj'
    | '/woodstock-wedding-dj'
    | '/burlington-wedding-dj'
    | '/guelph-wedding-dj'
    | '/oakville-wedding-dj'
    | '/kitchener-waterloo-wedding-dj'
    | '/niagara-wedding-dj'
  title: string
  description?: string
}) {
  const canonical = publicUrl(opts.path)
  const ogUrl = lockedUrl(opts.path)
  const description = opts.description ?? site.description
  return {
    meta: [
      { title: opts.title },
      { name: 'description', content: description },
      { name: 'robots', content: 'index, follow' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { property: 'og:title', content: opts.title },
      { property: 'og:description', content: description },
      { property: 'og:image', content: site.image },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:url', content: ogUrl },
    ],
    links: [{ rel: 'canonical', href: canonical }],
  }
}

export function privateHead(title: string) {
  return {
    meta: [{ title }, { name: 'robots', content: 'noindex, nofollow' }],
  }
}

/** Piper is a member of the Canadian Professional DJ Association. */
const CPDJA = {
  '@type': 'Organization',
  name: 'Canadian Professional Disc Jockey Association',
  alternateName: 'CPDJA',
  url: 'https://cpdja.ca',
}

/**
 * The full service area, shared by every business node: every town
 * with its own page, the rest of the 85 km ring around Brantford, and
 * London and Niagara on top of the ring — the same area the CPDJA
 * profile claims (Martin's ruling, Dec 25, 2026).
 */
const SERVICE_AREA_TOWNS = [
  'Brantford',
  'Paris',
  'Hamilton',
  'Cambridge',
  'Woodstock',
  'Burlington',
  'Guelph',
  'Oakville',
  'Kitchener',
  'Waterloo',
  'London',
]

function areaServedList(): Record<string, unknown>[] {
  return [
    ...SERVICE_AREA_TOWNS.map((name) => ({
      '@type': 'City',
      name,
      containedInPlace: { '@type': 'AdministrativeArea', name: 'Ontario' },
    })),
    { '@type': 'AdministrativeArea', name: 'Brant County' },
    { '@type': 'AdministrativeArea', name: 'Niagara' },
  ]
}

/** The services the one entity offers, named for the schema catalog. */
const SERVICE_CATALOG = [
  'Wedding DJ — The Main Event (full wedding day)',
  'Wedding DJ — The After Party (reception only)',
  'The Pre-Party — stag and doe DJ',
  'The Aisle — ceremony audio',
  'Online RSVP service',
  'Guest-List Rescue',
  'The B-Sides — guest photo album',
]

export function professionalServiceJsonLd(
  offers?: { name: string; cents: number }[],
  /** Kept for the town pages' call shape; every town is already served. */
  townName?: string,
): string {
  void townName
  const priced =
    offers ??
    PACKAGE_BUTTON_COPY.map((item) => ({
      name: item.name,
      cents: PACKAGE_CENTS[item.id],
    }))
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@id': BUSINESS_ID,
    '@type': 'ProfessionalService',
    name: 'Piper P Wedding DJ',
    alternateName: ALTERNATE_NAMES,
    url: lockedUrl('/weddings'),
    priceRange: PRICE_RANGE,
    image: [
      `${site.url}/photos/dj-piper-at-the-booth.jpg`,
      `${site.url}/photos/wedding-reception-dance-2.jpg`,
      `${site.url}/photos/wedding-first-dance-2.jpg`,
    ],
    description: site.description,
    email: PUBLIC_EMAIL,
    telephone: BUSINESS_TELEPHONE,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    areaServed: areaServedList(),
    serviceType: 'Wedding DJ',
    sameAs: SAME_AS,
    memberOf: CPDJA,
    offers: priced.map((item) => ({
      '@type': 'Offer',
      name: item.name,
      price: (item.cents / 100).toFixed(2),
      priceCurrency: 'CAD',
    })),
  })
}

/**
 * The one business entity, emitted once from the root head on every
 * page (Martin's ruling, Dec 25, 2026). Every other business node on
 * the site carries this same @id and name, so engines merge them into
 * this one business. Deliberately carries no prices or rating: prices
 * live in the offers on the weddings and town nodes (same @id), and
 * the rating lives on the homepage's rating node (same @id) — a
 * hard-coded second copy here would only drift.
 */
export function businessJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@id': BUSINESS_ID,
    '@type': 'ProfessionalService',
    name: 'Piper P Wedding DJ',
    alternateName: ALTERNATE_NAMES,
    url: lockedUrl('/'),
    image: WEDDING_OG_IMAGE,
    description: site.description,
    email: PUBLIC_EMAIL,
    telephone: BUSINESS_TELEPHONE,
    founder: {
      '@type': 'Person',
      name: 'Martin Piper',
      alternateName: 'DJ Piper P',
      jobTitle: 'DJ',
    },
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    areaServed: areaServedList(),
    serviceType: 'Wedding DJ',
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Piper P Wedding DJ services',
      itemListElement: SERVICE_CATALOG.map((name) => ({
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name },
      })),
    },
    sameAs: SAME_AS,
    memberOf: CPDJA,
  })
}



/**
 * The homepage's rating node — the one node that carries the
 * aggregateRating (Martin's ruling, Dec 19, 2026), attached to the one
 * business entity by its @id (Dec 25, 2026). Google's own numbers:
 * 5.0 from 8 reviews, the same figures the page's badge shows. The
 * live Google reviews feed used to emit this markup until the Album
 * Sleeve rebuild replaced the feed with the curated review block; the
 * rating is restored here as invisible markup only. The root business
 * node stays rating-free, so the homepage serves exactly one
 * aggregateRating.
 */
export function homeRatingJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@id': BUSINESS_ID,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '5.0',
      reviewCount: 8,
      bestRating: '5',
      worstRating: '1',
    },
  })
}

/** An article page (guide / venue story): the piece itself, by DJ Piper P. */
export function articleJsonLd(opts: {
  path: '/choosing-a-wedding-dj' | '/rivers-edge-wedding-dj'
  headline: string
  description: string
  image?: string
}): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: opts.headline,
    description: opts.description,
    ...(opts.image ? { image: opts.image } : {}),
    mainEntityOfPage: lockedUrl(opts.path),
    author: {
      '@type': 'Person',
      name: 'DJ Piper P',
      alternateName: 'Martin Piper',
      url: lockedUrl('/'),
    },
    publisher: {
      '@type': 'Organization',
      '@id': BUSINESS_ID,
      name: 'Piper P Wedding DJ',
      url: lockedUrl('/'),
    },
  })
}


