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
import { AdministrasiView } from './components/views/AdministrasiView';
import { AgendaView, UpdateAuthAccountPayload } from './components/views/AgendaView';
import { DashboardView } from './components/views/DashboardView';
import { InventarisView } from './components/views/InventarisView';
import { KeanggotaanView } from './components/views/KeanggotaanView';
import { KepengurusanView } from './components/views/KepengurusanView';
import { KeuanganView } from './components/views/KeuanganView';
import { AuthSession, LoginView } from './components/views/LoginView';
import { OrganisasiView } from './components/views/OrganisasiView';
import { PengembanganView } from './components/views/PengembanganView';
import { useSipramukaStore } from './store/useSipramukaStore';
import {
  AccountType,
  CheckInResult,
  ManagedMenuId,
  MenuId,
  SubmenuId,
  UserPermissions,
} from './types/sipramuka';
import {
  ACCOUNT_TYPE_LABELS,
  areMenuListsEqual,
  canAccessMenu,
  getDefaultRouteForUser,
  normalizeAccountType,
  resolveAllowedMenus,
} from './utils/accessControl';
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
    addPasbaraAngkatan,
    updatePasbaraAngkatan,
    deletePasbaraAngkatan,
    addAnggota,
    updateAnggota,
    deleteAnggota,
    addPartisipanKarier,
    updatePartisipanKarier,
    deletePartisipanKarier,
    addDiklat,
    updateDiklat,
    deleteDiklat,
    addInventaris,
    updateInventaris,
    inspectInventaris,
    deleteInventaris,
    addKategori,
    deleteKategori,
    addPeminjamanInventaris,
    updatePeminjamanInventaris,
    deletePeminjamanInventaris,
    addAgenda,
    updateAgenda,
    deleteAgenda,
    addPesertaAgenda,
    deletePesertaAgenda,
    addSurat,
    updateSurat,
    deleteSurat,
    addDokumenKegiatan,
    updateDokumenKegiatan,
    deleteDokumenKegiatan,
    addNotulensi,
    updateNotulensi,
    deleteNotulensi,
    addIuranAnggota,
    updateIuranAnggota,
    deleteIuranAnggota,
    addAnggaranKegiatan,
    updateAnggaranKegiatan,
    deleteAnggaranKegiatan,
    addTransaksiKeuangan,
    updateTransaksiKeuangan,
    deleteTransaksiKeuangan,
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
    organisasi: true,
    keanggotaan: true,
    pengembangan: true,
    inventaris: false,
    agenda: false,
    administrasi: true,
    keuangan: false,
    karier: true,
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
    if (canAccessMenu(authSession.accountType, authSession.allowedMenus, 'agenda', 'cek-in-qr')) {
      setActiveMenu('agenda');
      setActiveSubmenu('cek-in-qr');
      setExpandedMenus((prev) => ({ ...prev, agenda: true }));
      const result = checkInByTicketCode(pendingCheckInLinkCode);
      setInitialCheckInResult(result);
      openKtaPopup(result.nta || pendingCheckInLinkCode, result.waktu);
    } else {
      addToast('Menu Agenda tidak tersedia untuk hak akses akun Anda.', 'error');
    }
    setPendingCheckInLinkCode(null);
  }, [authSession, isInitialLoading, pendingCheckInLinkCode, checkInByTicketCode, openKtaPopup, addToast]);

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
    if (
      authSession &&
      !canAccessMenu(authSession.accountType, authSession.allowedMenus, menuId, submenuId)
    ) {
      addToast('Akses ditolak: menu tersebut tidak tersedia untuk akun Anda.', 'error');
      return;
    }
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
          user?: {
            id?: string;
            username: string;
            email: string;
            role: string;
            accountType?: AccountType;
            permissions?: UserPermissions;
            allowedMenus?: ManagedMenuId[];
            isEnvAdmin?: boolean;
          };
          error?: string;
        };

        if (!res.ok || !json.token || !json.user) {
          return { ok: false, error: json.error || 'Gagal memperbarui akun.' };
        }

        const resolvedAccountType = normalizeAccountType(json.user.accountType);
        const resolvedPermissions: UserPermissions =
          resolvedAccountType === 'admin_utama'
            ? { canCreate: true, canEdit: true, canDelete: true }
            : {
                canCreate: Boolean(json.user.permissions?.canCreate),
                canEdit: Boolean(json.user.permissions?.canEdit),
                canDelete: Boolean(json.user.permissions?.canDelete),
              };
        const resolvedMenus = resolveAllowedMenus(resolvedAccountType, json.user.allowedMenus);

        setAuthSession({
          id: json.user.id,
          token: json.token,
          username: json.user.username,
          email: json.user.email,
          role: json.user.role,
          accountType: resolvedAccountType,
          permissions: resolvedPermissions,
          allowedMenus: resolvedMenus,
          isEnvAdmin: json.user.isEnvAdmin,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Koneksi ke server terputus.' };
      }
    },
    [authSession]
  );

  // Sync latest role & permissions from server when navigating or focusing window
  useEffect(() => {
    if (!authSession?.token) return;
    let cancelled = false;

    const refreshSession = async () => {
      try {
        const res = await fetch('/api/auth/session', {
          headers: { Authorization: `Bearer ${authSession.token}` },
        });
        if (cancelled) return;
        if (res.status === 401) {
          setAuthSession(null);
          addToast('Sesi akun berakhir atau telah dihapus oleh Admin Utama.', 'error');
          return;
        }
        if (!res.ok) return;
        const json = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean;
          user?: {
            id?: string;
            username: string;
            email: string;
            role: string;
            accountType?: AccountType;
            permissions?: UserPermissions;
            allowedMenus?: ManagedMenuId[];
            isEnvAdmin?: boolean;
          };
        };
        if (cancelled || !json.authenticated || !json.user) return;
        const nextType = normalizeAccountType(json.user.accountType);
        const nextPerms: UserPermissions =
          nextType === 'admin_utama'
            ? { canCreate: true, canEdit: true, canDelete: true }
            : {
                canCreate: Boolean(json.user.permissions?.canCreate),
                canEdit: Boolean(json.user.permissions?.canEdit),
                canDelete: Boolean(json.user.permissions?.canDelete),
              };
        const nextMenus = resolveAllowedMenus(nextType, json.user.allowedMenus);
        setAuthSession((prev) => {
          if (!prev) return prev;
          const unchanged =
            prev.username === json.user!.username &&
            prev.email === json.user!.email &&
            prev.role === json.user!.role &&
            prev.accountType === nextType &&
            prev.permissions.canCreate === nextPerms.canCreate &&
            prev.permissions.canEdit === nextPerms.canEdit &&
            prev.permissions.canDelete === nextPerms.canDelete &&
            areMenuListsEqual(prev.allowedMenus, nextMenus);
          if (unchanged) return prev;
          return {
            ...prev,
            id: json.user!.id ?? prev.id,
            username: json.user!.username,
            email: json.user!.email,
            role: json.user!.role,
            accountType: nextType,
            permissions: nextPerms,
            allowedMenus: nextMenus,
          };
        });
      } catch {
        // Ignore transient offline errors
      }
    };

    void refreshSession();
    window.addEventListener('focus', refreshSession);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshSession);
    };
  }, [authSession?.token, activeMenu, activeSubmenu, addToast]);

  // Redirect automatically whenever active route is not permitted for the signed-in role
  useEffect(() => {
    if (!authSession) return;
    if (!canAccessMenu(authSession.accountType, authSession.allowedMenus, activeMenu, activeSubmenu)) {
      const fallback = getDefaultRouteForUser(authSession.accountType, authSession.allowedMenus);
      setActiveMenu(fallback.menuId);
      setActiveSubmenu(fallback.submenuId);
      setExpandedMenus((prev) => ({ ...prev, [fallback.menuId]: true }));
    }
  }, [authSession, activeMenu, activeSubmenu]);

  const isAdminUtama = authSession?.accountType === 'admin_utama';
  const activePermissions: UserPermissions = useMemo(() => {
    if (!authSession || authSession.accountType === 'admin_utama') {
      return { canCreate: true, canEdit: true, canDelete: true };
    }
    return {
      canCreate: Boolean(authSession.permissions?.canCreate),
      canEdit: Boolean(authSession.permissions?.canEdit),
      canDelete: Boolean(authSession.permissions?.canDelete),
    };
  }, [authSession]);

  const denyPermission = useCallback(
    (actionLabel: string) => {
      const roleLabel =
        authSession?.role ||
        ACCOUNT_TYPE_LABELS[authSession?.accountType ?? 'pengelola_administrasi'];
      addToast(`Akses dibatasi: akun ${roleLabel} tidak diizinkan untuk ${actionLabel}.`, 'error');
    },
    [authSession, addToast]
  );

  const guardedAddPengurus = useCallback(
    (payload: Parameters<typeof addPengurus>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah data pengurus');
      addPengurus(payload);
    },
    [activePermissions.canCreate, addPengurus, denyPermission]
  );
  const guardedUpdatePengurus = useCallback(
    (id: number, updates: Parameters<typeof updatePengurus>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah data pengurus');
      updatePengurus(id, updates);
    },
    [activePermissions.canEdit, updatePengurus, denyPermission]
  );
  const guardedDeletePengurus = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data pengurus');
      deletePengurus(id);
    },
    [activePermissions.canDelete, deletePengurus, denyPermission]
  );

  const guardedAddPembina = useCallback(
    (payload: Parameters<typeof addPembina>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah data pembina');
      addPembina(payload);
    },
    [activePermissions.canCreate, addPembina, denyPermission]
  );
  const guardedUpdatePembina = useCallback(
    (id: number, updates: Parameters<typeof updatePembina>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah data pembina');
      updatePembina(id, updates);
    },
    [activePermissions.canEdit, updatePembina, denyPermission]
  );
  const guardedDeletePembina = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data pembina');
      deletePembina(id);
    },
    [activePermissions.canDelete, deletePembina, denyPermission]
  );

  const guardedAddOrganisasi = useCallback(
    (payload: Parameters<typeof addOrganisasi>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah data organisasi');
      addOrganisasi(payload);
    },
    [activePermissions.canCreate, addOrganisasi, denyPermission]
  );
  const guardedUpdateOrganisasi = useCallback(
    (id: number, updates: Parameters<typeof updateOrganisasi>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah data organisasi');
      updateOrganisasi(id, updates);
    },
    [activePermissions.canEdit, updateOrganisasi, denyPermission]
  );
  const guardedDeleteOrganisasi = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data organisasi');
      deleteOrganisasi(id);
    },
    [activePermissions.canDelete, deleteOrganisasi, denyPermission]
  );

  const guardedAddPasbaraAngkatan = useCallback(
    (payload: Parameters<typeof addPasbaraAngkatan>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah data angkatan Pasbara 14');
      addPasbaraAngkatan(payload);
    },
    [activePermissions.canCreate, addPasbaraAngkatan, denyPermission]
  );
  const guardedUpdatePasbaraAngkatan = useCallback(
    (id: number, updates: Parameters<typeof updatePasbaraAngkatan>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah data angkatan & anggota Pasbara 14');
      updatePasbaraAngkatan(id, updates);
    },
    [activePermissions.canEdit, updatePasbaraAngkatan, denyPermission]
  );
  const guardedDeletePasbaraAngkatan = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data angkatan Pasbara 14');
      deletePasbaraAngkatan(id);
    },
    [activePermissions.canDelete, deletePasbaraAngkatan, denyPermission]
  );

  const guardedAddAnggota = useCallback(
    (payload: Parameters<typeof addAnggota>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah data anggota');
      addAnggota(payload);
    },
    [activePermissions.canCreate, addAnggota, denyPermission]
  );
  const guardedUpdateAnggota = useCallback(
    (id: number, updates: Parameters<typeof updateAnggota>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah data anggota');
      updateAnggota(id, updates);
    },
    [activePermissions.canEdit, updateAnggota, denyPermission]
  );
  const guardedDeleteAnggota = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data anggota');
      deleteAnggota(id);
    },
    [activePermissions.canDelete, deleteAnggota, denyPermission]
  );

  const guardedAddPartisipan = useCallback(
    (payload: Parameters<typeof addPartisipanKarier>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah data partisipan karier');
      addPartisipanKarier(payload);
    },
    [activePermissions.canCreate, addPartisipanKarier, denyPermission]
  );
  const guardedUpdatePartisipan = useCallback(
    (id: number, updates: Parameters<typeof updatePartisipanKarier>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah data partisipan karier');
      updatePartisipanKarier(id, updates);
    },
    [activePermissions.canEdit, updatePartisipanKarier, denyPermission]
  );
  const guardedDeletePartisipan = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data partisipan karier');
      deletePartisipanKarier(id);
    },
    [activePermissions.canDelete, deletePartisipanKarier, denyPermission]
  );

  const guardedAddDiklat = useCallback(
    (payload: Parameters<typeof addDiklat>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah riwayat diklat');
      addDiklat(payload);
    },
    [activePermissions.canCreate, addDiklat, denyPermission]
  );
  const guardedUpdateDiklat = useCallback(
    (id: number, updates: Parameters<typeof updateDiklat>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah riwayat diklat');
      updateDiklat(id, updates);
    },
    [activePermissions.canEdit, updateDiklat, denyPermission]
  );
  const guardedDeleteDiklat = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus riwayat diklat');
      deleteDiklat(id);
    },
    [activePermissions.canDelete, deleteDiklat, denyPermission]
  );

  const guardedAddSurat = useCallback(
    (payload: Parameters<typeof addSurat>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah arsip surat');
      addSurat(payload);
    },
    [activePermissions.canCreate, addSurat, denyPermission]
  );
  const guardedUpdateSurat = useCallback(
    (id: number, updates: Parameters<typeof updateSurat>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah arsip surat');
      updateSurat(id, updates);
    },
    [activePermissions.canEdit, updateSurat, denyPermission]
  );
  const guardedDeleteSurat = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus arsip surat');
      deleteSurat(id);
    },
    [activePermissions.canDelete, deleteSurat, denyPermission]
  );

  const guardedAddDokumenKegiatan = useCallback(
    (payload: Parameters<typeof addDokumenKegiatan>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('mengajukan E-Proposal / LPJ');
      addDokumenKegiatan(payload);
    },
    [activePermissions.canCreate, addDokumenKegiatan, denyPermission]
  );
  const guardedUpdateDokumenKegiatan = useCallback(
    (id: number, updates: Parameters<typeof updateDokumenKegiatan>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah status atau isi E-Proposal / LPJ');
      updateDokumenKegiatan(id, updates);
    },
    [activePermissions.canEdit, updateDokumenKegiatan, denyPermission]
  );
  const guardedDeleteDokumenKegiatan = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus dokumen E-Proposal / LPJ');
      deleteDokumenKegiatan(id);
    },
    [activePermissions.canDelete, deleteDokumenKegiatan, denyPermission]
  );

  const guardedAddNotulensi = useCallback(
    (payload: Parameters<typeof addNotulensi>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah notulensi rapat');
      addNotulensi(payload);
    },
    [activePermissions.canCreate, addNotulensi, denyPermission]
  );
  const guardedUpdateNotulensi = useCallback(
    (id: number, updates: Parameters<typeof updateNotulensi>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah notulensi atau daftar hadir');
      updateNotulensi(id, updates);
    },
    [activePermissions.canEdit, updateNotulensi, denyPermission]
  );
  const guardedDeleteNotulensi = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus notulensi rapat');
      deleteNotulensi(id);
    },
    [activePermissions.canDelete, deleteNotulensi, denyPermission]
  );

  const guardedAddIuran = useCallback(
    (payload: Parameters<typeof addIuranAnggota>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('mencatat iuran anggota');
      addIuranAnggota(payload);
    },
    [activePermissions.canCreate, addIuranAnggota, denyPermission]
  );
  const guardedUpdateIuran = useCallback(
    (id: number, updates: Parameters<typeof updateIuranAnggota>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah status atau nominal iuran anggota');
      updateIuranAnggota(id, updates);
    },
    [activePermissions.canEdit, updateIuranAnggota, denyPermission]
  );
  const guardedDeleteIuran = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data iuran anggota');
      deleteIuranAnggota(id);
    },
    [activePermissions.canDelete, deleteIuranAnggota, denyPermission]
  );

  const guardedAddAnggaran = useCallback(
    (payload: Parameters<typeof addAnggaranKegiatan>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah anggaran kegiatan');
      addAnggaranKegiatan(payload);
    },
    [activePermissions.canCreate, addAnggaranKegiatan, denyPermission]
  );
  const guardedUpdateAnggaran = useCallback(
    (id: number, updates: Parameters<typeof updateAnggaranKegiatan>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah anggaran kegiatan');
      updateAnggaranKegiatan(id, updates);
    },
    [activePermissions.canEdit, updateAnggaranKegiatan, denyPermission]
  );
  const guardedDeleteAnggaran = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus anggaran kegiatan');
      deleteAnggaranKegiatan(id);
    },
    [activePermissions.canDelete, deleteAnggaranKegiatan, denyPermission]
  );

  const guardedAddTransaksi = useCallback(
    (payload: Parameters<typeof addTransaksiKeuangan>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('mencatat transaksi keuangan organisasi');
      addTransaksiKeuangan(payload);
    },
    [activePermissions.canCreate, addTransaksiKeuangan, denyPermission]
  );
  const guardedUpdateTransaksi = useCallback(
    (id: number, updates: Parameters<typeof updateTransaksiKeuangan>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah transaksi keuangan organisasi');
      updateTransaksiKeuangan(id, updates);
    },
    [activePermissions.canEdit, updateTransaksiKeuangan, denyPermission]
  );
  const guardedDeleteTransaksi = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus transaksi keuangan organisasi');
      deleteTransaksiKeuangan(id);
    },
    [activePermissions.canDelete, deleteTransaksiKeuangan, denyPermission]
  );

  const guardedAddInventaris = useCallback(
    (payload: Parameters<typeof addInventaris>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah data inventaris');
      addInventaris(payload);
    },
    [activePermissions.canCreate, addInventaris, denyPermission]
  );
  const guardedUpdateInventaris = useCallback(
    (id: number, updates: Parameters<typeof updateInventaris>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah data inventaris');
      updateInventaris(id, updates);
    },
    [activePermissions.canEdit, updateInventaris, denyPermission]
  );
  const guardedInspectInventaris = useCallback(
    (id: number, kondisi: Parameters<typeof inspectInventaris>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah kondisi aset inventaris');
      inspectInventaris(id, kondisi);
    },
    [activePermissions.canEdit, inspectInventaris, denyPermission]
  );
  const guardedDeleteInventaris = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus data inventaris');
      deleteInventaris(id);
    },
    [activePermissions.canDelete, deleteInventaris, denyPermission]
  );
  const guardedAddKategori = useCallback(
    (payload: Parameters<typeof addKategori>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah kategori inventaris');
      addKategori(payload);
    },
    [activePermissions.canCreate, addKategori, denyPermission]
  );
  const guardedDeleteKategori = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus kategori inventaris');
      deleteKategori(id);
    },
    [activePermissions.canDelete, deleteKategori, denyPermission]
  );
  const guardedAddPeminjamanInventaris = useCallback(
    (payload: Parameters<typeof addPeminjamanInventaris>[0]) => {
      if (!activePermissions.canCreate) {
        return denyPermission('mencatat peminjaman barang inventaris');
      }
      addPeminjamanInventaris(payload);
    },
    [activePermissions.canCreate, addPeminjamanInventaris, denyPermission]
  );
  const guardedUpdatePeminjamanInventaris = useCallback(
    (id: number, updates: Parameters<typeof updatePeminjamanInventaris>[1]) => {
      if (!activePermissions.canEdit) {
        return denyPermission('mengubah catatan peminjaman barang');
      }
      updatePeminjamanInventaris(id, updates);
    },
    [activePermissions.canEdit, updatePeminjamanInventaris, denyPermission]
  );
  const guardedDeletePeminjamanInventaris = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) {
        return denyPermission('menghapus catatan peminjaman barang');
      }
      deletePeminjamanInventaris(id);
    },
    [activePermissions.canDelete, deletePeminjamanInventaris, denyPermission]
  );

  const guardedAddAgenda = useCallback(
    (payload: Parameters<typeof addAgenda>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('menambah agenda kegiatan');
      addAgenda(payload);
    },
    [activePermissions.canCreate, addAgenda, denyPermission]
  );
  const guardedUpdateAgenda = useCallback(
    (id: number, updates: Parameters<typeof updateAgenda>[1]) => {
      if (!activePermissions.canEdit) return denyPermission('mengubah agenda kegiatan');
      updateAgenda(id, updates);
    },
    [activePermissions.canEdit, updateAgenda, denyPermission]
  );
  const guardedDeleteAgenda = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus agenda kegiatan');
      deleteAgenda(id);
    },
    [activePermissions.canDelete, deleteAgenda, denyPermission]
  );
  const guardedAddPeserta = useCallback(
    (payload: Parameters<typeof addPesertaAgenda>[0]) => {
      if (!activePermissions.canCreate) return denyPermission('mendaftarkan peserta agenda');
      addPesertaAgenda(payload);
    },
    [activePermissions.canCreate, addPesertaAgenda, denyPermission]
  );
  const guardedDeletePeserta = useCallback(
    (id: number) => {
      if (!activePermissions.canDelete) return denyPermission('menghapus peserta agenda');
      deletePesertaAgenda(id);
    },
    [activePermissions.canDelete, deletePesertaAgenda, denyPermission]
  );
  const guardedUpdatePengaturan = useCallback(
    (updates: Parameters<typeof updatePengaturan>[0]) => {
      const keys = Object.keys(updates);
      const isThemeOnly = keys.length === 1 && keys[0] === 'themeMode';
      if (!isThemeOnly && !isAdminUtama) {
        addToast('Hanya Admin Utama yang dapat mengubah pengaturan gugus depan.', 'error');
        return;
      }
      updatePengaturan(updates);
    },
    [isAdminUtama, updatePengaturan, addToast]
  );
  const guardedImportBackup = useCallback(
    (jsonText: string) => {
      if (!isAdminUtama) {
        addToast('Hanya Admin Utama yang dapat memulihkan cadangan database.', 'error');
        return false;
      }
      return importFullBackup(jsonText);
    },
    [isAdminUtama, importFullBackup, addToast]
  );
  const guardedResetSeed = useCallback(() => {
    if (!isAdminUtama) {
      addToast('Hanya Admin Utama yang dapat mereset database ke template awal.', 'error');
      return;
    }
    resetToSeedData();
  }, [isAdminUtama, resetToSeedData, addToast]);
  const guardedSyncGas = useCallback(
    (url?: string) => {
      if (!isAdminUtama && url) {
        addToast('Hanya Admin Utama yang dapat mengubah URL sinkronisasi GAS.', 'error');
        return;
      }
      syncWithGasEndpoint(url);
    },
    [isAdminUtama, syncWithGasEndpoint, addToast]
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
            const defaultRoute = getDefaultRouteForUser(session.accountType, session.allowedMenus);
            setAuthSession(session);
            setActiveMenu(defaultRoute.menuId);
            setActiveSubmenu(defaultRoute.submenuId);
            setExpandedMenus((prev) => ({
              ...prev,
              [defaultRoute.menuId]: true,
            }));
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

  const canRenderCurrentRoute = canAccessMenu(
    authSession.accountType,
    authSession.allowedMenus,
    activeMenu,
    activeSubmenu
  );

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
        accountType={authSession.accountType}
        allowedMenus={authSession.allowedMenus}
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
          accountType={authSession.accountType}
          allowedMenus={authSession.allowedMenus}
          onToggleSidebar={handleToggleSidebar}
          onSync={() => syncWithGasEndpoint()}
          onNavigate={handleNavigate}
          onOpenHelp={() => setIsHelpOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-[1280px] mx-auto">
            {canRenderCurrentRoute && activeMenu === 'dashboard' && (
              <DashboardView
                activeSubmenu={activeSubmenu}
                data={data}
                onNavigate={handleNavigate}
                onSync={() => syncWithGasEndpoint()}
              />
            )}

            {canRenderCurrentRoute &&
              ((activeMenu === 'organisasi' && activeSubmenu === 'pembina') ||
                activeMenu === 'kepengurusan') && (
                <KepengurusanView
                  activeSubmenu={activeSubmenu}
                  data={data}
                  permissions={activePermissions}
                  onAddPengurus={guardedAddPengurus}
                  onUpdatePengurus={guardedUpdatePengurus}
                  onDeletePengurus={guardedDeletePengurus}
                  onAddPembina={guardedAddPembina}
                  onUpdatePembina={guardedUpdatePembina}
                  onDeletePembina={guardedDeletePembina}
                  onPreviewQrScan={(nta) => openKtaPopup(nta)}
                  onNotify={addToast}
                />
              )}

            {canRenderCurrentRoute &&
              activeMenu === 'organisasi' &&
              activeSubmenu !== 'pembina' &&
              activeSubmenu !== 'kelola-anggota' && (
                <OrganisasiView
                  activeSubmenu={activeSubmenu}
                  data={data}
                  permissions={activePermissions}
                  onAddOrganisasi={guardedAddOrganisasi}
                  onUpdateOrganisasi={guardedUpdateOrganisasi}
                  onDeleteOrganisasi={guardedDeleteOrganisasi}
                  onAddPengurus={guardedAddPengurus}
                  onAddPasbaraAngkatan={guardedAddPasbaraAngkatan}
                  onUpdatePasbaraAngkatan={guardedUpdatePasbaraAngkatan}
                  onDeletePasbaraAngkatan={guardedDeletePasbaraAngkatan}
                  onNotify={addToast}
                />
              )}

            {canRenderCurrentRoute &&
              ((activeMenu === 'organisasi' && activeSubmenu === 'kelola-anggota') ||
                activeMenu === 'keanggotaan') && (
                <KeanggotaanView
                  activeSubmenu={activeSubmenu}
                  data={data}
                  permissions={activePermissions}
                  onAddAnggota={guardedAddAnggota}
                  onUpdateAnggota={guardedUpdateAnggota}
                  onDeleteAnggota={guardedDeleteAnggota}
                  onPreviewQrScan={(nta) => openKtaPopup(nta)}
                  onNotify={addToast}
                />
              )}

            {canRenderCurrentRoute &&
              (activeMenu === 'pengembangan' || activeMenu === 'karier') && (
                <PengembanganView
                  activeSubmenu={activeSubmenu}
                  data={data}
                  permissions={activePermissions}
                  onAddDiklat={guardedAddDiklat}
                  onUpdateDiklat={guardedUpdateDiklat}
                  onDeleteDiklat={guardedDeleteDiklat}
                  onAddPartisipan={guardedAddPartisipan}
                  onUpdatePartisipan={guardedUpdatePartisipan}
                  onDeletePartisipan={guardedDeletePartisipan}
                  onNotify={addToast}
                />
              )}

            {canRenderCurrentRoute && activeMenu === 'administrasi' && (
              <AdministrasiView
                activeSubmenu={activeSubmenu}
                data={data}
                permissions={activePermissions}
                onAddSurat={guardedAddSurat}
                onUpdateSurat={guardedUpdateSurat}
                onDeleteSurat={guardedDeleteSurat}
                onAddDokumen={guardedAddDokumenKegiatan}
                onUpdateDokumen={guardedUpdateDokumenKegiatan}
                onDeleteDokumen={guardedDeleteDokumenKegiatan}
                onAddNotulensi={guardedAddNotulensi}
                onUpdateNotulensi={guardedUpdateNotulensi}
                onDeleteNotulensi={guardedDeleteNotulensi}
                onNotify={addToast}
              />
            )}

            {canRenderCurrentRoute && activeMenu === 'inventaris' && (
              <InventarisView
                activeSubmenu={activeSubmenu}
                data={data}
                permissions={activePermissions}
                onAddInventaris={guardedAddInventaris}
                onUpdateInventaris={guardedUpdateInventaris}
                onInspectInventaris={guardedInspectInventaris}
                onDeleteInventaris={guardedDeleteInventaris}
                onAddKategori={guardedAddKategori}
                onDeleteKategori={guardedDeleteKategori}
                onAddPeminjaman={guardedAddPeminjamanInventaris}
                onUpdatePeminjaman={guardedUpdatePeminjamanInventaris}
                onDeletePeminjaman={guardedDeletePeminjamanInventaris}
              />
            )}

            {canRenderCurrentRoute && activeMenu === 'agenda' && (
              <AgendaView
                activeSubmenu={activeSubmenu}
                data={data}
                initialCheckInResult={initialCheckInResult}
                isSyncing={isSyncing}
                firestoreError={firestoreError}
                authToken={authSession.token}
                authUser={{
                  id: authSession.id,
                  username: authSession.username,
                  email: authSession.email,
                  role: authSession.role,
                  accountType: authSession.accountType,
                  permissions: activePermissions,
                  allowedMenus: authSession.allowedMenus,
                  isEnvAdmin: authSession.isEnvAdmin,
                }}
                permissions={activePermissions}
                onNavigate={handleNavigate}
                onAddAgenda={guardedAddAgenda}
                onUpdateAgenda={guardedUpdateAgenda}
                onDeleteAgenda={guardedDeleteAgenda}
                onAddPeserta={guardedAddPeserta}
                onDeletePeserta={guardedDeletePeserta}
                onCheckInByCode={checkInByTicketCode}
                onUndoCheckIn={undoCheckIn}
                onOpenKtaPopup={openKtaPopup}
                onUpdatePengaturan={guardedUpdatePengaturan}
                onImportBackup={guardedImportBackup}
                onResetSeed={guardedResetSeed}
                onSyncGas={guardedSyncGas}
                onUpdateAuthAccount={handleUpdateAuthAccount}
                onNotify={addToast}
              />
            )}

            {canRenderCurrentRoute && activeMenu === 'keuangan' && (
              <KeuanganView
                activeSubmenu={activeSubmenu}
                data={data}
                permissions={activePermissions}
                onAddIuran={guardedAddIuran}
                onUpdateIuran={guardedUpdateIuran}
                onDeleteIuran={guardedDeleteIuran}
                onAddAnggaran={guardedAddAnggaran}
                onUpdateAnggaran={guardedUpdateAnggaran}
                onDeleteAnggaran={guardedDeleteAnggaran}
                onAddTransaksi={guardedAddTransaksi}
                onUpdateTransaksi={guardedUpdateTransaksi}
                onDeleteTransaksi={guardedDeleteTransaksi}
                onNotify={addToast}
              />
            )}
          </div>
        </main>
      </div>

      <CommandSearchModal
        isOpen={isSearchOpen}
        data={data}
        accountType={authSession.accountType}
        allowedMenus={authSession.allowedMenus}
        onClose={() => setIsSearchOpen(false)}
        onNavigate={handleNavigate}
        onOpenHelp={() => setIsHelpOpen(true)}
      />

      <PusatBantuanModal
        isOpen={isHelpOpen}
        accountType={authSession.accountType}
        allowedMenus={authSession.allowedMenus}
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
