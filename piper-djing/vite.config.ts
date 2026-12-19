import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'

const cloudflareBuild = process.env.NITRO_PRESET === 'cloudflare_module'

const config = defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: cloudflareBuild
      ? [
          {
            find: '@electric-sql/pglite',
            replacement: fileURLToPath(
              new URL('./src/lib/pglite-stub.ts', import.meta.url),
            ),
          },
        ]
      : [],
  },
  server: {
    allowedHosts: ['.trycloudflare.com'],
  },
  ssr: {
    external: ['cloudflare:sockets'],
  },
  build: {
    rolldownOptions: {
      output: {
        // Keep circular client chunks from calling an export before it exists.
        strictExecutionOrder: true,
      },
    },
  },
  plugins: [
    devtools(),
    nitro({
      // Daily jobs live in server/tasks. On Cloudflare the schedule becomes a
      // Cron Trigger at build time. 12:13 UTC is 8:13 AM in Toronto (7:13 in
      // winter).
      serverDir: './server',
      experimental: { tasks: true },
      scheduledTasks: { '13 12 * * *': ['rsvp:daily'] },
      ...(cloudflareBuild
        ? {
            // Wrap the preset's Worker entry with Sentry (see the file).
            entry: fileURLToPath(
              new URL('./entry.cloudflare.ts', import.meta.url),
            ),
          }
        : {}),
      ...(cloudflareBuild
        ? {
            preset: 'cloudflare_module' as const,
            compatibilityDate: '2026-10-07',
            cloudflare: {
              deployConfig: true,
              nodeCompat: true,
              wrangler: {
                name: 'piper-djing',
                workers_dev: true,
                // keep_vars stays OFF on purpose: the vars block below is
                // the complete plain-text variable set for the Worker, so
                // removing a var here removes it live on the next deploy.
                // (With keep_vars on, live vars silently merged back and a
                // removed switch stayed live — caught twice on Dec 17, 2026.)
                // Dashboard-only values must be stored as secrets, never
                // plain-text vars, or a deploy would wipe them: ORS_API_KEY
                // is a secret binding for exactly this reason.
                keep_vars: false,
                // SES mail stream flips (Batch S built the roads; streams
                // flip one at a time, in this config, sign-in links last).
                // Only an explicit on-value flips a stream — ses.server.ts.
                vars: {
                  RSVP_SES_CONFIRMATIONS: 'on',
                  RSVP_SES_REPLY_NOTICES: 'on',
                  RSVP_SES_REMINDERS: 'on',
                  RSVP_SES_INVITATIONS: 'on',
                  RSVP_SES_SIGNIN: 'on',
                },
                durable_objects: {
                  bindings: [{ name: 'BOOK', class_name: 'Book' }],
                },
                migrations: [{ tag: 'v1', new_sqlite_classes: ['Book'] }],
              },
            },
          }
        : {}),
      rollupConfig: {
        // @sentry/* must be bundled, not external: the Cloudflare deploy is
        // no_bundle, so a bare @sentry import would fail at runtime.
        external: ['pg', 'cloudflare:sockets'],
      },
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
