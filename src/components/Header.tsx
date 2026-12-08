import React, { useEffect, useRef, useState } from 'react';
import { Bell, HelpCircle, PanelLeft, RefreshCw } from 'lucide-react';
import { MENU_STRUCTURE } from '../data/seedData';
import { AccountType, ManagedMenuId, MenuId, SipramukaData, SubmenuId } from '../types/sipramuka';
import { canAccessMenu } from '../utils/accessControl';

interface HeaderProps {
  activeMenu: MenuId;
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  isSyncing: boolean;
  accountType?: AccountType;
  allowedMenus?: ManagedMenuId[];
  onToggleSidebar: () => void;
  onSync: () => void;
  onNavigate: (menuId: MenuId, submenuId: SubmenuId) => void;
  onOpenHelp?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeMenu,
  activeSubmenu,
  data,
  isSyncing,
  accountType = 'admin_utama',
  allowedMenus,
  onToggleSidebar,
  onSync,
  onNavigate,
  onOpenHelp,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen]);

  const isSettingsPage = activeMenu === 'agenda' && activeSubmenu === 'pengaturan';
  const menuObj = MENU_STRUCTURE.find((m) => m.id === activeMenu);
  const subObj = menuObj?.submenus.find((s) => s.id === activeSubmenu);

  const pageTitle =
    activeMenu === 'dashboard' && activeSubmenu === 'ringkasan'
      ? 'Beranda'
      : isSettingsPage
        ? 'Pengaturan'
        : subObj?.label || menuObj?.label || 'SIPRAMYA';

  const canViewInventaris = canAccessMenu(accountType, allowedMenus, 'inventaris');
  const canViewAgenda = canAccessMenu(accountType, allowedMenus, 'agenda');
  const needInspection = canViewInventaris
    ? data.inventaris.filter((i) => i.kondisi !== 'Baik')
    : [];
  const pendingCheckins = canViewAgenda
    ? data.pesertaAgenda.filter((p) => !p.checkin)
    : [];
  const totalAlerts = needInspection.length + pendingCheckins.length;

  return (
    <header className="h-14 bg-[#18080D] border-b border-[#3D1A26] px-4 sm:px-6 flex items-center justify-between gap-4 z-20 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-1.5 rounded-lg text-[#C8A6B1] hover:bg-[#2C101A] hover:text-white transition-colors"
          aria-label="Toggle navigasi samping"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-sm sm:text-base font-semibold text-white truncate">{pageTitle}</h1>
          {!(activeMenu === 'dashboard' && activeSubmenu === 'ringkasan') && (
            <span className="hidden md:inline text-xs text-[#A88490] truncate">
              · {isSettingsPage ? 'Sistem' : menuObj?.label}
            </span>
          )}
        </div>
      </div>

      <div ref={notifContainerRef} className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
        {onOpenHelp && (
          <button
            type="button"
            onClick={onOpenHelp}
            title="Pusat Bantuan & Panduan Penggunaan"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#C8A6B1] hover:bg-[#2C101A] hover:text-white transition-colors"
            aria-label="Pusat Bantuan & Panduan Penggunaan"
          >
            <HelpCircle className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline text-xs font-medium">Bantuan</span>
          </button>
        )}

        <button
          type="button"
          onClick={onSync}
          disabled={isSyncing}
          title="Sinkronkan Data"
          className="p-2 rounded-lg text-[#C8A6B1] hover:bg-[#2C101A] hover:text-white transition-colors disabled:opacity-50"
          aria-label="Sinkronkan data"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => setNotifOpen((v) => !v)}
          className="relative p-2 rounded-lg text-[#C8A6B1] hover:bg-[#2C101A] hover:text-white transition-colors"
          aria-label="Notifikasi tindak lanjut"
        >
          <Bell className="w-4 h-4" />
          {totalAlerts > 0 && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-400" />
          )}
        </button>

        {notifOpen && (
          <div className="absolute right-0 top-11 z-30 w-80 bg-[#230C15] border border-[#4E2231] rounded-xl shadow-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#3D1A26] flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Ringkasan Tindak Lanjut</span>
                <span className="text-[11px] font-mono text-[#C8A6B1] tabular-nums">
                  {totalAlerts} item
                </span>
              </div>
              <div className="divide-y divide-[#331520] text-xs">
                {canViewInventaris && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate('inventaris', 'tinjau-aset');
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-[#2E111C] transition-colors"
                  >
                    <div className="font-medium text-[#F8EEF1]">
                      {needInspection.length} aset perlu inspeksi/perbaikan
                    </div>
                    <div className="text-[#B894A1] mt-0.5">Buka modul Tinjau Aset →</div>
                  </button>
                )}
                {canViewAgenda && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate('agenda', 'cek-in-qr');
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-[#2E111C] transition-colors"
                  >
                    <div className="font-medium text-[#F8EEF1]">
                      {pendingCheckins.length} peserta kegiatan belum cek-in QR
                    </div>
                    <div className="text-[#B894A1] mt-0.5">Buka Loket Cek In QR →</div>
                  </button>
                )}
                {!canViewInventaris && !canViewAgenda && (
                  <div className="px-4 py-4 text-center text-[#B894A1]">
                    Tidak ada notifikasi tindak lanjut untuk hak akses Anda.
                  </div>
                )}
              </div>
            </div>
        )}
      </div>
    </header>
  );
};
