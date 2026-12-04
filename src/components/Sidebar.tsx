import React from 'react';
import {
  Award,
  Briefcase,
  CalendarDays,
  ChevronDown,
  ChevronsUpDown,
  Home,
  LayoutDashboard,
  LogOut,
  Medal,
  Search,
  Tent,
  Users,
  X,
} from 'lucide-react';
import { MENU_STRUCTURE } from '../data/seedData';
import { MenuId, SubmenuId } from '../types/sipramuka';

interface SidebarProps {
  activeMenu: MenuId;
  activeSubmenu: SubmenuId;
  expandedMenus: Record<MenuId, boolean>;
  isOpenMobile: boolean;
  isCollapsedDesktop: boolean;
  adminName: string;
  adminRole: string;
  onToggleSection: (menuId: MenuId) => void;
  onNavigate: (menuId: MenuId, submenuId: SubmenuId) => void;
  onOpenSearch: () => void;
  onCloseMobile: () => void;
  onLogout?: () => void;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  'layout-dashboard': LayoutDashboard,
  award: Briefcase,
  users: Users,
  medal: Medal,
  tent: Tent,
  'calendar-days': CalendarDays,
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
  onToggleSection,
  onNavigate,
  onOpenSearch,
  onCloseMobile,
  onLogout,
}) => {
  const isHomeActive = activeMenu === 'dashboard' && activeSubmenu === 'ringkasan';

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
            onClick={() => onNavigate('dashboard', 'ringkasan')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-rose-500 rounded-md"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#A61C3C] via-[#800020] to-[#450415] flex items-center justify-center shrink-0 shadow-sm">
              <svg
                className="w-4 h-4 text-white"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 2C10.5 4.5 9.5 7 10 9.5C7.5 8.5 5 9 3.5 10.5C5.5 11.5 8 11.5 10 11C8.5 13 7.5 15.5 8.5 18C9.5 16 11 14.5 12 13.5C13 14.5 14.5 16 15.5 18C16.5 15.5 15.5 13 14 11C16 11.5 18.5 11.5 20.5 10.5C19 9 16.5 8.5 14 9.5C14.5 7 13.5 4.5 12 2ZM12 15C10.34 15 9 16.34 9 18C9 19.66 10.34 21 12 21C13.66 21 15 19.66 15 18C15 16.34 13.66 15 12 15Z" />
              </svg>
            </div>
            <span className="font-bold text-base tracking-tight text-white">SIPRAMYA</span>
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
          {/* Primary Home Item */}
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

          <div className="pt-2 space-y-1">
            {MENU_STRUCTURE.filter((menu) => menu.id !== 'dashboard').map((menu) => {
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

        {/* Bottom User Profile Bar */}
        <div className="p-3 border-t border-[#3D1A26] shrink-0 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onNavigate('agenda', 'pengaturan')}
            className="flex-1 min-w-0 flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg hover:bg-[#2C101A] transition-colors text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#800020]/65 to-[#4C0519]/75 border border-rose-400/40 text-rose-100 font-bold text-[11px] flex items-center justify-center shrink-0">
                {getInitials(adminName)}
              </div>
              <span className="text-xs font-medium text-[#F8EEF1] truncate">{adminName}</span>
            </div>
            <ChevronsUpDown className="w-3.5 h-3.5 text-[#9C7683] shrink-0" />
          </button>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title="Keluar dari Dashboard"
              aria-label="Keluar dari Dashboard"
              className="p-2 rounded-lg border border-transparent hover:border-[#4E2231] text-[#B894A1] hover:bg-[#2C101A] hover:text-white transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
