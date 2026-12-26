import { readFile } from 'node:fs/promises'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/** One app, two builds: for the Mac (files inside the app) and for the iPhone (the /tally/ folder of a shared address). */
const mac = process.env.TARGET === 'mac'
const base = mac ? '/' : '/tally/'

/** Only for the example in a Chromium browser: it cannot see the system font of the Mac, while Safari and the app can. Not part of any build. */
const serif: Plugin = { name: 'example-serif', apply: 'serve', configureServer: (s) => { s.middlewares.use(`${base}example/serif.ttf`, (_q, r) => { void readFile('/System/Library/Fonts/NewYork.ttf').then((b) => { r.setHeader('content-type', 'font/ttf'); r.end(b) }, () => { r.statusCode = 404; r.end() }) }) } }

export default defineConfig({
  base,
  define: { __MAC__: JSON.stringify(mac) },
  plugins: [
    react(), serif,
    ...(mac ? [] : [VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifest: {
        id: base, name: 'Tally', short_name: 'Tally', description: 'Habits, to-dos and goals', lang: 'en',
        display: 'standalone', orientation: 'portrait', start_url: base, scope: base,
        background_color: '#0F1312', theme_color: '#0F1312',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { cacheId: 'tally', globPatterns: ['**/*.{js,css,html,svg,png,json,wav,webmanifest}'], maximumFileSizeToCacheInBytes: 3_000_000, navigateFallback: `${base}index.html`, cleanupOutdatedCaches: true },
    })]),
  ],
  build: { target: 'safari17', modulePreload: false, assetsInlineLimit: 0, chunkSizeWarningLimit: 1000, outDir: mac ? 'dist/mac' : 'dist/web' },
  server: { port: 5175 },
  preview: { port: 4175 },
  test: { include: ['tests/**/*.test.{ts,tsx}'], testTimeout: 60000 },
} as Parameters<typeof defineConfig>[0])
