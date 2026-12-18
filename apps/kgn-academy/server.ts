import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initMockZiteRuntime } from './src/server/mockZiteRuntime';
import { initSupabaseRuntime } from './src/server/supabaseRuntime';
import { ZiteError } from 'zitejs/backend';

import cancelBill from './src/api/cancelBill';
import collectionReport from './src/api/collectionReport';
import deleteStudent from './src/api/deleteStudent';
import feeDashboard from './src/api/feeDashboard';
import generateBill from './src/api/generateBill';
import generateClassBills from './src/api/generateClassBills';
import getBill from './src/api/getBill';
import getFeeSettings from './src/api/getFeeSettings';
import getLedger from './src/api/getLedger';
import getMe from './src/api/getMe';
import getOptions from './src/api/getOptions';
import listBills from './src/api/listBills';
import listExternalFees from './src/api/listExternalFees';
import listPayments from './src/api/listPayments';
import listStudents from './src/api/listStudents';
import manageAdmin from './src/api/manageAdmin';
import pendingReport from './src/api/pendingReport';
import previewBill from './src/api/previewBill';
import recordPayment from './src/api/recordPayment';
import saveClassFee from './src/api/saveClassFee';
import saveExternalFee from './src/api/saveExternalFee';
import saveStudent from './src/api/saveStudent';
import verifyPayment from './src/api/verifyPayment';

const supabaseDbUrl = process.env.SUPABASE_DB_URL?.trim();
if (supabaseDbUrl) {
  initSupabaseRuntime(supabaseDbUrl);
  console.log('[KGN DB] Connected to Supabase PostgreSQL runtime');
} else {
  initMockZiteRuntime();
  console.log('[KGN DB] SUPABASE_DB_URL not set; using in-memory fallback runtime');
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const COOKIE_NAME = 'kgn_admin_email';

const endpoints: Record<string, any> = {
  cancelBill,
  collectionReport,
  deleteStudent,
  feeDashboard,
  generateBill,
  generateClassBills,
  getBill,
  getFeeSettings,
  getLedger,
  getMe,
  getOptions,
  listBills,
  listExternalFees,
  listPayments,
  listStudents,
  manageAdmin,
  pendingReport,
  previewBill,
  recordPayment,
  saveClassFee,
  saveExternalFee,
  saveStudent,
  verifyPayment,
};

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function signSession(email: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(email).digest('base64url');
  return `${email}|${sig}`;
}

function verifySession(token: string): string | null {
  const idx = token.lastIndexOf('|');
  if (idx <= 0) return null;
  const email = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(email).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return email;
}

function isSameOrigin(req: express.Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!expectedHost) return false;
  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function getSessionEmail(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[COOKIE_NAME]?.trim();
  if (!raw) return null;
  return verifySession(raw);
}

function setSessionCookie(req: express.Request, res: express.Response, email: string | null) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = ['Path=/', 'HttpOnly', isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax'];
  if (email) {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(signSession(email))}; Max-Age=604800; ${attrs.join('; ')}`);
  } else {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Max-Age=0; ${attrs.join('; ')}`);
  }
}

const STATUS_BY_CODE: Record<string, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_ERROR: 500,
};

async function start() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Local Auth compatibility routes for zitejs/auth (better-auth client)
  app.get('/api/auth/get-session', (req, res) => {
    const email = getSessionEmail(req);
    if (!email) {
      return res.json(null);
    }
    const now = new Date().toISOString();
    const expires = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    return res.json({
      user: {
        id: `usr-${email.toLowerCase()}`,
        email,
        name: email.split('@')[0],
        emailVerified: true,
        image: null,
        createdAt: now,
        updatedAt: now,
      },
      session: {
        id: 'local-session',
        userId: `usr-${email.toLowerCase()}`,
        expiresAt: expires,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.post('/api/auth/sign-out', (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: 'Cross-origin request rejected' });
    }
    setSessionCookie(req, res, null);
    res.json({ success: true });
  });

  app.get('/auth/login', (req, res) => {
    const rawRedirect = typeof req.query.redirectUrl === 'string' ? req.query.redirectUrl : '/';
    const safeRedirect = (rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/').replace(/["<>]/g, '');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign in — KGN Academy</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #f3f6fb; color: #10203a; display: grid; place-items: center; min-height: 100vh; padding: 16px; }
    .card { width: 100%; max-width: 400px; background: #fff; border-radius: 16px; padding: 28px; box-shadow: 0 18px 40px rgba(16,32,58,0.12); border: 1px solid #dbe4f0; }
    h1 { margin: 0 0 6px; font-size: 20px; color: #17366d; }
    p { margin: 0 0 18px; font-size: 13px; color: #5b6b82; line-height: 1.45; }
    label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 6px; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; margin-bottom: 14px; }
    button { width: 100%; padding: 11px 14px; border: 0; border-radius: 8px; background: #17366d; color: #fff; font-weight: 600; font-size: 14px; cursor: pointer; }
    button:hover { background: #1f468c; }
    .quick { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
    .quick button { background: #eef3fb; color: #17366d; border: 1px solid #cfdcf0; font-weight: 500; text-align: left; }
    .quick button:hover { background: #e2ebf8; }
    .div { text-align: center; font-size: 11px; color: #8a99ad; margin: 12px 0; text-transform: uppercase; letter-spacing: .08em; }
  </style>
</head>
<body>
  <div class="card">
    <h1>KGN Academy Portal</h1>
    <p>Select an authorised administrator Gmail to continue to the portal.</p>
    <div class="quick">
      <form method="POST" action="/auth/login">
        <input type="hidden" name="redirectUrl" value="${safeRedirect}" />
        <input type="hidden" name="email" value="sttausif7222@gmail.com" />
        <button type="submit">Continue as sttausif7222@gmail.com</button>
      </form>
      <form method="POST" action="/auth/login">
        <input type="hidden" name="redirectUrl" value="${safeRedirect}" />
        <input type="hidden" name="email" value="sabirali8292929156@gmail.com" />
        <button type="submit">Continue as sabirali8292929156@gmail.com</button>
      </form>
      <form method="POST" action="/auth/login">
        <input type="hidden" name="redirectUrl" value="${safeRedirect}" />
        <input type="hidden" name="email" value="mdtausifraza1459@gmail.com" />
        <button type="submit">Continue as mdtausifraza1459@gmail.com</button>
      </form>
    </div>
    <div class="div">Or enter email</div>
    <form method="POST" action="/auth/login">
      <input type="hidden" name="redirectUrl" value="${safeRedirect}" />
      <label for="email">Gmail address</label>
      <input id="email" name="email" type="email" required placeholder="admin@gmail.com" />
      <button type="submit">Sign in</button>
    </form>
  </div>
</body>
</html>`);
  });

  app.post('/auth/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    const redirectUrl = String(req.body?.redirectUrl ?? '/').trim() || '/';
    if (!email) {
      return res.redirect('/auth/login');
    }
    setSessionCookie(req, res, email);
    let target = '/';
    try {
      const parsed = new URL(redirectUrl, `http://${req.headers.host || 'localhost:3000'}`);
      const candidate = parsed.pathname + parsed.search + parsed.hash;
      target = candidate.startsWith('/') && !candidate.startsWith('//') ? candidate : '/';
    } catch {
      target = redirectUrl.startsWith('/') && !redirectUrl.startsWith('//') ? redirectUrl : '/';
    }
    return res.redirect(target);
  });

  // Backend endpoint dispatcher matching zitejs/caller
  app.post('/api/:name', async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: 'Cross-origin request rejected' });
    }
    const ep = endpoints[req.params.name];
    if (!ep) {
      return res.status(404).json({ error: `Unknown endpoint: ${req.params.name}` });
    }
    const email = getSessionEmail(req);
    const user = email ? { id: `usr-${email.toLowerCase()}`, email, roles: [] } : undefined;
    const input = req.body && 'inputs' in req.body ? req.body.inputs : req.body ?? {};
    const step = {
      run: async (_name: string, fn: () => Promise<unknown>) => fn(),
      sleep: async () => {},
    };

    try {
      const result = await ep.execute({ input, step, context: { user } });
      return res.json(result);
    } catch (err: any) {
      const status = err instanceof ZiteError ? (STATUS_BY_CODE[err.code] ?? 400) : 500;
      const msg = err?.userFacingMessage || err?.message || 'Internal Server Error';
      return res.status(status).json({ error: msg, message: msg, userFacingMessage: err?.userFacingMessage });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KGN Academy server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
