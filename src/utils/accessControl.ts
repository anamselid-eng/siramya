import { MENU_STRUCTURE } from '../data/seedData';
import { AccountType, ManagedMenuId, MenuId, SubmenuId } from '../types/sipramuka';

export const ALL_MANAGED_MENUS: ManagedMenuId[] = [
  'administrasi',
  'organisasi',
  'pengembangan',
  'inventaris',
  'agenda',
  'keuangan',
];

export const MANAGED_MENU_OPTIONS: Array<{
  id: ManagedMenuId;
  label: string;
  submenusSummary: string;
}> = [
  {
    id: 'administrasi',
    label: 'Menu Administrasi',
    submenusSummary: 'Surat Masuk & Keluar, E-Proposal & LPJ, Notulensi Rapat',
  },
  {
    id: 'organisasi',
    label: 'Menu Organisasi',
    submenusSummary: 'Kelola Organisasi, Kelola Pembina, Kelola Anggota, Kelola Pasbara 14',
  },
  {
    id: 'pengembangan',
    label: 'Menu Pengembangan & Prestasi',
    submenusSummary: 'Diklat, Karier',
  },
  {
    id: 'inventaris',
    label: 'Menu Inventaris',
    submenusSummary:
      'Kelola Inventaris, Kelola Kategori, Tinjau Aset, Perbaikan Inventaris, Peminjaman Barang',
  },
  {
    id: 'agenda',
    label: 'Menu Agenda',
    submenusSummary: 'Daftar Acara, Peserta Kegiatan, Cek In QR',
  },
  {
    id: 'keuangan',
    label: 'Menu Keuangan',
    submenusSummary: 'Iuran Anggota, Anggaran Kegiatan, Keuangan Organisasi',
  },
];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  admin_utama: 'Admin Utama',
  pengelola_administrasi: 'Pengelola Data Administrasi',
  pengelola_keuangan: 'Pengelola Data Keuangan',
  pengelola_data: 'Pengelola Data',
};

export const DEFAULT_MENUS_BY_ROLE: Record<AccountType, ManagedMenuId[]> = {
  admin_utama: [...ALL_MANAGED_MENUS],
  pengelola_administrasi: ['administrasi', 'organisasi', 'pengembangan', 'agenda'],
  pengelola_keuangan: ['inventaris', 'keuangan'],
  pengelola_data: ['administrasi', 'organisasi', 'pengembangan', 'agenda'],
};

export function normalizeAccountType(raw?: unknown): AccountType {
  if (raw === 'pengelola_administrasi') return 'pengelola_administrasi';
  if (raw === 'pengelola_keuangan') return 'pengelola_keuangan';
  if (raw === 'pengelola_data') return 'pengelola_data';
  return 'admin_utama';
}

export function getDefaultMenusForRole(accountType: AccountType): ManagedMenuId[] {
  return [...DEFAULT_MENUS_BY_ROLE[accountType]];
}

export function resolveAllowedMenus(
  accountType?: AccountType,
  rawAllowed?: unknown
): ManagedMenuId[] {
  const resolvedType = normalizeAccountType(accountType);
  if (resolvedType === 'admin_utama') {
    return [...ALL_MANAGED_MENUS];
  }
  if (Array.isArray(rawAllowed)) {
    const validSet = new Set(
      rawAllowed.filter(
        (item): item is ManagedMenuId =>
          typeof item === 'string' && (ALL_MANAGED_MENUS as string[]).includes(item)
      )
    );
    const ordered = ALL_MANAGED_MENUS.filter((id) => validSet.has(id));
    if (ordered.length > 0) return ordered;
  }
  return getDefaultMenusForRole(resolvedType);
}

export function canAccessMenu(
  accountType: AccountType | undefined,
  allowedMenus: ManagedMenuId[] | undefined,
  menuId: MenuId,
  submenuId?: SubmenuId
): boolean {
  const resolvedType = normalizeAccountType(accountType);
  if (resolvedType === 'admin_utama') {
    return true;
  }
  if (menuId === 'dashboard' || submenuId === 'pengaturan') {
    return false;
  }
  const permitted = resolveAllowedMenus(resolvedType, allowedMenus);
  if (menuId === 'kepengurusan' || menuId === 'keanggotaan') {
    return permitted.includes('organisasi');
  }
  if (menuId === 'karier') {
    return permitted.includes('pengembangan');
  }
  return (permitted as string[]).includes(menuId);
}

export function getDefaultRouteForUser(
  accountType?: AccountType,
  allowedMenus?: ManagedMenuId[]
): { menuId: MenuId; submenuId: SubmenuId } {
  const resolvedType = normalizeAccountType(accountType);
  if (resolvedType === 'admin_utama') {
    return { menuId: 'dashboard', submenuId: 'ringkasan' };
  }
  const permitted = resolveAllowedMenus(resolvedType, allowedMenus);
  for (const section of MENU_STRUCTURE) {
    if (section.id !== 'dashboard' && (permitted as string[]).includes(section.id)) {
      const firstSub = section.submenus[0]?.id;
      if (firstSub) {
        return { menuId: section.id, submenuId: firstSub };
      }
    }
  }
  return { menuId: 'administrasi', submenuId: 'surat-menyurat' };
}

export function areMenuListsEqual(a: ManagedMenuId[], b: ManagedMenuId[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => item === b[idx]);
}
