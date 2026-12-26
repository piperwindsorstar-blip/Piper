import { createFileRoute } from '@tanstack/react-router'
import { publicUrl } from '../lib/crm/safe-origin.ts'

/** The private areas every crawler stays out of, AI crawlers included. */
const DISALLOW = [
  'Disallow: /desk',
  'Disallow: /login',
  'Disallow: /rsvp/manage',
  'Disallow: /c/',
  'Disallow: /p/',
]

/**
 * AI crawlers and assistants are welcome on the public pages — being read
 * and cited by them is the point of the site — under the same private-area
 * rules as everyone else. A named group replaces the wildcard group for
 * that bot, so the disallows are repeated in each one.
 */
const AI_AGENTS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-User',
  'Claude-SearchBot',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'CCBot',
  'Applebot-Extended',
  'Meta-ExternalAgent',
]

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: async () => {
        const group = (agent: string) => [`User-agent: ${agent}`, 'Allow: /', ...DISALLOW, '']
        const body = [
          ...group('*'),
          ...AI_AGENTS.flatMap((agent) => group(agent)),
          `Sitemap: ${publicUrl('/sitemap.xml')}`,
          '',
        ].join('\n')
        return new Response(body, {
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        })
      },
    },
  },
})
