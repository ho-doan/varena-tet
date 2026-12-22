import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

const backend = `http://127.0.0.1:${process.env.PORT || 3000}`;

export default defineConfig({
  output: 'static',
  // Keep the bottom row of game and chat controls tappable in mobile dev previews.
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
    server: {
      proxy: {
        '/ws': { target: backend, ws: true },
        '/api': backend,
      },
    },
  },
});
