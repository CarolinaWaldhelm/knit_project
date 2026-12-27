import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base relativa: o app funciona em qualquer subpasta (ex.: GitHub Pages /knit_project/).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      // A versão nova entra quando o app é aberto de novo: nunca recarrega no meio do uso.
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Knit Project: receitas de tricô e crochê pela amostra',
        short_name: 'Knit Project',
        description: 'Transforme medidas em pontos e carreiras a partir da sua amostra.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#fbf7f2',
        theme_color: '#8a4b5c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'] },
    }),
  ],
});
