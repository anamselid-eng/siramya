import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Shield,
  Sun,
  User,
} from 'lucide-react';
import { AccountType, ManagedMenuId, UserPermissions } from '../../types/sipramuka';
import { normalizeAccountType, resolveAllowedMenus } from '../../utils/accessControl';

export interface AuthSession {
  id?: string;
  token: string;
  username: string;
  email: string;
  role: string;
  accountType: AccountType;
  permissions: UserPermissions;
  allowedMenus: ManagedMenuId[];
  isEnvAdmin?: boolean;
}

interface LoginViewProps {
  namaGugusDepan: string;
  themeMode: 'dark' | 'light';
  onToggleTheme: (mode: 'dark' | 'light') => void;
  onAuthenticated: (session: AuthSession) => void;
}

type AuthMode = 'login' | 'forgot';

const inputClass =
  'w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B] transition-colors';

interface AuthApiUserPayload {
  id?: string;
  username: string;
  email: string;
  role: string;
  accountType?: AccountType;
  permissions?: UserPermissions;
  allowedMenus?: ManagedMenuId[];
  isEnvAdmin?: boolean;
}

function mapUserPayloadToSession(token: string, user: AuthApiUserPayload): AuthSession {
  const accountType = normalizeAccountType(user.accountType);
  const permissions: UserPermissions =
    accountType === 'admin_utama'
      ? { canCreate: true, canEdit: true, canDelete: true }
      : {
          canCreate: user.permissions?.canCreate ?? true,
          canEdit: Boolean(user.permissions?.canEdit ?? false),
          canDelete: Boolean(user.permissions?.canDelete ?? false),
        };
  const allowedMenus = resolveAllowedMenus(accountType, user.allowedMenus);
  return {
    id: user.id,
    token,
    username: user.username,
    email: user.email,
    role: user.role,
    accountType,
    permissions,
    allowedMenus,
    isEnvAdmin: user.isEnvAdmin,
  };
}

export const LoginView: React.FC<LoginViewProps> = ({
  namaGugusDepan,
  themeMode,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);

  // Forgot password + Email OTP state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) throw new Error('status_error');
        await res.json();
      } catch {
        if (!active) return;
        setErrorMsg('Layanan autentikasi sedang tidak terjangkau. Muat ulang halaman.');
      } finally {
        if (active) setStatusLoading(false);
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const switchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMsg('');
    setInfoMsg('');
    if (mode === 'forgot') {
      setForgotStep('request');
      if (identifier.trim()) {
        setForgotIdentifier(identifier.trim());
      }
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier || !loginPassword) {
      setErrorMsg('Username/email dan kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanIdentifier, password: loginPassword }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthApiUserPayload;
        error?: string;
      };

      if (!res.ok || !payload.token || !payload.user) {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        setErrorMsg(
          payload.error || `Username/email atau kata sandi salah. (Percobaan ke-${nextAttempts})`
        );
        return;
      }

      setFailedAttempts(0);
      onAuthenticated(mapUserPayloadToSession(payload.token, payload.user));
    } catch {
      setErrorMsg('Koneksi ke server terputus. Coba beberapa saat lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanId = forgotIdentifier.trim();
    if (!cleanId) {
      setErrorMsg('Masukkan username atau email akun Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(payload.error || 'Gagal mengirim OTP reset kata sandi.');
        return;
      }

      setForgotStep('verify');
      setInfoMsg(
        payload.message || 'Kode OTP reset kata sandi telah dikirim ke email terdaftar.'
      );
    } catch {
      setErrorMsg('Koneksi ke server terputus.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanOtp = forgotOtp.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Masukkan 6 digit kode OTP dari email.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: forgotIdentifier.trim(),
          otp: cleanOtp,
          newPassword: forgotNewPassword,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthApiUserPayload;
        error?: string;
      };

      if (!res.ok || !payload.token || !payload.user) {
        setErrorMsg(payload.error || 'Reset kata sandi gagal.');
        return;
      }

      onAuthenticated(mapUserPayloadToSession(payload.token, payload.user));
    } catch {
      setErrorMsg('Koneksi ke server terputus.');
    } finally {
      setSubmitting(false);
    }
  };

  const isLight = themeMode === 'light';

  return (
    <div className="relative min-h-screen w-full overflow-y-auto app-glass-canvas text-[#F8EEF1] flex flex-col justify-between p-4 sm:p-6">
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden no-print"
        aria-hidden="true"
      >
        <div className="glass-orb glass-orb-1" />
        <div className="glass-orb glass-orb-2" />
        <div className="glass-orb glass-orb-3" />
      </div>

      {/* Baris atas: toggle mode Gelap / Terang */}
      <div className="relative z-10 flex justify-end max-w-6xl w-full mx-auto">
        <button
          type="button"
          onClick={() => onToggleTheme(isLight ? 'dark' : 'light')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#1F0B12] border border-[#3D1A26] hover:border-[#5E283B] text-xs font-medium text-[#DFC7CF] hover:text-white transition-colors"
        >
          {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          <span>{isLight ? 'Mode Gelap' : 'Mode Terang'}</span>
        </button>
      </div>

      {/* Kartu Login (Khusus Akun Terdaftar) */}
      <div className="relative z-10 w-full max-w-md mx-auto my-8">
        <div className="bg-[#1F0B12] rounded-2xl border border-[#3D1A26] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="h-14 flex items-center justify-center">
              <img
                src="/assets/aistudio/1000128264_5cde1fc09840105519ee673702877afc-17_5_2025__00.48.56_20261204_204123_0000_8660ed1a.png"
                alt="Logo Ramya Ratgata Selaawi"
                className={`h-14 w-auto max-w-[200px] object-contain transition-[filter] duration-200 ${
                  !isLight ? 'brightness-0 invert' : ''
                }`}
              />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white">SIPRAMYA</h1>
              <p className="text-xs text-[#B894A1] mt-1">
                Sistem Informasi Manajemen Organisasi Gerakan Pramuka
              </p>
              <p className="text-[11px] font-medium text-rose-300 mt-0.5">{namaGugusDepan}</p>
            </div>
          </div>

          <div className="border-t border-[#331520] pt-5">
            {statusLoading ? (
              <div className="space-y-3 py-4">
                <div className="h-4 w-40 rounded bg-[#2C101A] animate-pulse" />
                <div className="h-10 w-full rounded-lg bg-[#16070C] animate-pulse" />
                <div className="h-10 w-full rounded-lg bg-[#16070C] animate-pulse" />
                <div className="h-10 w-full rounded-lg bg-[#2C101A] animate-pulse" />
              </div>
            ) : (
              <div className="space-y-4">
                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-700/50 bg-[#2E0A12] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-200"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-600/40 bg-emerald-950/35 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-emerald-200"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {/* MASUK (LOGIN) */}
                {authMode === 'login' && (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-white">Masuk ke Dashboard</h2>
                      <p className="text-xs text-[#B894A1]">
                        Masuk sebagai Admin Utama, Pengelola Data Administrasi, atau Pengelola Data Keuangan.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="login-identifier"
                        className="block text-xs font-medium text-[#E5CDD5]"
                      >
                        Username atau Email
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-identifier"
                          type="text"
                          autoComplete="username"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="username atau email@domain.com"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-medium text-[#E5CDD5]"
                        >
                          Kata Sandi
                        </label>
                        {failedAttempts >= 2 && (
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-[11px] text-rose-300 hover:text-rose-200 underline font-medium"
                          >
                            Lupa Kata Sandi?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className={`${inputClass} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9C7683] hover:text-white transition-colors"
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-sm font-semibold transition-all"
                    >
                      <span>{submitting ? 'Memverifikasi...' : 'Masuk ke Dashboard'}</span>
                      {!submitting && <ArrowRight className="w-4 h-4" />}
                    </button>

                    <div className="flex items-center justify-between gap-3 text-[11px] text-[#B894A1] pt-1">
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="hover:text-white underline shrink-0"
                      >
                        Lupa password?
                      </button>
                      <span className="inline-flex items-center gap-1 text-[#9C7683] text-right">
                        <Shield className="w-3 h-3 shrink-0 text-rose-300" />
                        <span>Akun dibuat oleh Admin Utama</span>
                      </span>
                    </div>
                  </form>
                )}

                {/* LUPA KATA SANDI VIA EMAIL OTP */}
                {authMode === 'forgot' && (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="inline-flex items-center gap-1.5 text-xs text-[#B894A1] hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Kembali ke Halaman Masuk</span>
                    </button>

                    {forgotStep === 'request' ? (
                      <form onSubmit={handleRequestForgotOtp} className="space-y-4">
                        <div className="space-y-1">
                          <h2 className="text-base font-semibold text-white">Reset Kata Sandi</h2>
                          <p className="text-xs text-[#B894A1]">
                            Masukkan username atau email akun terdaftar untuk menerima kode OTP reset.
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="forgot-identifier"
                            className="block text-xs font-medium text-[#E5CDD5]"
                          >
                            Username atau Email
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="forgot-identifier"
                              type="text"
                              required
                              value={forgotIdentifier}
                              onChange={(e) => setForgotIdentifier(e.target.value)}
                              placeholder="username atau email@domain.com"
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-sm font-semibold"
                        >
                          <span>{submitting ? 'Mengirim OTP...' : 'Kirim Kode OTP Reset'}</span>
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleConfirmForgotReset} className="space-y-4">
                        <div className="space-y-1">
                          <h2 className="text-base font-semibold text-white">
                            Masukkan OTP & Kata Sandi Baru
                          </h2>
                          <p className="text-xs text-[#B894A1]">
                            Periksa email akun <span className="text-white">{forgotIdentifier}</span>{' '}
                            untuk kode OTP 6 digit.
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="forgot-otp"
                            className="block text-xs font-medium text-[#E5CDD5]"
                          >
                            Kode OTP (6 Digit)
                          </label>
                          <input
                            id="forgot-otp"
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            value={forgotOtp}
                            onChange={(e) =>
                              setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder="000000"
                            className="w-full px-4 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-white text-center font-mono text-xl tracking-[0.4em] focus:outline-none focus:border-[#C81E4B]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="forgot-new-password"
                            className="block text-xs font-medium text-[#E5CDD5]"
                          >
                            Kata Sandi Baru
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="forgot-new-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              value={forgotNewPassword}
                              onChange={(e) => setForgotNewPassword(e.target.value)}
                              placeholder="Minimal 6 karakter"
                              className={`${inputClass} pr-10`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9C7683] hover:text-white"
                            >
                              {showPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-sm font-semibold"
                        >
                          <span>
                            {submitting ? 'Menyimpan Sandi...' : 'Simpan Kata Sandi & Masuk'}
                          </span>
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className="relative z-10 text-center text-[11px] text-[#9C7683] pb-2">
        © 2026 Anamsel Creative Studio. All rights reserved.
      </footer>
    </div>
  );
};
