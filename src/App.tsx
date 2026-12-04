/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { CommandSearchModal } from './components/CommandSearchModal';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { AgendaView } from './components/views/AgendaView';
import { DashboardView } from './components/views/DashboardView';
import { InventarisView } from './components/views/InventarisView';
import { KarierView } from './components/views/KarierView';
import { KeanggotaanView } from './components/views/KeanggotaanView';
import { KepengurusanView } from './components/views/KepengurusanView';
import { AuthSession, LoginView } from './components/views/LoginView';
import { useSipramukaStore } from './store/useSipramukaStore';
import { CheckInResult, MenuId, SubmenuId } from './types/sipramuka';

export default function App() {
  const {
    data,
    toasts,
    isSyncing,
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

  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [pendingDeepLinkCode, setPendingDeepLinkCode] = useState<string | null>(null);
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

  useEffect(() => {
    if (handledDeepLinkRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const code =
      params.get('checkin') || params.get('nta') || params.get('code') || params.get('token');
    if (code && code.trim()) {
      handledDeepLinkRef.current = true;
      setPendingDeepLinkCode(code.trim());
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!authSession || !pendingDeepLinkCode) return;
    setActiveMenu('agenda');
    setActiveSubmenu('cek-in-qr');
    setExpandedMenus((prev) => ({ ...prev, agenda: true }));
    const result = checkInByTicketCode(pendingDeepLinkCode);
    setInitialCheckInResult(result);
    setPendingDeepLinkCode(null);
  }, [authSession, pendingDeepLinkCode, checkInByTicketCode]);

  useEffect(() => {
    const mode = data.pengaturanAgenda.themeMode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = mode;
  }, [data.pengaturanAgenda.themeMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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

  useEffect(() => {
    const token = localStorage.getItem('sipramya_token');
    if (!token) return;
    fetch('/api/auth/session', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((payload) => {
        if (payload.authenticated && payload.user) {
          setAuthSession({
            token,
            username: payload.user.username,
            role: payload.user.role,
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleAuthenticated = (session: AuthSession) => {
    localStorage.setItem('sipramya_token', session.token);
    setAuthSession(session);
    addToast('Berhasil masuk ke Dashboard SIPRAMYA.', 'success');
  };

  const handleLogout = async () => {
    const token = authSession?.token;
    localStorage.removeItem('sipramya_token');
    setAuthSession(null);
    setIsMobileSidebarOpen(false);
    setIsSearchOpen(false);
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network error during logout cleanup
      }
    }
    addToast('Anda telah keluar dari sesi dashboard.', 'info');
  };

  if (!authSession) {
    return (
      <LoginView
        namaGugusDepan={data.pengaturanAgenda.namaGugusDepan}
        themeMode={data.pengaturanAgenda.themeMode === 'light' ? 'light' : 'dark'}
        onToggleTheme={(mode) => updatePengaturan({ themeMode: mode })}
        onAuthenticated={handleAuthenticated}
      />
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
        adminName={data.pengaturanAgenda.namaAdmin}
        adminRole={data.pengaturanAgenda.jabatanAdmin}
        onToggleSection={handleToggleSection}
        onNavigate={handleNavigate}
        onOpenSearch={() => setIsSearchOpen(true)}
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
                onNavigate={handleNavigate}
                onAddAgenda={addAgenda}
                onUpdateAgenda={updateAgenda}
                onDeleteAgenda={deleteAgenda}
                onAddPeserta={addPesertaAgenda}
                onDeletePeserta={deletePesertaAgenda}
                onCheckInByCode={checkInByTicketCode}
                onUndoCheckIn={undoCheckIn}
                onUpdatePengaturan={updatePengaturan}
                onImportBackup={importFullBackup}
                onResetSeed={resetToSeedData}
                onSyncGas={syncWithGasEndpoint}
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
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
