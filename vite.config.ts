/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// Номер версії та коротший хеш коміту (у GitHub Actions) — показуються внизу сторінки.
const build = (process.env.GITHUB_SHA ?? '').slice(0, 7);

// Відносний base, щоб збірка працювала і на GitHub Pages (/fortune-wheel/), і локально.
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(build),
  },
  plugins: [
    react(),
    // ФВ-48: встановлення на головний екран і робота без мережі.
    VitePWA({
      registerType: 'prompt', // нова версія застосовується за кнопкою, а не посеред обертання
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png', 'audio/music.mp3'],
      manifest: {
        id: './',
        name: 'Колесо фортуни',
        short_name: 'Колесо',
        description: 'Колесо фортуни для розіграшів, ігор і вечірок',
        lang: 'uk',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0b0614',
        theme_color: '#0b0614',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,mp3,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: 'es2022', sourcemap: false },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
