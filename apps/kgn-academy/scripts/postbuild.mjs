import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(appDir, '../..');
const appDist = path.join(appDir, 'dist');
const rootDist = path.join(repoRoot, 'dist');

// Mirror the Vite build output to root dist/ so Vercel finds it even when
// Output Directory is left at its default "dist" instead of "apps/kgn-academy/dist".
if (fs.existsSync(appDist)) {
  fs.rmSync(rootDist, { recursive: true, force: true });
  fs.cpSync(appDist, rootDist, { recursive: true });
  console.log(`[postbuild] Synced ${appDist} -> ${rootDist} (${fs.readdirSync(rootDist).join(', ')})`);
}

// Keep the Vercel serverless API bundle up to date even if Vercel invokes
// the workspace build script directly instead of the root build script.
const entryFile = path.join(appDir, 'src/server/vercelEntry.ts');
const outFile = path.join(repoRoot, 'api/index.mjs');
if (process.env.KGN_SKIP_API_BUNDLE !== '1' && fs.existsSync(entryFile)) {
  const { build } = await import('esbuild');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await build({
    entryPoints: [entryFile],
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    tsconfig: path.join(appDir, 'tsconfig.json'),
    outfile: outFile,
  });
  console.log(`[postbuild] Bundled API -> ${outFile}`);
}
