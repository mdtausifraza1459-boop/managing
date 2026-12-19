import express from 'express';
import crypto from 'node:crypto';
import { initFallbackDataRuntime } from './dataRuntime';
import { initSupabaseRuntime } from './supabaseRuntime';
import { db } from './db';
import { AppError } from './endpoint';
import { isAuthorizedAdminEmail } from './fees';

import cancelBill from '../api/cancelBill';
import collectionReport from '../api/collectionReport';
import deleteStudent from '../api/deleteStudent';
import feeDashboard from '../api/feeDashboard';
import generateBill from '../api/generateBill';
import generateClassBills from '../api/generateClassBills';
import getBill from '../api/getBill';
import getFeeSettings from '../api/getFeeSettings';
import getLedger from '../api/getLedger';
import getMe from '../api/getMe';
import getOptions from '../api/getOptions';
import listBills from '../api/listBills';
import listExternalFees from '../api/listExternalFees';
import listPayments from '../api/listPayments';
import listStudents from '../api/listStudents';
import manageAdmin from '../api/manageAdmin';
import pendingReport from '../api/pendingReport';
import previewBill from '../api/previewBill';
import recordPayment from '../api/recordPayment';
import saveClassFee from '../api/saveClassFee';
import saveExternalFee from '../api/saveExternalFee';
import saveStudent from '../api/saveStudent';
import verifyPayment from '../api/verifyPayment';

let dbInitialized = false;

export function ensureDbRuntime(): void {
  if (dbInitialized) return;
  dbInitialized = true;
  const supabaseDbUrl = process.env.SUPABASE_DB_URL?.trim();
  if (supabaseDbUrl) {
    initSupabaseRuntime(supabaseDbUrl);
    console.log('[KGN DB] Connected to Supabase PostgreSQL runtime');
  } else {
    initFallbackDataRuntime();
    console.log('[KGN DB] SUPABASE_DB_URL not set; using local CSV data runtime');
  }
}

const COOKIE_NAME = 'kgn_session';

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

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  const dbSecret = process.env.SUPABASE_DB_URL?.trim();
  if (dbSecret) {
    return crypto.createHmac('sha256', 'kgn-session-derivation').update(dbSecret).digest('hex');
  }
  if (!(globalThis as any).__kgnEphemeralSecret) {
    (globalThis as any).__kgnEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return (globalThis as any).__kgnEphemeralSecret;
}

function signSession(email: string): string {
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(email).digest('base64url');
  return `${email}|${sig}`;
}

function verifySession(token: string): string | null {
  const idx = token.lastIndexOf('|');
  if (idx <= 0) return null;
  const email = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(email).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return email;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hashHex, 'hex');
    return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

async function needsInitialPasswordSetup(): Promise<boolean> {
  if (process.env.ADMIN_PASSWORD?.trim()) return false;
  const { records } = await db.admins.findAll({ limit: 500 });
  return !records.some((r) => Boolean(r.passwordHash));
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

function formatUser(email: string) {
  return {
    id: `usr-${email.toLowerCase()}`,
    email,
    name: email.split('@')[0],
  };
}

const STATUS_BY_CODE: Record<string, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_ERROR: 500,
};

function formatDbAuthError(err: any, fallback: string): string {
  const causeMsg = String(err?.cause?.message || err?.message || '');
  const code = String(err?.cause?.code || err?.code || '');
  if (
    /ENOTFOUND|ENETUNREACH|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|timeout/i.test(code + ' ' + causeMsg)
  ) {
    return 'Cannot reach Supabase database. On Vercel, use the Supabase Pooler URL (pooler.supabase.com) instead of the direct db.*.supabase.co URL.';
  }
  if (/password authentication failed|28P01/i.test(code + ' ' + causeMsg)) {
    return 'Supabase database password in SUPABASE_DB_URL is incorrect.';
  }
  if (/relation .* does not exist|42P01/i.test(code + ' ' + causeMsg)) {
    return 'Supabase tables are missing. Run the SQL schema in Supabase first.';
  }
  return fallback;
}

export function createExpressApp(): express.Express {
  ensureDbRuntime();

  const app = express();
  app.set('trust proxy', 1);
  app.use((req, _res, next) => {
    const raw = (req.url || '').split('?')[0];
    if (raw === '/api/index.mjs' || raw === '/api/index') {
      const matched = String(
        req.headers['x-vercel-matched-path'] || req.headers['x-matched-path'] || ''
      );
      if (matched && matched.startsWith('/api/') && !matched.startsWith('/api/index')) {
        const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
        req.url = matched + qs;
      }
    }
    next();
  });
  app.use((req, res, next) => {
    if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
      return next();
    }
    express.json()(req, res, next);
  });
  app.use((req, res, next) => {
    if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
      return next();
    }
    express.urlencoded({ extended: true })(req, res, next);
  });

  app.get('/api/health', async (_req, res) => {
    const dbConfigured = Boolean(process.env.SUPABASE_DB_URL?.trim());
    const adminPasswordSet = Boolean(process.env.ADMIN_PASSWORD?.trim());
    const sessionSecretSet = Boolean(process.env.SESSION_SECRET?.trim());
    try {
      await db.admins.findAll({ limit: 1 });
      return res.json({ ok: true, dbConfigured, dbConnected: true, adminPasswordSet, sessionSecretSet });
    } catch (err: any) {
      return res.status(503).json({
        ok: false,
        dbConfigured,
        dbConnected: false,
        adminPasswordSet,
        sessionSecretSet,
        dbError: formatDbAuthError(err, String(err?.cause?.message || err?.message || 'Database error')),
      });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const email = getSessionEmail(req);
      const needsPasswordSetup = await needsInitialPasswordSetup();
      if (!email) {
        return res.json({ user: null, needsPasswordSetup });
      }
      return res.json({ user: formatUser(email), needsPasswordSetup });
    } catch {
      return res.json({ user: null, needsPasswordSetup: false });
    }
  });

  app.post('/api/auth/setup-password', async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: 'Cross-origin request rejected' });
    }
    try {
      const allowedSetup = await needsInitialPasswordSetup();
      if (!allowedSetup) {
        return res.status(403).json({ error: 'Admin password is already configured. Please sign in.' });
      }
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
        return res.status(400).json({ error: 'Enter a valid administrator email.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      const isAdmin = await isAuthorizedAdminEmail(email);
      if (!isAdmin) {
        return res.status(403).json({ error: 'This email is not an authorised administrator.' });
      }

      const passwordHash = hashPassword(password);
      const { records } = await db.admins.findAll({ limit: 500 });
      const existing = records.find((r) => (r.email ?? '').trim().toLowerCase() === email);
      if (existing) {
        await db.admins.update({ id: existing.id, record: { passwordHash } });
      } else {
        await db.admins.create({ record: { email, role: 'Administrator', passwordHash } });
      }

      setSessionCookie(req, res, email);
      return res.json({ user: formatUser(email) });
    } catch (err: any) {
      return res.status(500).json({ error: formatDbAuthError(err, err?.message || 'Failed to set password.') });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: 'Cross-origin request rejected' });
    }
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const isAdmin = await isAuthorizedAdminEmail(email);
      if (!isAdmin) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const { records } = await db.admins.findAll({ limit: 500 });
      const adminRow = records.find((r) => (r.email ?? '').trim().toLowerCase() === email);
      const envPassword = process.env.ADMIN_PASSWORD?.trim();

      let verified = false;
      if (adminRow?.passwordHash) {
        verified = verifyScryptPassword(password, adminRow.passwordHash);
      } else if (envPassword) {
        verified = constantTimeEquals(password, envPassword);
      } else {
        const anyHash = records.find((r) => Boolean(r.passwordHash))?.passwordHash;
        if (anyHash) {
          verified = verifyScryptPassword(password, anyHash);
        } else {
          return res.status(400).json({ error: 'No admin password is set yet. Create your password first.' });
        }
      }

      if (!verified) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      setSessionCookie(req, res, email);
      return res.json({ user: formatUser(email) });
    } catch (err: any) {
      return res.status(500).json({ error: formatDbAuthError(err, err?.message || 'Sign in failed.') });
    }
  });

  app.post('/api/auth/change-password', async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: 'Cross-origin request rejected' });
    }
    try {
      const sessionEmail = getSessionEmail(req);
      if (!sessionEmail) {
        return res.status(401).json({ error: 'Please sign in first.' });
      }
      const isAdmin = await isAuthorizedAdminEmail(sessionEmail);
      if (!isAdmin) {
        return res.status(403).json({ error: 'Administrator access required.' });
      }

      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters.' });
      }

      const { records } = await db.admins.findAll({ limit: 500 });
      const adminRow = records.find((r) => (r.email ?? '').trim().toLowerCase() === sessionEmail.toLowerCase());
      const envPassword = process.env.ADMIN_PASSWORD?.trim();
      const fallbackHash = records.find((r) => Boolean(r.passwordHash))?.passwordHash;

      let currentOk = false;
      if (adminRow?.passwordHash) {
        currentOk = verifyScryptPassword(currentPassword, adminRow.passwordHash);
      } else if (envPassword) {
        currentOk = constantTimeEquals(currentPassword, envPassword);
      } else if (fallbackHash) {
        currentOk = verifyScryptPassword(currentPassword, fallbackHash);
      }

      if (!currentOk) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }

      const passwordHash = hashPassword(newPassword);
      if (adminRow) {
        await db.admins.update({ id: adminRow.id, record: { passwordHash } });
      } else {
        await db.admins.create({ record: { email: sessionEmail.toLowerCase(), role: 'Administrator', passwordHash } });
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: formatDbAuthError(err, err?.message || 'Failed to update password.') });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: 'Cross-origin request rejected' });
    }
    setSessionCookie(req, res, null);
    res.json({ success: true });
  });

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

    try {
      const result = await ep.execute({ input, context: { user } });
      return res.json(result);
    } catch (err: any) {
      const status = err instanceof AppError ? (STATUS_BY_CODE[err.code] ?? 400) : 500;
      const msg = err?.userFacingMessage || err?.message || 'Internal Server Error';
      return res.status(status).json({ error: msg, message: msg, userFacingMessage: err?.userFacingMessage });
    }
  });

  app.use('/api', (req, res) => {
    return res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  return app;
}
