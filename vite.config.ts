import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  optimizeDeps: { include: ['qrcode', 'jsqr'] }, // prepare these at startup, not on first visit to Transfer
  base: './', // relative paths work under any GitHub Pages repo name
  plugins: [react(), tailwind(), VitePWA({
    registerType: 'prompt', // never reload while a scout is typing
    includeAssets: ['icon-180.png'],
    manifest: {
      name: 'TITANScout', short_name: 'TITANScout', display: 'standalone',
      start_url: '.', scope: '.', background_color: '#0B0B0F', theme_color: '#0B0B0F',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
});
