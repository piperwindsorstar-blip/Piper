import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import appCss from '../styles.css?url'
import { SITE_FONTS } from '../lib/site-fonts.ts'
import { installMeta, manifestHref } from '../lib/desk-head.ts'
import { GA_MEASUREMENT_ID } from '../lib/analytics.ts'
import { businessJsonLd } from '../lib/seo.ts'

/**
 * Older phones and tablets (Safari before 15.4, Chrome before 93, older
 * Samsung Internet) lack a few newer built-ins the site uses. This small
 * classic script fills them in before the app's modules run.
 */
const OLD_BROWSER_FILLS = `(function(){
var d=function(o,k,v){if(!o[k])Object.defineProperty(o,k,{value:v,writable:true,configurable:true})};
d(Object,'hasOwn',function(o,k){return Object.prototype.hasOwnProperty.call(o,k)});
var at=function(i){i=Math.trunc(i)||0;if(i<0)i+=this.length;return i<0||i>=this.length?undefined:this[i]};
d(Array.prototype,'at',at);d(String.prototype,'at',at);
d(Array.prototype,'findLast',function(f,t){for(var i=this.length-1;i>=0;i--)if(f.call(t,this[i],i,this))return this[i]});
d(Array.prototype,'findLastIndex',function(f,t){for(var i=this.length-1;i>=0;i--)if(f.call(t,this[i],i,this))return i;return -1});
d(String.prototype,'replaceAll',function(a,b){return a instanceof RegExp?this.replace(a,b):this.split(a).join(b)});
if(typeof structuredClone!=='function')window.structuredClone=function(v){return v===undefined?v:JSON.parse(JSON.stringify(v))};
})();`

/**
 * Google Analytics 4 bootstrap: queues the config call before the async
 * gtag.js library arrives, exactly as Google's install snippet does.
 */
const GA_BOOTSTRAP = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_MEASUREMENT_ID}');`

export const Route = createRootRoute({
  head: ({ matches }) => {
    const routeIds = matches.map((match) => match.routeId)
    const install = installMeta(routeIds)
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: install.appTitle },
        { name: 'theme-color', content: install.themeColor },
        {
          name: 'apple-mobile-web-app-status-bar-style',
          content: install.statusBarStyle,
        },
        {
          name: 'google-site-verification',
          content: 'rC-19iyENoGxBTVddW7hMLMplqxu6KsJtb64zruLGWY',
        },
        {
          name: 'business-profile-verification',
          content: 'KDz2WufnNYzCfjr6tKe9rzyfv_ZZ2hrUQLv3TJkqMsQ',
        },
        { title: 'Piper P Wedding DJ' },
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        {
          rel: 'preconnect',
          href: 'https://fonts.gstatic.com',
          crossOrigin: 'anonymous',
        },
        {
          rel: 'stylesheet',
          href: SITE_FONTS,
        },
        {
          rel: 'manifest',
          href: manifestHref(routeIds),
        },
        {
          rel: 'apple-touch-icon',
          sizes: '180x180',
          href: '/icons/icon-180.png',
        },
      ],
      scripts: [
        { type: 'application/ld+json', children: businessJsonLd() },
        { children: OLD_BROWSER_FILLS },
        {
          src: `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`,
          async: true,
        },
        { children: GA_BOOTSTRAP },
      ],
    }
  },
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-24">
      <h1 className="font-display text-4xl tracking-tight">
        That page is not here.
      </h1>
      <a className="mt-6 inline-flex text-sm text-muted" href="/">
        Back to DJ Piper P
      </a>
    </main>
  )
}
