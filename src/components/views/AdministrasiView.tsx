import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DokumenKegiatan,
  JenisDokumenKegiatan,
  JenisSurat,
  NotulensiRapat,
  PesertaNotulensi,
  SifatSurat,
  SipramukaData,
  StatusDokumenKegiatan,
  SubmenuId,
  SuratMenyurat,
  UserPermissions,
} from '../../types/sipramuka';
import { todayISODate } from '../../utils/exportUtils';
import {
  loadDokumenLampiranChunksFromFirestore,
  loadSuratLampiranChunksFromFirestore,
} from '../../utils/firestoreSync';
import { Modal } from '../Modal';

interface AdministrasiViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  permissions?: UserPermissions;
  onAddSurat: (payload: Omit<SuratMenyurat, 'id'>) => void;
  onUpdateSurat: (id: number, updates: Partial<SuratMenyurat>) => void;
  onDeleteSurat: (id: number) => void;
  onAddDokumen: (payload: Omit<DokumenKegiatan, 'id'>) => void;
  onUpdateDokumen: (id: number, updates: Partial<DokumenKegiatan>) => void;
  onDeleteDokumen: (id: number) => void;
  onAddNotulensi: (payload: Omit<NotulensiRapat, 'id'>) => void;
  onUpdateNotulensi: (id: number, updates: Partial<NotulensiRapat>) => void;
  onDeleteNotulensi: (id: number) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const MAX_DOKUMEN_PDF_BYTES = 10 * 1024 * 1024; // 10 MB untuk E-Proposal & LPJ
const MAX_SURAT_PDF_BYTES = 5 * 1024 * 1024; // 5 MB untuk Catatan Surat

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

function formatRupiah(value?: number): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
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

interface PdfAttachmentPayload {
  nama: string;
  mime: string;
  ukuran: number;
  dataUrl: string;
}

interface PreviewTarget {
  title: string;
  subtitle?: string;
  fileName: string;
  fileSize?: number;
  dataUrl: string;
}

export const AdministrasiView: React.FC<AdministrasiViewProps> = ({
  activeSubmenu,
  data,
  permissions = { canCreate: true, canEdit: true, canDelete: true },
  onAddSurat,
  onUpdateSurat,
  onDeleteSurat,
  onAddDokumen,
  onUpdateDokumen,
  onDeleteDokumen,
  onAddNotulensi,
  onUpdateNotulensi,
  onDeleteNotulensi,
  onNotify,
}) => {
  const { canCreate, canEdit, canDelete } = permissions;
  const currentTab: 'surat-menyurat' | 'e-proposal-lpj' | 'notulensi-rapat' =
    activeSubmenu === 'e-proposal-lpj' || activeSubmenu === 'notulensi-rapat'
      ? activeSubmenu
      : 'surat-menyurat';

  // Common preview modal state
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!previewTarget?.dataUrl) {
      setPreviewBlobUrl(null);
      return;
    }
    const url = dataUrlToBlobUrl(previewTarget.dataUrl);
    setPreviewBlobUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [previewTarget]);

  // Confirmation modal for deletion
  const [deleteTarget, setDeleteTarget] = useState<{
    title: string;
    label: string;
    onConfirm: () => void;
  } | null>(null);

  // ==================== 1. SURAT MASUK & KELUAR STATE ====================
  const [suratSearch, setSuratSearch] = useState('');
  const [suratJenisFilter, setSuratJenisFilter] = useState<'Semua' | JenisSurat>('Semua');
  const [suratModalOpen, setSuratModalOpen] = useState(false);
  const [editingSurat, setEditingSurat] = useState<SuratMenyurat | null>(null);
  const [suratAttachment, setSuratAttachment] = useState<PdfAttachmentPayload | null>(null);

  const filteredSurat = useMemo(() => {
    const q = suratSearch.trim().toLowerCase();
    return [...data.suratMenyurat]
      .filter((s) => {
        const matchJenis = suratJenisFilter === 'Semua' || s.jenis === suratJenisFilter;
        const matchQuery =
          !q ||
          s.nomorSurat.toLowerCase().includes(q) ||
          s.perihal.toLowerCase().includes(q) ||
          s.pengirimTujuan.toLowerCase().includes(q) ||
          (s.ringkasan ?? '').toLowerCase().includes(q);
        return matchJenis && matchQuery;
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.suratMenyurat, suratSearch, suratJenisFilter]);

  const suratStats = useMemo(() => {
    const total = data.suratMenyurat.length;
    const masuk = data.suratMenyurat.filter((s) => s.jenis === 'Surat Masuk').length;
    const keluar = data.suratMenyurat.filter((s) => s.jenis === 'Surat Keluar').length;
    const berlampiran = data.suratMenyurat.filter((s) =>
      Boolean(s.lampiranDataUrl || (s.lampiranChunkCount && s.lampiranChunkCount > 0))
    ).length;
    return { total, masuk, keluar, berlampiran };
  }, [data.suratMenyurat]);

  const [loadingSuratPdfId, setLoadingSuratPdfId] = useState<number | null>(null);

  const resolveSuratPdfUrl = async (item: SuratMenyurat): Promise<string | null> => {
    if (item.lampiranDataUrl) return item.lampiranDataUrl;
    if (item.lampiranChunkCount && item.lampiranChunkCount > 0) {
      try {
        setLoadingSuratPdfId(item.id);
        const loaded = await loadSuratLampiranChunksFromFirestore(
          item.id,
          item.lampiranChunkCount
        );
        if (!loaded) {
          onNotify?.('Lampiran PDF tidak ditemukan di server.', 'error');
        }
        return loaded;
      } catch {
        onNotify?.('Gagal memuat lampiran PDF dari server.', 'error');
        return null;
      } finally {
        setLoadingSuratPdfId(null);
      }
    }
    return null;
  };

  const handlePreviewSuratPdf = async (item: SuratMenyurat) => {
    const url = await resolveSuratPdfUrl(item);
    if (!url) return;
    setPreviewTarget({
      title: item.perihal,
      subtitle: `${item.jenis} · ${item.nomorSurat}`,
      fileName: item.lampiranNama || `${item.nomorSurat}.pdf`,
      fileSize: item.lampiranUkuran,
      dataUrl: url,
    });
  };

  const openCreateSurat = () => {
    setEditingSurat(null);
    setSuratAttachment(null);
    setSuratModalOpen(true);
  };

  const openEditSurat = async (item: SuratMenyurat) => {
    setEditingSurat(item);
    if (item.lampiranDataUrl) {
      setSuratAttachment({
        nama: item.lampiranNama || 'lampiran-surat.pdf',
        mime: item.lampiranMime || 'application/pdf',
        ukuran: item.lampiranUkuran || 0,
        dataUrl: item.lampiranDataUrl,
      });
      setSuratModalOpen(true);
      return;
    }
    setSuratAttachment(null);
    setSuratModalOpen(true);
    if (item.lampiranChunkCount && item.lampiranChunkCount > 0) {
      const loaded = await resolveSuratPdfUrl(item);
      if (loaded) {
        setSuratAttachment({
          nama: item.lampiranNama || 'lampiran-surat.pdf',
          mime: item.lampiranMime || 'application/pdf',
          ukuran: item.lampiranUkuran || 0,
          dataUrl: loaded,
        });
      }
    }
  };

  // ==================== 2. E-PROPOSAL & LPJ STATE ====================
  const [dokSearch, setDokSearch] = useState('');
  const [dokJenisFilter, setDokJenisFilter] = useState<'Semua' | JenisDokumenKegiatan>('Semua');
  const [dokStatusFilter, setDokStatusFilter] = useState<'Semua' | StatusDokumenKegiatan>('Semua');
  const [dokModalOpen, setDokModalOpen] = useState(false);
  const [editingDok, setEditingDok] = useState<DokumenKegiatan | null>(null);
  const [dokAttachment, setDokAttachment] = useState<PdfAttachmentPayload | null>(null);
  const [loadingDokPdfId, setLoadingDokPdfId] = useState<number | null>(null);
  const [loadingDokModalPdf, setLoadingDokModalPdf] = useState(false);

  const filteredDok = useMemo(() => {
    const q = dokSearch.trim().toLowerCase();
    return [...data.dokumenKegiatan]
      .filter((d) => {
        const matchJenis = dokJenisFilter === 'Semua' || d.jenis === dokJenisFilter;
        const matchStatus = dokStatusFilter === 'Semua' || d.status === dokStatusFilter;
        const matchQuery =
          !q ||
          d.judul.toLowerCase().includes(q) ||
          (d.kodeDokumen ?? '').toLowerCase().includes(q) ||
          (d.kegiatanTerkait ?? '').toLowerCase().includes(q) ||
          d.pengaju.toLowerCase().includes(q);
        return matchJenis && matchStatus && matchQuery;
      })
      .sort((a, b) => b.tanggalPengajuan.localeCompare(a.tanggalPengajuan));
  }, [data.dokumenKegiatan, dokSearch, dokJenisFilter, dokStatusFilter]);

  const dokStats = useMemo(() => {
    const total = data.dokumenKegiatan.length;
    const diajukan = data.dokumenKegiatan.filter((d) => d.status === 'Diajukan').length;
    const revisi = data.dokumenKegiatan.filter((d) => d.status === 'Revisi').length;
    const disetujui = data.dokumenKegiatan.filter((d) => d.status === 'Disetujui').length;
    return { total, diajukan, revisi, disetujui };
  }, [data.dokumenKegiatan]);

  const resolveDokPdfUrl = async (dok: DokumenKegiatan): Promise<string | null> => {
    if (dok.lampiranDataUrl) return dok.lampiranDataUrl;
    if (dok.lampiranChunkCount && dok.lampiranChunkCount > 0) {
      try {
        setLoadingDokPdfId(dok.id);
        const loaded = await loadDokumenLampiranChunksFromFirestore(
          dok.id,
          dok.lampiranChunkCount
        );
        if (!loaded) {
          onNotify?.('Lampiran PDF dokumen tidak ditemukan di server.', 'error');
        }
        return loaded;
      } catch {
        onNotify?.('Gagal memuat lampiran PDF dokumen dari server.', 'error');
        return null;
      } finally {
        setLoadingDokPdfId(null);
      }
    }
    return null;
  };

  const handlePreviewDokPdf = async (dok: DokumenKegiatan) => {
    const url = await resolveDokPdfUrl(dok);
    if (!url) return;
    setPreviewTarget({
      title: dok.judul,
      subtitle: `${dok.jenis} · ${dok.kodeDokumen || ''} · Status: ${dok.status}`,
      fileName: dok.lampiranNama || `${dok.kodeDokumen || 'dokumen'}.pdf`,
      fileSize: dok.lampiranUkuran,
      dataUrl: url,
    });
  };

  const openCreateDok = () => {
    setEditingDok(null);
    setDokAttachment(null);
    setLoadingDokModalPdf(false);
    setDokModalOpen(true);
  };

  const openEditDok = async (item: DokumenKegiatan) => {
    setEditingDok(item);
    if (item.lampiranDataUrl) {
      setDokAttachment({
        nama: item.lampiranNama || 'dokumen-kegiatan.pdf',
        mime: item.lampiranMime || 'application/pdf',
        ukuran: item.lampiranUkuran || 0,
        dataUrl: item.lampiranDataUrl,
      });
      setLoadingDokModalPdf(false);
      setDokModalOpen(true);
      return;
    }
    setDokAttachment(null);
    setDokModalOpen(true);
    if (item.lampiranChunkCount && item.lampiranChunkCount > 0) {
      setLoadingDokModalPdf(true);
      const loaded = await resolveDokPdfUrl(item);
      setLoadingDokModalPdf(false);
      if (loaded) {
        setDokAttachment({
          nama: item.lampiranNama || 'dokumen-kegiatan.pdf',
          mime: item.lampiranMime || 'application/pdf',
          ukuran: item.lampiranUkuran || 0,
          dataUrl: loaded,
        });
      }
    }
  };

  // ==================== 3. NOTULENSI RAPAT STATE ====================
  const [notulensiSearch, setNotulensiSearch] = useState('');
  const [notulensiModalOpen, setNotulensiModalOpen] = useState(false);
  const [editingNotulensi, setEditingNotulensi] = useState<NotulensiRapat | null>(null);
  const [formAttendees, setFormAttendees] = useState<PesertaNotulensi[]>([]);
  const [detailNotulensiId, setDetailNotulensiId] = useState<number | null>(null);
  const [customAttendeeName, setCustomAttendeeName] = useState('');
  const [customAttendeeRole, setCustomAttendeeRole] = useState('');
  const [customAttendeeNta, setCustomAttendeeNta] = useState('');

  const detailNotulensi = useMemo(
    () => data.notulensiRapat.find((n) => n.id === detailNotulensiId) ?? null,
    [data.notulensiRapat, detailNotulensiId]
  );

  const filteredNotulensi = useMemo(() => {
    const q = notulensiSearch.trim().toLowerCase();
    return [...data.notulensiRapat]
      .filter((n) => {
        if (!q) return true;
        return (
          n.judulRapat.toLowerCase().includes(q) ||
          n.tempat.toLowerCase().includes(q) ||
          n.pimpinanRapat.toLowerCase().includes(q) ||
          n.notulis.toLowerCase().includes(q) ||
          n.agendaPembahasan.toLowerCase().includes(q) ||
          n.hasilKeputusan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.notulensiRapat, notulensiSearch]);

  const notulensiStats = useMemo(() => {
    const total = data.notulensiRapat.length;
    let totalTerdaftar = 0;
    let totalHadir = 0;
    data.notulensiRapat.forEach((n) => {
      const list = Array.isArray(n.daftarHadir) ? n.daftarHadir : [];
      totalTerdaftar += list.length;
      totalHadir += list.filter((p) => p.hadir).length;
    });
    const rataKehadiran =
      totalTerdaftar > 0 ? Math.round((totalHadir / totalTerdaftar) * 100) : 0;
    const terbaru = [...data.notulensiRapat].sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0]
      ?.tanggal;
    return { total, totalHadir, rataKehadiran, terbaru: terbaru || '-' };
  }, [data.notulensiRapat]);

  const buildPengurusPembinaRoster = (): PesertaNotulensi[] => {
    const seen = new Set<string>();
    const list: PesertaNotulensi[] = [];
    data.pembina.forEach((pb) => {
      const key = (pb.nta || pb.nama).trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({
        nama: pb.nama,
        nta: pb.nta,
        jabatanPeran: pb.jabatan || 'Pembina',
        hadir: true,
      });
    });
    data.pengurus.forEach((pg) => {
      const key = (pg.nta || pg.nama).trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({
        nama: pg.nama,
        nta: pg.nta,
        jabatanPeran: pg.jabatan || 'Pengurus',
        hadir: true,
      });
    });
    return list;
  };

  const openCreateNotulensi = () => {
    setEditingNotulensi(null);
    setFormAttendees(buildPengurusPembinaRoster());
    setNotulensiModalOpen(true);
  };

  const openEditNotulensi = (item: NotulensiRapat) => {
    setEditingNotulensi(item);
    setFormAttendees(Array.isArray(item.daftarHadir) ? [...item.daftarHadir] : []);
    setNotulensiModalOpen(true);
  };

  const handlePdfFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    onLoaded: (payload: PdfAttachmentPayload) => void,
    maxBytes: number = MAX_DOKUMEN_PDF_BYTES
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      onNotify?.('Format berkas tidak valid. Harap unggah dokumen PDF (.pdf).', 'error');
      return;
    }
    if (file.size > maxBytes) {
      onNotify?.(
        `Ukuran PDF (${formatBytes(file.size)}) melebihi batas maksimal ${formatBytes(maxBytes)}.`,
        'error'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:application/pdf')) {
        onNotify?.('Gagal membaca isi berkas PDF.', 'error');
        return;
      }
      onLoaded({
        nama: file.name,
        mime: 'application/pdf',
        ukuran: file.size,
        dataUrl: result,
      });
      onNotify?.(`Berkas "${file.name}" siap dilampirkan.`, 'success');
    };
    reader.onerror = () => {
      onNotify?.('Gagal membaca berkas PDF yang dipilih.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const appendRosterToDetail = (source: 'pengurus-pembina' | 'anggota') => {
    if (!detailNotulensi || !canEdit) return;
    const existing = Array.isArray(detailNotulensi.daftarHadir)
      ? [...detailNotulensi.daftarHadir]
      : [];
    const seen = new Set(existing.map((p) => (p.nta || p.nama).trim().toLowerCase()));
    let addedCount = 0;

    if (source === 'pengurus-pembina') {
      buildPengurusPembinaRoster().forEach((candidate) => {
        const key = (candidate.nta || candidate.nama).trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          existing.push(candidate);
          addedCount += 1;
        }
      });
    } else {
      data.anggota.forEach((ag) => {
        const key = (ag.nta || ag.nama).trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          existing.push({
            nama: ag.nama,
            nta: ag.nta,
            jabatanPeran: `${ag.golongan} ${ag.tingkatan}`,
            hadir: false,
          });
          addedCount += 1;
        }
      });
    }

    if (addedCount === 0) {
      onNotify?.('Seluruh personel dari sumber tersebut sudah ada di daftar hadir.', 'info');
      return;
    }
    onUpdateNotulensi(detailNotulensi.id, { daftarHadir: existing });
    onNotify?.(`${addedCount} peserta ditambahkan ke daftar hadir rapat.`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* ============================================================
          SUBMENU 1: SURAT MASUK & KELUAR
         ============================================================ */}
      {currentTab === 'surat-menyurat' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Arsip Surat</span>
                <FileText className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {suratStats.total}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Surat Masuk</span>
                <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {suratStats.masuk}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Surat Keluar</span>
                <ArrowUpRight className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {suratStats.keluar}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Lampiran PDF</span>
                <Paperclip className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {suratStats.berlampiran}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={suratSearch}
                  onChange={(e) => setSuratSearch(e.target.value)}
                  placeholder="Cari nomor surat, perihal, atau pengirim/tujuan..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <div className="inline-flex items-center rounded-lg border border-[#3D1A26] bg-[#16070C] p-1">
                {(['Semua', 'Surat Masuk', 'Surat Keluar'] as const).map((jenis) => {
                  const active = suratJenisFilter === jenis;
                  return (
                    <button
                      key={jenis}
                      type="button"
                      onClick={() => setSuratJenisFilter(jenis)}
                      className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#361320] text-white'
                          : 'text-[#B894A1] hover:text-white'
                      }`}
                    >
                      {jenis}
                    </button>
                  );
                })}
              </div>
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={openCreateSurat}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Surat Baru</span>
              </button>
            )}
          </div>

          {filteredSurat.length === 0 ? (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-3">
              <FileText className="w-9 h-9 text-[#9C7683] mx-auto" />
              <p className="text-sm text-[#B894A1]">
                Belum ada arsip surat masuk atau keluar yang sesuai filter.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateSurat}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Catat Surat Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#3D1A26] bg-[#16070C] text-[11px] uppercase tracking-wider text-[#B894A1]">
                      <th className="py-3 px-4 font-semibold">Nomor & Tanggal</th>
                      <th className="py-3 px-4 font-semibold">Jenis</th>
                      <th className="py-3 px-4 font-semibold">Perihal & Ringkasan</th>
                      <th className="py-3 px-4 font-semibold">Pengirim / Tujuan</th>
                      <th className="py-3 px-4 font-semibold">Lampiran PDF</th>
                      {(canEdit || canDelete) && (
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#331520]">
                    {filteredSurat.map((item) => (
                      <tr key={item.id} className="hover:bg-[#2A1019] transition-colors align-top">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-white tabular-nums">
                            {item.nomorSurat}
                          </div>
                          <div className="text-xs text-[#B894A1] tabular-nums mt-0.5">
                            {item.tanggal}
                            {item.sifat ? ` · ${item.sifat}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              item.jenis === 'Surat Masuk'
                                ? 'text-emerald-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {item.jenis === 'Surat Masuk' ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            )}
                            <span>{item.jenis}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 min-w-[240px] max-w-md">
                          <div className="font-medium text-white">{item.perihal}</div>
                          {item.ringkasan && (
                            <p className="text-xs text-[#B894A1] mt-1 line-clamp-2 leading-relaxed">
                              {item.ringkasan}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 min-w-[180px] text-xs text-[#E5CDD5]">
                          {item.pengirimTujuan}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.lampiranDataUrl ||
                          (item.lampiranChunkCount && item.lampiranChunkCount > 0) ? (
                            <button
                              type="button"
                              disabled={loadingSuratPdfId === item.id}
                              onClick={() => void handlePreviewSuratPdf(item)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-rose-200 transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>
                                {loadingSuratPdfId === item.id ? 'Memuat...' : 'Lihat PDF'}
                              </span>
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
                                  onClick={() => openEditSurat(item)}
                                  title="Edit Arsip Surat"
                                  aria-label={`Edit ${item.nomorSurat}`}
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
                                      title: 'Hapus Arsip Surat',
                                      label: `Surat ${item.nomorSurat} (${item.perihal})`,
                                      onConfirm: () => onDeleteSurat(item.id),
                                    })
                                  }
                                  title="Hapus Arsip Surat"
                                  aria-label={`Hapus ${item.nomorSurat}`}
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
          SUBMENU 2: E-PROPOSAL & LPJ
         ============================================================ */}
      {currentTab === 'e-proposal-lpj' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Dokumen</span>
                <FileSpreadsheet className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {dokStats.total}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Diajukan</span>
                <Clock className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {dokStats.diajukan}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Perlu Revisi</span>
                <ClipboardList className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {dokStats.revisi}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Disetujui</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {dokStats.disetujui}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dokSearch}
                  onChange={(e) => setDokSearch(e.target.value)}
                  placeholder="Cari kode, judul proposal/LPJ, atau pengaju..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <div className="inline-flex items-center rounded-lg border border-[#3D1A26] bg-[#16070C] p-1">
                {(['Semua', 'Proposal', 'LPJ'] as const).map((jenis) => {
                  const active = dokJenisFilter === jenis;
                  return (
                    <button
                      key={jenis}
                      type="button"
                      onClick={() => setDokJenisFilter(jenis)}
                      className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        active ? 'bg-[#361320] text-white' : 'text-[#B894A1] hover:text-white'
                      }`}
                    >
                      {jenis}
                    </button>
                  );
                })}
              </div>

              <select
                value={dokStatusFilter}
                onChange={(e) =>
                  setDokStatusFilter(e.target.value as 'Semua' | StatusDokumenKegiatan)
                }
                aria-label="Filter status dokumen"
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
              >
                <option value="Semua">Semua Status</option>
                <option value="Diajukan">Diajukan</option>
                <option value="Revisi">Revisi</option>
                <option value="Disetujui">Disetujui</option>
              </select>
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={openCreateDok}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Ajukan Proposal / LPJ</span>
              </button>
            )}
          </div>

          {filteredDok.length === 0 ? (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-3">
              <FileCheck2 className="w-9 h-9 text-[#9C7683] mx-auto" />
              <p className="text-sm text-[#B894A1]">
                Belum ada dokumen E-Proposal atau LPJ yang sesuai filter.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateDok}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Ajukan Dokumen Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredDok.map((dok) => {
                const statusTone =
                  dok.status === 'Disetujui'
                    ? 'text-emerald-400'
                    : dok.status === 'Revisi'
                      ? 'text-amber-400'
                      : 'text-sky-400';

                return (
                  <div
                    key={dok.id}
                    className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-mono text-[#B894A1] tabular-nums">
                            {dok.kodeDokumen || `${dok.jenis.toUpperCase()}-${dok.id}`} · {dok.jenis} ·{' '}
                            {dok.tanggalPengajuan}
                          </div>
                          <h3 className="font-semibold text-white mt-1 leading-snug">
                            {dok.judul}
                          </h3>
                        </div>

                        {canEdit ? (
                          <select
                            value={dok.status}
                            onChange={(e) =>
                              onUpdateDokumen(dok.id, {
                                status: e.target.value as StatusDokumenKegiatan,
                              })
                            }
                            aria-label={`Ubah status ${dok.judul}`}
                            className={`px-2.5 py-1 rounded-lg border border-[#4E2231] bg-[#16070C] text-xs font-semibold focus:outline-none focus:border-[#C81E4B] shrink-0 ${statusTone}`}
                          >
                            <option value="Diajukan">Diajukan</option>
                            <option value="Revisi">Revisi</option>
                            <option value="Disetujui">Disetujui</option>
                          </select>
                        ) : (
                          <span className={`text-xs font-semibold shrink-0 ${statusTone}`}>
                            {dok.status}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs text-[#DFC7CF]">
                        <div>
                          <div className="text-[#9C7683]">Pengaju</div>
                          <div className="font-medium text-white mt-0.5 truncate">{dok.pengaju}</div>
                        </div>
                        <div>
                          <div className="text-[#9C7683]">Anggaran Kegiatan</div>
                          <div className="font-semibold text-white mt-0.5 tabular-nums">
                            {formatRupiah(dok.anggaran)}
                          </div>
                        </div>
                        {dok.kegiatanTerkait && (
                          <div className="col-span-2">
                            <div className="text-[#9C7683]">Kegiatan Terkait</div>
                            <div className="text-[#E5CDD5] mt-0.5 truncate">
                              {dok.kegiatanTerkait}
                            </div>
                          </div>
                        )}
                      </div>

                      {dok.catatanReview && (
                        <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-300 mb-1">
                            Catatan Review / Verifikasi
                          </div>
                          <p className="text-xs text-[#E5CDD5] leading-relaxed">
                            {dok.catatanReview}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#331520] flex items-center justify-between gap-2">
                      <div>
                        {dok.lampiranDataUrl ||
                        (dok.lampiranChunkCount && dok.lampiranChunkCount > 0) ? (
                          <button
                            type="button"
                            disabled={loadingDokPdfId === dok.id}
                            onClick={() => void handlePreviewDokPdf(dok)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-rose-200 transition-colors disabled:opacity-60"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {loadingDokPdfId === dok.id ? 'Memuat...' : 'Pratinjau PDF'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#9C7683]">Tanpa berkas PDF</span>
                        )}
                      </div>

                      {(canEdit || canDelete) && (
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => void openEditDok(dok)}
                              title="Edit Dokumen"
                              aria-label={`Edit ${dok.judul}`}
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
                                  title: 'Hapus Dokumen Kegiatan',
                                  label: `${dok.jenis}: ${dok.judul}`,
                                  onConfirm: () => onDeleteDokumen(dok.id),
                                })
                              }
                              title="Hapus Dokumen"
                              aria-label={`Hapus ${dok.judul}`}
                              className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ============================================================
          SUBMENU 3: NOTULENSI RAPAT
         ============================================================ */}
      {currentTab === 'notulensi-rapat' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Arsip Rapat</span>
                <ClipboardList className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {notulensiStats.total}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Tingkat Kehadiran</span>
                <UserCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {notulensiStats.rataKehadiran}%
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Rapat Terakhir</span>
                <Calendar className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-lg font-bold text-white mt-2 font-mono tabular-nums">
                {notulensiStats.terbaru}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={notulensiSearch}
                onChange={(e) => setNotulensiSearch(e.target.value)}
                placeholder="Cari judul rapat, tempat, pimpinan, atau hasil keputusan..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
              />
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={openCreateNotulensi}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Notulensi Rapat</span>
              </button>
            )}
          </div>

          {filteredNotulensi.length === 0 ? (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-3">
              <ClipboardList className="w-9 h-9 text-[#9C7683] mx-auto" />
              <p className="text-sm text-[#B894A1]">
                Belum ada arsip notulensi rapat yang tercatat.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateNotulensi}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Buat Notulensi Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredNotulensi.map((rapat) => {
                const daftar = Array.isArray(rapat.daftarHadir) ? rapat.daftarHadir : [];
                const hadirCount = daftar.filter((p) => p.hadir).length;

                return (
                  <div
                    key={rapat.id}
                    className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#B894A1] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-mono text-rose-200">
                            <Calendar className="w-3.5 h-3.5" />
                            {rapat.tanggal}
                            {rapat.waktu ? ` · ${rapat.waktu}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {rapat.tempat}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-white">{rapat.judulRapat}</h3>
                        <p className="text-xs text-[#DFC7CF]">
                          Pimpinan: <span className="text-white font-medium">{rapat.pimpinanRapat}</span> ·
                          Notulis: <span className="text-white font-medium">{rapat.notulis}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDetailNotulensiId(rapat.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                        >
                          <Users className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="tabular-nums">
                            Daftar Hadir ({hadirCount}/{daftar.length})
                          </span>
                        </button>

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditNotulensi(rapat)}
                            title="Edit Notulensi"
                            aria-label={`Edit ${rapat.judulRapat}`}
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
                                title: 'Hapus Notulensi Rapat',
                                label: rapat.judulRapat,
                                onConfirm: () => onDeleteNotulensi(rapat.id),
                              })
                            }
                            title="Hapus Notulensi"
                            aria-label={`Hapus ${rapat.judulRapat}`}
                            className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B894A1] mb-1.5">
                          Agenda Pembahasan
                        </div>
                        <p className="text-xs text-[#E5CDD5] whitespace-pre-line leading-relaxed">
                          {rapat.agendaPembahasan}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 mb-1.5">
                          Hasil Keputusan & Tindak Lanjut
                        </div>
                        <p className="text-xs text-[#E5CDD5] whitespace-pre-line leading-relaxed">
                          {rapat.hasilKeputusan}
                        </p>
                        {rapat.tindakLanjut && (
                          <p className="text-xs text-amber-300 mt-2 pt-2 border-t border-[#331520]">
                            Tindak Lanjut: {rapat.tindakLanjut}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ============================================================
          MODAL: FORM SURAT MASUK / KELUAR
         ============================================================ */}
      <Modal
        isOpen={suratModalOpen}
        title={editingSurat ? 'Edit Arsip Surat' : 'Catat Surat Masuk / Keluar'}
        subtitle="Simpan metadata surat dan lampiran PDF maksimal 5 MB"
        maxWidthClass="max-w-xl"
        onClose={() => setSuratModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const payload: Omit<SuratMenyurat, 'id'> = {
              jenis: (fd.get('jenis') as JenisSurat) || 'Surat Masuk',
              sifat: (fd.get('sifat') as SifatSurat) || 'Biasa',
              nomorSurat: String(fd.get('nomorSurat') || '').trim(),
              tanggal: String(fd.get('tanggal') || todayISODate()).trim(),
              perihal: String(fd.get('perihal') || '').trim(),
              pengirimTujuan: String(fd.get('pengirimTujuan') || '').trim(),
              ringkasan: String(fd.get('ringkasan') || '').trim() || undefined,
              lampiranNama: suratAttachment?.nama,
              lampiranMime: suratAttachment?.mime,
              lampiranUkuran: suratAttachment?.ukuran,
              lampiranDataUrl: suratAttachment?.dataUrl,
            };
            if (editingSurat) {
              onUpdateSurat(editingSurat.id, payload);
            } else {
              onAddSurat(payload);
            }
            setSuratModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Jenis Surat</label>
              <select
                name="jenis"
                defaultValue={editingSurat?.jenis ?? 'Surat Masuk'}
                className={inputClass}
              >
                <option value="Surat Masuk">Surat Masuk</option>
                <option value="Surat Keluar">Surat Keluar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Sifat Surat</label>
              <select
                name="sifat"
                defaultValue={editingSurat?.sifat ?? 'Biasa'}
                className={inputClass}
              >
                <option value="Biasa">Biasa</option>
                <option value="Penting">Penting</option>
                <option value="Segera">Segera</option>
                <option value="Rahasia">Rahasia</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nomor Surat</label>
              <input
                required
                name="nomorSurat"
                defaultValue={editingSurat?.nomorSurat ?? ''}
                placeholder="001/GD.01.045/XII/2026"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Tanggal Surat</label>
              <input
                required
                type="date"
                name="tanggal"
                defaultValue={editingSurat?.tanggal ?? todayISODate()}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Perihal Surat</label>
            <input
              required
              name="perihal"
              defaultValue={editingSurat?.perihal ?? ''}
              placeholder="Undangan Rapat Kerja / Permohonan Izin Kegiatan"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Pengirim / Tujuan Instansi
            </label>
            <input
              required
              name="pengirimTujuan"
              defaultValue={editingSurat?.pengirimTujuan ?? ''}
              placeholder="Kwartir Ranting / Kepala Sekolah / Kwarcab"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Ringkasan Isi Surat
            </label>
            <textarea
              name="ringkasan"
              rows={2}
              defaultValue={editingSurat?.ringkasan ?? ''}
              placeholder="Ringkasan singkat isi atau disposisi surat..."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
              Lampiran Berkas PDF (Opsional, maks. 5 MB)
            </label>
            {suratAttachment ? (
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C]">
                <div className="min-w-0 flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-rose-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">
                      {suratAttachment.nama}
                    </div>
                    <div className="text-[11px] text-[#B894A1] tabular-nums">
                      {formatBytes(suratAttachment.ukuran)} · PDF
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSuratAttachment(null)}
                  className="p-1 rounded text-rose-400 hover:bg-rose-950/60"
                  aria-label="Hapus lampiran PDF"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-[#4E2231] bg-[#16070C] hover:border-[#C81E4B] text-xs text-[#DFC7CF] cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-rose-300" />
                <span>Pilih file PDF surat untuk diarsipkan</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handlePdfFileSelect(e, setSuratAttachment, MAX_SURAT_PDF_BYTES)}
                />
              </label>
            )}
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSuratModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
            >
              Simpan Arsip
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: FORM E-PROPOSAL & LPJ
         ============================================================ */}
      <Modal
        isOpen={dokModalOpen}
        title={editingDok ? 'Edit E-Proposal / LPJ' : 'Ajukan E-Proposal / LPJ'}
        subtitle="Kelola dokumen pengajuan kegiatan, status persetujuan, dan lampiran PDF maksimal 10 MB"
        maxWidthClass="max-w-xl"
        onClose={() => setDokModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const rawAnggaran = String(fd.get('anggaran') || '').trim();
            const payload: Omit<DokumenKegiatan, 'id'> = {
              jenis: (fd.get('jenis') as JenisDokumenKegiatan) || 'Proposal',
              kodeDokumen: String(fd.get('kodeDokumen') || '').trim() || undefined,
              judul: String(fd.get('judul') || '').trim(),
              kegiatanTerkait: String(fd.get('kegiatanTerkait') || '').trim() || undefined,
              pengaju: String(fd.get('pengaju') || '').trim(),
              tanggalPengajuan: String(fd.get('tanggalPengajuan') || todayISODate()).trim(),
              anggaran: rawAnggaran ? Number(rawAnggaran) : undefined,
              status: (fd.get('status') as StatusDokumenKegiatan) || 'Diajukan',
              catatanReview: String(fd.get('catatanReview') || '').trim() || undefined,
              lampiranNama: dokAttachment?.nama,
              lampiranMime: dokAttachment?.mime,
              lampiranUkuran: dokAttachment?.ukuran,
              lampiranDataUrl: dokAttachment?.dataUrl,
            };
            if (editingDok) {
              onUpdateDokumen(editingDok.id, payload);
            } else {
              onAddDokumen(payload);
            }
            setDokModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Jenis Dokumen</label>
              <select
                name="jenis"
                defaultValue={editingDok?.jenis ?? 'Proposal'}
                className={inputClass}
              >
                <option value="Proposal">Proposal</option>
                <option value="LPJ">LPJ</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Kode (Opsional)</label>
              <input
                name="kodeDokumen"
                defaultValue={editingDok?.kodeDokumen ?? ''}
                placeholder="Otomatis jika kosong"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Status</label>
              <select
                name="status"
                defaultValue={editingDok?.status ?? 'Diajukan'}
                className={inputClass}
              >
                <option value="Diajukan">Diajukan</option>
                <option value="Revisi">Revisi</option>
                <option value="Disetujui">Disetujui</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Judul Proposal / LPJ
            </label>
            <input
              required
              name="judul"
              defaultValue={editingDok?.judul ?? ''}
              placeholder="Contoh: Proposal Kegiatan Kemah Bakti 2026"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Pengaju / Panitia</label>
              <input
                required
                name="pengaju"
                defaultValue={editingDok?.pengaju ?? ''}
                placeholder="Nama Pradana / Ketua Pelaksana"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Kegiatan Terkait
              </label>
              <input
                name="kegiatanTerkait"
                list="agenda-kegiatan-options"
                defaultValue={editingDok?.kegiatanTerkait ?? ''}
                placeholder="Pilih atau ketik nama agenda"
                className={inputClass}
              />
              <datalist id="agenda-kegiatan-options">
                {data.agenda.map((ag) => (
                  <option key={ag.id} value={ag.nama} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tanggal Pengajuan
              </label>
              <input
                required
                type="date"
                name="tanggalPengajuan"
                defaultValue={editingDok?.tanggalPengajuan ?? todayISODate()}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Anggaran (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                name="anggaran"
                defaultValue={editingDok?.anggaran ?? ''}
                placeholder="2500000"
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Catatan Review / Revisi Pembina
            </label>
            <textarea
              name="catatanReview"
              rows={2}
              defaultValue={editingDok?.catatanReview ?? ''}
              placeholder="Catatan verifikasi anggaran, kelengkapan RAB, atau arahan revisi..."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
              Lampiran Berkas PDF (Opsional, maks. 10 MB)
            </label>
            {loadingDokModalPdf ? (
              <div className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-[#4E2231] bg-[#16070C] text-xs text-[#DFC7CF]">
                <span>Memuat lampiran PDF tersimpan...</span>
              </div>
            ) : dokAttachment ? (
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C]">
                <div className="min-w-0 flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-rose-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">
                      {dokAttachment.nama}
                    </div>
                    <div className="text-[11px] text-[#B894A1] tabular-nums">
                      {formatBytes(dokAttachment.ukuran)} · PDF
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDokAttachment(null)}
                  className="p-1 rounded text-rose-400 hover:bg-rose-950/60"
                  aria-label="Hapus lampiran PDF"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-[#4E2231] bg-[#16070C] hover:border-[#C81E4B] text-xs text-[#DFC7CF] cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-rose-300" />
                <span>Unggah file PDF Proposal / LPJ (Maks. 10 MB)</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handlePdfFileSelect(e, setDokAttachment, MAX_DOKUMEN_PDF_BYTES)}
                />
              </label>
            )}
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDokModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loadingDokModalPdf}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold disabled:opacity-60"
            >
              Simpan Dokumen
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: FORM NOTULENSI RAPAT
         ============================================================ */}
      <Modal
        isOpen={notulensiModalOpen}
        title={editingNotulensi ? 'Edit Notulensi Rapat' : 'Buat Notulensi Rapat Baru'}
        subtitle="Catat agenda, hasil keputusan, serta daftar hadir peserta rapat"
        maxWidthClass="max-w-2xl"
        onClose={() => setNotulensiModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const payload: Omit<NotulensiRapat, 'id'> = {
              judulRapat: String(fd.get('judulRapat') || '').trim(),
              tanggal: String(fd.get('tanggal') || todayISODate()).trim(),
              waktu: String(fd.get('waktu') || '').trim() || undefined,
              tempat: String(fd.get('tempat') || '').trim(),
              pimpinanRapat: String(fd.get('pimpinanRapat') || '').trim(),
              notulis: String(fd.get('notulis') || '').trim(),
              agendaPembahasan: String(fd.get('agendaPembahasan') || '').trim(),
              hasilKeputusan: String(fd.get('hasilKeputusan') || '').trim(),
              tindakLanjut: String(fd.get('tindakLanjut') || '').trim() || undefined,
              daftarHadir: formAttendees,
            };
            if (editingNotulensi) {
              onUpdateNotulensi(editingNotulensi.id, payload);
            } else {
              onAddNotulensi(payload);
            }
            setNotulensiModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Judul Rapat</label>
            <input
              required
              name="judulRapat"
              defaultValue={editingNotulensi?.judulRapat ?? ''}
              placeholder="Rapat Evaluasi Latihan Mingguan & Persiapan Lomba"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Tanggal</label>
              <input
                required
                type="date"
                name="tanggal"
                defaultValue={editingNotulensi?.tanggal ?? todayISODate()}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Waktu</label>
              <input
                name="waktu"
                defaultValue={editingNotulensi?.waktu ?? '14:00 - 16:00 WIB'}
                placeholder="14:00 - 16:00 WIB"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Tempat</label>
              <input
                required
                name="tempat"
                defaultValue={editingNotulensi?.tempat ?? 'Sanggar Bakti Pramuka'}
                placeholder="Sanggar Bakti / Aula"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Pimpinan Rapat
              </label>
              <input
                required
                name="pimpinanRapat"
                defaultValue={
                  editingNotulensi?.pimpinanRapat ?? data.pengaturanAgenda.namaAdmin ?? ''
                }
                placeholder="Nama pimpinan rapat"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Notulis</label>
              <input
                required
                name="notulis"
                defaultValue={editingNotulensi?.notulis ?? ''}
                placeholder="Nama pencatat notulensi"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Agenda Pembahasan
            </label>
            <textarea
              required
              name="agendaPembahasan"
              rows={3}
              defaultValue={editingNotulensi?.agendaPembahasan ?? ''}
              placeholder="1. Pembahasan poin pertama&#10;2. Pembahasan poin kedua"
              className={`${inputClass} resize-y`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Hasil Keputusan Rapat
            </label>
            <textarea
              required
              name="hasilKeputusan"
              rows={3}
              defaultValue={editingNotulensi?.hasilKeputusan ?? ''}
              placeholder="Tuliskan kesimpulan dan keputusan resmi rapat..."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Tindak Lanjut (Opsional)
            </label>
            <input
              name="tindakLanjut"
              defaultValue={editingNotulensi?.tindakLanjut ?? ''}
              placeholder="Penanggung jawab & tenggat waktu pelaksanaan keputusan"
              className={inputClass}
            />
          </div>

          <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#DFC7CF]">
              Daftar Hadir Awal:{' '}
              <span className="font-semibold text-white tabular-nums">
                {formAttendees.filter((p) => p.hadir).length} hadir dari {formAttendees.length}{' '}
                peserta
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormAttendees(buildPengurusPembinaRoster())}
                className="px-2.5 py-1 rounded border border-[#4E2231] hover:bg-[#2C101A] text-xs text-rose-200"
              >
                Muat Pengurus & Pembina
              </button>
              <button
                type="button"
                onClick={() => setFormAttendees([])}
                className="px-2.5 py-1 rounded border border-[#4E2231] hover:bg-[#2C101A] text-xs text-[#B894A1]"
              >
                Kosongkan
              </button>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNotulensiModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
            >
              Simpan Notulensi
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: DETAIL NOTULENSI & DAFTAR HADIR INTERAKTIF
         ============================================================ */}
      <Modal
        isOpen={Boolean(detailNotulensi)}
        title={detailNotulensi?.judulRapat || 'Detail Notulensi Rapat'}
        subtitle={
          detailNotulensi
            ? `${detailNotulensi.tanggal}${detailNotulensi.waktu ? ` · ${detailNotulensi.waktu}` : ''} · ${detailNotulensi.tempat}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        onClose={() => setDetailNotulensiId(null)}
      >
        {detailNotulensi && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#331520] no-print">
              <div className="text-xs text-[#DFC7CF]">
                Pimpinan:{' '}
                <span className="font-semibold text-white">{detailNotulensi.pimpinanRapat}</span> ·
                Notulis: <span className="font-semibold text-white">{detailNotulensi.notulis}</span>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Notulensi</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B894A1] mb-1">
                  Agenda Pembahasan
                </div>
                <p className="text-xs text-[#E5CDD5] whitespace-pre-line leading-relaxed">
                  {detailNotulensi.agendaPembahasan}
                </p>
              </div>
              <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
                  Hasil Keputusan
                </div>
                <p className="text-xs text-[#E5CDD5] whitespace-pre-line leading-relaxed">
                  {detailNotulensi.hasilKeputusan}
                </p>
                {detailNotulensi.tindakLanjut && (
                  <p className="text-xs text-amber-300 mt-2 pt-2 border-t border-[#331520]">
                    Tindak Lanjut: {detailNotulensi.tindakLanjut}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                  Daftar Hadir Peserta (
                  {detailNotulensi.daftarHadir.filter((p) => p.hadir).length}/
                  {detailNotulensi.daftarHadir.length} Hadir)
                </h4>

                {canEdit && (
                  <div className="flex flex-wrap items-center gap-1.5 no-print">
                    <button
                      type="button"
                      onClick={() => appendRosterToDetail('pengurus-pembina')}
                      className="px-2.5 py-1 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs text-rose-200"
                    >
                      + Pengurus & Pembina
                    </button>
                    <button
                      type="button"
                      onClick={() => appendRosterToDetail('anggota')}
                      className="px-2.5 py-1 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs text-[#DFC7CF]"
                    >
                      + Semua Anggota
                    </button>
                  </div>
                )}
              </div>

              {canEdit && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const nama = customAttendeeName.trim();
                    if (!nama) return;
                    const nextList: PesertaNotulensi[] = [
                      ...(detailNotulensi.daftarHadir || []),
                      {
                        nama,
                        nta: customAttendeeNta.trim() || undefined,
                        jabatanPeran: customAttendeeRole.trim() || 'Peserta Rapat',
                        hadir: true,
                      },
                    ];
                    onUpdateNotulensi(detailNotulensi.id, { daftarHadir: nextList });
                    setCustomAttendeeName('');
                    setCustomAttendeeNta('');
                    setCustomAttendeeRole('');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2 no-print"
                >
                  <input
                    type="text"
                    value={customAttendeeName}
                    onChange={(e) => setCustomAttendeeName(e.target.value)}
                    placeholder="Tambah nama peserta..."
                    className={`${inputClass} text-xs py-1.5`}
                  />
                  <input
                    type="text"
                    value={customAttendeeNta}
                    onChange={(e) => setCustomAttendeeNta(e.target.value)}
                    placeholder="NTA (opsional)"
                    className={`${inputClass} font-mono text-xs py-1.5`}
                  />
                  <input
                    type="text"
                    value={customAttendeeRole}
                    onChange={(e) => setCustomAttendeeRole(e.target.value)}
                    placeholder="Jabatan / Peran"
                    className={`${inputClass} text-xs py-1.5`}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </form>
              )}

              <div className="rounded-xl border border-[#331520] bg-[#16070C] overflow-hidden">
                {detailNotulensi.daftarHadir.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#9C7683]">
                    Belum ada peserta pada daftar hadir rapat ini.
                  </div>
                ) : (
                  <div className="divide-y divide-[#331520] max-h-64 overflow-y-auto">
                    {detailNotulensi.daftarHadir.map((peserta, idx) => (
                      <div
                        key={`${peserta.nama}-${idx}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">
                            {peserta.nama}
                          </div>
                          <div className="text-[11px] text-[#B894A1] truncate">
                            {peserta.nta ? `${peserta.nta} · ` : ''}
                            {peserta.jabatanPeran || 'Peserta'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => {
                              if (!canEdit) return;
                              const nextList = detailNotulensi.daftarHadir.map((item, i) =>
                                i === idx ? { ...item, hadir: !item.hadir } : item
                              );
                              onUpdateNotulensi(detailNotulensi.id, { daftarHadir: nextList });
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                              peserta.hadir
                                ? 'border-emerald-700/60 bg-emerald-950/30 text-emerald-300'
                                : 'border-[#4E2231] bg-[#1F0B12] text-[#B894A1]'
                            } ${!canEdit ? 'opacity-80 cursor-default' : 'hover:opacity-90'}`}
                          >
                            {peserta.hadir && <Check className="w-3 h-3" />}
                            <span>{peserta.hadir ? 'Hadir' : 'Tidak Hadir'}</span>
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextList = detailNotulensi.daftarHadir.filter(
                                  (_, i) => i !== idx
                                );
                                onUpdateNotulensi(detailNotulensi.id, { daftarHadir: nextList });
                              }}
                              aria-label={`Keluarkan ${peserta.nama}`}
                              className="p-1 rounded text-rose-400 hover:bg-rose-950/50 no-print"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ============================================================
          MODAL: PRATINJAU PDF IN-APP
         ============================================================ */}
      <Modal
        isOpen={Boolean(previewTarget)}
        title={previewTarget?.title || 'Pratinjau Dokumen PDF'}
        subtitle={
          previewTarget
            ? `${previewTarget.subtitle || ''}${previewTarget.fileSize ? ` · ${formatBytes(previewTarget.fileSize)}` : ''}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
        onClose={() => setPreviewTarget(null)}
      >
        {previewTarget && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-[#DFC7CF] truncate">
                Berkas: <span className="font-mono text-white">{previewTarget.fileName}</span>
              </div>
              {previewBlobUrl && (
                <a
                  href={previewBlobUrl}
                  download={previewTarget.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PDF</span>
                </a>
              )}
            </div>

            {previewBlobUrl ? (
              <iframe
                src={previewBlobUrl}
                title={previewTarget.fileName}
                className="w-full h-[65vh] rounded-xl border border-[#3D1A26] bg-white"
              />
            ) : (
              <div className="p-8 text-center text-xs text-[#B894A1] rounded-xl border border-[#3D1A26] bg-[#16070C]">
                Dokumen PDF tidak dapat ditampilkan di browser ini. Silakan unduh berkas.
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
