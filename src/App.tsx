/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CommandSearchModal } from './components/CommandSearchModal';
import { Header } from './components/Header';
import { KtaInfoPopupModal } from './components/KtaInfoPopupModal';
import { PusatBantuanModal } from './components/PusatBantuanModal';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { AgendaView, UpdateAuthAccountPayload } from './components/views/AgendaView';
import { DashboardView } from './components/views/DashboardView';
import { InventarisView } from './components/views/InventarisView';
import { KarierView } from './components/views/KarierView';
import { KeanggotaanView } from './components/views/KeanggotaanView';
import { KepengurusanView } from './components/views/KepengurusanView';
import { AuthSession, LoginView } from './components/views/LoginView';
import { useSipramukaStore } from './store/useSipramukaStore';
import { CheckInResult, MenuId, SubmenuId } from './types/sipramuka';
import { findKtaProfileByCode, parseQrCodePayload } from './utils/ktaQrUtils';

export default function App() {
  const {
    data,
    toasts,
    isSyncing,
    isInitialLoading,
    firestoreError,
    addToast,
    dismissToast,
    addPengurus,
    updatePengurus,
    deletePengurus,
    addPembina,
    updatePembina,
    deletePembina,
    addOrganisasi,
    updateOrganisasi,
    deleteOrganisasi,
    addAnggota,
    updateAnggota,
    deleteAnggota,
    addPartisipanKarier,
    updatePartisipanKarier,
    deletePartisipanKarier,
    addInventaris,
    updateInventaris,
    inspectInventaris,
    deleteInventaris,
    addKategori,
    deleteKategori,
    addAgenda,
    updateAgenda,
    deleteAgenda,
    addPesertaAgenda,
    deletePesertaAgenda,
    checkInByTicketCode,
    undoCheckIn,
    updatePengaturan,
    importFullBackup,
    resetToSeedData,
    syncWithGasEndpoint,
  } = useSipramukaStore();

  // Session token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);

  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [pendingKtaLinkCode, setPendingKtaLinkCode] = useState<string | null>(null);
  const [pendingCheckInLinkCode, setPendingCheckInLinkCode] = useState<string | null>(null);
  const [ktaPopupState, setKtaPopupState] = useState<{ code: string; scannedAt?: string } | null>(
    null
  );

  const [activeMenu, setActiveMenu] = useState<MenuId>('dashboard');
  const [activeSubmenu, setActiveSubmenu] = useState<SubmenuId>('ringkasan');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [initialCheckInResult, setInitialCheckInResult] = useState<CheckInResult | null>(null);
  const handledDeepLinkRef = useRef(false);
  const [expandedMenus, setExpandedMenus] = useState<Record<MenuId, boolean>>({
    dashboard: false,
    kepengurusan: true,
    keanggotaan: true,
    karier: true,
    inventaris: false,
    agenda: false,
  });

  const openKtaPopup = useCallback((rawCode: string, scannedAt?: string) => {
    const parsed = parseQrCodePayload(rawCode);
    const resolvedCode = (parsed.code || rawCode).trim();
    if (!resolvedCode) return;
    setKtaPopupState({
      code: resolvedCode,
      scannedAt:
        scannedAt ||
        new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(new Date()),
    });
  }, []);

  // Capture ?kta= or ?checkin= deep links once on startup
  useEffect(() => {
    if (handledDeepLinkRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const ktaCode = params.get('kta');
    const checkInCode =
      params.get('checkin') || params.get('nta') || params.get('code') || params.get('token');

    if (ktaCode && ktaCode.trim()) {
      handledDeepLinkRef.current = true;
      setPendingKtaLinkCode(ktaCode.trim());
      window.history.replaceState({}, '', window.location.pathname);
    } else if (checkInCode && checkInCode.trim()) {
      handledDeepLinkRef.current = true;
      setPendingCheckInLinkCode(checkInCode.trim());
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Open ?kta= QR Info Popup immediately once Firestore data finishes loading
  useEffect(() => {
    if (isInitialLoading || !pendingKtaLinkCode) return;
    openKtaPopup(pendingKtaLinkCode);
    setPendingKtaLinkCode(null);
  }, [isInitialLoading, pendingKtaLinkCode, openKtaPopup]);

  // Handle ?checkin= deep link once authenticated and Firestore data is ready
  useEffect(() => {
    if (!authSession || isInitialLoading || !pendingCheckInLinkCode) return;
    setActiveMenu('agenda');
    setActiveSubmenu('cek-in-qr');
    setExpandedMenus((prev) => ({ ...prev, agenda: true }));
    const result = checkInByTicketCode(pendingCheckInLinkCode);
    setInitialCheckInResult(result);
    openKtaPopup(result.nta || pendingCheckInLinkCode, result.waktu);
    setPendingCheckInLinkCode(null);
  }, [authSession, isInitialLoading, pendingCheckInLinkCode, checkInByTicketCode, openKtaPopup]);

  useEffect(() => {
    const mode = data.pengaturanAgenda.themeMode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = mode;
  }, [data.pengaturanAgenda.themeMode]);

  useEffect(() => {
    if (!authSession) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authSession]);

  const resolvedKtaProfile = useMemo(() => {
    if (!ktaPopupState) return null;
    return findKtaProfileByCode(data, ktaPopupState.code);
  }, [data, ktaPopupState]);

  const handleToggleSection = (menuId: MenuId) => {
    setExpandedMenus((prev) => ({
      ...prev,
      [menuId]: !prev[menuId],
    }));
  };

  const handleNavigate = (menuId: MenuId, submenuId: SubmenuId) => {
    setActiveMenu(menuId);
    setActiveSubmenu(submenuId);
    setExpandedMenus((prev) => ({ ...prev, [menuId]: true }));
    setIsMobileSidebarOpen(false);
  };

  const handleToggleSidebar = () => {
    if (window.innerWidth < 1024) {
      setIsMobileSidebarOpen((prev) => !prev);
    } else {
      setIsDesktopSidebarCollapsed((prev) => !prev);
    }
  };

  const handleLogout = useCallback(async () => {
    const token = authSession?.token;
    setAuthSession(null);
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    addToast('Anda telah keluar dari dashboard.', 'info');
  }, [authSession, addToast]);

  const handleUpdateAuthAccount = useCallback(
    async (payload: UpdateAuthAccountPayload): Promise<{ ok: boolean; error?: string }> => {
      if (!authSession) {
        return { ok: false, error: 'Sesi login tidak ditemukan.' };
      }
      try {
        const res = await fetch('/api/auth/update-account', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authSession.token}`,
          },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          token?: string;
          user?: { username: string; email: string; role: string; isEnvAdmin?: boolean };
          error?: string;
        };

        if (!res.ok || !json.token || !json.user) {
          return { ok: false, error: json.error || 'Gagal memperbarui akun.' };
        }

        setAuthSession({
          token: json.token,
          username: json.user.username,
          email: json.user.email,
          role: json.user.role,
          isEnvAdmin: json.user.isEnvAdmin,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Koneksi ke server terputus.' };
      }
    },
    [authSession]
  );

  if (isInitialLoading) {
    return (
      <div className="relative min-h-screen w-full app-glass-canvas text-[#F8EEF1] flex items-center justify-center p-6">
        <div
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden no-print"
          aria-hidden="true"
        >
          <div className="glass-orb glass-orb-1" />
          <div className="glass-orb glass-orb-2" />
          <div className="glass-orb glass-orb-3" />
        </div>
        <div className="relative z-10 bg-[#1F0B12] border border-[#3D1A26] rounded-2xl px-8 py-7 text-center space-y-3 max-w-sm w-full">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-rose-500/30 border-t-rose-400 animate-spin" />
          <h2 className="text-sm font-semibold text-white">Menghubungkan Cloud Firestore</h2>
          <p className="text-xs text-[#B894A1]">
            Memuat data pengurus, keanggotaan, inventaris, dan agenda secara real-time...
          </p>
        </div>
      </div>
    );
  }

  if (!authSession) {
    return (
      <>
        <LoginView
          namaGugusDepan={data.pengaturanAgenda.namaGugusDepan}
          themeMode={data.pengaturanAgenda.themeMode === 'light' ? 'light' : 'dark'}
          onToggleTheme={(mode) => updatePengaturan({ themeMode: mode })}
          onAuthenticated={(session) => {
            setAuthSession(session);
            addToast(`Selamat datang, ${session.username}!`, 'success');
          }}
        />
        <KtaInfoPopupModal
          isOpen={Boolean(ktaPopupState)}
          scannedCode={ktaPopupState?.code ?? null}
          profile={resolvedKtaProfile}
          scannedAtLabel={ktaPopupState?.scannedAt}
          onClose={() => setKtaPopupState(null)}
          onNotify={addToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="relative flex h-screen overflow-hidden app-glass-canvas text-[#F8EEF1]">
      {/* Latar cahaya ambient halus untuk efek kedalaman glassmorphism */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden no-print"
        aria-hidden="true"
      >
        <div className="glass-orb glass-orb-1" />
        <div className="glass-orb glass-orb-2" />
        <div className="glass-orb glass-orb-3" />
      </div>

      <Sidebar
        activeMenu={activeMenu}
        activeSubmenu={activeSubmenu}
        expandedMenus={expandedMenus}
        isOpenMobile={isMobileSidebarOpen}
        isCollapsedDesktop={isDesktopSidebarCollapsed}
        adminName={authSession.username || data.pengaturanAgenda.namaAdmin}
        adminRole={authSession.role || data.pengaturanAgenda.jabatanAdmin}
        onToggleSection={handleToggleSection}
        onNavigate={handleNavigate}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenHelp={() => setIsHelpOpen(true)}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onLogout={handleLogout}
      />

      <div className="relative z-10 flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          activeMenu={activeMenu}
          activeSubmenu={activeSubmenu}
          data={data}
          isSyncing={isSyncing}
          onToggleSidebar={handleToggleSidebar}
          onSync={() => syncWithGasEndpoint()}
          onNavigate={handleNavigate}
          onOpenHelp={() => setIsHelpOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-[1280px] mx-auto">
            {activeMenu === 'dashboard' && (
              <DashboardView
                activeSubmenu={activeSubmenu}
                data={data}
                onNavigate={handleNavigate}
                onSync={() => syncWithGasEndpoint()}
              />
            )}

            {activeMenu === 'kepengurusan' && (
              <KepengurusanView
                activeSubmenu={activeSubmenu}
                data={data}
                onAddPengurus={addPengurus}
                onUpdatePengurus={updatePengurus}
                onDeletePengurus={deletePengurus}
                onAddPembina={addPembina}
                onUpdatePembina={updatePembina}
                onDeletePembina={deletePembina}
                onAddOrganisasi={addOrganisasi}
                onUpdateOrganisasi={updateOrganisasi}
                onDeleteOrganisasi={deleteOrganisasi}
                onPreviewQrScan={(nta) => openKtaPopup(nta)}
                onNotify={addToast}
              />
            )}

            {activeMenu === 'keanggotaan' && (
              <KeanggotaanView
                activeSubmenu={activeSubmenu}
                data={data}
                onAddAnggota={addAnggota}
                onUpdateAnggota={updateAnggota}
                onDeleteAnggota={deleteAnggota}
                onPreviewQrScan={(nta) => openKtaPopup(nta)}
                onNotify={addToast}
              />
            )}

            {activeMenu === 'karier' && (
              <KarierView
                data={data}
                onAddPartisipan={addPartisipanKarier}
                onUpdatePartisipan={updatePartisipanKarier}
                onDeletePartisipan={deletePartisipanKarier}
              />
            )}

            {activeMenu === 'inventaris' && (
              <InventarisView
                activeSubmenu={activeSubmenu}
                data={data}
                onAddInventaris={addInventaris}
                onUpdateInventaris={updateInventaris}
                onInspectInventaris={inspectInventaris}
                onDeleteInventaris={deleteInventaris}
                onAddKategori={addKategori}
                onDeleteKategori={deleteKategori}
              />
            )}

            {activeMenu === 'agenda' && (
              <AgendaView
                activeSubmenu={activeSubmenu}
                data={data}
                initialCheckInResult={initialCheckInResult}
                isSyncing={isSyncing}
                firestoreError={firestoreError}
                authToken={authSession.token}
                authUser={{
                  username: authSession.username,
                  email: authSession.email,
                  role: authSession.role,
                  isEnvAdmin: authSession.isEnvAdmin,
                }}
                onNavigate={handleNavigate}
                onAddAgenda={addAgenda}
                onUpdateAgenda={updateAgenda}
                onDeleteAgenda={deleteAgenda}
                onAddPeserta={addPesertaAgenda}
                onDeletePeserta={deletePesertaAgenda}
                onCheckInByCode={checkInByTicketCode}
                onUndoCheckIn={undoCheckIn}
                onOpenKtaPopup={openKtaPopup}
                onUpdatePengaturan={updatePengaturan}
                onImportBackup={importFullBackup}
                onResetSeed={resetToSeedData}
                onSyncGas={syncWithGasEndpoint}
                onUpdateAuthAccount={handleUpdateAuthAccount}
                onNotify={addToast}
              />
            )}
          </div>
        </main>
      </div>

      <CommandSearchModal
        isOpen={isSearchOpen}
        data={data}
        onClose={() => setIsSearchOpen(false)}
        onNavigate={handleNavigate}
        onOpenHelp={() => setIsHelpOpen(true)}
      />

      <PusatBantuanModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        onNavigate={handleNavigate}
      />

      <KtaInfoPopupModal
        isOpen={Boolean(ktaPopupState)}
        scannedCode={ktaPopupState?.code ?? null}
        profile={resolvedKtaProfile}
        scannedAtLabel={ktaPopupState?.scannedAt}
        onClose={() => setKtaPopupState(null)}
        onNotify={addToast}
        onCheckIn={(nta) => {
          checkInByTicketCode(nta);
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
