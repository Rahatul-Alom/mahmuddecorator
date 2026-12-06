import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { db, uid } from './db';

// ---------------------------------------------------------------------------
// Session secret: env > persisted file > freshly generated (and persisted).
// Persisting means admins are not logged out on every server restart.
// ---------------------------------------------------------------------------
function loadSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  const file = path.resolve(process.cwd(), 'data/.session_secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // not created yet
  }
  const generated = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, generated, { mode: 0o600 });
  } catch {
    // read-only filesystem: fall back to in-memory secret
  }
  return generated;
}
const SESSION_SECRET = loadSessionSecret();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
export const SESSION_COOKIE = 'mds_admin';

// ---------------------------------------------------------------------------
// Password hashing
// ---------------------------------------------------------------------------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

const DUMMY_HASH = hashPassword(crypto.randomBytes(8).toString('hex'));

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// ---------------------------------------------------------------------------
// Signed session tokens
// ---------------------------------------------------------------------------
export interface SessionPayload {
  adminId: string;
  email: string;
  fullName: string;
  role: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = { ...payload, exp: Date.now() + SESSION_TTL_MS };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Cookie session (HttpOnly + SameSite=Strict) so a page refresh keeps admin in.
// ---------------------------------------------------------------------------
function readCookie(req: Request, name: string): string {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = req.secure || process.env.NODE_ENV === 'production';
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(
      SESSION_TTL_MS / 1000
    )}${secure ? '; Secure' : ''}`
  );
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = req.secure || process.env.NODE_ENV === 'production';
  res.append('Set-Cookie', `${SESSION_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`);
}

export function getCookieSession(req: Request): SessionPayload | null {
  const token = readCookie(req, SESSION_COOKIE);
  return token ? verifySessionToken(token) : null;
}

// ---------------------------------------------------------------------------
// First-run setup protection
// A fresh install must not let "whoever visits /admin first" become super admin.
// The setup code is ADMIN_SETUP_KEY, or a random code printed in the server log.
// ---------------------------------------------------------------------------
let generatedSetupKey: string | null = null;

export function getSetupKey(): string {
  const fromEnv = (process.env.ADMIN_SETUP_KEY ?? '').trim();
  if (fromEnv.length >= 8) return fromEnv;
  if (!generatedSetupKey) {
    generatedSetupKey = crypto.randomBytes(5).toString('hex').toUpperCase();
  }
  return generatedSetupKey;
}

export function announceSetupKeyIfNeeded(): void {
  const status = getAuthStatus();
  if (!status.needsSetup) return;
  const key = getSetupKey();
  const border = '='.repeat(64);
  console.log(`\n${border}`);
  console.log(' প্রথমবার অ্যাডমিন সেটআপের জন্য সেটআপ কোড (Admin setup code):');
  console.log(`\n     ${key}\n`);
  console.log(' /admin পেজে এই কোড দিয়ে অ্যাডমিন অ্যাকাউন্ট তৈরি করুন।');
  console.log(' (স্থায়ী কোডের জন্য .env এ ADMIN_SETUP_KEY সেট করুন)');
  console.log(`${border}\n`);
}

export function getAuthStatus(): { needsSetup: boolean; envPasscodeActive: boolean } {
  const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
  const admin = db.prepare('SELECT id FROM admin_users WHERE is_active = 1 LIMIT 1').get() as { id: string } | undefined;
  if (envPasscode.length > 0) return { needsSetup: false, envPasscodeActive: true };
  return { needsSetup: !admin, envPasscodeActive: false };
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) return 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে';
  if (!/[A-Za-z\u0980-\u09FF]/.test(password) || !/\d/.test(password)) {
    return 'পাসওয়ার্ডে অন্তত একটি অক্ষর ও একটি সংখ্যা থাকতে হবে';
  }
  if (/^(password|12345678|qwerty123|admin123)/i.test(password)) return 'এই পাসওয়ার্ডটি খুব সহজ, অন্য একটি দিন';
  return null;
}

export function setupFirstAdmin(
  email: string,
  fullName: string,
  password: string,
  setupKey: string
): { token: string; admin: SessionPayload } {
  const status = getAuthStatus();
  if (!status.needsSetup) {
    throw new Error('অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যেই সেটআপ করা হয়েছে');
  }
  if (!safeEqual(setupKey.trim().toUpperCase(), getSetupKey().toUpperCase())) {
    throw new Error('সেটআপ কোড সঠিক নয়। সার্ভার লগে (বা .env এর ADMIN_SETUP_KEY) দেওয়া কোডটি ব্যবহার করুন');
  }
  const cleanEmail = email.trim().toLowerCase();
  const profileId = uid('prof');
  const adminId = uid('adm');
  const passwordHash = hashPassword(password);

  db.exec('BEGIN IMMEDIATE');
  try {
    // Re-check inside the write lock to close the race between two simultaneous setups
    const already = db.prepare('SELECT id FROM admin_users LIMIT 1').get();
    if (already) throw new Error('অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যেই সেটআপ করা হয়েছে');
    db.prepare('INSERT INTO profiles (id, full_name, email) VALUES (?, ?, ?)').run(profileId, fullName.trim(), cleanEmail);
    db.prepare(
      "INSERT INTO admin_users (id, profile_id, email, full_name, role, password_hash, is_active, last_login_at) VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now'))"
    ).run(adminId, profileId, cleanEmail, fullName.trim(), 'super_admin', passwordHash);
    db.prepare(
      'INSERT INTO admin_audit_logs (id, admin_email, action_bn, entity_type, entity_id, details_bn) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(uid('aud'), cleanEmail, 'প্রাথমিক অ্যাডমিন অ্যাকাউন্ট সেটআপ', 'admin_users', adminId, 'নিরাপদ পাসওয়ার্ড হ্যাশ সংরক্ষণ করা হয়েছে');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  generatedSetupKey = null;
  const adminPayload = { adminId, email: cleanEmail, fullName: fullName.trim(), role: 'super_admin' };
  const token = signSessionToken(adminPayload);
  return { token, admin: { ...adminPayload, exp: Date.now() + SESSION_TTL_MS } };
}

export function authenticateAdmin(email: string, password: string): { token: string; admin: SessionPayload } | null {
  const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
  const cleanEmail = email.trim().toLowerCase();

  if (envPasscode.length > 0) {
    if (safeEqual(password, envPasscode)) {
      const adminRow = db.prepare('SELECT id, email, full_name, role FROM admin_users WHERE is_active = 1 LIMIT 1').get() as
        | { id: string; email: string; full_name: string; role: string }
        | undefined;
      const payload = {
        adminId: adminRow?.id ?? 'env-admin',
        email: adminRow?.email ?? (cleanEmail || 'admin@mahmuddecorator.com'),
        fullName: adminRow?.full_name ?? 'প্রধান অ্যাডমিন',
        role: adminRow?.role ?? 'super_admin',
      };
      return { token: signSessionToken(payload), admin: { ...payload, exp: Date.now() + SESSION_TTL_MS } };
    }
    return null;
  }

  const adminRow = db
    .prepare('SELECT id, email, full_name, role, password_hash FROM admin_users WHERE email = ? AND is_active = 1 LIMIT 1')
    .get(cleanEmail) as
    | { id: string; email: string; full_name: string; role: string; password_hash: string }
    | undefined;

  // Always run one scrypt so "unknown email" and "wrong password" take the same time
  const ok = verifyPassword(password, adminRow?.password_hash ?? DUMMY_HASH);
  if (!adminRow || !ok) return null;

  db.prepare("UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?").run(adminRow.id);
  const payload = { adminId: adminRow.id, email: adminRow.email, fullName: adminRow.full_name, role: adminRow.role };
  return { token: signSessionToken(payload), admin: { ...payload, exp: Date.now() + SESSION_TTL_MS } };
}

// ---------------------------------------------------------------------------
// Login lockout: 8 failures per IP+email in 15 minutes locks that pair for 15 minutes
// ---------------------------------------------------------------------------
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 8;
const loginFailures = new Map<string, number[]>();

function loginKey(ip: string | undefined, email: string): string {
  return `${ip ?? 'unknown'}|${email.trim().toLowerCase()}`;
}

export function isLoginLocked(ip: string | undefined, email: string): boolean {
  const now = Date.now();
  const list = (loginFailures.get(loginKey(ip, email)) ?? []).filter((t) => now - t < LOGIN_WINDOW_MS);
  return list.length >= LOGIN_MAX_FAILURES;
}

export function recordLoginFailure(ip: string | undefined, email: string): void {
  const key = loginKey(ip, email);
  const now = Date.now();
  const list = (loginFailures.get(key) ?? []).filter((t) => now - t < LOGIN_WINDOW_MS);
  list.push(now);
  loginFailures.set(key, list);
}

export function clearLoginFailures(ip: string | undefined, email: string): void {
  loginFailures.delete(loginKey(ip, email));
}

// ---------------------------------------------------------------------------
// requireAdmin
//  - accepts "Authorization: Bearer <token>" or the HttpOnly session cookie
//  - cookie-authenticated unsafe requests must carry X-Requested-With (CSRF guard)
//  - rejects tokens of admins who were deactivated/deleted after the token was issued
// ---------------------------------------------------------------------------
export interface AuthedRequest extends Request {
  admin?: SessionPayload;
}

function adminStillActive(session: SessionPayload): boolean {
  if (session.adminId === 'env-admin') return true;
  const row = db.prepare('SELECT is_active FROM admin_users WHERE id = ?').get(session.adminId) as
    | { is_active: number }
    | undefined;
  return !!row && row.is_active === 1;
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization ?? '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  let session: SessionPayload | null = null;

  if (bearer) {
    session = verifySessionToken(bearer);
  } else {
    session = getCookieSession(req);
    const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (session && unsafe && req.headers['x-requested-with'] !== 'mds-admin') {
      res.status(403).json({ error: 'অনুরোধটি যাচাই করা যায়নি' });
      return;
    }
  }

  if (!bearer && !session) {
    res.status(401).json({ error: 'অনুগ্রহ করে অ্যাডমিন অ্যাকাউন্টে লগইন করুন' });
    return;
  }
  if (!session || !adminStillActive(session)) {
    res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে, অনুগ্রহ করে পুনরায় লগইন করুন' });
    return;
  }
  req.admin = session;
  next();
}

// ---------------------------------------------------------------------------
// Sliding-window in-memory rate limiter (with periodic cleanup)
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, { hits: number[]; windowMs: number }>();

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    const fresh = bucket.hits.filter((ts) => now - ts < bucket.windowMs);
    if (fresh.length === 0) rateBuckets.delete(key);
    else bucket.hits = fresh;
  }
  for (const [key, list] of loginFailures) {
    const fresh = list.filter((ts) => now - ts < LOGIN_WINDOW_MS);
    if (fresh.length === 0) loginFailures.delete(key);
    else loginFailures.set(key, fresh);
  }
}, 5 * 60_000).unref();

export function rateLimit(maxRequests: number, windowMs: number, scope = '') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip ?? 'unknown'}:${scope || req.baseUrl + req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key) ?? { hits: [], windowMs };
    bucket.hits = bucket.hits.filter((ts) => now - ts < windowMs);
    if (bucket.hits.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({ error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে, অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন' });
      return;
    }
    bucket.hits.push(now);
    rateBuckets.set(key, bucket);
    next();
  };
}
