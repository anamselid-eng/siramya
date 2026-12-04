import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';

export interface AuthSession {
  token: string;
  username: string;
  role: string;
}

interface LoginViewProps {
  namaGugusDepan: string;
  themeMode: 'dark' | 'light';
  onToggleTheme: (mode: 'dark' | 'light') => void;
  onAuthenticated: (session: AuthSession) => void;
}

interface AuthStatusResponse {
  configured: boolean;
  mode: 'env' | 'claimed' | 'setup';
  usernameHint?: string;
}

const inputClass =
  'w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B] transition-colors';

export const LoginView: React.FC<LoginViewProps> = ({
  namaGugusDepan,
  themeMode,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [isSetupMode, setIsSetupMode] = useState(false);
  const [isRegisterTab, setIsRegisterTab] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) throw new Error('status_error');
        const data = (await res.json()) as AuthStatusResponse;
        if (!active) return;
        const notConfigured = !data.configured;
        setIsSetupMode(notConfigured);
        setIsRegisterTab(notConfigured);
        if (data.usernameHint) {
          setUsername(data.usernameHint);
        }
      } catch {
        if (!active) return;
        setIsSetupMode(false);
        setIsRegisterTab(false);
        setErrorMsg('Layanan autentikasi sedang tidak terjangkau. Muat ulang halaman.');
      } finally {
        if (active) setStatusLoading(false);
      }
    };
    checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [resetting, setResetting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanUser = username.trim();
    if (!cleanUser) {
      setErrorMsg('Username atau email wajib diisi.');
      return;
    }
    if (!password) {
      setErrorMsg('Kata sandi wajib diisi.');
      return;
    }

    if (isRegisterTab) {
      if (cleanUser.length < 3) {
        setErrorMsg('Username atau email minimal 3 karakter.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Kata sandi minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi kata sandi belum cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = isRegisterTab ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: { username: string; role: string };
        error?: string;
      };

      if (!res.ok || !payload.token || !payload.user) {
        if (res.status === 409 && isRegisterTab) {
          setIsRegisterTab(false);
          setIsSetupMode(false);
        }
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        setErrorMsg(
          payload.error ||
            `Username atau kata sandi salah. (Percobaan ke-${nextAttempts})`
        );
        return;
      }

      setFailedAttempts(0);
      onAuthenticated({
        token: payload.token,
        username: payload.user.username,
        role: payload.user.role,
      });
    } catch {
      setErrorMsg('Koneksi ke server terputus. Coba beberapa saat lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!window.confirm('Yakin ingin mereset kredensial admin? Anda akan diarahkan untuk membuat akun baru.')) {
      return;
    }
    setResetting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/reset-admin', { method: 'POST' });
      if (!res.ok) throw new Error('gagal reset');
      setIsSetupMode(true);
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setFailedAttempts(0);
      setErrorMsg('Akun berhasil direset. Silakan buat akun admin baru di bawah.');
    } catch {
      setErrorMsg('Gagal mereset akun. Coba muat ulang halaman.');
    } finally {
      setResetting(false);
    }
  };

  const isLight = themeMode === 'light';

  return (
    <div className="relative min-h-screen w-full overflow-y-auto app-glass-canvas text-[#F8EEF1] flex flex-col justify-between p-4 sm:p-6">
      {/* Latar cahaya ambient glassmorphism */}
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

      {/* Kartu Login Glassmorphism */}
      <div className="relative z-10 w-full max-w-md mx-auto my-8">
        <div className="bg-[#1F0B12] rounded-2xl border border-[#3D1A26] p-6 sm:p-8 space-y-6">
          {/* Brand Header */}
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
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Menu Tab: Masuk vs Buat Username & Sandi */}
                <div className="flex rounded-xl bg-[#16070C] p-1 border border-[#4E2231] mb-2">
                  <button
                    type="button"
                    onClick={() => setIsRegisterTab(false)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                      !isRegisterTab
                        ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                        : 'text-[#B894A1] hover:text-white'
                    }`}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRegisterTab(true)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                      isRegisterTab
                        ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                        : 'text-[#B894A1] hover:text-white'
                    }`}
                  >
                    Buat Username & Sandi
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {isRegisterTab && <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />}
                    <h2 className="text-base font-semibold text-white">
                      {isRegisterTab ? 'Buat Username & Kata Sandi Baru' : 'Masuk ke Dashboard'}
                    </h2>
                  </div>
                  <p className="text-xs text-[#B894A1]">
                    {isRegisterTab
                      ? 'Daftarkan username dan kata sandi pengelola untuk akses admin SIPRAMYA.'
                      : 'Masukkan username/email dan kata sandi akun pengelola.'}
                  </p>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-700/50 bg-[#2E0A12] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-200"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-[#E5CDD5]"
                  >
                    Username / Email Pengelola
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Contoh: admin@sipramya.id"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-[#E5CDD5]"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isRegisterTab ? 'new-password' : 'current-password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isRegisterTab ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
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

                {isRegisterTab && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-confirm-password"
                      className="block text-xs font-medium text-[#E5CDD5]"
                    >
                      Konfirmasi Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#9C7683] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-sm font-semibold transition-all"
                >
                  <span>
                    {submitting
                      ? 'Memverifikasi...'
                      : isRegisterTab
                        ? 'Buat Akun & Masuk'
                        : 'Masuk ke Dashboard'}
                  </span>
                  {!submitting && <ArrowRight className="w-4 h-4" />}
                </button>

                {failedAttempts >= 2 && !isRegisterTab && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={resetting}
                      className="text-xs text-rose-300 hover:text-rose-200 underline font-medium transition-colors"
                    >
                      {resetting ? 'Mereset akun...' : 'Lupa kata sandi? Reset akun admin'}
                    </button>
                  </div>
                )}
              </form>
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
