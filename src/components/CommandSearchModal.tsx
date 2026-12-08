import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { MENU_STRUCTURE } from '../data/seedData';
import { AccountType, ManagedMenuId, MenuId, SipramukaData, SubmenuId } from '../types/sipramuka';
import { canAccessMenu, normalizeAccountType } from '../utils/accessControl';

interface CommandSearchModalProps {
  isOpen: boolean;
  data: SipramukaData;
  accountType?: AccountType;
  allowedMenus?: ManagedMenuId[];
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
  accountType = 'admin_utama',
  allowedMenus,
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
    const isAdminUtama = normalizeAccountType(accountType) === 'admin_utama';
    const allow = (menuId: MenuId, submenuId?: SubmenuId) =>
      canAccessMenu(accountType, allowedMenus, menuId, submenuId);

    if (onOpenHelp && (!q || 'pusat bantuan panduan tutorial cara pakai help'.includes(q))) {
      hits.push({
        id: 'action-help',
        title: 'Pusat Bantuan & Panduan Penggunaan',
        subtitle: 'Penjelasan langkah demi langkah pengelolaan menu yang tersedia',
        menuId: 'dashboard',
        submenuId: 'ringkasan',
        isHelpAction: true,
      });
    }

    MENU_STRUCTURE.forEach((m) => {
      if (!allow(m.id)) return;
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

    if (isAdminUtama && (!q || 'pengaturan sistem tema profil akun pengguna'.includes(q))) {
      hits.push({
        id: 'menu-agenda-pengaturan',
        title: 'Pengaturan',
        subtitle: 'Menu · Sistem',
        menuId: 'agenda',
        submenuId: 'pengaturan',
      });
    }

    if (q) {
      data.anggota.forEach((a) => {
        if (
          a.nama.toLowerCase().includes(q) ||
          a.nta.toLowerCase().includes(q) ||
          (a.pangkalan ?? '').toLowerCase().includes(q) ||
          (a.ambacana ?? '').toLowerCase().includes(q)
        ) {
          hits.push({
            id: `anggota-${a.id}`,
            title: a.nama,
            subtitle: `Anggota · ${a.nta} · ${a.ambalan}${a.pangkalan ? ` · ${a.pangkalan}` : ''}`,
            menuId: 'organisasi',
            submenuId: 'kelola-anggota',
          });
        }
      });

      data.pengurus.forEach((p) => {
        if (p.nama.toLowerCase().includes(q) || p.jabatan.toLowerCase().includes(q)) {
          hits.push({
            id: `pengurus-${p.id}`,
            title: p.nama,
            subtitle: `Pengurus · ${p.jabatan} · ${p.unit}`,
            menuId: 'organisasi',
            submenuId: 'ambacana',
          });
        }
      });

      data.pembina.forEach((pb) => {
        if (pb.nama.toLowerCase().includes(q) || pb.nta.toLowerCase().includes(q)) {
          hits.push({
            id: `pembina-${pb.id}`,
            title: pb.nama,
            subtitle: `Pembina · ${pb.nta}`,
            menuId: 'organisasi',
            submenuId: 'pembina',
          });
        }
      });

      data.organisasi.forEach((org) => {
        if (
          org.nama.toLowerCase().includes(q) ||
          org.kode.toLowerCase().includes(q) ||
          org.pangkalan.toLowerCase().includes(q) ||
          org.pembina.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `org-${org.id}`,
            title: org.nama,
            subtitle: `Organisasi · ${org.jenis} · ${org.kode}`,
            menuId: 'organisasi',
            submenuId:
              org.jenis.startsWith('Ambalan') || org.jenis.startsWith('Racana')
                ? 'ambalan-racana'
                : 'ambacana',
          });
        }
      });

      data.pasbaraAngkatan.forEach((ang) => {
        if (
          ang.namaAngkatan.toLowerCase().includes(q) ||
          ang.tahunMasuk.toLowerCase().includes(q) ||
          (ang.komandan ?? '').toLowerCase().includes(q) ||
          (ang.pembina ?? '').toLowerCase().includes(q)
        ) {
          hits.push({
            id: `pasbara-ang-${ang.id}`,
            title: ang.namaAngkatan,
            subtitle: `Pasbara 14 · ${ang.tahunMasuk} · ${ang.anggota.length} anggota`,
            menuId: 'organisasi',
            submenuId: 'pasbara-14',
          });
        }

        ang.anggota.forEach((m) => {
          if (
            m.nama.toLowerCase().includes(q) ||
            (m.nta ?? '').toLowerCase().includes(q) ||
            (m.jabatan ?? '').toLowerCase().includes(q)
          ) {
            hits.push({
              id: `pasbara-mem-${ang.id}-${m.id}`,
              title: m.nama,
              subtitle: `Pasbara 14 (${ang.namaAngkatan}) · ${m.jabatan || 'Anggota'}${m.nta ? ` · ${m.nta}` : ''}`,
              menuId: 'organisasi',
              submenuId: 'pasbara-14',
            });
          }
        });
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

      data.peminjamanInventaris.forEach((pj) => {
        if (
          pj.namaBarang.toLowerCase().includes(q) ||
          pj.namaPeminjam.toLowerCase().includes(q) ||
          pj.kodePeminjaman.toLowerCase().includes(q) ||
          (pj.organisasiPeminjam ?? '').toLowerCase().includes(q) ||
          pj.keperluan.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `pjm-${pj.id}`,
            title: `${pj.namaBarang} (${pj.jumlahDipinjam} unit)`,
            subtitle: `Peminjaman · ${pj.kodePeminjaman} · ${pj.namaPeminjam} · ${pj.status}`,
            menuId: 'inventaris',
            submenuId: 'peminjaman-inventaris',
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

      data.suratMenyurat.forEach((s) => {
        if (
          s.nomorSurat.toLowerCase().includes(q) ||
          s.perihal.toLowerCase().includes(q) ||
          s.pengirimTujuan.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `surat-${s.id}`,
            title: s.perihal,
            subtitle: `${s.jenis} · ${s.nomorSurat} · ${s.tanggal}`,
            menuId: 'administrasi',
            submenuId: 'surat-menyurat',
          });
        }
      });

      data.dokumenKegiatan.forEach((d) => {
        if (
          d.judul.toLowerCase().includes(q) ||
          (d.kodeDokumen ?? '').toLowerCase().includes(q) ||
          d.pengaju.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `dok-${d.id}`,
            title: d.judul,
            subtitle: `E-${d.jenis} · ${d.status} · ${d.pengaju}`,
            menuId: 'administrasi',
            submenuId: 'e-proposal-lpj',
          });
        }
      });

      data.notulensiRapat.forEach((n) => {
        if (
          n.judulRapat.toLowerCase().includes(q) ||
          n.pimpinanRapat.toLowerCase().includes(q) ||
          n.tempat.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `notulensi-${n.id}`,
            title: n.judulRapat,
            subtitle: `Notulensi Rapat · ${n.tanggal} · ${n.tempat}`,
            menuId: 'administrasi',
            submenuId: 'notulensi-rapat',
          });
        }
      });

      data.diklat.forEach((dk) => {
        if (
          dk.namaPeserta.toLowerCase().includes(q) ||
          dk.namaKursus.toLowerCase().includes(q) ||
          dk.jenisKursus.toLowerCase().includes(q) ||
          dk.nta.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `diklat-${dk.id}`,
            title: `${dk.namaPeserta} (${dk.jenisKursus})`,
            subtitle: `Diklat · ${dk.namaKursus}`,
            menuId: 'pengembangan',
            submenuId: 'diklat',
          });
        }
      });

      data.partisipanKarier.forEach((pk) => {
        if (
          pk.nama.toLowerCase().includes(q) ||
          pk.program.toLowerCase().includes(q) ||
          pk.nta.toLowerCase().includes(q) ||
          (pk.kategori ?? '').toLowerCase().includes(q)
        ) {
          hits.push({
            id: `karier-${pk.id}`,
            title: pk.nama,
            subtitle: `Karier (${pk.kategori ?? 'SKU / SKK'}) · ${pk.program}`,
            menuId: 'pengembangan',
            submenuId: 'karier-prestasi',
          });
        }
      });

      data.iuranAnggota.forEach((iu) => {
        if (
          iu.namaAnggota.toLowerCase().includes(q) ||
          iu.nta.toLowerCase().includes(q) ||
          iu.periode.toLowerCase().includes(q) ||
          iu.organisasi.toLowerCase().includes(q) ||
          iu.status.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `iuran-${iu.id}`,
            title: `${iu.namaAnggota} (${iu.periode})`,
            subtitle: `Iuran Anggota · Rp ${iu.nominal.toLocaleString('id-ID')} · ${iu.status}`,
            menuId: 'keuangan',
            submenuId: 'iuran-anggota',
          });
        }
      });

      data.anggaranKegiatan.forEach((ag) => {
        if (
          ag.namaKegiatan.toLowerCase().includes(q) ||
          ag.kodeAnggaran.toLowerCase().includes(q) ||
          ag.sumberDana.toLowerCase().includes(q) ||
          ag.penanggungJawab.toLowerCase().includes(q) ||
          ag.status.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `anggaran-${ag.id}`,
            title: ag.namaKegiatan,
            subtitle: `Anggaran Kegiatan · Pagu Rp ${ag.paguAnggaran.toLocaleString('id-ID')} · ${ag.status}`,
            menuId: 'keuangan',
            submenuId: 'anggaran-kegiatan',
          });
        }
      });

      data.transaksiKeuangan.forEach((tx) => {
        if (
          tx.uraian.toLowerCase().includes(q) ||
          tx.kategori.toLowerCase().includes(q) ||
          (tx.organisasiTerkait ?? '').toLowerCase().includes(q) ||
          tx.penanggungJawab.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `trx-${tx.id}`,
            title: tx.uraian,
            subtitle: `${tx.jenis} · ${tx.kategori} · Rp ${tx.nominal.toLocaleString('id-ID')}`,
            menuId: 'keuangan',
            submenuId: 'kas-organisasi',
          });
        }
      });
    }

    return hits
      .filter((hit) => hit.isHelpAction || allow(hit.menuId, hit.submenuId))
      .slice(0, 12);
  }, [query, data, accountType, allowedMenus, onOpenHelp]);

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
