import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const isSandboxBuild = process.env.SANDBOX_BUILD === '1';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __LOCAL_DEV_AUTH__: JSON.stringify(process.env.VITE_LOCAL_DEV_AUTH === '1'),
  },
  plugins: [
    react(),
    tailwindcss(),
    ...(!isSandboxBuild
      ? [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['manifest.webmanifest'],
            manifest: false,
            workbox: {
              skipWaiting: true,
              clientsClaim: true,
              cleanupOutdatedCaches: true,
              globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
              navigateFallback: '/index.html',
              navigateFallbackDenylist: [/^\/healthz/, /^\/api\//],
            },
          }),
        ]
      : []),
  ],
  build: {
    cssCodeSplit: !isSandboxBuild,
    rollupOptions: {
      output: isSandboxBuild
        ? { inlineDynamicImports: true, format: 'iife', name: 'DomainLingoSandbox' }
        : {
            manualChunks(id) {
              if (
                id.includes('node_modules/firebase') ||
                id.includes('node_modules/@firebase')
              ) {
                return 'vendor-firebase';
              }
              if (
                id.includes('node_modules/react') ||
                id.includes('node_modules/react-dom')
              ) {
                return 'vendor-react';
              }
              if (id.includes('node_modules/lucide-react')) {
                return 'vendor-icons';
              }
              return undefined;
            },
          },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.DEV_API_PORT || 8787}`,
        changeOrigin: false,
      },
      '/healthz': {
        target: `http://127.0.0.1:${process.env.DEV_API_PORT || 8787}`,
        changeOrigin: false,
      },
    },
  },
});
