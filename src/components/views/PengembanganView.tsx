import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Eye,
  FileBadge2,
  FileText,
  GraduationCap,
  Medal,
  Paperclip,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  JenisDiklat,
  KategoriKarier,
  PartisipanKarier,
  RiwayatDiklat,
  SipramukaData,
  StatusDiklat,
  SubmenuId,
  UserPermissions,
} from '../../types/sipramuka';
import { todayISODate } from '../../utils/exportUtils';
import { Modal } from '../Modal';

interface PengembanganViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  permissions?: UserPermissions;
  onAddDiklat: (payload: Omit<RiwayatDiklat, 'id'>) => void;
  onUpdateDiklat: (id: number, updates: Partial<RiwayatDiklat>) => void;
  onDeleteDiklat: (id: number) => void;
  onAddPartisipan: (payload: Omit<PartisipanKarier, 'id'>) => void;
  onUpdatePartisipan: (id: number, updates: Partial<PartisipanKarier>) => void;
  onDeletePartisipan: (id: number) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const MAX_PDF_BYTES = 550 * 1024;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function dataUrlToBlobUrl(dataUrl: string): string | null {
  try {
    const [header, base64] = dataUrl.split(',');
    if (!header || !base64) return null;
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : 'application/pdf';
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

interface CertAttachment {
  nama: string;
  mime: string;
  ukuran: number;
  dataUrl: string;
}

interface PersonOption {
  label: string;
  nama: string;
  nta: string;
  peran: string;
}

export const PengembanganView: React.FC<PengembanganViewProps> = ({
  activeSubmenu,
  data,
  permissions = { canCreate: true, canEdit: true, canDelete: true },
  onAddDiklat,
  onUpdateDiklat,
  onDeleteDiklat,
  onAddPartisipan,
  onUpdatePartisipan,
  onDeletePartisipan,
  onNotify,
}) => {
  const { canCreate, canEdit, canDelete } = permissions;
  const currentTab: 'diklat' | 'karier-prestasi' =
    activeSubmenu === 'karier-prestasi' || activeSubmenu === 'kelola-partisipan'
      ? 'karier-prestasi'
      : 'diklat';

  // Combined people directory for quick-picking participants
  const peopleOptions = useMemo<PersonOption[]>(() => {
    const seen = new Set<string>();
    const options: PersonOption[] = [];

    data.pembina.forEach((pb) => {
      const key = (pb.nta || pb.nama).trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      options.push({
        label: `${pb.nama} (Pembina · ${pb.nta})`,
        nama: pb.nama,
        nta: pb.nta,
        peran: pb.jabatan || 'Pembina',
      });
    });

    data.pengurus.forEach((pg) => {
      const key = (pg.nta || pg.nama).trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      options.push({
        label: `${pg.nama} (${pg.jabatan} · ${pg.nta})`,
        nama: pg.nama,
        nta: pg.nta,
        peran: pg.jabatan,
      });
    });

    data.anggota.forEach((ag) => {
      const key = (ag.nta || ag.nama).trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      options.push({
        label: `${ag.nama} (${ag.golongan} ${ag.tingkatan} · ${ag.nta})`,
        nama: ag.nama,
        nta: ag.nta,
        peran: `${ag.golongan} ${ag.tingkatan}`,
      });
    });

    return options;
  }, [data.pembina, data.pengurus, data.anggota]);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    title: string;
    label: string;
    onConfirm: () => void;
  } | null>(null);

  // ==================== 1. DIKLAT STATE ====================
  const [diklatSearch, setDiklatSearch] = useState('');
  const [diklatJenisFilter, setDiklatJenisFilter] = useState<'Semua' | JenisDiklat>('Semua');
  const [diklatStatusFilter, setDiklatStatusFilter] = useState<'Semua' | StatusDiklat>('Semua');
  const [diklatModalOpen, setDiklatModalOpen] = useState(false);
  const [editingDiklat, setEditingDiklat] = useState<RiwayatDiklat | null>(null);
  const [diklatNama, setDiklatNama] = useState('');
  const [diklatNta, setDiklatNta] = useState('');
  const [diklatCert, setDiklatCert] = useState<CertAttachment | null>(null);

  const [certPreview, setCertPreview] = useState<{
    title: string;
    subtitle?: string;
    fileName: string;
    mime: string;
    fileSize?: number;
    dataUrl: string;
  } | null>(null);
  const [certBlobUrl, setCertBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!certPreview?.dataUrl) {
      setCertBlobUrl(null);
      return;
    }
    const url = dataUrlToBlobUrl(certPreview.dataUrl);
    setCertBlobUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [certPreview]);

  const filteredDiklat = useMemo(() => {
    const q = diklatSearch.trim().toLowerCase();
    return [...data.diklat]
      .filter((d) => {
        const matchJenis = diklatJenisFilter === 'Semua' || d.jenisKursus === diklatJenisFilter;
        const matchStatus = diklatStatusFilter === 'Semua' || d.status === diklatStatusFilter;
        const matchQuery =
          !q ||
          d.namaPeserta.toLowerCase().includes(q) ||
          d.nta.toLowerCase().includes(q) ||
          d.namaKursus.toLowerCase().includes(q) ||
          d.penyelenggara.toLowerCase().includes(q) ||
          (d.nomorSertifikat ?? '').toLowerCase().includes(q);
        return matchJenis && matchStatus && matchQuery;
      })
      .sort((a, b) => b.tanggalMulai.localeCompare(a.tanggalMulai));
  }, [data.diklat, diklatSearch, diklatJenisFilter, diklatStatusFilter]);

  const diklatStats = useMemo(() => {
    const total = data.diklat.length;
    const lulus = data.diklat.filter((d) => d.status === 'Lulus').length;
    const bersertifikat = data.diklat.filter((d) => Boolean(d.sertifikatDataUrl)).length;
    const kursusMahir = data.diklat.filter((d) =>
      ['KMD', 'KML', 'KPD', 'KPL'].includes(d.jenisKursus)
    ).length;
    return { total, lulus, bersertifikat, kursusMahir };
  }, [data.diklat]);

  const openCreateDiklat = () => {
    setEditingDiklat(null);
    setDiklatNama('');
    setDiklatNta('');
    setDiklatCert(null);
    setDiklatModalOpen(true);
  };

  const openEditDiklat = (item: RiwayatDiklat) => {
    setEditingDiklat(item);
    setDiklatNama(item.namaPeserta);
    setDiklatNta(item.nta);
    setDiklatCert(
      item.sertifikatDataUrl
        ? {
            nama: item.sertifikatNama || 'sertifikat-diklat',
            mime:
              item.sertifikatMime ||
              (item.sertifikatDataUrl.startsWith('data:application/pdf')
                ? 'application/pdf'
                : 'image/jpeg'),
            ukuran: item.sertifikatUkuran || 0,
            dataUrl: item.sertifikatDataUrl,
          }
        : null
    );
    setDiklatModalOpen(true);
  };

  const handleCertSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (!allowedImage && !isPdf) {
      onNotify?.(
        'Format sertifikat tidak didukung. Unggah PDF atau gambar (JPG, PNG, WEBP).',
        'error'
      );
      return;
    }

    if (isPdf && file.size > MAX_PDF_BYTES) {
      onNotify?.(
        `Ukuran sertifikat PDF (${formatBytes(file.size)}) melebihi batas maksimal 550 KB.`,
        'error'
      );
      return;
    }
    if (allowedImage && file.size > MAX_IMAGE_BYTES) {
      onNotify?.(
        `Ukuran gambar (${formatBytes(file.size)}) melebihi batas maksimal 3 MB.`,
        'error'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (
        !result.startsWith('data:application/pdf') &&
        !result.startsWith('data:image/jpeg') &&
        !result.startsWith('data:image/png') &&
        !result.startsWith('data:image/webp')
      ) {
        onNotify?.('Isi berkas sertifikat tidak valid.', 'error');
        return;
      }
      setDiklatCert({
        nama: file.name,
        mime: isPdf ? 'application/pdf' : file.type,
        ukuran: file.size,
        dataUrl: result,
      });
      onNotify?.(`Sertifikat "${file.name}" siap dilampirkan.`, 'success');
    };
    reader.onerror = () => {
      onNotify?.('Gagal membaca file sertifikat.', 'error');
    };
    reader.readAsDataURL(file);
  };

  // ==================== 2. KARIER & PRESTASI STATE ====================
  const [karierSearch, setKarierSearch] = useState('');
  const [karierKategoriFilter, setKarierKategoriFilter] = useState<'Semua' | KategoriKarier>(
    'Semua'
  );
  const [karierStatusFilter, setKarierStatusFilter] = useState<string>('Semua');
  const [karierModalOpen, setKarierModalOpen] = useState(false);
  const [editingKarier, setEditingKarier] = useState<PartisipanKarier | null>(null);
  const [karierNama, setKarierNama] = useState('');
  const [karierNta, setKarierNta] = useState('');

  const filteredKarier = useMemo(() => {
    const q = karierSearch.trim().toLowerCase();
    return data.partisipanKarier.filter((p) => {
      const resolvedKategori: KategoriKarier = p.kategori ?? 'SKU / SKK';
      const matchKategori =
        karierKategoriFilter === 'Semua' || resolvedKategori === karierKategoriFilter;
      const matchStatus = karierStatusFilter === 'Semua' || p.status === karierStatusFilter;
      const matchQuery =
        !q ||
        p.nama.toLowerCase().includes(q) ||
        p.nta.toLowerCase().includes(q) ||
        p.program.toLowerCase().includes(q) ||
        (p.tingkatGolongan ?? '').toLowerCase().includes(q) ||
        (p.nomorSk ?? '').toLowerCase().includes(q) ||
        (p.catatan ?? '').toLowerCase().includes(q);
      return matchKategori && matchStatus && matchQuery;
    });
  }, [data.partisipanKarier, karierSearch, karierKategoriFilter, karierStatusFilter]);

  const karierStats = useMemo(() => {
    const total = data.partisipanKarier.length;
    const sku = data.partisipanKarier.filter(
      (p) => (p.kategori ?? 'SKU / SKK') === 'SKU / SKK'
    ).length;
    const garuda = data.partisipanKarier.filter((p) => p.kategori === 'Pramuka Garuda').length;
    const tandaJasa = data.partisipanKarier.filter((p) => p.kategori === 'Tanda Jasa').length;
    return { total, sku, garuda, tandaJasa };
  }, [data.partisipanKarier]);

  const openCreateKarier = () => {
    setEditingKarier(null);
    setKarierNama('');
    setKarierNta('');
    setKarierModalOpen(true);
  };

  const openEditKarier = (item: PartisipanKarier) => {
    setEditingKarier(item);
    setKarierNama(item.nama);
    setKarierNta(item.nta);
    setKarierModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* ============================================================
          SUBMENU 1: DIKLAT (KMD, KML, LPK + SERTIFIKAT)
         ============================================================ */}
      {currentTab === 'diklat' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Riwayat Diklat</span>
                <GraduationCap className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {diklatStats.total}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Lulus Kursus</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {diklatStats.lulus}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Kursus Mahir (KMD/L/P)</span>
                <BookOpenCheck className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {diklatStats.kursusMahir}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Sertifikat Diarsipkan</span>
                <FileBadge2 className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {diklatStats.bersertifikat}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={diklatSearch}
                  onChange={(e) => setDiklatSearch(e.target.value)}
                  placeholder="Cari nama peserta, NTA, kursus, atau no. sertifikat..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <select
                value={diklatJenisFilter}
                onChange={(e) => setDiklatJenisFilter(e.target.value as 'Semua' | JenisDiklat)}
                aria-label="Filter jenis kursus diklat"
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
              >
                <option value="Semua">Semua Jenis Kursus</option>
                <option value="KMD">KMD</option>
                <option value="KML">KML</option>
                <option value="KPD">KPD</option>
                <option value="KPL">KPL</option>
                <option value="LPK">LPK</option>
                <option value="Kursus Lainnya">Kursus Lainnya</option>
              </select>

              <select
                value={diklatStatusFilter}
                onChange={(e) => setDiklatStatusFilter(e.target.value as 'Semua' | StatusDiklat)}
                aria-label="Filter status diklat"
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
              >
                <option value="Semua">Semua Status</option>
                <option value="Lulus">Lulus</option>
                <option value="Sedang Mengikuti">Sedang Mengikuti</option>
                <option value="Terdaftar">Terdaftar</option>
              </select>
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={openCreateDiklat}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Riwayat Diklat</span>
              </button>
            )}
          </div>

          {filteredDiklat.length === 0 ? (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-3">
              <GraduationCap className="w-9 h-9 text-[#9C7683] mx-auto" />
              <p className="text-sm text-[#B894A1]">
                Belum ada riwayat kursus/diklat anggota atau pembina yang sesuai filter.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateDiklat}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Catat Diklat Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#3D1A26] bg-[#16070C] text-[11px] uppercase tracking-wider text-[#B894A1]">
                      <th className="py-3 px-4 font-semibold">Peserta & NTA</th>
                      <th className="py-3 px-4 font-semibold">Jenis & Nama Kursus</th>
                      <th className="py-3 px-4 font-semibold">Penyelenggara & Tanggal</th>
                      <th className="py-3 px-4 font-semibold">Status & No. Sertifikat</th>
                      <th className="py-3 px-4 font-semibold">Berkas Sertifikat</th>
                      {(canEdit || canDelete) && (
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#331520]">
                    {filteredDiklat.map((item) => (
                      <tr key={item.id} className="hover:bg-[#2A1019] transition-colors align-top">
                        <td className="py-3.5 px-4 min-w-[180px]">
                          <div className="font-medium text-white">{item.namaPeserta}</div>
                          <div className="font-mono text-xs text-[#B894A1] tabular-nums mt-0.5">
                            {item.nta}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 min-w-[220px] max-w-md">
                          <div className="text-xs font-semibold text-amber-400">
                            {item.jenisKursus}
                          </div>
                          <div className="text-sm text-[#FAF2F5] font-medium mt-0.5 leading-snug">
                            {item.namaKursus}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 min-w-[180px]">
                          <div className="text-xs text-[#E5CDD5]">{item.penyelenggara}</div>
                          <div className="text-xs text-[#B894A1] tabular-nums mt-0.5">
                            {item.tanggalMulai}
                            {item.tanggalSelesai ? ` s.d. ${item.tanggalSelesai}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div
                            className={`text-xs font-semibold ${
                              item.status === 'Lulus'
                                ? 'text-emerald-400'
                                : item.status === 'Sedang Mengikuti'
                                  ? 'text-amber-400'
                                  : 'text-sky-400'
                            }`}
                          >
                            {item.status}
                          </div>
                          <div className="font-mono text-xs text-[#B894A1] tabular-nums mt-0.5">
                            {item.nomorSertifikat || 'No. sertifikat belum dicatat'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.sertifikatDataUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setCertPreview({
                                  title: `Sertifikat ${item.jenisKursus} · ${item.namaPeserta}`,
                                  subtitle: `${item.namaKursus}${item.nomorSertifikat ? ` · No. ${item.nomorSertifikat}` : ''}`,
                                  fileName:
                                    item.sertifikatNama ||
                                    `sertifikat-${item.jenisKursus.toLowerCase()}.pdf`,
                                  mime:
                                    item.sertifikatMime ||
                                    (item.sertifikatDataUrl!.startsWith('data:application/pdf')
                                      ? 'application/pdf'
                                      : 'image/jpeg'),
                                  fileSize: item.sertifikatUkuran,
                                  dataUrl: item.sertifikatDataUrl!,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-rose-200 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat Sertifikat</span>
                            </button>
                          ) : (
                            <span className="text-xs text-[#9C7683]">Belum diunggah</span>
                          )}
                        </td>
                        {(canEdit || canDelete) && (
                          <td className="py-3.5 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditDiklat(item)}
                                  title="Edit Riwayat Diklat"
                                  aria-label={`Edit ${item.namaPeserta}`}
                                  className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      title: 'Hapus Riwayat Diklat',
                                      label: `${item.jenisKursus} - ${item.namaPeserta}`,
                                      onConfirm: () => onDeleteDiklat(item.id),
                                    })
                                  }
                                  title="Hapus Riwayat Diklat"
                                  aria-label={`Hapus ${item.namaPeserta}`}
                                  className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ============================================================
          SUBMENU 2: KARIER (SKU/SKK, PRAMUKA GARUDA, TANDA JASA)
         ============================================================ */}
      {currentTab === 'karier-prestasi' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Pencatatan</span>
                <Award className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {karierStats.total}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>SKU / SKK</span>
                <BookOpenCheck className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {karierStats.sku}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Pramuka Garuda</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {karierStats.garuda}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Tanda Jasa</span>
                <Medal className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {karierStats.tandaJasa}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={karierSearch}
                  onChange={(e) => setKarierSearch(e.target.value)}
                  placeholder="Cari nama, NTA, program SKU/SKK, Garuda, atau tanda jasa..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <div className="inline-flex flex-wrap items-center rounded-lg border border-[#3D1A26] bg-[#16070C] p-1">
                {(['Semua', 'SKU / SKK', 'Pramuka Garuda', 'Tanda Jasa'] as const).map((kat) => {
                  const active = karierKategoriFilter === kat;
                  return (
                    <button
                      key={kat}
                      type="button"
                      onClick={() => setKarierKategoriFilter(kat)}
                      className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        active ? 'bg-[#361320] text-white' : 'text-[#B894A1] hover:text-white'
                      }`}
                    >
                      {kat}
                    </button>
                  );
                })}
              </div>

              <select
                value={karierStatusFilter}
                onChange={(e) => setKarierStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
                aria-label="Filter status karier"
              >
                <option value="Semua">Semua Status</option>
                <option value="Berjalan">Berjalan</option>
                <option value="Uji SKU Tahap 2">Uji SKU Tahap 2</option>
                <option value="Lolos Verifikasi">Lolos Verifikasi</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={openCreateKarier}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Karier / Prestasi</span>
              </button>
            )}
          </div>

          {filteredKarier.length === 0 ? (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-3">
              <Medal className="w-9 h-9 text-[#9C7683] mx-auto" />
              <p className="text-sm text-[#B894A1]">
                Belum ada catatan SKU/SKK, Pramuka Garuda, atau Tanda Jasa yang sesuai.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateKarier}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Catat Karier Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredKarier.map((p) => {
                const resolvedKategori: KategoriKarier = p.kategori ?? 'SKU / SKK';
                const catatanText =
                  p.catatan?.trim() || p.tkkWajib || 'Belum ada catatan pembina.';

                return (
                  <div
                    key={p.id}
                    className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-mono text-[#B894A1] tabular-nums">
                            {p.nta} · {resolvedKategori}
                            {p.tanggalPencapaian ? ` · ${p.tanggalPencapaian}` : ''}
                          </div>
                          <h3 className="font-semibold text-white mt-0.5 truncate">{p.nama}</h3>
                          <p className="text-sm text-amber-400 font-medium mt-0.5">{p.program}</p>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            p.status === 'Lolos Verifikasi' || p.status === 'Selesai'
                              ? 'text-emerald-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>

                      {(p.tingkatGolongan || p.nomorSk) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#DFC7CF]">
                          {p.tingkatGolongan && (
                            <span>
                              Tingkat / Predikat:{' '}
                              <strong className="text-white">{p.tingkatGolongan}</strong>
                            </span>
                          )}
                          {p.nomorSk && (
                            <span className="font-mono tabular-nums">
                              SK: <strong className="text-white">{p.nomorSk}</strong>
                            </span>
                          )}
                        </div>
                      )}

                      <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300 mb-1">
                          <FileText className="w-3.5 h-3.5" />
                          <span>Catatan</span>
                        </div>
                        <p className="text-xs text-[#E5CDD5] leading-relaxed">{catatanText}</p>
                      </div>
                    </div>

                    {(canEdit || canDelete) && (
                      <div className="pt-3 border-t border-[#331520] flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditKarier(p)}
                            title="Edit Catatan Karier"
                            aria-label={`Edit ${p.nama}`}
                            className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                title: 'Hapus Catatan Karier',
                                label: `${p.nama} (${p.program})`,
                                onConfirm: () => onDeletePartisipan(p.id),
                              })
                            }
                            title="Hapus Catatan Karier"
                            aria-label={`Hapus ${p.nama}`}
                            className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ============================================================
          MODAL: FORM RIWAYAT DIKLAT + SERTIFIKAT
         ============================================================ */}
      <Modal
        isOpen={diklatModalOpen}
        title={editingDiklat ? 'Edit Riwayat Diklat' : 'Catat Riwayat Diklat Baru'}
        subtitle="Arsipkan kursus KMD, KML, KPD, KPL, LPK beserta sertifikat PDF/gambar"
        maxWidthClass="max-w-xl"
        onClose={() => setDiklatModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const payload: Omit<RiwayatDiklat, 'id'> = {
              namaPeserta: diklatNama.trim(),
              nta: diklatNta.trim(),
              jenisKursus: (fd.get('jenisKursus') as JenisDiklat) || 'KMD',
              namaKursus: String(fd.get('namaKursus') || '').trim(),
              penyelenggara: String(fd.get('penyelenggara') || '').trim(),
              tanggalMulai: String(fd.get('tanggalMulai') || todayISODate()).trim(),
              tanggalSelesai: String(fd.get('tanggalSelesai') || '').trim() || undefined,
              nomorSertifikat: String(fd.get('nomorSertifikat') || '').trim() || undefined,
              status: (fd.get('status') as StatusDiklat) || 'Lulus',
              sertifikatNama: diklatCert?.nama,
              sertifikatMime: diklatCert?.mime,
              sertifikatUkuran: diklatCert?.ukuran,
              sertifikatDataUrl: diklatCert?.dataUrl,
            };
            if (editingDiklat) {
              onUpdateDiklat(editingDiklat.id, payload);
            } else {
              onAddDiklat(payload);
            }
            setDiklatModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Pilih Cepat dari Database Anggota / Pembina (Opsional)
            </label>
            <select
              defaultValue=""
              onChange={(e) => {
                const selected = peopleOptions.find((opt) => opt.nta === e.target.value);
                if (selected) {
                  setDiklatNama(selected.nama);
                  setDiklatNta(selected.nta);
                }
              }}
              className={inputClass}
            >
              <option value="">-- Pilih untuk mengisi nama & NTA otomatis --</option>
              {peopleOptions.map((opt) => (
                <option key={opt.nta} value={opt.nta}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nama Peserta</label>
              <input
                required
                value={diklatNama}
                onChange={(e) => setDiklatNama(e.target.value)}
                placeholder="Nama lengkap peserta"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">NTA</label>
              <input
                required
                value={diklatNta}
                onChange={(e) => setDiklatNta(e.target.value)}
                placeholder="09.01.045.202401"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Jenis Kursus</label>
              <select
                name="jenisKursus"
                defaultValue={editingDiklat?.jenisKursus ?? 'KMD'}
                className={inputClass}
              >
                <option value="KMD">KMD (Kursus Mahir Dasar)</option>
                <option value="KML">KML (Kursus Mahir Lanjutan)</option>
                <option value="KPD">KPD (Kursus Pelatih Dasar)</option>
                <option value="KPL">KPL (Kursus Pelatih Lanjutan)</option>
                <option value="LPK">LPK (Latihan Pengembangan Kepemimpinan)</option>
                <option value="Kursus Lainnya">Kursus Lainnya</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Status</label>
              <select
                name="status"
                defaultValue={editingDiklat?.status ?? 'Lulus'}
                className={inputClass}
              >
                <option value="Lulus">Lulus</option>
                <option value="Sedang Mengikuti">Sedang Mengikuti</option>
                <option value="Terdaftar">Terdaftar</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Nama Lengkap Kursus / Diklat
            </label>
            <input
              required
              name="namaKursus"
              defaultValue={editingDiklat?.namaKursus ?? ''}
              placeholder="Contoh: Kursus Pembina Pramuka Mahir Tingkat Dasar (KMD)"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Penyelenggara
              </label>
              <input
                required
                name="penyelenggara"
                defaultValue={editingDiklat?.penyelenggara ?? 'Pusdiklatcab Kab. Garut'}
                placeholder="Pusdiklatcab / DKC / Kwarcab"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nomor Sertifikat / Ijazah
              </label>
              <input
                name="nomorSertifikat"
                defaultValue={editingDiklat?.nomorSertifikat ?? ''}
                placeholder="KMD/0905/2026/0012"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Tanggal Mulai</label>
              <input
                required
                type="date"
                name="tanggalMulai"
                defaultValue={editingDiklat?.tanggalMulai ?? todayISODate()}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tanggal Selesai (Opsional)
              </label>
              <input
                type="date"
                name="tanggalSelesai"
                defaultValue={editingDiklat?.tanggalSelesai ?? ''}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
              Upload Sertifikat (PDF maks. 550 KB atau JPG/PNG maks. 3 MB)
            </label>
            {diklatCert ? (
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C]">
                <div className="min-w-0 flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-rose-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">{diklatCert.nama}</div>
                    <div className="text-[11px] text-[#B894A1] tabular-nums">
                      {formatBytes(diklatCert.ukuran)} ·{' '}
                      {diklatCert.mime === 'application/pdf' ? 'PDF' : 'Gambar'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDiklatCert(null)}
                  className="p-1 rounded text-rose-400 hover:bg-rose-950/60"
                  aria-label="Hapus sertifikat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-[#4E2231] bg-[#16070C] hover:border-[#C81E4B] text-xs text-[#DFC7CF] cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-rose-300" />
                <span>Unggah file sertifikat (PDF / JPG / PNG)</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleCertSelect}
                />
              </label>
            )}
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDiklatModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
            >
              Simpan Riwayat
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: FORM KARIER (SKU/SKK, PRAMUKA GARUDA, TANDA JASA)
         ============================================================ */}
      <Modal
        isOpen={karierModalOpen}
        title={editingKarier ? 'Edit Catatan Karier' : 'Catat Karier & Prestasi Baru'}
        subtitle="Pencatatan SKU/SKK, Pramuka Garuda, dan Tanda Jasa anggota atau pembina"
        maxWidthClass="max-w-xl"
        onClose={() => setKarierModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const payload: Omit<PartisipanKarier, 'id'> = {
              nama: karierNama.trim(),
              nta: karierNta.trim(),
              kategori: (fd.get('kategori') as KategoriKarier) || 'SKU / SKK',
              program: String(fd.get('program') || '').trim(),
              tingkatGolongan: String(fd.get('tingkatGolongan') || '').trim() || undefined,
              nomorSk: String(fd.get('nomorSk') || '').trim() || undefined,
              tanggalPencapaian: String(fd.get('tanggalPencapaian') || '').trim() || undefined,
              status: (fd.get('status') as PartisipanKarier['status']) || 'Berjalan',
              catatan: String(fd.get('catatan') || '').trim(),
            };
            if (editingKarier) {
              onUpdatePartisipan(editingKarier.id, payload);
            } else {
              onAddPartisipan(payload);
            }
            setKarierModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Pilih Cepat dari Database Anggota / Pembina (Opsional)
            </label>
            <select
              defaultValue=""
              onChange={(e) => {
                const selected = peopleOptions.find((opt) => opt.nta === e.target.value);
                if (selected) {
                  setKarierNama(selected.nama);
                  setKarierNta(selected.nta);
                }
              }}
              className={inputClass}
            >
              <option value="">-- Pilih untuk mengisi nama & NTA otomatis --</option>
              {peopleOptions.map((opt) => (
                <option key={opt.nta} value={opt.nta}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nama Anggota / Pembina
              </label>
              <input
                required
                value={karierNama}
                onChange={(e) => setKarierNama(e.target.value)}
                placeholder="Nama lengkap"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">NTA</label>
              <input
                required
                value={karierNta}
                onChange={(e) => setKarierNta(e.target.value)}
                placeholder="09.01.046.202506"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Kategori</label>
              <select
                name="kategori"
                defaultValue={editingKarier?.kategori ?? 'SKU / SKK'}
                className={inputClass}
              >
                <option value="SKU / SKK">SKU / SKK</option>
                <option value="Pramuka Garuda">Pramuka Garuda</option>
                <option value="Tanda Jasa">Tanda Jasa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Status</label>
              <select
                name="status"
                defaultValue={editingKarier?.status ?? 'Berjalan'}
                className={inputClass}
              >
                <option value="Berjalan">Berjalan</option>
                <option value="Uji SKU Tahap 2">Uji SKU Tahap 2</option>
                <option value="Lolos Verifikasi">Lolos Verifikasi</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Program / Pencapaian / Nama Tanda Jasa
            </label>
            <input
              required
              name="program"
              defaultValue={editingKarier?.program ?? ''}
              placeholder="Contoh: Kenaikan Penegak Laksana / Seleksi Pramuka Garuda / Lencana Pancawarsa"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tingkat / Predikat
              </label>
              <input
                name="tingkatGolongan"
                defaultValue={editingKarier?.tingkatGolongan ?? ''}
                placeholder="Penegak Laksana"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nomor SK / Piagam
              </label>
              <input
                name="nomorSk"
                defaultValue={editingKarier?.nomorSk ?? ''}
                placeholder="SK-KWARCAB/..."
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Tanggal</label>
              <input
                type="date"
                name="tanggalPencapaian"
                defaultValue={editingKarier?.tanggalPencapaian ?? todayISODate()}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Catatan</label>
            <textarea
              name="catatan"
              rows={3}
              defaultValue={editingKarier?.catatan ?? editingKarier?.tkkWajib ?? ''}
              placeholder="Tuliskan catatan kelulusan SKU/SKK, berkas verifikasi Garuda, atau keterangan tanda jasa..."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setKarierModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: PRATINJAU SERTIFIKAT DIKLAT (PDF / GAMBAR)
         ============================================================ */}
      <Modal
        isOpen={Boolean(certPreview)}
        title={certPreview?.title || 'Pratinjau Sertifikat'}
        subtitle={
          certPreview
            ? `${certPreview.subtitle || ''}${certPreview.fileSize ? ` · ${formatBytes(certPreview.fileSize)}` : ''}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
        onClose={() => setCertPreview(null)}
      >
        {certPreview && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-[#DFC7CF] truncate">
                Berkas: <span className="font-mono text-white">{certPreview.fileName}</span>
              </div>
              {certBlobUrl && (
                <a
                  href={certBlobUrl}
                  download={certPreview.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Sertifikat</span>
                </a>
              )}
            </div>

            {certPreview.mime === 'application/pdf' ? (
              certBlobUrl ? (
                <iframe
                  src={certBlobUrl}
                  title={certPreview.fileName}
                  className="w-full h-[65vh] rounded-xl border border-[#3D1A26] bg-white"
                />
              ) : (
                <div className="p-8 text-center text-xs text-[#B894A1] rounded-xl border border-[#3D1A26] bg-[#16070C]">
                  Sertifikat PDF tidak dapat ditampilkan. Silakan unduh berkas.
                </div>
              )
            ) : (
              <div className="rounded-xl border border-[#3D1A26] bg-[#16070C] p-3 flex items-center justify-center max-h-[68vh] overflow-auto">
                <img
                  src={certPreview.dataUrl}
                  alt={certPreview.fileName}
                  className="max-w-full max-h-[62vh] object-contain rounded-lg"
                />
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ============================================================
          MODAL: KONFIRMASI HAPUS
         ============================================================ */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.title || 'Konfirmasi Hapus'}
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[#E5CDD5]">
              Apakah Anda yakin ingin menghapus <strong className="text-white">{deleteTarget.label}</strong>?
              Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTarget.onConfirm();
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
