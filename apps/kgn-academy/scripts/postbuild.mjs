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

// Keep the Vercel serverless API bundle up to date at BOTH repo root (api/index.mjs)
// and workspace root (apps/kgn-academy/api/index.mjs) so /api/* works regardless of
// which Root Directory is selected in Vercel.
const entryFile = path.join(appDir, 'src/server/vercelEntry.ts');
const outFiles = [
  path.join(repoRoot, 'api/index.mjs'),
  path.join(appDir, 'api/index.mjs'),
];
if (fs.existsSync(entryFile)) {
  const { build } = await import('esbuild');
  for (const outFile of outFiles) {
    if (process.env.KGN_SKIP_API_BUNDLE === '1' && outFile === outFiles[0]) continue;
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
}
