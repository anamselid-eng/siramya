import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';

export interface AuthSession {
  token: string;
  username: string;
  email: string;
  role: string;
  isEnvAdmin?: boolean;
}

interface LoginViewProps {
  namaGugusDepan: string;
  themeMode: 'dark' | 'light';
  onToggleTheme: (mode: 'dark' | 'light') => void;
  onAuthenticated: (session: AuthSession) => void;
}

interface AuthStatusResponse {
  configured: boolean;
  hasUsers: boolean;
  envAdminEnabled: boolean;
  emailDeliveryConfigured: boolean;
}

type AuthMode = 'login' | 'register' | 'forgot';

const inputClass =
  'w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B] transition-colors';

export const LoginView: React.FC<LoginViewProps> = ({
  namaGugusDepan,
  themeMode,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [emailDeliveryConfigured, setEmailDeliveryConfigured] = useState(true);
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);

  // Register + Email OTP state
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regStep, setRegStep] = useState<'form' | 'otp'>('form');
  const [regOtp, setRegOtp] = useState('');

  // Forgot password + Email OTP state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) throw new Error('status_error');
        const data = (await res.json()) as AuthStatusResponse;
        if (!active) return;
        setEmailDeliveryConfigured(Boolean(data.emailDeliveryConfigured));
        // On first deploy with no users yet, highlight Daftar tab if desired or keep Masuk/Daftar accessible
        if (!data.hasUsers && !data.envAdminEnabled) {
          setAuthMode('register');
        }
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

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  const switchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMsg('');
    setInfoMsg('');
    if (mode === 'forgot' && identifier.trim()) {
      setForgotIdentifier(identifier.trim());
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
        user?: { username: string; email: string; role: string; isEnvAdmin?: boolean };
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
      onAuthenticated({
        token: payload.token,
        username: payload.user.username,
        email: payload.user.email,
        role: payload.user.role,
        isEnvAdmin: payload.user.isEnvAdmin,
      });
    } catch {
      setErrorMsg('Koneksi ke server terputus. Coba beberapa saat lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestRegisterOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanUser = regUsername.trim();
    const cleanEmail = regEmail.trim();

    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUser)) {
      setErrorMsg(
        'Username harus 3–40 karakter (hanya huruf, angka, titik, garis bawah, atau tanda hubung).'
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMsg('Masukkan alamat email yang valid untuk menerima kode OTP.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Kata sandi minimal 6 karakter.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Konfirmasi kata sandi belum cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register-request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, email: cleanEmail }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        cooldownSeconds?: number;
        error?: string;
      };

      if (!res.ok) {
        if (payload.cooldownSeconds) {
          setOtpCooldown(payload.cooldownSeconds);
        }
        setErrorMsg(payload.error || 'Gagal mengirim kode OTP ke email.');
        return;
      }

      setRegStep('otp');
      setOtpCooldown(payload.cooldownSeconds ?? 45);
      setInfoMsg(
        payload.message || `Kode OTP 6 digit telah dikirim ke ${cleanEmail}. Periksa kotak masuk atau spam.`
      );
    } catch {
      setErrorMsg('Gagal terhubung ke server untuk mengirim kode OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRegisterOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanOtp = regOtp.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Masukkan 6 digit kode OTP yang dikirim ke email Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: regUsername.trim(),
          email: regEmail.trim(),
          password: regPassword,
          otp: cleanOtp,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: { username: string; email: string; role: string; isEnvAdmin?: boolean };
        error?: string;
      };

      if (!res.ok || !payload.token || !payload.user) {
        setErrorMsg(payload.error || 'Verifikasi kode OTP gagal.');
        return;
      }

      onAuthenticated({
        token: payload.token,
        username: payload.user.username,
        email: payload.user.email,
        role: payload.user.role,
        isEnvAdmin: payload.user.isEnvAdmin,
      });
    } catch {
      setErrorMsg('Koneksi ke server terputus saat memverifikasi OTP.');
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
        cooldownSeconds?: number;
        error?: string;
      };

      if (!res.ok) {
        if (payload.cooldownSeconds) setOtpCooldown(payload.cooldownSeconds);
        setErrorMsg(payload.error || 'Gagal mengirim OTP reset kata sandi.');
        return;
      }

      setForgotStep('verify');
      setOtpCooldown(45);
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
        user?: { username: string; email: string; role: string; isEnvAdmin?: boolean };
        error?: string;
      };

      if (!res.ok || !payload.token || !payload.user) {
        setErrorMsg(payload.error || 'Reset kata sandi gagal.');
        return;
      }

      onAuthenticated({
        token: payload.token,
        username: payload.user.username,
        email: payload.user.email,
        role: payload.user.role,
        isEnvAdmin: payload.user.isEnvAdmin,
      });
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

      {/* Kartu Login & Daftar */}
      <div className="relative z-10 w-full max-w-md mx-auto my-8">
        <div className="bg-[#1F0B12] rounded-2xl border border-[#3D1A26] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#A61C3C] via-[#800020] to-[#450415] border border-white/20 flex items-center justify-center shadow-lg">
              <svg
                className="w-7 h-7 text-white"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 2C10.5 4.5 9.5 7 10 9.5C7.5 8.5 5 9 3.5 10.5C5.5 11.5 8 11.5 10 11C8.5 13 7.5 15.5 8.5 18C9.5 16 11 14.5 12 13.5C13 14.5 14.5 16 15.5 18C16.5 15.5 15.5 13 14 11C16 11.5 18.5 11.5 20.5 10.5C19 9 16.5 8.5 14 9.5C14.5 7 13.5 4.5 12 2ZM12 15C10.34 15 9 16.34 9 18C9 19.66 10.34 21 12 21C13.66 21 15 19.66 15 18C15 16.34 13.66 15 12 15Z" />
              </svg>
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
                {authMode !== 'forgot' && (
                  <div className="flex rounded-xl bg-[#16070C] p-1 border border-[#4E2231]">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                        authMode === 'login'
                          ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                          : 'text-[#B894A1] hover:text-white'
                      }`}
                    >
                      Masuk
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                        authMode === 'register'
                          ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                          : 'text-[#B894A1] hover:text-white'
                      }`}
                    >
                      Daftar
                    </button>
                  </div>
                )}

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

                {/* TAB 1: MASUK (LOGIN) */}
                {authMode === 'login' && (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-white">Masuk ke Dashboard</h2>
                      <p className="text-xs text-[#B894A1]">
                        Gunakan username atau email beserta kata sandi akun Anda.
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

                    <div className="flex items-center justify-between text-[11px] text-[#B894A1] pt-1">
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="hover:text-white underline"
                      >
                        Lupa password?
                      </button>
                      <button
                        type="button"
                        onClick={() => switchMode('register')}
                        className="text-rose-300 hover:text-rose-200 font-medium"
                      >
                        Belum punya akun? Daftar →
                      </button>
                    </div>
                  </form>
                )}

                {/* TAB 2: DAFTAR + VERIFIKASI OTP EMAIL */}
                {authMode === 'register' && regStep === 'form' && (
                  <form onSubmit={handleRequestRegisterOtp} className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <h2 className="text-base font-semibold text-white">Daftar Akun Baru</h2>
                      </div>
                      <p className="text-xs text-[#B894A1]">
                        Kode OTP 6 digit akan dikirim ke email Anda untuk verifikasi pendaftaran.
                      </p>
                    </div>

                    {!emailDeliveryConfigured && (
                      <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 px-3.5 py-2.5 text-[11px] text-amber-200 leading-relaxed">
                        Catatan Deploy: Layanan email OTP memerlukan variabel{' '}
                        <code className="font-mono">RESEND_API_KEY</code> atau{' '}
                        <code className="font-mono">SMTP_USER</code> +{' '}
                        <code className="font-mono">SMTP_PASS</code> di Environment Variables
                        Vercel / <code className="font-mono">.env</code>.
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reg-username"
                        className="block text-xs font-medium text-[#E5CDD5]"
                      >
                        Username
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-username"
                          type="text"
                          autoComplete="username"
                          required
                          value={regUsername}
                          onChange={(e) => setRegUsername(e.target.value)}
                          placeholder="Contoh: admin_ramya"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reg-email"
                        className="block text-xs font-medium text-[#E5CDD5]"
                      >
                        Email Aktif (Penerima Kode OTP)
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reg-password"
                        className="block text-xs font-medium text-[#E5CDD5]"
                      >
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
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

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reg-confirm-password"
                        className="block text-xs font-medium text-[#E5CDD5]"
                      >
                        Konfirmasi Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Ulangi kata sandi"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-sm font-semibold transition-all"
                    >
                      <Mail className="w-4 h-4" />
                      <span>{submitting ? 'Mengirim Kode OTP...' : 'Kirim Kode OTP ke Email'}</span>
                    </button>
                  </form>
                )}

                {authMode === 'register' && regStep === 'otp' && (
                  <form onSubmit={handleVerifyRegisterOtp} className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                        <h2 className="text-base font-semibold text-white">Verifikasi Kode OTP</h2>
                      </div>
                      <p className="text-xs text-[#B894A1]">
                        Masukkan 6 digit kode OTP yang dikirim ke{' '}
                        <span className="font-semibold text-white">{regEmail}</span>.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reg-otp-input"
                        className="block text-xs font-medium text-[#E5CDD5]"
                      >
                        Kode OTP (6 Digit)
                      </label>
                      <input
                        id="reg-otp-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={regOtp}
                        onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-4 py-3 rounded-lg border border-[#4E2231] bg-[#16070C] text-white text-center font-mono text-2xl tracking-[0.45em] placeholder:text-[#5E3A47] focus:outline-none focus:border-[#C81E4B]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || regOtp.length < 6}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-sm font-semibold transition-all"
                    >
                      <span>{submitting ? 'Memverifikasi OTP...' : 'Verifikasi OTP & Masuk'}</span>
                      {!submitting && <ArrowRight className="w-4 h-4" />}
                    </button>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRegStep('form');
                          setRegOtp('');
                          setErrorMsg('');
                        }}
                        className="inline-flex items-center gap-1 text-[#B894A1] hover:text-white"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Ubah Email</span>
                      </button>

                      <button
                        type="button"
                        disabled={otpCooldown > 0 || submitting}
                        onClick={() => handleRequestRegisterOtp()}
                        className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 disabled:opacity-50 font-medium"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>
                          {otpCooldown > 0 ? `Kirim Ulang (${otpCooldown}d)` : 'Kirim Ulang OTP'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* TAB 3: LUPA KATA SANDI VIA EMAIL OTP */}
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
        SIPRAMYA · Sistem Administrasi & Manajemen Gugus Depan
      </footer>
    </div>
  );
};
