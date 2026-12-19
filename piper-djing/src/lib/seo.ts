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
const ALTERNATE_NAMES = ['Piper DJing', 'Piper P Wedding DJ']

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

/** Towns already named in the shared areaServed list. */
const BASE_TOWNS = ['Brantford', 'Hamilton', 'Cambridge', 'Paris']

export function professionalServiceJsonLd(
  offers?: { name: string; cents: number }[],
  /** A town page's town, added to areaServed when it isn't listed already. */
  townName?: string,
): string {
  const priced =
    offers ??
    PACKAGE_BUTTON_COPY.map((item) => ({
      name: item.name,
      cents: PACKAGE_CENTS[item.id],
    }))
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: 'DJ Piper P',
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
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    areaServed: [
      { '@type': 'City', name: 'Brantford' },
      { '@type': 'City', name: 'Hamilton' },
      { '@type': 'City', name: 'Cambridge' },
      {
        '@type': 'City',
        name: 'Paris',
        containedInPlace: { '@type': 'AdministrativeArea', name: 'Ontario' },
      },
      { '@type': 'AdministrativeArea', name: 'Brant County' },
      ...(townName && !BASE_TOWNS.includes(townName)
        ? [
            {
              '@type': 'City',
              name: townName,
              containedInPlace: { '@type': 'AdministrativeArea', name: 'Ontario' },
            },
          ]
        : []),
    ],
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

/** Every town with its own page, plus the home town and county. */
const SERVICE_AREA_TOWNS = [
  'Brantford',
  'Paris',
  'Hamilton',
  'Cambridge',
  'Woodstock',
  'Burlington',
  'Guelph',
  'Oakville',
]

/**
 * The one site-wide business entity, emitted once from the root head.
 * Deliberately carries no prices, offers or rating: prices live on the
 * pages where they are kept current, and the Google reviews feed shows
 * the live rating on-page, so a hard-coded copy here would only drift.
 * ProfessionalService is the type the weddings page already uses — a
 * LocalBusiness subtype, and the more specific fit for a DJ service.
 */
export function businessJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@id': `${site.url}/#business`,
    '@type': 'ProfessionalService',
    name: 'Piper P Wedding DJ',
    alternateName: ['DJ Piper P', ...ALTERNATE_NAMES],
    url: lockedUrl('/'),
    image: WEDDING_OG_IMAGE,
    description: site.description,
    email: PUBLIC_EMAIL,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    areaServed: [
      ...SERVICE_AREA_TOWNS.map((name) => ({
        '@type': 'City',
        name,
        containedInPlace: { '@type': 'AdministrativeArea', name: 'Ontario' },
      })),
      { '@type': 'AdministrativeArea', name: 'Brant County' },
    ],
    serviceType: 'Wedding DJ',
    sameAs: SAME_AS,
    memberOf: CPDJA,
  })
}

export function weddingLocalBusinessJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'DJ Piper P',
    alternateName: ALTERNATE_NAMES,
    url: lockedUrl('/weddings'),
    priceRange: PRICE_RANGE,
    image: WEDDING_OG_IMAGE,
    description: WEDDING_DESCRIPTION,
    email: PUBLIC_EMAIL,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    areaServed: ['Brantford', 'Hamilton', 'Cambridge', 'Paris'].map(
      (name) => ({ '@type': 'City', name }),
    ).concat({
      '@type': 'AdministrativeArea',
      name: 'Brant County',
    }),
    sameAs: SAME_AS,
    memberOf: CPDJA,
  })
}

/** A town page: the same business, described for one town it serves. */
export function townLocalBusinessJsonLd(town: {
  path: string
  name: string
  description: string
}): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'DJ Piper P',
    alternateName: ALTERNATE_NAMES,
    url: lockedUrl(town.path),
    priceRange: PRICE_RANGE,
    image: WEDDING_OG_IMAGE,
    description: town.description,
    email: PUBLIC_EMAIL,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    areaServed: {
      '@type': 'City',
      name: town.name,
      containedInPlace: { '@type': 'AdministrativeArea', name: 'Ontario' },
    },
    serviceType: 'Wedding DJ',
    sameAs: SAME_AS,
    memberOf: CPDJA,
  })
}

/**
 * The homepage's own business node — and the one node that carries the
 * aggregateRating (Martin's ruling, Dec 19, 2026). Google's own numbers:
 * 5.0 from 8 reviews, the same figures the page's badge shows. The live
 * Google reviews feed used to emit this markup until the Album Sleeve
 * rebuild replaced the feed with the curated review block; the rating
 * is restored here as invisible markup only. The root business node
 * stays rating-free, so the homepage serves exactly one aggregateRating.
 */
export function homeLocalBusinessJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'DJ Piper P',
    alternateName: ALTERNATE_NAMES,
    url: lockedUrl('/'),
    priceRange: PRICE_RANGE,
    image: WEDDING_OG_IMAGE,
    description: HOME_DESCRIPTION,
    email: PUBLIC_EMAIL,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    areaServed: ['Brantford', 'Hamilton', 'Cambridge', 'Paris']
      .map((name) => ({ '@type': 'City', name }))
      .concat({ '@type': 'AdministrativeArea', name: 'Brant County' }),
    sameAs: SAME_AS,
    memberOf: CPDJA,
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
      name: 'Piper P Wedding DJ',
      url: lockedUrl('/'),
    },
  })
}

export function personJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'DJ Piper P',
    alternateName: 'Piper DJing',
    url: lockedUrl('/'),
    image: [
      `${site.url}/brand/dj-piper-p.png`,
      `${site.url}/photos/dj-piper-at-the-booth.jpg`,
    ],
    description: HOME_DESCRIPTION,
    jobTitle: 'DJ',
    email: PUBLIC_EMAIL,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Brantford',
      addressRegion: 'ON',
      addressCountry: 'CA',
    },
    sameAs: SAME_AS,
    memberOf: CPDJA,
  })
}
