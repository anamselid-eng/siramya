import React from 'react';
import {
  Award,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  FileText,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Medal,
  Search,
  Settings,
  Tent,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { MENU_STRUCTURE } from '../data/seedData';
import { AccountType, ManagedMenuId, MenuId, SubmenuId } from '../types/sipramuka';
import {
  ACCOUNT_TYPE_LABELS,
  getDefaultRouteForUser,
  normalizeAccountType,
  resolveAllowedMenus,
} from '../utils/accessControl';

interface SidebarProps {
  activeMenu: MenuId;
  activeSubmenu: SubmenuId;
  expandedMenus: Record<MenuId, boolean>;
  isOpenMobile: boolean;
  isCollapsedDesktop: boolean;
  adminName: string;
  adminRole: string;
  accountType?: AccountType;
  allowedMenus?: ManagedMenuId[];
  onToggleSection: (menuId: MenuId) => void;
  onNavigate: (menuId: MenuId, submenuId: SubmenuId) => void;
  onOpenSearch: () => void;
  onOpenHelp?: () => void;
  onCloseMobile: () => void;
  onLogout?: () => void;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  'layout-dashboard': LayoutDashboard,
  award: Briefcase,
  'building-2': Building2,
  users: Users,
  medal: Medal,
  tent: Tent,
  'calendar-days': CalendarDays,
  'file-text': FileText,
  wallet: Wallet,
};

function getInitials(name: string): string {
  const cleaned = name.replace(/^(Kak|Dr\.|H\.|Hj\.)\s+/gi, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeMenu,
  activeSubmenu,
  expandedMenus,
  isOpenMobile,
  isCollapsedDesktop,
  adminName,
  adminRole,
  accountType = 'admin_utama',
  allowedMenus,
  onToggleSection,
  onNavigate,
  onOpenSearch,
  onOpenHelp,
  onCloseMobile,
  onLogout,
}) => {
  const resolvedType = normalizeAccountType(accountType);
  const isAdminUtama = resolvedType === 'admin_utama';
  const permittedMenus = resolveAllowedMenus(resolvedType, allowedMenus);
  const defaultRoute = getDefaultRouteForUser(resolvedType, permittedMenus);
  const visibleSections = MENU_STRUCTURE.filter(
    (menu) =>
      menu.id !== 'dashboard' &&
      (isAdminUtama || (permittedMenus as string[]).includes(menu.id))
  );
  const isHomeActive = activeMenu === 'dashboard' && activeSubmenu === 'ringkasan';
  const isSettingsActive = activeMenu === 'agenda' && activeSubmenu === 'pengaturan';
  const accountBadgeLabel =
    adminRole?.trim() || ACCOUNT_TYPE_LABELS[resolvedType] || 'Admin Utama';

  return (
    <>
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-[2px] lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[260px] shrink-0 bg-[#18080D] border-r border-[#3D1A26] text-[#DFC7CF] flex flex-col transition-all duration-200 ease-out ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${isCollapsedDesktop ? 'lg:hidden' : 'lg:flex'}`}
      >
        {/* Top Brand Row */}
        <div className="h-14 px-4 border-b border-[#3D1A26] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(defaultRoute.menuId, defaultRoute.submenuId)}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-rose-500 rounded-md"
          >
            <img
              src="/assets/aistudio/1000128264_5cde1fc09840105519ee673702877afc-17_5_2025__00.48.56_20261204_204123_0000_8660ed1a.png"
              alt="Logo Ramya Ratgata Selaawi"
              className="h-8 w-auto max-w-[120px] object-contain object-left shrink-0"
            />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-[#C8A6B1] hover:bg-[#2C101A] hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Command Trigger */}
        <div className="px-3 pt-3 pb-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#230C15] border border-[#3D1A26] hover:border-[#5E283B] text-[#C8A6B1] hover:text-white text-xs transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-[#B894A1]" />
              <span>Cari...</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#B894A1]">
              <kbd className="px-1.5 py-0.5 rounded bg-[#2D101B] border border-[#4E2231] text-[10px]">
                ⌘
              </kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-[#2D101B] border border-[#4E2231] text-[10px]">
                K
              </kbd>
            </span>
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1 text-[13px]" aria-label="Navigasi utama">
          {/* Primary Home Item (Admin Utama only) */}
          {isAdminUtama && (
            <button
              type="button"
              onClick={() => onNavigate('dashboard', 'ringkasan')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg font-medium transition-colors ${
                isHomeActive
                  ? 'bg-gradient-to-r from-[#800020]/50 to-[#4C0519]/35 text-rose-100 border border-[#B91C4A]/45'
                  : 'text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white border border-transparent'
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Beranda</span>
            </button>
          )}

          <div className={`${isAdminUtama ? 'pt-2' : 'pt-0.5'} space-y-1`}>
            {visibleSections.map((menu) => {
              const IconComp = ICON_MAP[menu.icon] ?? Award;
              const isExpanded = expandedMenus[menu.id];
              const isMenuActive = activeMenu === menu.id;

              return (
                <div key={menu.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => onToggleSection(menu.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg font-medium transition-colors ${
                      isMenuActive ? 'text-white' : 'text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <IconComp className="w-4 h-4 shrink-0 text-[#B894A1]" />
                      <span className="truncate">{menu.label}</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 text-[#9C7683] transition-transform duration-150 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="space-y-0.5 pb-1">
                      {menu.submenus.map((sub) => {
                        const isSubActive = isMenuActive && activeSubmenu === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => onNavigate(menu.id, sub.id)}
                            className={`w-full flex items-center text-left py-1.5 rounded-lg transition-colors ${
                              sub.isSubChild ? 'pl-11 pr-3 text-xs' : 'pl-9 pr-3 text-[13px]'
                            } ${
                              isSubActive
                                ? 'bg-[#361320] text-white font-medium'
                                : 'text-[#B894A1] hover:text-white hover:bg-[#270E17]'
                            }`}
                          >
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Tombol Pusat Bantuan & Panduan */}
        {onOpenHelp && (
          <div className="px-3 pb-2 pt-1 border-t border-[#331520]">
            <button
              type="button"
              onClick={onOpenHelp}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#C8A6B1] hover:text-white hover:bg-[#2C101A] transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Pusat Bantuan & Panduan</span>
            </button>
          </div>
        )}

        {/* Bottom User Profile Bar & Settings Corner Button */}
        <div className="p-3 border-t border-[#331520] shrink-0 flex items-center gap-1.5">
          <div className="flex-1 min-w-0 flex items-center gap-2.5 px-2 py-1.5 rounded-lg">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#800020]/65 to-[#4C0519]/75 border border-rose-400/40 text-rose-100 font-bold text-[11px] flex items-center justify-center shrink-0">
              {getInitials(adminName)}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#F8EEF1] truncate">{adminName}</div>
              <div className="text-[10px] text-[#B894A1] truncate">{accountBadgeLabel}</div>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title="Keluar dari akun"
              aria-label="Keluar dari akun"
              className="p-2 rounded-lg border border-[#3D1A26] bg-[#230C15] hover:bg-[#3A1523] text-[#C8A6B1] hover:text-white transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}

          {isAdminUtama && (
            <button
              type="button"
              onClick={() => onNavigate('agenda', 'pengaturan')}
              title="Pengaturan"
              aria-label="Pengaturan"
              className={`p-2 rounded-lg border transition-colors shrink-0 ${
                isSettingsActive
                  ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] border-[#B91C4A]/45 text-white'
                  : 'border-[#3D1A26] bg-[#230C15] hover:bg-[#3A1523] text-[#C8A6B1] hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
