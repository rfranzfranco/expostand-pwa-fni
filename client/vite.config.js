import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      // El registro manual del SW lo gestiona el Integrante 3 (modules/sw-lifecycle/registerSW.js)
      injectRegister: false,
      // El manifest explícito lo gestiona el Integrante 2 (public/manifest.webmanifest)
      manifest: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,webmanifest}'],
        // Excluir pósters del precaché para que el Integrante 4 demuestre Cache First en runtime (expostand-images-v1)
        globIgnores: ['posters/**'],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    port: 5173,
    fs: {
      // Permite importar contratos y mocks desde ../shared/
      allow: ['..'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
