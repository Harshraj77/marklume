import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Strict CSP for the production build. (Not applied in `vite dev`, which needs inline HMR scripts + websockets.)
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // KaTeX / Mermaid set inline styles
  "img-src 'self' data: blob: https:", // remote images referenced by a document
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

const csp = () => ({
  name: 'marklume-csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
})

export default defineConfig({
  // Relative asset URLs: works from any sub-path (GitHub Pages project sites, Netlify, a folder on a static host…)
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  test: { environment: 'jsdom', include: ['tests/**/*.test.js'] },
  plugins: [
    csp(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'sample.md'],
      workbox: {
        // Precache the app shell; heavy lazy chunks (Mermaid, KaTeX fonts) are cached the first time they're used.
        globPatterns: ['**/*.{html,css,svg,webmanifest}', 'assets/index-*.js', 'assets/*.woff2'],
        globIgnores: ['**/KaTeX_*', '**/*.map'],
        runtimeCaching: [
          { urlPattern: ({ url }) => /\/assets\//.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'marklume-assets', expiration: { maxEntries: 200 } } },
        ],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      manifest: {
        name: 'Marklume',
        short_name: 'Marklume',
        description: 'A beautiful, private reader for Markdown reports. Everything stays in your browser.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#101013',
        theme_color: '#101013',
        categories: ['productivity', 'utilities'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Lets the installed app appear in "Open with…" for Markdown files (Chromium desktop)
        file_handlers: [
          { action: './', accept: { 'text/markdown': ['.md', '.markdown', '.mdown', '.mkd'], 'text/plain': ['.txt'] } },
        ],
      },
    }),
  ],
})
