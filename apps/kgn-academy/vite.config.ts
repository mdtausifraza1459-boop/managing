import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

const SERVER_ONLY_DEPS = new Set([
  '@tiptap/pm',
  'archiver',
  'body-parser',
  'esbuild',
  'express',
  'morgan',
  'pg',
  'strip-color',
  'tsx',
]);

const pkgDeps = Object.keys(pkg.dependencies).filter(
  (dep) => !SERVER_ONLY_DEPS.has(dep),
);

const deps = new Set([
  'react',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  'react-dom',
  'react-dom/client',
  'react-dom/server',
  ...pkgDeps,
]);

export default defineConfig(() => ({
  build: { target: 'esnext', sourcemap: false, reportCompressedSize: false },
  server: {
    host: '0.0.0.0',
    port: 3000,
    cors: true,
    hmr: {
      overlay: false,
    },
    allowedHosts: true,
    fs: {
      allow: [path.resolve(__dirname, '../..')],
    },
  },
  legacy: {
    skipWebSocketTokenCheck: true,
  },
  optimizeDeps: {
    include: [...deps],
    entries: ['index.html', 'src/**/*.{ts,tsx,js,jsx}'],
  },
  plugins: [
    {
      name: 'resolve-shared-package-deps',
      async resolveId(source, importer, options) {
        if (
          importer &&
          importer.includes(`${path.sep}packages${path.sep}components${path.sep}`) &&
          !source.startsWith('.') &&
          !source.startsWith('/') &&
          !path.isAbsolute(source)
        ) {
          return this.resolve(source, path.resolve(__dirname, 'src/main.tsx'), {
            ...options,
            skipSelf: true,
          });
        }
        return null;
      },
    },
    react(),
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@project/components': path.resolve(__dirname, '../../packages/components'),
    },
  },
}));
