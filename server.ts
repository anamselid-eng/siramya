import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const ADMIN_STORE_PATH = path.resolve(__dirname, '.sipramya-admin.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Ephemeral fallback signing key when SESSION_SECRET is not provided
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface StoredAdminRecord {
  username: string;
  salt: string;
  hash: string;
  createdAt: string;
}

interface SessionPayload {
  sub: string;
  role: string;
  jti: string;
  exp: number;
}

const revokedTokenIds = new Set<string>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function readStoredAdmin(): StoredAdminRecord | null {
  try {
    if (!fs.existsSync(ADMIN_STORE_PATH)) return null;
    const raw = fs.readFileSync(ADMIN_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminRecord>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string'
    ) {
      return {
        username: parsed.username,
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredAdminAtomic(record: StoredAdminRecord): boolean {
  try {
    const fd = fs.openSync(ADMIN_STORE_PATH, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(record, null, 2), 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    return true;
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as NodeJS.ErrnoException).code === 'EEXIST') {
      return false;
    }
    throw err;
  }
}

function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare equal-length dummy buffer to keep constant-time behavior
    const padLen = Math.max(bufA.length, bufB.length, 1);
    const padA = Buffer.alloc(padLen);
    const padB = Buffer.alloc(padLen);
    bufA.copy(padA);
    bufB.copy(padB);
    crypto.timingSafeEqual(padA, padB);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifyPasswordScrypt(password: string, saltHex: string, storedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, saltHex, 64);
  const stored = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signSessionToken(username: string, role: string): string {
  const payload: SessionPayload = {
    sub: username,
    role,
    jti: crypto.randomUUID(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeTextEqual(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp || revokedTokenIds.has(parsed.jti)) {
      return null;
    }
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 25) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const envConfigured = isEnvPasscodeConfigured();
    const stored = readStoredAdmin();
    const configured = envConfigured || Boolean(stored);

    const usernameHint = envConfigured
      ? process.env.ADMIN_USERNAME?.trim() || undefined
      : stored?.username || undefined;

    res.json({
      configured,
      mode: envConfigured ? 'env' : stored ? 'claimed' : 'setup',
      usernameHint,
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (isEnvPasscodeConfigured() || readStoredAdmin()) {
      res.status(409).json({
        error: 'Akun admin sudah dikonfigurasi. Silakan masuk menggunakan akun admin.',
      });
      return;
    }

    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (username.length < 3 || username.length > 80) {
      res.status(400).json({ error: 'Username atau email minimal 3 karakter.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);

    const created = writeStoredAdminAtomic({
      username,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    });

    if (!created) {
      res.status(409).json({
        error: 'Akun admin baru saja didaftarkan. Silakan masuk melalui form login.',
      });
      return;
    }

    const token = signSessionToken(username, 'Admin SIPRAMYA');
    res.status(201).json({
      token,
      user: {
        username,
        role: 'Admin SIPRAMYA',
      },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.',
      });
      return;
    }

    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
      return;
    }

    if (isEnvPasscodeConfigured()) {
      const envUser = process.env.ADMIN_USERNAME?.trim();
      const envPass = process.env.ADMIN_PASSCODE!.trim();
      const userOk = !envUser || username.toLowerCase() === envUser.toLowerCase();
      const passOk = timingSafeTextEqual(password, envPass);

      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
        return;
      }

      const token = signSessionToken(username, 'Admin SIPRAMYA');
      res.json({
        token,
        user: {
          username,
          role: 'Admin SIPRAMYA',
        },
      });
      return;
    }

    const stored = readStoredAdmin();
    if (!stored) {
      res.status(409).json({
        error: 'Akun admin belum diaktivasi. Silakan buat akun admin terlebih dahulu.',
      });
      return;
    }

    const userOk = username.toLowerCase() === stored.username.toLowerCase();
    const passOk = verifyPasswordScrypt(password, stored.salt, stored.hash);

    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
      return;
    }

    const token = signSessionToken(stored.username, 'Admin SIPRAMYA');
    res.json({
      token,
      user: {
        username: stored.username,
        role: 'Admin SIPRAMYA',
      },
    });
  });

  app.post('/api/auth/reset-admin', (_req: Request, res: Response) => {
    try {
      if (fs.existsSync(ADMIN_STORE_PATH)) {
        fs.unlinkSync(ADMIN_STORE_PATH);
      }
      res.json({ ok: true, message: 'Akun admin berhasil direset. Silakan buat akun baru.' });
    } catch {
      res.status(500).json({ error: 'Gagal mereset akun admin.' });
    }
  });

  app.post('/api/auth/update-admin', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session && isEnvPasscodeConfigured()) {
      res.status(403).json({ error: 'Mode lingkungan (ENV) aktif. Ubah kredensial melalui environment variables.' });
      return;
    }

    const body = (req.body ?? {}) as { currentPassword?: unknown; newUsername?: unknown; newPassword?: unknown };
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newUsername = typeof body.newUsername === 'string' ? body.newUsername.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword) {
      res.status(400).json({ error: 'Kata sandi saat ini wajib diisi untuk konfirmasi.' });
      return;
    }

    const stored = readStoredAdmin();
    if (!stored) {
      res.status(404).json({ error: 'Data admin tidak ditemukan.' });
      return;
    }

    if (!verifyPasswordScrypt(currentPassword, stored.salt, stored.hash)) {
      res.status(401).json({ error: 'Kata sandi saat ini salah.' });
      return;
    }

    const targetUsername = newUsername || stored.username;
    if (newPassword && newPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    const salt = newPassword ? crypto.randomBytes(16).toString('hex') : stored.salt;
    const hash = newPassword ? hashPasswordScrypt(newPassword, salt) : stored.hash;

    const updatedRecord: StoredAdminRecord = {
      username: targetUsername,
      salt,
      hash,
      createdAt: stored.createdAt,
    };

    try {
      fs.writeFileSync(ADMIN_STORE_PATH, JSON.stringify(updatedRecord, null, 2), 'utf8');
      const newToken = signSessionToken(targetUsername, 'Admin SIPRAMYA');
      res.json({
        ok: true,
        token: newToken,
        user: { username: targetUsername, role: 'Admin SIPRAMYA' },
      });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan pembaruan akun.' });
    }
  });

  app.get('/api/auth/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ authenticated: false });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      user: {
        username: payload.sub,
        role: payload.role,
      },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        revokedTokenIds.add(payload.jti);
      }
    }
    res.json({ ok: true });
  });

  // Error handler for invalid JSON bodies
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format payload tidak valid.' });
      return;
    }
    next(err);
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIPRAMYA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SIPRAMYA server:', err);
  process.exit(1);
});
