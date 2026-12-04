import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { MENU_STRUCTURE } from '../data/seedData';
import { MenuId, SipramukaData, SubmenuId } from '../types/sipramuka';

interface CommandSearchModalProps {
  isOpen: boolean;
  data: SipramukaData;
  onClose: () => void;
  onNavigate: (menuId: MenuId, submenuId: SubmenuId) => void;
  onOpenHelp?: () => void;
}

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  menuId: MenuId;
  submenuId: SubmenuId;
  isHelpAction?: boolean;
}

export const CommandSearchModal: React.FC<CommandSearchModalProps> = ({
  isOpen,
  data,
  onClose,
  onNavigate,
  onOpenHelp,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    if (!q || 'pusat bantuan panduan tutorial cara pakai help'.includes(q)) {
      hits.push({
        id: 'action-help',
        title: 'Pusat Bantuan & Panduan Penggunaan',
        subtitle: 'Penjelasan langkah demi langkah kelola kepengurusan, keanggotaan & inventaris',
        menuId: 'dashboard',
        submenuId: 'ringkasan',
        isHelpAction: true,
      });
    }

    MENU_STRUCTURE.forEach((m) => {
      m.submenus.forEach((s) => {
        if (!q || s.label.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)) {
          hits.push({
            id: `menu-${m.id}-${s.id}`,
            title: s.label,
            subtitle: `Menu · ${m.label}`,
            menuId: m.id,
            submenuId: s.id,
          });
        }
      });
    });

    if (q) {
      data.anggota.forEach((a) => {
        if (a.nama.toLowerCase().includes(q) || a.nta.toLowerCase().includes(q)) {
          hits.push({
            id: `anggota-${a.id}`,
            title: a.nama,
            subtitle: `Anggota · ${a.nta} · ${a.ambalan}`,
            menuId: 'keanggotaan',
            submenuId: 'kelola-anggota',
          });
        }
      });

      data.pengurus.forEach((p) => {
        if (p.nama.toLowerCase().includes(q) || p.jabatan.toLowerCase().includes(q)) {
          hits.push({
            id: `pengurus-${p.id}`,
            title: p.nama,
            subtitle: `Pengurus · ${p.jabatan}`,
            menuId: 'kepengurusan',
            submenuId: 'kelola-pengurus',
          });
        }
      });

      data.pembina.forEach((pb) => {
        if (pb.nama.toLowerCase().includes(q) || pb.nta.toLowerCase().includes(q)) {
          hits.push({
            id: `pembina-${pb.id}`,
            title: pb.nama,
            subtitle: `Pembina · ${pb.nta}`,
            menuId: 'kepengurusan',
            submenuId: 'pembina',
          });
        }
      });

      data.inventaris.forEach((i) => {
        if (i.nama.toLowerCase().includes(q) || i.kode.toLowerCase().includes(q)) {
          hits.push({
            id: `inv-${i.id}`,
            title: i.nama,
            subtitle: `Inventaris · ${i.kode} · ${i.kondisi}`,
            menuId: 'inventaris',
            submenuId: 'kelola-inventaris',
          });
        }
      });

      data.agenda.forEach((ev) => {
        if (
          ev.nama.toLowerCase().includes(q) ||
          (ev.kode ?? '').toLowerCase().includes(q) ||
          ev.lokasi.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `agenda-${ev.id}`,
            title: ev.nama,
            subtitle: `Agenda · ${ev.tanggal}${ev.waktu ? ` · ${ev.waktu}` : ''}`,
            menuId: 'agenda',
            submenuId: 'daftar-acara',
          });
        }
      });
    }

    return hits.slice(0, 12);
  }, [query, data]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/55 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian cepat"
    >
      <div className="w-full max-w-xl bg-[#230C15] border border-[#4E2231] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#3D1A26] flex items-center gap-3">
          <Search className="w-4 h-4 text-[#B894A1] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu, anggota, pengurus, pembina, inventaris, atau agenda..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-[#9C7683] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#B894A1] hover:text-white"
            aria-label="Tutup pencarian"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#331520]">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#9C7683]">
              Tidak ada hasil yang cocok dengan pencarian Anda.
            </div>
          ) : (
            results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  if (hit.isHelpAction && onOpenHelp) {
                    onOpenHelp();
                  } else {
                    onNavigate(hit.menuId, hit.submenuId);
                  }
                  onClose();
                }}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#2E111C] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#FAF2F5] truncate">{hit.title}</div>
                  <div className="text-xs text-[#B894A1] truncate mt-0.5">{hit.subtitle}</div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-[#9C7683] shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
