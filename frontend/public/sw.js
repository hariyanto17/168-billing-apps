if (!self.define) {
  let e,
    a = {}
  const s = (s, i) => (
    (s = new URL(s + '.js', i).href),
    a[s] ||
      new Promise((a) => {
        if ('document' in self) {
          const e = document.createElement('script')
          ;((e.src = s), (e.onload = a), document.head.appendChild(e))
        } else ((e = s), importScripts(s), a())
      }).then(() => {
        let e = a[s]
        if (!e) throw new Error(`Module ${s} didn’t register its module`)
        return e
      })
  )
  self.define = (i, n) => {
    const t =
      e ||
      ('document' in self ? document.currentScript.src : '') ||
      location.href
    if (a[t]) return
    let c = {}
    const r = (e) => s(e, t),
      f = { module: { uri: t }, exports: c, require: r }
    a[t] = Promise.all(i.map((e) => f[e] || r(e))).then((e) => (n(...e), c))
  }
}
define(['./workbox-1bb06f5e'], function (e) {
  'use strict'
  ;(importScripts(),
    self.skipWaiting(),
    e.clientsClaim(),
    e.precacheAndRoute(
      [
        {
          url: '/_next/app-build-manifest.json',
          revision: 'ce05a07a6665e395e9d62d6254c299ef',
        },
        {
          url: '/_next/static/JeaVfNX6i7Na1O26Jz3Ib/_buildManifest.js',
          revision: '32b10055a523b1233cbb849a5eeeafca',
        },
        {
          url: '/_next/static/JeaVfNX6i7Na1O26Jz3Ib/_ssgManifest.js',
          revision: 'b6652df95db52feb4daf4eca35380933',
        },
        {
          url: '/_next/static/chunks/244-9e1c1efbd58b2177.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/439-7ac5204a44931947.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/4bd1b696-20a798ea3ece042b.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/540-56201a3620ba0b36.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/63-bee776378aa108ac.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/645-261323d6bf88df06.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/684-e0b40e65862591d0.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/95-5005b265fc0a8991.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/ae6eea6a-49bb2d14092156f0.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/_not-found/page-09fd8e2f35a7ed35.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/admin/casier/page-17c0d2acc6cf4a2b.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/admin/finance/page-117c483c1f2125ed.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/admin/home/page-be0bcb8e73e06660.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/admin/layout-e14ff9424d151f24.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/admin/product/page-4e3ae60d888fdeae.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/admin/profile/page-74129363bc1d9fb5.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/admin/users/page-0e0079cf24c4dd65.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/auth/layout-4a10fd9cf2f1ce23.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/auth/signin/page-165ae5ea1a7d139e.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/auth/signup/page-870cf1112136f413.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/employee/casier/page-0d33839fca05a997.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/employee/finance/page-386c6ddea6618b81.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/employee/home/page-aa81387a71f26f0e.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/employee/layout-db9b03704d51120d.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/employee/profile/page-b3573a7faef7df48.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/layout-6b07c335b907a2fe.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/app/page-687dfdffc8d1b6e5.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/bc9e92e6-6dcc2bdf69969654.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/framework-2d12aff0ba6f0c95.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/main-app-2f912762ca8d08b8.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/main-f6a8523baac07b0a.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/pages/_app-da15c11dea942c36.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/pages/_error-cc3f077a18ea1793.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/chunks/polyfills-42372ed130431b0a.js',
          revision: '846118c33b2c0e922d7b3a7676f81f6f',
        },
        {
          url: '/_next/static/chunks/webpack-29ebadaebe2fcb3f.js',
          revision: 'JeaVfNX6i7Na1O26Jz3Ib',
        },
        {
          url: '/_next/static/css/beb6fd58fe5cbf09.css',
          revision: 'beb6fd58fe5cbf09',
        },
        {
          url: '/_next/static/media/4cf2300e9c8272f7-s.p.woff2',
          revision: '18bae71b1e1b2bb25321090a3b563103',
        },
        {
          url: '/_next/static/media/747892c23ea88013-s.woff2',
          revision: 'a0761690ccf4441ace5cec893b82d4ab',
        },
        {
          url: '/_next/static/media/8d697b304b401681-s.woff2',
          revision: 'cc728f6c0adb04da0dfcb0fc436a8ae5',
        },
        {
          url: '/_next/static/media/93f479601ee12b01-s.p.woff2',
          revision: 'da83d5f06d825c5ae65b7cca706cb312',
        },
        {
          url: '/_next/static/media/9610d9e46709d722-s.woff2',
          revision: '7b7c0ef93df188a852344fc272fc096b',
        },
        {
          url: '/_next/static/media/ba015fad6dcf6784-s.woff2',
          revision: '8ea4f719af3312a055caf09f34c89a77',
        },
        { url: '/file.svg', revision: 'd09f95206c3fa0bb9bd9fefabfd0ea71' },
        { url: '/globe.svg', revision: '2aaafa6a49b6563925fe440891e32717' },
        {
          url: '/icon-192x192.png',
          revision: '3c4bab141d8778299689f10127ddaf16',
        },
        {
          url: '/icon-512x512.png',
          revision: 'fde607aaf5f381e836a57166e4826a9c',
        },
        {
          url: '/images/app-logo.png',
          revision: '795fad7da456ebb3f5a72da874a71dec',
        },
        {
          url: '/images/background.jpg',
          revision: '88ddcf83ce035baa85491630aacba341',
        },
        {
          url: '/images/dummy-product.png',
          revision: '6c1e9beb0390d17ae74e9df9fc780a0d',
        },
        { url: '/manifest.json', revision: 'a92b08721c056688a7adf93443bbe368' },
        { url: '/next.svg', revision: '8e061864f388b47f33a1c3780831193e' },
        { url: '/vercel.svg', revision: 'c0af2f507b369b085b35ef4bbe3bcf1e' },
        { url: '/window.svg', revision: 'a2760511c65806022ad20adf74370ff3' },
      ],
      { ignoreURLParametersMatching: [] }
    ),
    e.cleanupOutdatedCaches(),
    e.registerRoute(
      '/',
      new e.NetworkFirst({
        cacheName: 'start-url',
        plugins: [
          {
            cacheWillUpdate: async ({
              request: e,
              response: a,
              event: s,
              state: i,
            }) =>
              a && 'opaqueredirect' === a.type
                ? new Response(a.body, {
                    status: 200,
                    statusText: 'OK',
                    headers: a.headers,
                  })
                : a,
          },
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:gstatic)\.com\/.*/i,
      new e.CacheFirst({
        cacheName: 'google-fonts-webfonts',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 31536e3 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:googleapis)\.com\/.*/i,
      new e.StaleWhileRevalidate({
        cacheName: 'google-fonts-stylesheets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:eot|otf|ttc|ttf|woff|woff2|font.css)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-font-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-image-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\/_next\/image\?url=.+$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'next-image',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:mp3|wav|ogg)$/i,
      new e.CacheFirst({
        cacheName: 'static-audio-assets',
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:mp4)$/i,
      new e.CacheFirst({
        cacheName: 'static-video-assets',
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:js)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-js-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:css|less)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-style-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\/_next\/data\/.+\/.+\.json$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'next-data',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:json|xml|csv)$/i,
      new e.NetworkFirst({
        cacheName: 'static-data-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      ({ url: e }) => {
        if (!(self.origin === e.origin)) return !1
        const a = e.pathname
        return !a.startsWith('/api/auth/') && !!a.startsWith('/api/')
      },
      new e.NetworkFirst({
        cacheName: 'apis',
        networkTimeoutSeconds: 10,
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      ({ url: e }) => {
        if (!(self.origin === e.origin)) return !1
        return !e.pathname.startsWith('/api/')
      },
      new e.NetworkFirst({
        cacheName: 'others',
        networkTimeoutSeconds: 10,
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      ({ url: e }) => !(self.origin === e.origin),
      new e.NetworkFirst({
        cacheName: 'cross-origin',
        networkTimeoutSeconds: 10,
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 3600 }),
        ],
      }),
      'GET'
    ))
})
