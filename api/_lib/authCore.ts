import crypto from 'node:crypto';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import nodemailer from 'nodemailer';

const firebaseServerConfig = {
  apiKey: 'AIzaSyBucvwkch5yR3chT9Guj1DwwBgEIZq80Ts',
  authDomain: 'siramya.firebaseapp.com',
  projectId: 'siramya',
  storageBucket: 'siramya.firebasestorage.app',
  messagingSenderId: '535507508012',
  appId: '1:535507508012:web:888209f0ce1f99af83ea89',
  measurementId: 'G-QKKWGX2KD4',
};

const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseServerConfig);
const firestore = getFirestore(firebaseApp);

const USERS_COLLECTION = 'authUsers';
const OTPS_COLLECTION = 'authOtps';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
const OTP_MAX_ATTEMPTS = 5;

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export type ManagedMenuId =
  | 'administrasi'
  | 'organisasi'
  | 'pengembangan'
  | 'inventaris'
  | 'agenda'
  | 'keuangan';

export type AccountType =
  | 'admin_utama'
  | 'pengelola_administrasi'
  | 'pengelola_keuangan'
  | 'pengelola_data';

const ALL_MANAGED_MENUS: ManagedMenuId[] = [
  'administrasi',
  'organisasi',
  'pengembangan',
  'inventaris',
  'agenda',
  'keuangan',
];

const DEFAULT_MENUS_BY_ROLE: Record<AccountType, ManagedMenuId[]> = {
  admin_utama: [...ALL_MANAGED_MENUS],
  pengelola_administrasi: ['administrasi', 'organisasi', 'pengembangan', 'agenda'],
  pengelola_keuangan: ['inventaris', 'keuangan'],
  pengelola_data: ['administrasi', 'organisasi', 'pengembangan', 'agenda'],
};

const DEFAULT_ROLE_LABELS: Record<AccountType, string> = {
  admin_utama: 'Admin Utama',
  pengelola_administrasi: 'Pengelola Data Administrasi',
  pengelola_keuangan: 'Pengelola Data Keuangan',
  pengelola_data: 'Pengelola Data',
};

export interface UserPermissions {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

interface StoredUserRecord {
  id: string;
  username: string;
  usernameLower: string;
  email: string;
  emailLower: string;
  role: string;
  accountType?: AccountType;
  permissions?: Partial<UserPermissions>;
  allowedMenus?: ManagedMenuId[];
  salt: string;
  hash: string;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

type OtpPurpose = 'register' | 'reset';

interface StoredOtpRecord {
  emailLower: string;
  purpose: OtpPurpose;
  otpSalt: string;
  otpHash: string;
  pendingUsername?: string;
  attempts: number;
  lastSentAt: number;
  expiresAt: number;
}

interface SessionPayload {
  uid: string;
  sub: string;
  email: string;
  role: string;
  accountType: AccountType;
  permissions: UserPermissions;
  allowedMenus: ManagedMenuId[];
  jti: string;
  exp: number;
  isEnvAdmin?: boolean;
}

export interface AuthRequestLike {
  method?: string;
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface AuthResponseLike {
  status: (code: number) => AuthResponseLike;
  json: (data: unknown) => void;
}

const revokedTokenIds = new Set<string>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests = 25, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = rateLimitBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function getClientIp(req: AuthRequestLike): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function getHeader(req: AuthRequestLike, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

export function extractBearerToken(req: AuthRequestLike): string | null {
  const auth = getHeader(req, 'authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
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

function computeOtpHash(purpose: OtpPurpose, emailLower: string, otpSalt: string, code: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${purpose}:${emailLower}:${otpSalt}:${code}`)
    .digest('hex');
}

function getOtpDocId(purpose: OtpPurpose, emailLower: string): string {
  return crypto.createHash('sha256').update(`${purpose}:${emailLower}`).digest('hex');
}

function isSupportedAccountType(raw: unknown): raw is AccountType {
  return (
    raw === 'admin_utama' ||
    raw === 'pengelola_administrasi' ||
    raw === 'pengelola_keuangan' ||
    raw === 'pengelola_data'
  );
}

function sanitizeAllowedMenus(raw: unknown, accountType: AccountType): ManagedMenuId[] {
  if (accountType === 'admin_utama') {
    return [...ALL_MANAGED_MENUS];
  }
  if (Array.isArray(raw)) {
    const validSet = new Set(
      raw.filter(
        (item): item is ManagedMenuId =>
          typeof item === 'string' && (ALL_MANAGED_MENUS as string[]).includes(item)
      )
    );
    const ordered = ALL_MANAGED_MENUS.filter((id) => validSet.has(id));
    if (ordered.length > 0) {
      return ordered;
    }
  }
  return [...DEFAULT_MENUS_BY_ROLE[accountType]];
}

function resolveUserAccess(user: {
  accountType?: AccountType;
  permissions?: Partial<UserPermissions>;
  allowedMenus?: ManagedMenuId[];
  isEnvAdmin?: boolean;
}): { accountType: AccountType; permissions: UserPermissions; allowedMenus: ManagedMenuId[] } {
  if (user.isEnvAdmin || !user.accountType || user.accountType === 'admin_utama') {
    return {
      accountType: 'admin_utama',
      permissions: { canCreate: true, canEdit: true, canDelete: true },
      allowedMenus: [...ALL_MANAGED_MENUS],
    };
  }

  const resolvedType: AccountType = isSupportedAccountType(user.accountType)
    ? user.accountType
    : 'pengelola_administrasi';

  return {
    accountType: resolvedType,
    permissions: {
      canCreate: user.permissions?.canCreate !== undefined ? Boolean(user.permissions.canCreate) : true,
      canEdit: Boolean(user.permissions?.canEdit ?? false),
      canDelete: Boolean(user.permissions?.canDelete ?? false),
    },
    allowedMenus: sanitizeAllowedMenus(user.allowedMenus, resolvedType),
  };
}

function signSessionToken(user: {
  id: string;
  username: string;
  email: string;
  role: string;
  accountType?: AccountType;
  permissions?: Partial<UserPermissions>;
  allowedMenus?: ManagedMenuId[];
  isEnvAdmin?: boolean;
}): string {
  const access = resolveUserAccess(user);
  const payload: SessionPayload = {
    uid: user.id,
    sub: user.username,
    email: user.email,
    role: user.role,
    accountType: access.accountType,
    permissions: access.permissions,
    allowedMenus: access.allowedMenus,
    jti: crypto.randomUUID(),
    exp: Date.now() + SESSION_TTL_MS,
    ...(user.isEnvAdmin ? { isEnvAdmin: true } : {}),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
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
      typeof parsed.uid !== 'string' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp || revokedTokenIds.has(parsed.jti)) {
      return null;
    }
    const access = resolveUserAccess({
      accountType: parsed.accountType,
      permissions: parsed.permissions,
      allowedMenus: parsed.allowedMenus,
      isEnvAdmin: parsed.isEnvAdmin,
    });
    return {
      uid: parsed.uid,
      sub: parsed.sub,
      email: parsed.email,
      role: parsed.role,
      accountType: access.accountType,
      permissions: access.permissions,
      allowedMenus: access.allowedMenus,
      jti: parsed.jti,
      exp: parsed.exp,
      ...(parsed.isEnvAdmin ? { isEnvAdmin: true } : {}),
    };
  } catch {
    return null;
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 120;
}

function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9._-]{3,40}$/.test(username);
}

function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0);
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_USER &&
      process.env.SMTP_USER.trim().length > 0 &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS.trim().length > 0
  );
}

export function isEmailDeliveryConfigured(): boolean {
  return isResendConfigured() || isSmtpConfigured();
}

function sanitizeHeaderDisplayName(raw?: string): string {
  if (!raw) return 'SIPRAMYA';
  return raw.replace(/[\r\n<>"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'SIPRAMYA';
}

function extractAddressFromHeader(raw: string): string {
  const angleMatch = raw.match(/<([^<>@\s]+@[^<>@\s]+)>/);
  if (angleMatch) return angleMatch[1].trim();
  return raw.trim();
}

function getEmailDomain(email: string): string {
  const parts = email.toLowerCase().split('@');
  return parts.length === 2 ? parts[1].trim() : '';
}

export async function sendTransactionalEmail(options: {
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
}): Promise<void> {
  const { toEmail, subject, textBody, htmlBody, fromName, fromEmail: customFromEmail, replyTo } =
    options;

  const cleanDisplayName = sanitizeHeaderDisplayName(fromName);
  const validAdminEmail =
    customFromEmail && isValidEmail(customFromEmail) && !customFromEmail.toLowerCase().endsWith('.local')
      ? customFromEmail.trim()
      : undefined;
  const validReplyTo =
    replyTo && isValidEmail(replyTo) && !replyTo.toLowerCase().endsWith('.local')
      ? replyTo.trim()
      : validAdminEmail;

  if (isResendConfigured()) {
    const envFromRaw = process.env.EMAIL_FROM?.trim();
    const envFromAddress = envFromRaw ? extractAddressFromHeader(envFromRaw) : 'onboarding@resend.dev';
    const sameDomain =
      Boolean(validAdminEmail) &&
      Boolean(envFromRaw) &&
      getEmailDomain(validAdminEmail!) === getEmailDomain(envFromAddress);

    const resolvedFromHeader = validAdminEmail
      ? sameDomain
        ? `${cleanDisplayName} <${validAdminEmail}>`
        : `${cleanDisplayName} (${validAdminEmail}) <${envFromAddress}>`
      : envFromRaw || `${cleanDisplayName} <onboarding@resend.dev>`;

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resolvedFromHeader,
        to: [toEmail],
        ...(validReplyTo ? { reply_to: validReplyTo } : {}),
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Resend API error (${response.status}): ${errText || 'Gagal mengirim email'}`);
    }
    return;
  }

  if (isSmtpConfigured()) {
    const smtpUser = process.env.SMTP_USER!.trim();
    const smtpPass = process.env.SMTP_PASS!.trim();
    const smtpHost =
      process.env.SMTP_HOST?.trim() ||
      (smtpUser.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
    if (!smtpHost) {
      throw new Error('SMTP_HOST belum diisi pada konfigurasi server.');
    }
    const smtpPort = Number(process.env.SMTP_PORT || '465');
    const smtpSecure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE.trim().toLowerCase() === 'true'
        : smtpPort === 465;

    const envFromRaw = process.env.EMAIL_FROM?.trim();
    const fallbackAddress = envFromRaw ? extractAddressFromHeader(envFromRaw) : smtpUser;
    const isGmailSmtp = smtpHost.toLowerCase().includes('gmail.com');

    let resolvedFromHeader: string;
    if (validAdminEmail) {
      if (validAdminEmail.toLowerCase() === fallbackAddress.toLowerCase() || !isGmailSmtp) {
        resolvedFromHeader = `${cleanDisplayName} <${validAdminEmail}>`;
      } else {
        resolvedFromHeader = `${cleanDisplayName} (${validAdminEmail}) <${fallbackAddress}>`;
      }
    } else {
      resolvedFromHeader = envFromRaw || `${cleanDisplayName} <${smtpUser}>`;
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: resolvedFromHeader,
      ...(validReplyTo ? { replyTo: validReplyTo } : {}),
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return;
  }

  throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
}

async function sendOtpEmail(options: {
  toEmail: string;
  username: string;
  otpCode: string;
  purpose: OtpPurpose;
}): Promise<void> {
  const { toEmail, username, otpCode, purpose } = options;
  const subject =
    purpose === 'register'
      ? `Kode OTP Pendaftaran SIPRAMYA: ${otpCode}`
      : `Kode OTP Reset Kata Sandi SIPRAMYA: ${otpCode}`;

  const heading =
    purpose === 'register'
      ? 'Verifikasi Pendaftaran Akun SIPRAMYA'
      : 'Permintaan Reset Kata Sandi SIPRAMYA';

  const intro =
    purpose === 'register'
      ? `Halo ${username || 'Pengguna'}, gunakan kode OTP berikut untuk menyelesaikan pendaftaran akun SIPRAMYA Anda:`
      : `Halo ${username || 'Pengguna'}, gunakan kode OTP berikut untuk mengatur ulang kata sandi akun SIPRAMYA Anda:`;

  const textBody = `${heading}\n\n${intro}\n\nKode OTP: ${otpCode}\n\nKode ini berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun.`;

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #14050A; color: #F8EEF1; border: 1px solid #3D1A26; border-radius: 16px; padding: 28px;">
      <div style="font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: #FDA4AF; font-weight: 700;">SIPRAMYA</div>
      <h2 style="margin: 8px 0 12px; font-size: 20px; color: #FFFFFF;">${heading}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #DFC7CF; margin: 0 0 20px;">${intro}</p>
      <div style="background: #220911; border: 1px solid #800020; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; color: #B894A1; margin-bottom: 6px;">Kode Verifikasi OTP</div>
        <div style="font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 0.25em; color: #FFFFFF;">${otpCode}</div>
      </div>
      <p style="font-size: 12px; line-height: 1.5; color: #B894A1; margin: 0;">
        Kode berlaku selama <strong>10 menit</strong>. Abaikan email ini jika Anda tidak merasa melakukan permintaan ini.
      </p>
    </div>
  `;

  await sendTransactionalEmail({
    toEmail,
    subject,
    textBody,
    htmlBody,
  });
}

async function findUserByIdentifier(identifier: string): Promise<StoredUserRecord | null> {
  const lower = identifier.trim().toLowerCase();
  if (!lower) return null;

  const colRef = collection(firestore, USERS_COLLECTION);
  const byUsername = await getDocs(query(colRef, where('usernameLower', '==', lower), limit(1)));
  if (!byUsername.empty) {
    return byUsername.docs[0].data() as StoredUserRecord;
  }

  const byEmail = await getDocs(query(colRef, where('emailLower', '==', lower), limit(1)));
  if (!byEmail.empty) {
    return byEmail.docs[0].data() as StoredUserRecord;
  }

  return null;
}

async function findUserById(uid: string): Promise<StoredUserRecord | null> {
  const snap = await getDoc(doc(firestore, USERS_COLLECTION, uid));
  if (!snap.exists()) return null;
  return snap.data() as StoredUserRecord;
}

async function checkHasAnyUsers(): Promise<boolean> {
  const snap = await getDocs(query(collection(firestore, USERS_COLLECTION), limit(1)));
  return !snap.empty;
}

function safeUserResponse(user: {
  id: string;
  username: string;
  email: string;
  role: string;
  accountType?: AccountType;
  permissions?: Partial<UserPermissions>;
  allowedMenus?: ManagedMenuId[];
  createdAt?: string;
  updatedAt?: string;
  isEnvAdmin?: boolean;
}) {
  const access = resolveUserAccess(user);
  const resolvedRole =
    access.accountType === 'admin_utama' && user.role === 'Admin SIPRAMYA'
      ? 'Admin Utama'
      : user.role || DEFAULT_ROLE_LABELS[access.accountType];
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: resolvedRole,
    accountType: access.accountType,
    permissions: access.permissions,
    allowedMenus: access.allowedMenus,
    ...(user.createdAt ? { createdAt: user.createdAt } : {}),
    ...(user.updatedAt ? { updatedAt: user.updatedAt } : {}),
    ...(user.isEnvAdmin ? { isEnvAdmin: true } : {}),
  };
}

async function requireAdminUtama(
  req: AuthRequestLike,
  res: AuthResponseLike
): Promise<SessionPayload | null> {
  const token = extractBearerToken(req);
  const session = token ? verifySessionToken(token) : null;
  if (!session) {
    res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir.' });
    return null;
  }

  if (session.isEnvAdmin) {
    return session;
  }

  const user = await findUserById(session.uid);
  if (!user) {
    res.status(401).json({ error: 'Akun pengguna tidak ditemukan atau telah dihapus.' });
    return null;
  }

  const access = resolveUserAccess(user);
  if (access.accountType !== 'admin_utama') {
    res.status(403).json({
      error: 'Akses ditolak. Fitur manajemen akun hanya tersedia untuk Admin Utama.',
    });
    return null;
  }

  return {
    ...session,
    accountType: access.accountType,
    permissions: access.permissions,
    allowedMenus: access.allowedMenus,
    role: user.role,
  };
}

export async function handleAuthAction(
  action: string,
  req: AuthRequestLike,
  res: AuthResponseLike
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  const clientIp = getClientIp(req);

  try {
    if (action === 'status' && method === 'GET') {
      let hasUsers = false;
      try {
        hasUsers = await checkHasAnyUsers();
      } catch {
        hasUsers = false;
      }
      const envAdminEnabled = isEnvPasscodeConfigured();
      res.status(200).json({
        configured: hasUsers || envAdminEnabled,
        hasUsers,
        envAdminEnabled,
        emailDeliveryConfigured: isEmailDeliveryConfigured(),
        publicRegistrationEnabled: false,
      });
      return;
    }

    if (
      (action === 'register-request-otp' || action === 'register-verify') &&
      method === 'POST'
    ) {
      res.status(403).json({
        error:
          'Pendaftaran akun publik dinonaktifkan. Akun baru hanya dapat dibuat oleh Admin Utama melalui menu Pengaturan.',
      });
      return;
    }

    if (action === 'login' && method === 'POST') {
      if (!checkRateLimit(`login:${clientIp}`, 25, 10 * 60 * 1000)) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.',
        });
        return;
      }

      const body = (req.body ?? {}) as { identifier?: unknown; username?: unknown; password?: unknown };
      const rawIdentifier =
        typeof body.identifier === 'string'
          ? body.identifier.trim()
          : typeof body.username === 'string'
            ? body.username.trim()
            : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!rawIdentifier || !password) {
        res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
        return;
      }

      if (isEnvPasscodeConfigured()) {
        const envUser = process.env.ADMIN_USERNAME?.trim() || 'admin';
        const envPass = process.env.ADMIN_PASSCODE!.trim();
        if (rawIdentifier.toLowerCase() === envUser.toLowerCase()) {
          if (!timingSafeTextEqual(password, envPass)) {
            res.status(401).json({ error: 'Username/email atau kata sandi tidak sesuai.' });
            return;
          }
          const envSessionUser = {
            id: 'env-admin',
            username: envUser,
            email: `${envUser}@env.local`,
            role: 'Admin Utama',
            accountType: 'admin_utama' as AccountType,
            permissions: { canCreate: true, canEdit: true, canDelete: true },
            allowedMenus: [...ALL_MANAGED_MENUS],
            isEnvAdmin: true,
          };
          const token = signSessionToken(envSessionUser);
          res.status(200).json({
            token,
            user: safeUserResponse(envSessionUser),
          });
          return;
        }
      }

      const user = await findUserByIdentifier(rawIdentifier);
      if (user) {
        const passOk = verifyPasswordScrypt(password, user.salt, user.hash);
        if (!passOk) {
          res.status(401).json({ error: 'Username/email atau kata sandi tidak sesuai.' });
          return;
        }
        const token = signSessionToken(user);
        res.status(200).json({
          token,
          user: safeUserResponse(user),
        });
        return;
      }

      res.status(401).json({ error: 'Username/email atau kata sandi tidak sesuai.' });
      return;
    }

    if (action === 'forgot-request-otp' && method === 'POST') {
      if (!checkRateLimit(`forgot:${clientIp}`, 10, 10 * 60 * 1000)) {
        res.status(429).json({
          error: 'Terlalu banyak permintaan reset sandi. Silakan tunggu beberapa menit.',
        });
        return;
      }

      if (!isEmailDeliveryConfigured()) {
        res.status(503).json({
          error:
            'Layanan pengiriman email OTP belum dikonfigurasi pada server. Tambahkan RESEND_API_KEY atau SMTP_USER & SMTP_PASS di Environment Variables.',
        });
        return;
      }

      const body = (req.body ?? {}) as { identifier?: unknown };
      const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
      if (!identifier) {
        res.status(400).json({ error: 'Masukkan username atau email akun terdaftar.' });
        return;
      }

      const user = await findUserByIdentifier(identifier);
      if (!user) {
        // Generic success response to prevent account enumeration
        res.status(200).json({
          ok: true,
          message:
            'Jika akun terdaftar dengan email tersebut, kode OTP reset kata sandi telah dikirim.',
        });
        return;
      }

      const otpDocId = getOtpDocId('reset', user.emailLower);
      const otpRef = doc(firestore, OTPS_COLLECTION, otpDocId);
      const existingOtpSnap = await getDoc(otpRef);
      if (existingOtpSnap.exists()) {
        const existingOtp = existingOtpSnap.data() as StoredOtpRecord;
        const elapsed = Date.now() - existingOtp.lastSentAt;
        if (elapsed < OTP_RESEND_COOLDOWN_MS) {
          const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
          res.status(429).json({
            error: `Tunggu ${waitSec} detik sebelum mengirim ulang kode OTP.`,
            cooldownSeconds: waitSec,
          });
          return;
        }
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const otpSalt = crypto.randomBytes(16).toString('hex');
      const otpHash = computeOtpHash('reset', user.emailLower, otpSalt, otpCode);
      const now = Date.now();

      await setDoc(otpRef, {
        emailLower: user.emailLower,
        purpose: 'reset',
        otpSalt,
        otpHash,
        attempts: 0,
        lastSentAt: now,
        expiresAt: now + OTP_TTL_MS,
      } satisfies StoredOtpRecord);

      try {
        await sendOtpEmail({
          toEmail: user.email,
          username: user.username,
          otpCode,
          purpose: 'reset',
        });
      } catch (mailErr) {
        await deleteDoc(otpRef).catch(() => undefined);
        const msg = mailErr instanceof Error ? mailErr.message : 'Gagal mengirim email OTP.';
        res.status(502).json({
          error: `Gagal mengirim kode OTP ke email: ${msg}`,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        message: 'Jika akun terdaftar dengan email tersebut, kode OTP reset kata sandi telah dikirim.',
      });
      return;
    }

    if (action === 'forgot-reset' && method === 'POST') {
      if (!checkRateLimit(`forgotverify:${clientIp}`, 15, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
        return;
      }

      const body = (req.body ?? {}) as {
        identifier?: unknown;
        otp?: unknown;
        newPassword?: unknown;
      };
      const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
      const otp = typeof body.otp === 'string' ? body.otp.replace(/\s+/g, '') : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!identifier || !/^\d{6}$/.test(otp) || newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({
          error: 'Username/email, kode OTP 6 digit, dan kata sandi baru (minimal 6 karakter) wajib valid.',
        });
        return;
      }

      const user = await findUserByIdentifier(identifier);
      if (!user) {
        res.status(400).json({ error: 'Kode OTP tidak valid atau sudah kedaluwarsa.' });
        return;
      }

      const otpDocId = getOtpDocId('reset', user.emailLower);
      const otpRef = doc(firestore, OTPS_COLLECTION, otpDocId);
      const otpSnap = await getDoc(otpRef);
      if (!otpSnap.exists()) {
        res.status(400).json({ error: 'Kode OTP tidak valid atau sudah kedaluwarsa.' });
        return;
      }

      const otpRecord = otpSnap.data() as StoredOtpRecord;
      if (Date.now() > otpRecord.expiresAt || otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
        await deleteDoc(otpRef).catch(() => undefined);
        res.status(400).json({ error: 'Kode OTP telah kedaluwarsa. Silakan minta ulang kode baru.' });
        return;
      }

      const expectedHash = computeOtpHash('reset', user.emailLower, otpRecord.otpSalt, otp);
      if (!timingSafeTextEqual(expectedHash, otpRecord.otpHash)) {
        await setDoc(
          otpRef,
          { ...otpRecord, attempts: otpRecord.attempts + 1 },
          { merge: true }
        );
        res.status(400).json({ error: 'Kode OTP salah.' });
        return;
      }

      const newSalt = crypto.randomBytes(16).toString('hex');
      const newHash = hashPasswordScrypt(newPassword, newSalt);
      const updatedUser: StoredUserRecord = {
        ...user,
        salt: newSalt,
        hash: newHash,
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(firestore, USERS_COLLECTION, user.id), updatedUser);
      await deleteDoc(otpRef).catch(() => undefined);

      const token = signSessionToken(updatedUser);
      res.status(200).json({
        ok: true,
        token,
        user: safeUserResponse(updatedUser),
      });
      return;
    }

    if (action === 'update-account' && method === 'POST') {
      const token = extractBearerToken(req);
      const session = token ? verifySessionToken(token) : null;
      if (!session) {
        res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir.' });
        return;
      }

      if (session.isEnvAdmin) {
        res.status(403).json({
          error:
            'Anda masuk menggunakan akun environment variable (ADMIN_USERNAME). Daftar atau masuk dengan akun reguler untuk mengubah kredensial di sini.',
        });
        return;
      }

      const user = await findUserById(session.uid);
      if (!user) {
        res.status(404).json({ error: 'Data akun pengguna tidak ditemukan.' });
        return;
      }

      const body = (req.body ?? {}) as {
        currentPassword?: unknown;
        newUsername?: unknown;
        newEmail?: unknown;
        newPassword?: unknown;
      };

      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newUsername = typeof body.newUsername === 'string' ? body.newUsername.trim() : '';
      const newEmail = typeof body.newEmail === 'string' ? body.newEmail.trim() : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!currentPassword) {
        res.status(400).json({ error: 'Kata sandi saat ini wajib diisi untuk konfirmasi.' });
        return;
      }

      if (!verifyPasswordScrypt(currentPassword, user.salt, user.hash)) {
        res.status(401).json({ error: 'Kata sandi saat ini salah.' });
        return;
      }

      const access = resolveUserAccess(user);
      const canModifyIdentity = access.accountType === 'admin_utama';

      const targetUsername =
        canModifyIdentity && newUsername ? newUsername : user.username;
      const targetEmail = canModifyIdentity && newEmail ? newEmail : user.email;
      const targetUsernameLower = targetUsername.toLowerCase();
      const targetEmailLower = targetEmail.toLowerCase();

      if (!isValidUsername(targetUsername)) {
        res.status(400).json({
          error: 'Username harus 3–40 karakter (huruf, angka, titik, garis bawah, atau tanda hubung).',
        });
        return;
      }
      if (!isValidEmail(targetEmailLower)) {
        res.status(400).json({ error: 'Format email baru tidak valid.' });
        return;
      }
      if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
        res.status(400).json({ error: 'Kata sandi baru harus 6–128 karakter.' });
        return;
      }

      const colRef = collection(firestore, USERS_COLLECTION);
      if (targetUsernameLower !== user.usernameLower) {
        const dupUser = await getDocs(
          query(colRef, where('usernameLower', '==', targetUsernameLower), limit(1))
        );
        if (!dupUser.empty) {
          res.status(409).json({ error: 'Username tersebut sudah digunakan akun lain.' });
          return;
        }
      }
      if (targetEmailLower !== user.emailLower) {
        const dupEmail = await getDocs(
          query(colRef, where('emailLower', '==', targetEmailLower), limit(1))
        );
        if (!dupEmail.empty) {
          res.status(409).json({ error: 'Email tersebut sudah digunakan akun lain.' });
          return;
        }
      }

      const salt = newPassword ? crypto.randomBytes(16).toString('hex') : user.salt;
      const hash = newPassword ? hashPasswordScrypt(newPassword, salt) : user.hash;

      const updatedUser: StoredUserRecord = {
        ...user,
        username: targetUsername,
        usernameLower: targetUsernameLower,
        email: targetEmail,
        emailLower: targetEmailLower,
        accountType: access.accountType,
        permissions: access.permissions,
        allowedMenus: access.allowedMenus,
        salt,
        hash,
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(firestore, USERS_COLLECTION, user.id), updatedUser);
      const newToken = signSessionToken(updatedUser);
      res.status(200).json({
        ok: true,
        token: newToken,
        user: safeUserResponse(updatedUser),
      });
      return;
    }

    if (action === 'users' && method === 'GET') {
      const caller = await requireAdminUtama(req, res);
      if (!caller) return;

      const roleOrder: Record<AccountType, number> = {
        admin_utama: 0,
        pengelola_administrasi: 1,
        pengelola_keuangan: 2,
        pengelola_data: 3,
      };
      const snap = await getDocs(collection(firestore, USERS_COLLECTION));
      const users = snap.docs
        .map((d) => safeUserResponse(d.data() as StoredUserRecord))
        .sort((a, b) => {
          if (a.accountType !== b.accountType) {
            return (roleOrder[a.accountType] ?? 9) - (roleOrder[b.accountType] ?? 9);
          }
          return a.username.localeCompare(b.username, 'id');
        });

      res.status(200).json({ ok: true, users });
      return;
    }

    if (action === 'create-user' && method === 'POST') {
      const caller = await requireAdminUtama(req, res);
      if (!caller) return;

      const body = (req.body ?? {}) as {
        username?: unknown;
        email?: unknown;
        password?: unknown;
        role?: unknown;
        accountType?: unknown;
        permissions?: Partial<UserPermissions>;
        allowedMenus?: unknown;
      };

      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const requestedType: AccountType = isSupportedAccountType(body.accountType)
        ? body.accountType
        : 'pengelola_administrasi';
      const defaultRole = DEFAULT_ROLE_LABELS[requestedType];
      const role =
        typeof body.role === 'string' && body.role.trim()
          ? body.role.trim().slice(0, 60)
          : defaultRole;

      const usernameLower = username.toLowerCase();
      const emailLower = email.toLowerCase();

      if (!isValidUsername(username)) {
        res.status(400).json({
          error:
            'Username harus 3–40 karakter (huruf, angka, titik, garis bawah, atau tanda hubung).',
        });
        return;
      }
      if (!isValidEmail(emailLower)) {
        res.status(400).json({ error: 'Format alamat email tidak valid.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Kata sandi wajib 6–128 karakter.' });
        return;
      }

      let allowedMenus: ManagedMenuId[];
      if (requestedType === 'admin_utama') {
        allowedMenus = [...ALL_MANAGED_MENUS];
      } else if (Array.isArray(body.allowedMenus)) {
        const validSet = new Set(
          body.allowedMenus.filter(
            (item): item is ManagedMenuId =>
              typeof item === 'string' && (ALL_MANAGED_MENUS as string[]).includes(item)
          )
        );
        const filtered = ALL_MANAGED_MENUS.filter((id) => validSet.has(id));
        if (filtered.length === 0) {
          res.status(400).json({
            error: 'Pilih minimal satu menu yang dapat diakses oleh pengguna.',
          });
          return;
        }
        allowedMenus = filtered;
      } else {
        allowedMenus = [...DEFAULT_MENUS_BY_ROLE[requestedType]];
      }

      const colRef = collection(firestore, USERS_COLLECTION);
      const [dupUsername, dupEmail] = await Promise.all([
        getDocs(query(colRef, where('usernameLower', '==', usernameLower), limit(1))),
        getDocs(query(colRef, where('emailLower', '==', emailLower), limit(1))),
      ]);

      if (!dupUsername.empty) {
        res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
        return;
      }
      if (!dupEmail.empty) {
        res.status(409).json({ error: 'Alamat email sudah terdaftar.' });
        return;
      }

      const permissions: UserPermissions =
        requestedType === 'admin_utama'
          ? { canCreate: true, canEdit: true, canDelete: true }
          : {
              canCreate:
                body.permissions?.canCreate !== undefined
                  ? Boolean(body.permissions.canCreate)
                  : true,
              canEdit:
                body.permissions?.canEdit !== undefined ? Boolean(body.permissions.canEdit) : true,
              canDelete: Boolean(body.permissions?.canDelete ?? false),
            };

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(password, salt);
      const nowIso = new Date().toISOString();
      const userId = `usr_${crypto.randomUUID()}`;

      const newUser: StoredUserRecord = {
        id: userId,
        username,
        usernameLower,
        email,
        emailLower,
        role,
        accountType: requestedType,
        permissions,
        allowedMenus,
        salt,
        hash,
        emailVerified: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await setDoc(doc(firestore, USERS_COLLECTION, userId), newUser);
      res.status(201).json({
        ok: true,
        user: safeUserResponse(newUser),
      });
      return;
    }

    if (action === 'update-user' && method === 'POST') {
      const caller = await requireAdminUtama(req, res);
      if (!caller) return;

      const body = (req.body ?? {}) as {
        userId?: unknown;
        role?: unknown;
        email?: unknown;
        newPassword?: unknown;
        accountType?: unknown;
        permissions?: Partial<UserPermissions>;
        allowedMenus?: unknown;
      };

      const targetId = typeof body.userId === 'string' ? body.userId.trim() : '';
      if (!targetId) {
        res.status(400).json({ error: 'ID akun target wajib disertakan.' });
        return;
      }

      const targetUser = await findUserById(targetId);
      if (!targetUser) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      const currentAccess = resolveUserAccess(targetUser);
      const nextAccountType: AccountType = isSupportedAccountType(body.accountType)
        ? body.accountType
        : currentAccess.accountType;

      if (targetUser.id === caller.uid && nextAccountType !== 'admin_utama') {
        res.status(400).json({
          error: 'Anda tidak dapat menurunkan hak akses Admin Utama pada akun sendiri.',
        });
        return;
      }

      const nextEmail =
        typeof body.email === 'string' && body.email.trim()
          ? body.email.trim()
          : targetUser.email;
      const nextEmailLower = nextEmail.toLowerCase();
      if (!isValidEmail(nextEmailLower)) {
        res.status(400).json({ error: 'Format alamat email tidak valid.' });
        return;
      }

      if (nextEmailLower !== targetUser.emailLower) {
        const dupEmail = await getDocs(
          query(collection(firestore, USERS_COLLECTION), where('emailLower', '==', nextEmailLower), limit(1))
        );
        if (!dupEmail.empty) {
          res.status(409).json({ error: 'Email tersebut sudah digunakan akun lain.' });
          return;
        }
      }

      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
        res.status(400).json({ error: 'Kata sandi baru wajib 6–128 karakter.' });
        return;
      }

      const nextRole =
        typeof body.role === 'string' && body.role.trim()
          ? body.role.trim().slice(0, 60)
          : DEFAULT_ROLE_LABELS[nextAccountType];

      const nextPermissions: UserPermissions =
        nextAccountType === 'admin_utama'
          ? { canCreate: true, canEdit: true, canDelete: true }
          : {
              canCreate:
                body.permissions?.canCreate !== undefined
                  ? Boolean(body.permissions.canCreate)
                  : currentAccess.permissions.canCreate,
              canEdit:
                body.permissions?.canEdit !== undefined
                  ? Boolean(body.permissions.canEdit)
                  : currentAccess.permissions.canEdit,
              canDelete:
                body.permissions?.canDelete !== undefined
                  ? Boolean(body.permissions.canDelete)
                  : currentAccess.permissions.canDelete,
            };

      let nextAllowedMenus: ManagedMenuId[];
      if (nextAccountType === 'admin_utama') {
        nextAllowedMenus = [...ALL_MANAGED_MENUS];
      } else if (Array.isArray(body.allowedMenus)) {
        const validSet = new Set(
          body.allowedMenus.filter(
            (item): item is ManagedMenuId =>
              typeof item === 'string' && (ALL_MANAGED_MENUS as string[]).includes(item)
          )
        );
        const filtered = ALL_MANAGED_MENUS.filter((id) => validSet.has(id));
        if (filtered.length === 0) {
          res.status(400).json({
            error: 'Pilih minimal satu menu yang dapat diakses oleh pengguna.',
          });
          return;
        }
        nextAllowedMenus = filtered;
      } else if (nextAccountType !== currentAccess.accountType) {
        nextAllowedMenus = [...DEFAULT_MENUS_BY_ROLE[nextAccountType]];
      } else {
        nextAllowedMenus = currentAccess.allowedMenus;
      }

      const salt = newPassword ? crypto.randomBytes(16).toString('hex') : targetUser.salt;
      const hash = newPassword ? hashPasswordScrypt(newPassword, salt) : targetUser.hash;

      const updated: StoredUserRecord = {
        ...targetUser,
        email: nextEmail,
        emailLower: nextEmailLower,
        role: nextRole,
        accountType: nextAccountType,
        permissions: nextPermissions,
        allowedMenus: nextAllowedMenus,
        salt,
        hash,
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(firestore, USERS_COLLECTION, targetUser.id), updated);
      res.status(200).json({
        ok: true,
        user: safeUserResponse(updated),
      });
      return;
    }

    if (action === 'delete-user' && method === 'POST') {
      const caller = await requireAdminUtama(req, res);
      if (!caller) return;

      const body = (req.body ?? {}) as { userId?: unknown };
      const targetId = typeof body.userId === 'string' ? body.userId.trim() : '';
      if (!targetId) {
        res.status(400).json({ error: 'ID akun target wajib disertakan.' });
        return;
      }

      if (targetId === caller.uid) {
        res.status(400).json({
          error: 'Anda tidak dapat menghapus akun yang sedang aktif digunakan.',
        });
        return;
      }

      const targetUser = await findUserById(targetId);
      if (!targetUser) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      const targetAccess = resolveUserAccess(targetUser);
      if (targetAccess.accountType === 'admin_utama') {
        const allSnap = await getDocs(collection(firestore, USERS_COLLECTION));
        const adminCount = allSnap.docs.filter((d) => {
          const rec = d.data() as StoredUserRecord;
          return resolveUserAccess(rec).accountType === 'admin_utama';
        }).length;
        if (adminCount <= 1 && !isEnvPasscodeConfigured()) {
          res.status(400).json({
            error: 'Minimal harus terdapat satu akun Admin Utama yang aktif.',
          });
          return;
        }
      }

      await deleteDoc(doc(firestore, USERS_COLLECTION, targetId));
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'session' && method === 'GET') {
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
      if (!payload.isEnvAdmin) {
        const latestUser = await findUserById(payload.uid);
        if (!latestUser) {
          res.status(401).json({ authenticated: false });
          return;
        }
        res.status(200).json({
          authenticated: true,
          user: safeUserResponse(latestUser),
        });
        return;
      }
      res.status(200).json({
        authenticated: true,
        user: safeUserResponse({
          id: payload.uid,
          username: payload.sub,
          email: payload.email,
          role: payload.role,
          accountType: payload.accountType,
          permissions: payload.permissions,
          allowedMenus: payload.allowedMenus,
          isEnvAdmin: true,
        }),
      });
      return;
    }

    if (action === 'logout' && method === 'POST') {
      const token = extractBearerToken(req);
      if (token) {
        const payload = verifySessionToken(token);
        if (payload) {
          revokedTokenIds.add(payload.jti);
        }
      }
      res.status(200).json({ ok: true });
      return;
    }

    res.status(404).json({ error: 'Endpoint autentikasi tidak ditemukan.' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
    res.status(500).json({ error: msg });
  }
}
