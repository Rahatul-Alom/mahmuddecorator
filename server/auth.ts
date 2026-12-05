import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, uid } from './db';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export interface SessionPayload {
  adminId: string;
  email: string;
  fullName: string;
  role: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getAuthStatus(): { needsSetup: boolean; envPasscodeActive: boolean; adminEmail: string } {
  const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
  const admin = db.prepare('SELECT id, email FROM admin_users WHERE is_active = 1 LIMIT 1').get() as
    | { id: string; email: string }
    | undefined;

  if (envPasscode.length > 0) {
    return {
      needsSetup: false,
      envPasscodeActive: true,
      adminEmail: admin?.email ?? 'admin@mahmuddecorator.com',
    };
  }
  return {
    needsSetup: !admin,
    envPasscodeActive: false,
    adminEmail: admin?.email ?? 'admin@mahmuddecorator.com',
  };
}

export function setupFirstAdmin(email: string, fullName: string, password: string): { token: string; admin: SessionPayload } {
  const status = getAuthStatus();
  if (!status.needsSetup) {
    throw new Error('অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যেই সেটআপ করা হয়েছে');
  }
  const cleanEmail = email.trim().toLowerCase();
  const profileId = uid('prof');
  const adminId = uid('adm');
  const passwordHash = hashPassword(password);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT INTO profiles (id, full_name, email) VALUES (?, ?, ?)').run(profileId, fullName.trim(), cleanEmail);
    db.prepare(
      "INSERT INTO admin_users (id, profile_id, email, full_name, role, password_hash, is_active, last_login_at) VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now'))"
    ).run(adminId, profileId, cleanEmail, fullName.trim(), 'super_admin', passwordHash);
    db.prepare(
      'INSERT INTO admin_audit_logs (id, admin_email, action_bn, entity_type, entity_id, details_bn) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(uid('aud'), cleanEmail, 'প্রাথমিক অ্যাডমিন অ্যাকাউন্ট সেটআপ', 'admin_users', adminId, 'নিরাপদ পাসওয়ার্ড হ্যাশ সংরক্ষণ করা হয়েছে');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const adminPayload = { adminId, email: cleanEmail, fullName: fullName.trim(), role: 'super_admin' };
  const token = signSessionToken(adminPayload);
  return {
    token,
    admin: { ...adminPayload, exp: Date.now() + 1000 * 60 * 60 * 12 },
  };
}

export function authenticateAdmin(email: string, password: string): { token: string; admin: SessionPayload } | null {
  const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
  const cleanEmail = email.trim().toLowerCase();

  if (envPasscode.length > 0) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPasscode);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const adminRow = db.prepare('SELECT id, email, full_name, role FROM admin_users WHERE is_active = 1 LIMIT 1').get() as
        | { id: string; email: string; full_name: string; role: string }
        | undefined;
      const payload = {
        adminId: adminRow?.id ?? 'env-admin',
        email: adminRow?.email ?? (cleanEmail || 'admin@mahmuddecorator.com'),
        fullName: adminRow?.full_name ?? 'প্রধান অ্যাডমিন',
        role: adminRow?.role ?? 'super_admin',
      };
      return { token: signSessionToken(payload), admin: { ...payload, exp: Date.now() + 1000 * 60 * 60 * 12 } };
    }
    return null;
  }

  const adminRow = db
    .prepare('SELECT id, email, full_name, role, password_hash FROM admin_users WHERE email = ? AND is_active = 1 LIMIT 1')
    .get(cleanEmail) as
    | { id: string; email: string; full_name: string; role: string; password_hash: string }
    | undefined;

  if (!adminRow || !verifyPassword(password, adminRow.password_hash)) {
    return null;
  }

  db.prepare("UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?").run(adminRow.id);
  const payload = {
    adminId: adminRow.id,
    email: adminRow.email,
    fullName: adminRow.full_name,
    role: adminRow.role,
  };
  return { token: signSessionToken(payload), admin: { ...payload, exp: Date.now() + 1000 * 60 * 60 * 12 } };
}

export interface AuthedRequest extends Request {
  admin?: SessionPayload;
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'অনুগ্রহ করে অ্যাডমিন অ্যাকাউন্টে লগইন করুন' });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে, অনুগ্রহ করে পুনরায় লগইন করুন' });
    return;
  }
  req.admin = session;
  next();
}

// Simple sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip ?? 'unknown'}:${req.path}`;
    const now = Date.now();
    const history = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({ error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে, অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন' });
      return;
    }
    history.push(now);
    rateBuckets.set(key, history);
    next();
  };
}
