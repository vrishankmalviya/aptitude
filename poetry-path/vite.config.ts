import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Must match the repository name: GitHub Pages serves the site from /<repo>/.
  base: '/poetry-path/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*'],
      manifest: {
        id: '/poetry-path/',
        name: 'Poetry Path',
        short_name: 'Poetry Path',
        description: 'Learn 5 English words a day, then write poems with them.',
        lang: 'en-GB',
        start_url: '/poetry-path/#/today',
        scope: '/poetry-path/',
        display: 'standalone',
        background_color: '#0b4a50',
        theme_color: '#0b4a50',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // cmudict.json is cached in the background, so rhymes work offline too.
        globPatterns: ['**/*.{js,css,html,woff2,json,png,svg}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/poetry-path/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
