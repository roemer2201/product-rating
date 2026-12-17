import { repositorySourceUrl } from './src/lib/sourceUrl.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * The path the instance is reached under, with a slash at both ends.
 *
 * Everything the browser asks for is derived from this: the bundle in
 * `index.html`, `start_url` and `scope` of the manifest, the scope of the
 * service worker and — through `import.meta.env.BASE_URL` — the API address in
 * `lib/api.ts`. It has to be decided at build time, because those files are
 * written by this build.
 *
 *   PRODUCT_RATING_BASE_PATH=/produkte npm run build
 *
 * The reverse proxy strips the prefix again before it forwards, so the server
 * keeps answering on `/` and `/api/v1` and needs no setting of its own. See
 * `packaging/examples/nginx/product-rating-subpath.conf`.
 */
function basePath(): string {
  const raw = (process.env.PRODUCT_RATING_BASE_PATH ?? '').trim();
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
}

const base = basePath();

/**
 * Version of the bundle, shown on the settings screen. It comes from the
 * package manifest of this workspace, which carries the one version of the
 * repository (`server/src/version.test.ts` holds all manifests to it).
 */
const { version, repository } = JSON.parse(
  readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8'),
) as { version: string; repository: { url: string } };

/**
 * Where the source code is, for the link on the settings screen that the AGPL
 * (section 13) asks a modified version run as a service to offer. Taken from
 * the manifest, so a fork that changes `repository` there links to itself.
 */
const sourceUrl = repositorySourceUrl(repository.url);

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_SOURCE_URL__: JSON.stringify(sourceUrl),
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      /*
       * `prompt` rather than `autoUpdate`: an update that swaps the bundle
       * underneath a running app can lose a half filled form, and on an iOS
       * home screen app the old bundle otherwise survives for days because the
       * app is never really closed. So a new version waits and the interface
       * asks (see `UpdatePrompt`).
       */
      registerType: 'prompt',
      // The icons are files in `public/` and are already covered by the glob
      // patterns below; without this they would end up in the precache list a
      // second time.
      includeManifestIcons: false,
      // The registration happens in `UpdatePrompt`, which needs the handle to
      // the waiting worker anyway. A second, injected registration would race
      // with it.
      injectRegister: false,

      manifest: {
        name: 'product-rating',
        short_name: 'Produkte',
        description: 'Produkte scannen, fotografieren und bewerten',
        lang: 'de',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'portrait',
        // `start_url` and `scope` are left to the plugin, which derives both
        // from Vite's `base`. A deployment under a sub-path only has to set
        // that one option.
        background_color: '#f6f6f1',
        // The colour of the header, so the iOS status bar continues it instead
        // of drawing a seam across the top of the screen.
        theme_color: '#ffffff',
        categories: ['food', 'shopping', 'utilities'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          // Scales to any size the launcher asks for; ignored where SVG icons
          // are not understood, which is why the PNGs above stay.
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },

      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,webmanifest}'],
        // The large barcode decoder is fetched when the camera needs it.
        globIgnores: ['**/*.wasm'],
      },

      // The service worker is not wanted in `npm run dev`: it would cache the
      // very files Vite replaces on every change.
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // Talk to the API server during development so the browser sees a single
    // origin and cookies behave like they do in production behind the proxy.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: false,
      },
      // The settings screen reads the server version from here.
      '/healthz': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: false,
      },
    },
  },
  // The service worker only exists in a build, so `vite preview` is the only
  // way to try it before deploying. It needs the same proxy as the dev server.
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: false,
      },
      // The settings screen reads the server version from here.
      '/healthz': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    /*
     * The main chunk sits just above Vite's default of 500 kB. Splitting it
     * would not make the app load faster: the service worker precaches every
     * chunk anyway, and the large barcode decoder is already loaded on demand.
     * The limit stays close enough that real growth still shows up.
     */
    chunkSizeWarningLimit: 600,
  },
});
