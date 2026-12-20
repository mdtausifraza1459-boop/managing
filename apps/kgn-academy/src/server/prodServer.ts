import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createExpressApp } from './app';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const app = createExpressApp();

const distCandidates = [
  path.resolve(__dirname, 'dist'),
  path.resolve(process.cwd(), 'dist'),
  path.resolve(__dirname, 'apps/kgn-academy/dist'),
  path.resolve(process.cwd(), 'apps/kgn-academy/dist'),
];
const distDir =
  distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ||
  distCandidates[0];

app.use(express.static(distDir));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res
      .status(404)
      .json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  }
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return res.status(500).send('Frontend build not found.');
  }
  return res.sendFile(indexPath);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`KGN Academy server listening on http://0.0.0.0:${PORT} (serving ${distDir})`);
});
