import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AnggaranKegiatan,
  IuranAnggota,
  JenisTransaksiKeuangan,
  KategoriKeuangan,
  MetodePembayaranKeuangan,
  SipramukaData,
  StatusAnggaranKegiatan,
  StatusIuranAnggota,
  SubmenuId,
  TransaksiKeuangan,
  UserPermissions,
} from '../../types/sipramuka';
import { downloadCSV, todayISODate } from '../../utils/exportUtils';
import { Modal } from '../Modal';

interface KeuanganViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  permissions?: UserPermissions;
  onAddIuran: (payload: Omit<IuranAnggota, 'id'>) => void;
  onUpdateIuran: (id: number, updates: Partial<IuranAnggota>) => void;
  onDeleteIuran: (id: number) => void;
  onAddAnggaran: (payload: Omit<AnggaranKegiatan, 'id'>) => void;
  onUpdateAnggaran: (id: number, updates: Partial<AnggaranKegiatan>) => void;
  onDeleteAnggaran: (id: number) => void;
  onAddTransaksi: (payload: Omit<TransaksiKeuangan, 'id'>) => void;
  onUpdateTransaksi: (id: number, updates: Partial<TransaksiKeuangan>) => void;
  onDeleteTransaksi: (id: number) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B] transition-colors disabled:opacity-60';

const KATEGORI_KEUANGAN_OPTIONS: KategoriKeuangan[] = [
  'Kas Organisasi',
  'Iuran & Kontribusi',
  'Donasi & Sponsor',
  'Subsidi / Hibah',
  'Operasional Sekretariat',
  'Perlengkapan & Aset',
  'Konsumsi & Transport',
  'Keuangan Lainnya',
];

const METODE_OPTIONS: MetodePembayaranKeuangan[] = ['Tunai', 'Transfer Bank', 'QRIS', 'Lainnya'];

const BULAN_IURAN = [
  { index: 0, nama: 'Januari', singkat: 'Jan' },
  { index: 1, nama: 'Februari', singkat: 'Feb' },
  { index: 2, nama: 'Maret', singkat: 'Mar' },
  { index: 3, nama: 'April', singkat: 'Apr' },
  { index: 4, nama: 'Mei', singkat: 'Mei' },
  { index: 5, nama: 'Juni', singkat: 'Jun' },
  { index: 6, nama: 'Juli', singkat: 'Jul' },
  { index: 7, nama: 'Agustus', singkat: 'Agu' },
  { index: 8, nama: 'September', singkat: 'Sep' },
  { index: 9, nama: 'Oktober', singkat: 'Okt' },
  { index: 10, nama: 'November', singkat: 'Nov' },
  { index: 11, nama: 'Desember', singkat: 'Des' },
] as const;

const BULAN_NAME_ALIASES: Record<string, number> = {
  januari: 0,
  jan: 0,
  january: 0,
  februari: 1,
  feb: 1,
  february: 1,
  maret: 2,
  mar: 2,
  march: 2,
  april: 3,
  apr: 3,
  mei: 4,
  may: 4,
  juni: 5,
  jun: 5,
  june: 5,
  juli: 6,
  jul: 6,
  july: 6,
  agustus: 7,
  agu: 7,
  agt: 7,
  aug: 7,
  august: 7,
  september: 8,
  sep: 8,
  sept: 8,
  oktober: 9,
  okt: 9,
  oct: 9,
  october: 9,
  november: 10,
  nov: 10,
  nop: 10,
  desember: 11,
  des: 11,
  dec: 11,
  december: 11,
};

function parsePeriodeBulanTahun(
  periode: string,
  fallbackDate?: string
): { monthIndex: number; year: string } | null {
  const clean = (periode || '').trim();
  const yearMatch = clean.match(/\b(19\d{2}|20\d{2})\b/);
  const fallbackYearMatch = (fallbackDate || '').match(/^(\d{4})-\d{2}-\d{2}/);
  const year = yearMatch?.[1] ?? fallbackYearMatch?.[1];
  if (!year) return null;

  const tokens = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/);

  for (const token of tokens) {
    if (token in BULAN_NAME_ALIASES) {
      return { monthIndex: BULAN_NAME_ALIASES[token], year };
    }
  }

  const isoYm = clean.match(/\b(?:19|20)\d{2}[-/](\d{1,2})\b/);
  if (isoYm) {
    const m = Number(isoYm[1]);
    if (m >= 1 && m <= 12) return { monthIndex: m - 1, year };
  }

  const myMatch = clean.match(/\b(\d{1,2})[-/](?:19|20)\d{2}\b/);
  if (myMatch) {
    const m = Number(myMatch[1]);
    if (m >= 1 && m <= 12) return { monthIndex: m - 1, year };
  }

  return null;
}

function formatRupiah(value?: number): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return 'Rp0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

export const KeuanganView: React.FC<KeuanganViewProps> = ({
  activeSubmenu,
  data,
  permissions = { canCreate: true, canEdit: true, canDelete: true },
  onAddIuran,
  onUpdateIuran,
  onDeleteIuran,
  onAddAnggaran,
  onUpdateAnggaran,
  onDeleteAnggaran,
  onAddTransaksi,
  onUpdateTransaksi,
  onDeleteTransaksi,
  onNotify,
}) => {
  const { canCreate, canEdit, canDelete } = permissions;

  const currentTab: 'iuran-anggota' | 'anggaran-kegiatan' | 'kas-organisasi' =
    activeSubmenu === 'anggaran-kegiatan'
      ? 'anggaran-kegiatan'
      : activeSubmenu === 'kas-organisasi'
        ? 'kas-organisasi'
        : 'iuran-anggota';

  const [deleteTarget, setDeleteTarget] = useState<{
    title: string;
    label: string;
    onConfirm: () => void;
  } | null>(null);

  // ==================== TAB 1: IURAN ANGGOTA STATE ====================
  const currentYearStr = String(new Date().getFullYear());
  const currentMonthName = BULAN_IURAN[new Date().getMonth()]?.nama ?? 'Januari';

  const [iuranSearch, setIuranSearch] = useState('');
  const [iuranStatusFilter, setIuranStatusFilter] = useState<
    'Semua' | StatusIuranAnggota | 'Belum Ada Catatan'
  >('Semua');
  const [iuranTahunFilter, setIuranTahunFilter] = useState<string>(currentYearStr);
  const [iuranModalOpen, setIuranModalOpen] = useState(false);
  const [editingIuran, setEditingIuran] = useState<IuranAnggota | null>(null);

  const [iuranSelectedMemberKey, setIuranSelectedMemberKey] = useState('');
  const [iuranNta, setIuranNta] = useState('');
  const [iuranNama, setIuranNama] = useState('');
  const [iuranOrganisasi, setIuranOrganisasi] = useState('');
  const [iuranBulan, setIuranBulan] = useState<string>(currentMonthName);
  const [iuranTahun, setIuranTahun] = useState<string>(currentYearStr);
  const [iuranNominal, setIuranNominal] = useState('25000');
  const [iuranTanggalBayar, setIuranTanggalBayar] = useState(todayISODate());
  const [iuranMetode, setIuranMetode] = useState<MetodePembayaranKeuangan>('Tunai');
  const [iuranStatus, setIuranStatus] = useState<StatusIuranAnggota>('Lunas');
  const [iuranCatatan, setIuranCatatan] = useState('');

  const tahunOptions = useMemo(() => {
    const baseYear = new Date().getFullYear();
    const set = new Set<string>();
    for (let y = baseYear - 2; y <= baseYear + 2; y += 1) {
      set.add(String(y));
    }
    data.iuranAnggota.forEach((item) => {
      const parsed = parsePeriodeBulanTahun(item.periode, item.tanggalBayar);
      if (parsed?.year) set.add(parsed.year);
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [data.iuranAnggota]);

  const iuranForSelectedYear = useMemo(() => {
    return data.iuranAnggota.filter((item) => {
      const parsed = parsePeriodeBulanTahun(item.periode, item.tanggalBayar);
      return parsed?.year === iuranTahunFilter;
    });
  }, [data.iuranAnggota, iuranTahunFilter]);

  interface IuranMatrixRow {
    key: string;
    nama: string;
    nta: string;
    organisasi: string;
    months: IuranAnggota[][];
    totalLunasNominal: number;
    totalPendingNominal: number;
    lunasMonthCount: number;
    hasAnyRecord: boolean;
  }

  const iuranMatrixRows = useMemo(() => {
    const rows: IuranMatrixRow[] = [];
    const byNta = new Map<string, number>();
    const byName = new Map<string, number>();

    data.anggota.forEach((ang, idx) => {
      const normNta = ang.nta.trim().toLowerCase();
      const normName = ang.nama.trim().toLowerCase();
      rows.push({
        key: `anggota-${ang.id}-${idx}`,
        nama: ang.nama.trim() || '-',
        nta: ang.nta.trim() || '-',
        organisasi: ang.ambalan.trim() || data.pengaturanAgenda.namaGugusDepan,
        months: Array.from({ length: 12 }, () => []),
        totalLunasNominal: 0,
        totalPendingNominal: 0,
        lunasMonthCount: 0,
        hasAnyRecord: false,
      });
      if (normNta && normNta !== '-') byNta.set(normNta, idx);
      if (normName) byName.set(normName, idx);
    });

    iuranForSelectedYear.forEach((item) => {
      const parsed = parsePeriodeBulanTahun(item.periode, item.tanggalBayar);
      if (!parsed) return;
      const normNta = item.nta.trim().toLowerCase();
      const normName = item.namaAnggota.trim().toLowerCase();
      const matchedIdx =
        normNta && normNta !== '-' && byNta.has(normNta)
          ? byNta.get(normNta)
          : normName && byName.has(normName)
            ? byName.get(normName)
            : undefined;
      if (matchedIdx === undefined) return;
      rows[matchedIdx].months[parsed.monthIndex].push(item);
      rows[matchedIdx].hasAnyRecord = true;
    });

    rows.forEach((row) => {
      let lunasNominal = 0;
      let pendingNominal = 0;
      let lunasMonths = 0;

      row.months.forEach((entries) => {
        if (entries.length === 0) return;
        let monthHasLunas = false;
        entries.forEach((entry) => {
          const val = Number(entry.nominal || 0);
          if (entry.status === 'Lunas') {
            lunasNominal += val;
            monthHasLunas = true;
          } else {
            pendingNominal += val;
          }
        });
        if (monthHasLunas) lunasMonths += 1;
      });

      row.totalLunasNominal = lunasNominal;
      row.totalPendingNominal = pendingNominal;
      row.lunasMonthCount = lunasMonths;
    });

    const q = iuranSearch.trim().toLowerCase();
    return rows.filter((row) => {
      const matchQuery = !q || row.nama.toLowerCase().includes(q);
      if (!matchQuery) return false;

      if (iuranStatusFilter === 'Semua') return true;
      if (iuranStatusFilter === 'Belum Ada Catatan') return !row.hasAnyRecord;
      return row.months.some((entries) =>
        entries.some((entry) => entry.status === iuranStatusFilter)
      );
    });
  }, [
    data.anggota,
    data.pengaturanAgenda.namaGugusDepan,
    iuranForSelectedYear,
    iuranSearch,
    iuranStatusFilter,
  ]);

  const iuranMonthlyTotals = useMemo(() => {
    const perMonthLunas = Array<number>(12).fill(0);
    let grandTotalLunas = 0;
    let grandTotalPending = 0;

    iuranMatrixRows.forEach((row) => {
      grandTotalLunas += row.totalLunasNominal;
      grandTotalPending += row.totalPendingNominal;
      row.months.forEach((entries, mIdx) => {
        entries.forEach((entry) => {
          if (entry.status === 'Lunas') {
            perMonthLunas[mIdx] += Number(entry.nominal || 0);
          }
        });
      });
    });

    return { perMonthLunas, grandTotalLunas, grandTotalPending };
  }, [iuranMatrixRows]);

  const totalIuranLunasAllYears = useMemo(() => {
    return data.iuranAnggota.reduce((sum, item) => {
      return item.status === 'Lunas' ? sum + Number(item.nominal || 0) : sum;
    }, 0);
  }, [data.iuranAnggota]);

  const iuranStats = useMemo(() => {
    const totalRecords = iuranForSelectedYear.length;
    let totalLunasNominal = 0;
    let totalTagihanBelum = 0;
    let countLunas = 0;
    let countMenunggu = 0;

    iuranForSelectedYear.forEach((item) => {
      const val = Number(item.nominal || 0);
      if (item.status === 'Lunas') {
        totalLunasNominal += val;
        countLunas += 1;
      } else {
        totalTagihanBelum += val;
        if (item.status === 'Menunggu Verifikasi') countMenunggu += 1;
      }
    });

    const persenLunas = totalRecords > 0 ? Math.round((countLunas / totalRecords) * 100) : 0;
    return {
      totalRecords,
      totalLunasNominal,
      totalTagihanBelum,
      countLunas,
      countMenunggu,
      persenLunas,
    };
  }, [iuranForSelectedYear]);

  const openCreateIuranModal = (prefill?: {
    nama?: string;
    nta?: string;
    organisasi?: string;
    bulan?: string;
    tahun?: string;
  }) => {
    setEditingIuran(null);
    const matchedAnggota = prefill?.nama
      ? data.anggota.find(
          (a) =>
            (prefill.nta &&
              prefill.nta !== '-' &&
              a.nta.trim().toLowerCase() === prefill.nta.trim().toLowerCase()) ||
            a.nama.trim().toLowerCase() === prefill.nama!.trim().toLowerCase()
        )
      : undefined;
    setIuranSelectedMemberKey(matchedAnggota ? String(matchedAnggota.id) : '');
    setIuranNta(prefill?.nta ?? '');
    setIuranNama(prefill?.nama ?? '');
    setIuranOrganisasi(prefill?.organisasi ?? '');
    setIuranBulan(prefill?.bulan ?? currentMonthName);
    setIuranTahun(prefill?.tahun ?? iuranTahunFilter);
    setIuranNominal('25000');
    setIuranTanggalBayar(todayISODate());
    setIuranMetode('Tunai');
    setIuranStatus('Lunas');
    setIuranCatatan('');
    setIuranModalOpen(true);
  };

  const openEditIuranModal = (item: IuranAnggota) => {
    const parsed = parsePeriodeBulanTahun(item.periode, item.tanggalBayar);
    const matchedAnggota = data.anggota.find(
      (a) =>
        (item.nta &&
          item.nta !== '-' &&
          a.nta.trim().toLowerCase() === item.nta.trim().toLowerCase()) ||
        a.nama.trim().toLowerCase() === item.namaAnggota.trim().toLowerCase()
    );
    setEditingIuran(item);
    setIuranSelectedMemberKey(matchedAnggota ? String(matchedAnggota.id) : '');
    setIuranNta(matchedAnggota?.nta ?? item.nta);
    setIuranNama(matchedAnggota?.nama ?? item.namaAnggota);
    setIuranOrganisasi(matchedAnggota?.ambalan ?? item.organisasi);
    setIuranBulan(parsed ? BULAN_IURAN[parsed.monthIndex].nama : currentMonthName);
    setIuranTahun(parsed ? parsed.year : iuranTahunFilter);
    setIuranNominal(String(item.nominal));
    setIuranTanggalBayar(item.tanggalBayar ?? todayISODate());
    setIuranMetode(item.metodePembayaran);
    setIuranStatus(item.status);
    setIuranCatatan(item.catatan ?? '');
    setIuranModalOpen(true);
  };

  const handleSaveIuran = (e: React.FormEvent) => {
    e.preventDefault();
    const nominalNum = Math.max(0, Number(iuranNominal) || 0);
    const periodeFinal = `${iuranBulan.trim()} ${iuranTahun.trim()}`.trim();
    if (!iuranNama.trim() || !iuranBulan.trim() || !iuranTahun.trim()) {
      onNotify?.('Nama anggota, bulan, dan tahun iuran wajib diisi.', 'error');
      return;
    }
    const payload: Omit<IuranAnggota, 'id'> = {
      nta: iuranNta.trim() || '-',
      namaAnggota: iuranNama.trim(),
      organisasi: iuranOrganisasi.trim() || data.pengaturanAgenda.namaGugusDepan,
      periode: periodeFinal,
      nominal: nominalNum,
      tanggalBayar: iuranStatus === 'Belum Lunas' ? undefined : iuranTanggalBayar || todayISODate(),
      metodePembayaran: iuranMetode,
      status: iuranStatus,
      catatan: iuranCatatan.trim() || undefined,
    };
    if (editingIuran) {
      onUpdateIuran(editingIuran.id, payload);
    } else {
      onAddIuran(payload);
    }
    if (iuranTahun !== iuranTahunFilter) {
      setIuranTahunFilter(iuranTahun);
    }
    setIuranModalOpen(false);
  };

  // ==================== TAB 2: ANGGARAN KEGIATAN STATE ====================
  const [anggaranSearch, setAnggaranSearch] = useState('');
  const [anggaranStatusFilter, setAnggaranStatusFilter] = useState<'Semua' | StatusAnggaranKegiatan>(
    'Semua'
  );
  const [anggaranModalOpen, setAnggaranModalOpen] = useState(false);
  const [editingAnggaran, setEditingAnggaran] = useState<AnggaranKegiatan | null>(null);

  const [angKode, setAngKode] = useState('');
  const [angNamaKegiatan, setAngNamaKegiatan] = useState('');
  const [angSumberDana, setAngSumberDana] = useState('Kas Gugus Depan');
  const [angPagu, setAngPagu] = useState('0');
  const [angRealisasi, setAngRealisasi] = useState('0');
  const [angTanggal, setAngTanggal] = useState(todayISODate());
  const [angPj, setAngPj] = useState('');
  const [angStatus, setAngStatus] = useState<StatusAnggaranKegiatan>('Direncanakan');
  const [angRincian, setAngRincian] = useState('');

  const filteredAnggaran = useMemo(() => {
    const q = anggaranSearch.trim().toLowerCase();
    return [...data.anggaranKegiatan]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id)
      .filter((item) => {
        const matchStatus =
          anggaranStatusFilter === 'Semua' || item.status === anggaranStatusFilter;
        const matchQuery =
          !q ||
          item.kodeAnggaran.toLowerCase().includes(q) ||
          item.namaKegiatan.toLowerCase().includes(q) ||
          item.sumberDana.toLowerCase().includes(q) ||
          item.penanggungJawab.toLowerCase().includes(q);
        return matchStatus && matchQuery;
      });
  }, [data.anggaranKegiatan, anggaranSearch, anggaranStatusFilter]);

  const anggaranStats = useMemo(() => {
    let totalPagu = 0;
    let totalRealisasi = 0;
    data.anggaranKegiatan.forEach((item) => {
      totalPagu += Number(item.paguAnggaran || 0);
      totalRealisasi += Number(item.realisasi || 0);
    });
    const sisaAnggaran = totalPagu - totalRealisasi;
    return {
      totalKegiatan: data.anggaranKegiatan.length,
      totalPagu,
      totalRealisasi,
      sisaAnggaran,
    };
  }, [data.anggaranKegiatan]);

  const openCreateAnggaranModal = () => {
    setEditingAnggaran(null);
    setAngKode('');
    setAngNamaKegiatan('');
    setAngSumberDana('Kas Gugus Depan');
    setAngPagu('');
    setAngRealisasi('0');
    setAngTanggal(todayISODate());
    setAngPj(data.pengaturanAgenda.namaAdmin);
    setAngStatus('Direncanakan');
    setAngRincian('');
    setAnggaranModalOpen(true);
  };

  const openEditAnggaranModal = (item: AnggaranKegiatan) => {
    setEditingAnggaran(item);
    setAngKode(item.kodeAnggaran);
    setAngNamaKegiatan(item.namaKegiatan);
    setAngSumberDana(item.sumberDana);
    setAngPagu(String(item.paguAnggaran));
    setAngRealisasi(String(item.realisasi));
    setAngTanggal(item.tanggal);
    setAngPj(item.penanggungJawab);
    setAngStatus(item.status);
    setAngRincian(item.rincian ?? '');
    setAnggaranModalOpen(true);
  };

  const handleSaveAnggaran = (e: React.FormEvent) => {
    e.preventDefault();
    if (!angNamaKegiatan.trim()) {
      onNotify?.('Nama kegiatan wajib diisi.', 'error');
      return;
    }
    const paguNum = Math.max(0, Number(angPagu) || 0);
    const realisasiNum = Math.max(0, Number(angRealisasi) || 0);
    const resolvedStatus: StatusAnggaranKegiatan =
      realisasiNum > paguNum && paguNum > 0 ? 'Melebihi Pagu' : angStatus;

    const payload: Omit<AnggaranKegiatan, 'id'> = {
      kodeAnggaran: angKode.trim(),
      namaKegiatan: angNamaKegiatan.trim(),
      sumberDana: angSumberDana.trim() || 'Kas Gugus Depan',
      paguAnggaran: paguNum,
      realisasi: realisasiNum,
      tanggal: angTanggal || todayISODate(),
      penanggungJawab: angPj.trim() || '-',
      status: resolvedStatus,
      rincian: angRincian.trim() || undefined,
    };
    if (editingAnggaran) {
      onUpdateAnggaran(editingAnggaran.id, payload);
    } else {
      onAddAnggaran(payload);
    }
    setAnggaranModalOpen(false);
  };

  // ==================== TAB 3: KEUANGAN ORGANISASI STATE ====================
  const [trxSearch, setTrxSearch] = useState('');
  const [trxJenisFilter, setTrxJenisFilter] = useState<'Semua' | JenisTransaksiKeuangan>('Semua');
  const [trxKategoriFilter, setTrxKategoriFilter] = useState<'Semua' | KategoriKeuangan>('Semua');
  const [trxModalOpen, setTrxModalOpen] = useState(false);
  const [editingTrx, setEditingTrx] = useState<TransaksiKeuangan | null>(null);

  const [trxKode, setTrxKode] = useState('');
  const [trxTanggal, setTrxTanggal] = useState(todayISODate());
  const [trxJenis, setTrxJenis] = useState<JenisTransaksiKeuangan>('Pemasukan');
  const [trxKategori, setTrxKategori] = useState<KategoriKeuangan>('Kas Organisasi');
  const [trxOrg, setTrxOrg] = useState('');
  const [trxUraian, setTrxUraian] = useState('');
  const [trxNominal, setTrxNominal] = useState('');
  const [trxMetode, setTrxMetode] = useState<MetodePembayaranKeuangan>('Transfer Bank');
  const [trxPj, setTrxPj] = useState('');
  const [trxBukti, setTrxBukti] = useState('');

  const filteredTransaksi = useMemo(() => {
    const q = trxSearch.trim().toLowerCase();
    return [...data.transaksiKeuangan]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id)
      .filter((item) => {
        const matchJenis = trxJenisFilter === 'Semua' || item.jenis === trxJenisFilter;
        const matchKategori =
          trxKategoriFilter === 'Semua' || item.kategori === trxKategoriFilter;
        const matchQuery =
          !q ||
          item.kodeTransaksi.toLowerCase().includes(q) ||
          item.uraian.toLowerCase().includes(q) ||
          (item.organisasiTerkait ?? '').toLowerCase().includes(q) ||
          item.penanggungJawab.toLowerCase().includes(q) ||
          (item.buktiRef ?? '').toLowerCase().includes(q);
        return matchJenis && matchKategori && matchQuery;
      });
  }, [data.transaksiKeuangan, trxSearch, trxJenisFilter, trxKategoriFilter]);

  const kasOrganisasiStats = useMemo(() => {
    let pemasukanUmum = 0;
    let pengeluaranUmum = 0;
    const perOrganisasi = new Map<string, { masuk: number; keluar: number }>();

    data.transaksiKeuangan.forEach((t) => {
      const val = Number(t.nominal || 0);
      const orgKey = (t.organisasiTerkait || data.pengaturanAgenda.namaGugusDepan || 'Umum').trim();
      const bucket = perOrganisasi.get(orgKey) ?? { masuk: 0, keluar: 0 };
      if (t.jenis === 'Pemasukan') {
        if (!t.iuranId) {
          pemasukanUmum += val;
        }
        bucket.masuk += val;
      } else {
        pengeluaranUmum += val;
        bucket.keluar += val;
      }
      perOrganisasi.set(orgKey, bucket);
    });

    const totalIuranLunas = totalIuranLunasAllYears;
    const totalRealisasiKegiatan = anggaranStats.totalRealisasi;
    const totalPemasukanGabungan = pemasukanUmum + totalIuranLunas;
    const totalPengeluaranGabungan = pengeluaranUmum + totalRealisasiKegiatan;
    const saldoBersih = totalPemasukanGabungan - totalPengeluaranGabungan;

    const breakdownOrganisasi = Array.from(perOrganisasi.entries()).map(([nama, val]) => ({
      nama,
      masuk: val.masuk,
      keluar: val.keluar,
      saldo: val.masuk - val.keluar,
    }));

    return {
      pemasukanUmum,
      pengeluaranUmum,
      totalIuranLunas,
      totalRealisasiKegiatan,
      totalPemasukanGabungan,
      totalPengeluaranGabungan,
      saldoBersih,
      breakdownOrganisasi,
    };
  }, [data.transaksiKeuangan, data.pengaturanAgenda.namaGugusDepan, totalIuranLunasAllYears, anggaranStats.totalRealisasi]);

  const openCreateTrxModal = () => {
    setEditingTrx(null);
    setTrxKode('');
    setTrxTanggal(todayISODate());
    setTrxJenis('Pemasukan');
    setTrxKategori('Kas Organisasi');
    setTrxOrg(data.pengaturanAgenda.namaGugusDepan);
    setTrxUraian('');
    setTrxNominal('');
    setTrxMetode('Transfer Bank');
    setTrxPj(data.pengaturanAgenda.namaAdmin);
    setTrxBukti('');
    setTrxModalOpen(true);
  };

  const openEditTrxModal = (item: TransaksiKeuangan) => {
    setEditingTrx(item);
    setTrxKode(item.kodeTransaksi);
    setTrxTanggal(item.tanggal);
    setTrxJenis(item.jenis);
    setTrxKategori(item.kategori);
    setTrxOrg(item.organisasiTerkait ?? data.pengaturanAgenda.namaGugusDepan);
    setTrxUraian(item.uraian);
    setTrxNominal(String(item.nominal));
    setTrxMetode(item.metode);
    setTrxPj(item.penanggungJawab);
    setTrxBukti(item.buktiRef ?? '');
    setTrxModalOpen(true);
  };

  const handleSaveTrx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trxUraian.trim()) {
      onNotify?.('Uraian transaksi wajib diisi.', 'error');
      return;
    }
    const nominalNum = Math.max(0, Number(trxNominal) || 0);
    const payload: Omit<TransaksiKeuangan, 'id'> = {
      kodeTransaksi: trxKode.trim(),
      tanggal: trxTanggal || todayISODate(),
      jenis: trxJenis,
      kategori: trxKategori,
      organisasiTerkait: trxOrg.trim() || undefined,
      uraian: trxUraian.trim(),
      nominal: nominalNum,
      metode: trxMetode,
      penanggungJawab: trxPj.trim() || '-',
      buktiRef: trxBukti.trim() || undefined,
    };
    if (editingTrx) {
      onUpdateTransaksi(editingTrx.id, payload);
    } else {
      onAddTransaksi(payload);
    }
    setTrxModalOpen(false);
  };

  const handleExportIuranCsv = () => {
    const ok = downloadCSV(
      `Iuran_Anggota_${iuranTahunFilter}`,
      iuranMatrixRows.map((row, idx) => {
        const record: Record<string, string | number> = {
          No: idx + 1,
          NTA: row.nta,
          Nama_Anggota: row.nama,
          Organisasi: row.organisasi,
          Tahun: iuranTahunFilter,
        };
        BULAN_IURAN.forEach((b) => {
          const entries = row.months[b.index];
          const lunasSum = entries.reduce(
            (sum, e) => (e.status === 'Lunas' ? sum + Number(e.nominal || 0) : sum),
            0
          );
          record[b.nama] = lunasSum;
        });
        record.Total_Iuran_Lunas = row.totalLunasNominal;
        record.Total_Tunggakan = row.totalPendingNominal;
        return record;
      })
    );
    onNotify?.(
      ok
        ? `Rekap iuran tahun ${iuranTahunFilter} diekspor ke CSV.`
        : 'Tidak ada data iuran untuk diekspor.',
      ok ? 'success' : 'info'
    );
  };

  const handleExportAnggaranCsv = () => {
    const ok = downloadCSV(
      'Anggaran_Kegiatan',
      filteredAnggaran.map((item) => ({
        Kode: item.kodeAnggaran,
        Nama_Kegiatan: item.namaKegiatan,
        Sumber_Dana: item.sumberDana,
        Tanggal: item.tanggal,
        Pagu_Anggaran: item.paguAnggaran,
        Realisasi: item.realisasi,
        Sisa_Anggaran: item.paguAnggaran - item.realisasi,
        Status: item.status,
        Penanggung_Jawab: item.penanggungJawab,
      }))
    );
    onNotify?.(
      ok ? 'Data anggaran kegiatan diekspor ke CSV.' : 'Tidak ada data anggaran untuk diekspor.',
      ok ? 'success' : 'info'
    );
  };

  const handleExportTransaksiCsv = () => {
    const ok = downloadCSV(
      'Keuangan_Organisasi',
      filteredTransaksi.map((item) => ({
        Kode: item.kodeTransaksi,
        Tanggal: item.tanggal,
        Jenis: item.jenis,
        Kategori: item.kategori,
        Organisasi: item.organisasiTerkait || '-',
        Uraian: item.uraian,
        Nominal: item.nominal,
        Metode: item.metode,
        Penanggung_Jawab: item.penanggungJawab,
        Referensi: item.buktiRef || '-',
      }))
    );
    onNotify?.(
      ok
        ? 'Laporan transaksi keuangan diekspor ke CSV.'
        : 'Tidak ada data transaksi untuk diekspor.',
      ok ? 'success' : 'info'
    );
  };

  return (
    <div className="space-y-5">
      {/* ============================================================
          SUBMENU 1: IURAN ANGGOTA
         ============================================================ */}
      {currentTab === 'iuran-anggota' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Iuran Terkumpul ({iuranTahunFilter})</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-1.5 tabular-nums">
                {formatRupiah(iuranStats.totalLunasNominal)}
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Tunggakan / Menunggu</span>
                <Clock className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-amber-300 mt-1.5 tabular-nums">
                {formatRupiah(iuranStats.totalTagihanBelum)}
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Tingkat Pelunasan</span>
                <Users className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-1.5 tabular-nums">
                {iuranStats.persenLunas}%{' '}
                <span className="text-xs font-normal text-[#B894A1]">
                  ({iuranStats.countLunas}/{iuranStats.totalRecords})
                </span>
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Menunggu Verifikasi</span>
                <Wallet className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-1.5 tabular-nums">
                {iuranStats.countMenunggu}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={iuranSearch}
                  onChange={(e) => setIuranSearch(e.target.value)}
                  placeholder="Cari nama anggota..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="filter-tahun-iuran"
                  className="text-xs font-medium text-[#B894A1] whitespace-nowrap"
                >
                  Tahun:
                </label>
                <select
                  id="filter-tahun-iuran"
                  value={iuranTahunFilter}
                  onChange={(e) => setIuranTahunFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm font-mono font-semibold focus:outline-none focus:border-[#C81E4B]"
                  aria-label="Filter tahun iuran"
                >
                  {tahunOptions.map((thn) => (
                    <option key={thn} value={thn}>
                      {thn}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={iuranStatusFilter}
                onChange={(e) =>
                  setIuranStatusFilter(
                    e.target.value as 'Semua' | StatusIuranAnggota | 'Belum Ada Catatan'
                  )
                }
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
                aria-label="Filter status iuran"
              >
                <option value="Semua">Semua Status</option>
                <option value="Lunas">Lunas</option>
                <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                <option value="Belum Lunas">Belum Lunas</option>
                <option value="Belum Ada Catatan">Belum Ada Catatan</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportIuranCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5] transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-rose-300" />
                <span>Ekspor CSV</span>
              </button>

              {canCreate && (
                <button
                  type="button"
                  onClick={() => openCreateIuranModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Catat Iuran</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
            {iuranMatrixRows.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Wallet className="w-9 h-9 text-[#9C7683] mx-auto" />
                <p className="text-sm text-[#B894A1]">
                  Belum ada data anggota dari Kelola Anggota yang sesuai dengan filter tahun{' '}
                  {iuranTahunFilter}.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#331520] bg-[#18080D] text-[11px] uppercase tracking-wider text-[#B894A1]">
                      <th className="py-3 px-3 font-semibold w-12 text-center sticky left-0 z-20 bg-[#18080D] border-r border-[#331520]">
                        No
                      </th>
                      <th className="py-3 px-4 font-semibold min-w-[190px] sticky left-12 z-20 bg-[#18080D] border-r border-[#3D1A26]">
                        Nama Anggota
                      </th>
                      {BULAN_IURAN.map((b) => (
                        <th
                          key={b.index}
                          className="py-3 px-2.5 font-semibold text-center min-w-[96px] border-r border-[#331520]"
                        >
                          {b.nama}
                        </th>
                      ))}
                      <th className="py-3 px-4 font-semibold text-right min-w-[150px] bg-[#18080D] text-white">
                        Total Iuran
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#331520]">
                    {iuranMatrixRows.map((row, idx) => (
                      <tr key={row.key} className="hover:bg-[#2A1019] transition-colors">
                        <td className="py-3 px-3 text-center text-[#9C7683] tabular-nums sticky left-0 z-10 bg-[#1F0B12] border-r border-[#331520]">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 sticky left-12 z-10 bg-[#1F0B12] border-r border-[#3D1A26]">
                          <div className="font-semibold text-white text-xs whitespace-nowrap">
                            {row.nama}
                          </div>
                        </td>

                        {BULAN_IURAN.map((b) => {
                          const entries = row.months[b.index];
                          const latestEntry = entries[entries.length - 1];
                          const totalMonthNominal = entries.reduce(
                            (sum, e) => sum + Number(e.nominal || 0),
                            0
                          );
                          const allLunas =
                            entries.length > 0 && entries.every((e) => e.status === 'Lunas');
                          const hasPending = entries.some(
                            (e) => e.status === 'Menunggu Verifikasi'
                          );

                          if (entries.length === 0) {
                            return (
                              <td
                                key={b.index}
                                className="py-3 px-2 text-center align-middle border-r border-[#331520]"
                              >
                                <span className="text-[#9C7683] font-medium">-</span>
                              </td>
                            );
                          }

                          const statusShort = allLunas
                            ? 'Lunas'
                            : hasPending
                              ? 'Verifikasi'
                              : 'Belum Lunas';

                          return (
                            <td
                              key={b.index}
                              className="p-1.5 text-center align-middle border-r border-[#331520]"
                            >
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => latestEntry && openEditIuranModal(latestEntry)}
                                title={`${row.nama} · ${b.nama} ${iuranTahunFilter} (${statusShort})`}
                                className="w-full py-1.5 px-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-center transition-colors disabled:cursor-default"
                              >
                                <div className="font-mono font-semibold text-xs text-white tabular-nums whitespace-nowrap">
                                  {formatRupiah(totalMonthNominal)}
                                </div>
                                <span
                                  className={`block text-[10px] font-semibold truncate ${
                                    allLunas
                                      ? 'text-emerald-400'
                                      : hasPending
                                        ? 'text-amber-400'
                                        : 'text-rose-400'
                                  }`}
                                >
                                  {statusShort}
                                </span>
                              </button>
                            </td>
                          );
                        })}

                        <td className="py-3 px-4 text-right align-middle whitespace-nowrap">
                          <div
                            className={`font-mono font-bold text-xs tabular-nums ${
                              row.totalLunasNominal > 0 ? 'text-emerald-400' : 'text-[#9C7683]'
                            }`}
                          >
                            {formatRupiah(row.totalLunasNominal)}
                          </div>
                          <div className="text-[11px] text-[#B894A1] tabular-nums mt-0.5">
                            {row.lunasMonthCount}/12 bln lunas
                          </div>
                          {row.totalPendingNominal > 0 && (
                            <div className="text-[11px] font-mono text-amber-400 tabular-nums">
                              +{formatRupiah(row.totalPendingNominal)} tertunda
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#4E2231] bg-[#16070C] font-semibold">
                      <td
                        colSpan={2}
                        className="py-3 px-4 text-xs text-white sticky left-0 z-10 bg-[#16070C] border-r border-[#3D1A26]"
                      >
                        Total Lunas Per Bulan ({iuranTahunFilter})
                      </td>
                      {BULAN_IURAN.map((b) => {
                        const val = iuranMonthlyTotals.perMonthLunas[b.index];
                        return (
                          <td
                            key={b.index}
                            className="py-3 px-2.5 text-center font-mono text-xs tabular-nums border-r border-[#331520] whitespace-nowrap"
                          >
                            <span className={val > 0 ? 'text-emerald-400' : 'text-[#9C7683]'}>
                              {val > 0 ? formatRupiah(val) : '-'}
                            </span>
                          </td>
                        );
                      })}
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatRupiah(iuranMonthlyTotals.grandTotalLunas)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ============================================================
          SUBMENU 2: ANGGARAN KEGIATAN
         ============================================================ */}
      {currentTab === 'anggaran-kegiatan' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Pagu (RAB)</span>
                <ClipboardList className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-1.5 tabular-nums">
                {formatRupiah(anggaranStats.totalPagu)}
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Realisasi</span>
                <ArrowUpRight className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-amber-300 mt-1.5 tabular-nums">
                {formatRupiah(anggaranStats.totalRealisasi)}
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Sisa Anggaran</span>
                <Wallet className="w-4 h-4 text-emerald-400" />
              </div>
              <div
                className={`text-xl sm:text-2xl font-bold mt-1.5 tabular-nums ${
                  anggaranStats.sisaAnggaran < 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {formatRupiah(anggaranStats.sisaAnggaran)}
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Kegiatan Dianggarkan</span>
                <CalendarDays className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-1.5 tabular-nums">
                {anggaranStats.totalKegiatan}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={anggaranSearch}
                  onChange={(e) => setAnggaranSearch(e.target.value)}
                  placeholder="Cari kode RAB, kegiatan, sumber dana, atau PJ..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <select
                value={anggaranStatusFilter}
                onChange={(e) =>
                  setAnggaranStatusFilter(e.target.value as 'Semua' | StatusAnggaranKegiatan)
                }
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
                aria-label="Filter status anggaran"
              >
                <option value="Semua">Semua Status</option>
                <option value="Direncanakan">Direncanakan</option>
                <option value="Berjalan">Berjalan</option>
                <option value="Selesai">Selesai</option>
                <option value="Melebihi Pagu">Melebihi Pagu</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportAnggaranCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5] transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-rose-300" />
                <span>Ekspor CSV</span>
              </button>

              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateAnggaranModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Anggaran</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3.5">
            {filteredAnggaran.length === 0 ? (
              <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-2">
                <ClipboardList className="w-9 h-9 text-[#9C7683] mx-auto" />
                <p className="text-sm text-[#B894A1]">
                  Belum ada anggaran kegiatan yang terdaftar atau sesuai filter.
                </p>
              </div>
            ) : (
              filteredAnggaran.map((item) => {
                const sisa = item.paguAnggaran - item.realisasi;
                const ratio =
                  item.paguAnggaran > 0
                    ? Math.min(100, Math.round((item.realisasi / item.paguAnggaran) * 100))
                    : 0;
                const isOver = item.realisasi > item.paguAnggaran;
                return (
                  <div
                    key={item.id}
                    className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 space-y-4 hover:border-[#5E283B] transition-colors"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#B894A1]">
                          <span className="font-mono font-semibold text-amber-400">
                            {item.kodeAnggaran}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.tanggal}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              item.status === 'Selesai'
                                ? 'text-emerald-400'
                                : item.status === 'Berjalan'
                                  ? 'text-sky-400'
                                  : item.status === 'Melebihi Pagu' || isOver
                                    ? 'text-rose-400'
                                    : 'text-amber-300'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-white">{item.namaKegiatan}</h3>

                        <p className="text-xs text-[#B894A1]">
                          Sumber Dana: <span className="text-[#FAF2F5]">{item.sumberDana}</span> ·
                          PJ: <span className="text-[#FAF2F5]">{item.penanggungJawab}</span>
                        </p>
                        {item.rincian && (
                          <p className="text-xs text-[#9C7683] pt-0.5">{item.rincian}</p>
                        )}
                      </div>

                      {(canEdit || canDelete) && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditAnggaranModal(item)}
                              title="Edit Anggaran"
                              aria-label={`Edit anggaran ${item.namaKegiatan}`}
                              className="p-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  title: 'Hapus Anggaran Kegiatan',
                                  label: `${item.kodeAnggaran} · ${item.namaKegiatan}`,
                                  onConfirm: () => onDeleteAnggaran(item.id),
                                })
                              }
                              title="Hapus Anggaran"
                              aria-label={`Hapus anggaran ${item.namaKegiatan}`}
                              className="p-2 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#331520] space-y-2">
                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div>
                          <div className="text-[#9C7683]">Pagu Anggaran</div>
                          <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                            {formatRupiah(item.paguAnggaran)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#9C7683]">Realisasi ({ratio}%)</div>
                          <div className="font-mono font-semibold text-amber-300 tabular-nums mt-0.5">
                            {formatRupiah(item.realisasi)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[#9C7683]">Sisa Anggaran</div>
                          <div
                            className={`font-mono font-semibold tabular-nums mt-0.5 ${
                              sisa < 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {formatRupiah(sisa)}
                          </div>
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-[#14050A] border border-[#331520] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            isOver
                              ? 'bg-rose-500'
                              : ratio >= 85
                                ? 'bg-amber-400'
                                : 'bg-emerald-500'
                          }`}
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* ============================================================
          SUBMENU 3: KEUANGAN ORGANISASI (KAS UMUM & LAINNYA)
         ============================================================ */}
      {currentTab === 'kas-organisasi' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#4E2231] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Saldo Kas Bersih Total</span>
                <Landmark className="w-4 h-4 text-rose-300" />
              </div>
              <div
                className={`text-xl sm:text-2xl font-bold mt-1.5 tabular-nums ${
                  kasOrganisasiStats.saldoBersih < 0 ? 'text-rose-400' : 'text-white'
                }`}
              >
                {formatRupiah(kasOrganisasiStats.saldoBersih)}
              </div>
              <div className="text-[11px] text-[#9C7683] mt-1 tabular-nums">
                Gabungan kas umum, iuran lunas & realisasi kegiatan
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Pemasukan</span>
                <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-emerald-400 mt-1.5 tabular-nums">
                {formatRupiah(kasOrganisasiStats.totalPemasukanGabungan)}
              </div>
              <div className="text-[11px] text-[#9C7683] mt-1 tabular-nums">
                Kas: {formatRupiah(kasOrganisasiStats.pemasukanUmum)} · Iuran:{' '}
                {formatRupiah(kasOrganisasiStats.totalIuranLunas)}
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Pengeluaran</span>
                <ArrowUpRight className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-rose-400 mt-1.5 tabular-nums">
                {formatRupiah(kasOrganisasiStats.totalPengeluaranGabungan)}
              </div>
              <div className="text-[11px] text-[#9C7683] mt-1 tabular-nums">
                Kas: {formatRupiah(kasOrganisasiStats.pengeluaranUmum)} · Kegiatan:{' '}
                {formatRupiah(kasOrganisasiStats.totalRealisasiKegiatan)}
              </div>
            </div>

            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Transaksi Kas Tercatat</span>
                <Receipt className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-1.5 tabular-nums">
                {data.transaksiKeuangan.length}
              </div>
              <div className="text-[11px] text-[#9C7683] mt-1 tabular-nums">
                {kasOrganisasiStats.breakdownOrganisasi.length} unit/pos organisasi
              </div>
            </div>
          </div>

          {/* Ringkasan per Pos Organisasi */}
          {kasOrganisasiStats.breakdownOrganisasi.length > 0 && (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B894A1]">
                <Building2 className="w-3.5 h-3.5 text-rose-300" />
                <span>Ringkasan Kas per Organisasi / Unit</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {kasOrganisasiStats.breakdownOrganisasi.map((orgSum) => (
                  <div
                    key={orgSum.nama}
                    className="rounded-lg border border-[#331520] bg-[#16070C] p-3.5 space-y-1.5"
                  >
                    <div className="text-xs font-semibold text-white truncate">{orgSum.nama}</div>
                    <div className="flex items-center justify-between text-[11px] text-[#B894A1] tabular-nums">
                      <span>Masuk: {formatRupiah(orgSum.masuk)}</span>
                      <span>Keluar: {formatRupiah(orgSum.keluar)}</span>
                    </div>
                    <div
                      className={`text-sm font-mono font-bold tabular-nums ${
                        orgSum.saldo < 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      Saldo: {formatRupiah(orgSum.saldo)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={trxSearch}
                  onChange={(e) => setTrxSearch(e.target.value)}
                  placeholder="Cari kode, uraian, organisasi, PJ..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <select
                value={trxJenisFilter}
                onChange={(e) =>
                  setTrxJenisFilter(e.target.value as 'Semua' | JenisTransaksiKeuangan)
                }
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
                aria-label="Filter jenis transaksi"
              >
                <option value="Semua">Semua Jenis</option>
                <option value="Pemasukan">Pemasukan</option>
                <option value="Pengeluaran">Pengeluaran</option>
              </select>

              <select
                value={trxKategoriFilter}
                onChange={(e) =>
                  setTrxKategoriFilter(e.target.value as 'Semua' | KategoriKeuangan)
                }
                className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
                aria-label="Filter kategori keuangan"
              >
                <option value="Semua">Semua Kategori</option>
                {KATEGORI_KEUANGAN_OPTIONS.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportTransaksiCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5] transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-rose-300" />
                <span>Ekspor CSV</span>
              </button>

              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateTrxModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Catat Transaksi</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
            {filteredTransaksi.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Landmark className="w-9 h-9 text-[#9C7683] mx-auto" />
                <p className="text-sm text-[#B894A1]">
                  Belum ada transaksi keuangan organisasi yang tercatat.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#331520] text-[11px] uppercase tracking-wider text-[#B894A1]">
                      <th className="py-3 px-4 font-semibold">Kode & Tanggal</th>
                      <th className="py-3 px-4 font-semibold">Jenis</th>
                      <th className="py-3 px-4 font-semibold">Kategori & Organisasi</th>
                      <th className="py-3 px-4 font-semibold">Uraian & Referensi</th>
                      <th className="py-3 px-4 font-semibold">Metode & PJ</th>
                      <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                      {(canEdit || canDelete) && (
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#331520]">
                    {filteredTransaksi.map((item) => (
                      <tr key={item.id} className="hover:bg-[#2A1019] transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-amber-400">
                            {item.kodeTransaksi}
                          </div>
                          <div className="font-mono text-xs text-[#B894A1] tabular-nums">
                            {item.tanggal}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              item.jenis === 'Pemasukan' ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {item.jenis === 'Pemasukan' ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            )}
                            {item.jenis}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 min-w-[170px]">
                          <div className="text-xs font-medium text-white">{item.kategori}</div>
                          <div className="text-[11px] text-[#B894A1] truncate max-w-[200px]">
                            {item.organisasiTerkait || data.pengaturanAgenda.namaGugusDepan}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 min-w-[220px]">
                          <div className="text-xs text-[#FAF2F5]">{item.uraian}</div>
                          {item.buktiRef && (
                            <div className="text-[11px] font-mono text-[#9C7683] mt-0.5">
                              Ref: {item.buktiRef}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#B894A1] whitespace-nowrap">
                          <div>{item.metode}</div>
                          <div className="text-[11px] text-[#9C7683]">{item.penanggungJawab}</div>
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            item.jenis === 'Pemasukan' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {item.jenis === 'Pemasukan' ? '+' : '-'}
                          {formatRupiah(item.nominal)}
                        </td>
                        {(canEdit || canDelete) && (
                          <td className="py-3.5 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditTrxModal(item)}
                                  title="Edit Transaksi"
                                  aria-label={`Edit ${item.kodeTransaksi}`}
                                  className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      title: 'Hapus Transaksi Keuangan',
                                      label: `${item.kodeTransaksi} · ${item.uraian}`,
                                      onConfirm: () => onDeleteTransaksi(item.id),
                                    })
                                  }
                                  title="Hapus Transaksi"
                                  aria-label={`Hapus ${item.kodeTransaksi}`}
                                  className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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
            )}
          </div>
        </>
      )}

      {/* ============================================================
          MODAL: CATAT / EDIT IURAN ANGGOTA
         ============================================================ */}
      <Modal
        isOpen={iuranModalOpen}
        title={editingIuran ? 'Edit Data Iuran Anggota' : 'Catat Iuran Anggota'}
        subtitle="Kelola pembayaran iuran kas rutin atau kontribusi anggota"
        onClose={() => setIuranModalOpen(false)}
      >
        <form onSubmit={handleSaveIuran} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Nama Anggota (Data Kelola Anggota) <span className="text-rose-400">*</span>
            </label>
            <select
              required
              value={iuranSelectedMemberKey}
              onChange={(e) => {
                const val = e.target.value;
                setIuranSelectedMemberKey(val);
                const found = data.anggota.find((a) => String(a.id) === val);
                if (found) {
                  setIuranNta(found.nta);
                  setIuranNama(found.nama);
                  setIuranOrganisasi(found.ambalan);
                } else {
                  setIuranNta('');
                  setIuranNama('');
                  setIuranOrganisasi('');
                }
              }}
              className={inputClass}
            >
              <option value="">-- Pilih Anggota dari Kelola Anggota --</option>
              {data.anggota.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.nama}
                </option>
              ))}
            </select>
            {data.anggota.length === 0 && (
              <p className="text-[11px] text-amber-400 mt-1">
                Belum ada data anggota pada submenu Kelola Anggota.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Bulan Iuran <span className="text-rose-400">*</span>
              </label>
              <select
                required
                value={iuranBulan}
                onChange={(e) => setIuranBulan(e.target.value)}
                className={inputClass}
              >
                {BULAN_IURAN.map((b) => (
                  <option key={b.index} value={b.nama}>
                    {b.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tahun <span className="text-rose-400">*</span>
              </label>
              <select
                required
                value={iuranTahun}
                onChange={(e) => setIuranTahun(e.target.value)}
                className={`${inputClass} font-mono`}
              >
                {tahunOptions.map((thn) => (
                  <option key={thn} value={thn}>
                    {thn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nominal (Rp) <span className="text-rose-400">*</span>
              </label>
              <input
                required
                type="number"
                min={0}
                value={iuranNominal}
                onChange={(e) => setIuranNominal(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Metode Pembayaran
              </label>
              <select
                value={iuranMetode}
                onChange={(e) => setIuranMetode(e.target.value as MetodePembayaranKeuangan)}
                className={inputClass}
              >
                {METODE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Catatan</label>
            <input
              type="text"
              value={iuranCatatan}
              onChange={(e) => setIuranCatatan(e.target.value)}
              placeholder="Catatan tambahan (opsional)"
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#331520]">
            <div>
              {editingIuran && canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    const target = editingIuran;
                    setIuranModalOpen(false);
                    setDeleteTarget({
                      title: 'Hapus Catatan Iuran',
                      label: `${target.namaAnggota} (${target.periode})`,
                      onConfirm: () => onDeleteIuran(target.id),
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIuranModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
              >
                Simpan Iuran
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: TAMBAH / EDIT ANGGARAN KEGIATAN
         ============================================================ */}
      <Modal
        isOpen={anggaranModalOpen}
        title={editingAnggaran ? 'Edit Anggaran Kegiatan' : 'Tambah Anggaran Kegiatan'}
        subtitle="Kelola pagu RAB dan realisasi biaya pelaksanaan kegiatan"
        onClose={() => setAnggaranModalOpen(false)}
      >
        <form onSubmit={handleSaveAnggaran} className="space-y-4 text-sm">
          {!editingAnggaran && (data.agenda.length > 0 || data.dokumenKegiatan.length > 0) && (
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tarik Data dari Agenda / E-Proposal (Opsional)
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  if (val.startsWith('agenda:')) {
                    const id = Number(val.replace('agenda:', ''));
                    const ev = data.agenda.find((a) => a.id === id);
                    if (ev) {
                      setAngNamaKegiatan(ev.nama);
                      if (/^\d{4}-\d{2}-\d{2}$/.test(ev.tanggal)) setAngTanggal(ev.tanggal);
                    }
                  } else if (val.startsWith('dok:')) {
                    const id = Number(val.replace('dok:', ''));
                    const dok = data.dokumenKegiatan.find((d) => d.id === id);
                    if (dok) {
                      setAngNamaKegiatan(dok.kegiatanTerkait || dok.judul);
                      if (dok.anggaran) setAngPagu(String(dok.anggaran));
                      if (dok.pengaju) setAngPj(dok.pengaju);
                    }
                  }
                }}
                className={inputClass}
              >
                <option value="">-- Pilih Agenda / E-Proposal Terkait --</option>
                {data.dokumenKegiatan.map((d) => (
                  <option key={`dok-${d.id}`} value={`dok:${d.id}`}>
                    [{d.jenis}] {d.judul} ({formatRupiah(d.anggaran)})
                  </option>
                ))}
                {data.agenda.map((ev) => (
                  <option key={`ag-${ev.id}`} value={`agenda:${ev.id}`}>
                    [Agenda] {ev.nama} ({ev.tanggal})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Kode Anggaran
              </label>
              <input
                type="text"
                value={angKode}
                onChange={(e) => setAngKode(e.target.value)}
                placeholder="Otomatis jika kosong"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nama Kegiatan <span className="text-rose-400">*</span>
              </label>
              <input
                required
                type="text"
                value={angNamaKegiatan}
                onChange={(e) => setAngNamaKegiatan(e.target.value)}
                placeholder="Contoh: PERSAMI & Pelantikan Bantara"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Sumber Dana</label>
              <input
                type="text"
                value={angSumberDana}
                onChange={(e) => setAngSumberDana(e.target.value)}
                placeholder="Contoh: Kas Gudep / Subsidi Sekolah"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tanggal Kegiatan
              </label>
              <input
                type="date"
                value={angTanggal}
                onChange={(e) => setAngTanggal(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Pagu Anggaran / RAB (Rp) <span className="text-rose-400">*</span>
              </label>
              <input
                required
                type="number"
                min={0}
                value={angPagu}
                onChange={(e) => setAngPagu(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Realisasi Terpakai (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={angRealisasi}
                onChange={(e) => setAngRealisasi(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Penanggung Jawab
              </label>
              <input
                type="text"
                value={angPj}
                onChange={(e) => setAngPj(e.target.value)}
                placeholder="Nama bendahara / panitia"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Status Anggaran
              </label>
              <select
                value={angStatus}
                onChange={(e) => setAngStatus(e.target.value as StatusAnggaranKegiatan)}
                className={inputClass}
              >
                <option value="Direncanakan">Direncanakan</option>
                <option value="Berjalan">Berjalan</option>
                <option value="Selesai">Selesai</option>
                <option value="Melebihi Pagu">Melebihi Pagu</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Rincian Pos Pengeluaran
            </label>
            <textarea
              rows={3}
              value={angRincian}
              onChange={(e) => setAngRincian(e.target.value)}
              placeholder="Rincian kebutuhan logistik, konsumsi, transportasi, dll."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#331520]">
            <button
              type="button"
              onClick={() => setAnggaranModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
            >
              Simpan Anggaran
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: CATAT / EDIT TRANSAKSI KEUANGAN ORGANISASI
         ============================================================ */}
      <Modal
        isOpen={trxModalOpen}
        title={editingTrx ? 'Edit Transaksi Keuangan' : 'Catat Transaksi Keuangan Organisasi'}
        subtitle="Kelola kas umum, donasi, sponsor, hibah, & pengeluaran organisasi lainnya"
        onClose={() => setTrxModalOpen(false)}
      >
        <form onSubmit={handleSaveTrx} className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTrxJenis('Pemasukan')}
              className={`py-2.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                trxJenis === 'Pemasukan'
                  ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-300'
                  : 'border-[#4E2231] bg-[#16070C] text-[#B894A1] hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>Pemasukan</span>
            </button>
            <button
              type="button"
              onClick={() => setTrxJenis('Pengeluaran')}
              className={`py-2.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                trxJenis === 'Pengeluaran'
                  ? 'border-rose-500/70 bg-rose-950/50 text-rose-300'
                  : 'border-[#4E2231] bg-[#16070C] text-[#B894A1] hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>Pengeluaran</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={trxTanggal}
                onChange={(e) => setTrxTanggal(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Kode Transaksi
              </label>
              <input
                type="text"
                value={trxKode}
                onChange={(e) => setTrxKode(e.target.value)}
                placeholder="Otomatis jika kosong"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Kategori</label>
              <select
                value={trxKategori}
                onChange={(e) => setTrxKategori(e.target.value as KategoriKeuangan)}
                className={inputClass}
              >
                {KATEGORI_KEUANGAN_OPTIONS.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Organisasi / Unit Terkait
              </label>
              <input
                type="text"
                list="keuangan-org-list"
                value={trxOrg}
                onChange={(e) => setTrxOrg(e.target.value)}
                placeholder="Gugus Depan / Ambacana / Ambalan"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Uraian Transaksi <span className="text-rose-400">*</span>
            </label>
            <input
              required
              type="text"
              value={trxUraian}
              onChange={(e) => setTrxUraian(e.target.value)}
              placeholder="Contoh: Dana Pembinaan Ekstrakurikuler / Pengadaan Alat Tulis"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nominal (Rp) <span className="text-rose-400">*</span>
              </label>
              <input
                required
                type="number"
                min={0}
                value={trxNominal}
                onChange={(e) => setTrxNominal(e.target.value)}
                placeholder="0"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Metode</label>
              <select
                value={trxMetode}
                onChange={(e) => setTrxMetode(e.target.value as MetodePembayaranKeuangan)}
                className={inputClass}
              >
                {METODE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Penanggung Jawab
              </label>
              <input
                type="text"
                value={trxPj}
                onChange={(e) => setTrxPj(e.target.value)}
                placeholder="Nama bendahara / pengurus"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                No. Kuitansi / Referensi
              </label>
              <input
                type="text"
                value={trxBukti}
                onChange={(e) => setTrxBukti(e.target.value)}
                placeholder="Opsional (misal: KW-001)"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#331520]">
            <button
              type="button"
              onClick={() => setTrxModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
            >
              Simpan Transaksi
            </button>
          </div>
        </form>
      </Modal>

      <datalist id="keuangan-org-list">
        <option value={data.pengaturanAgenda.namaGugusDepan} />
        {data.organisasi.map((o) => (
          <option key={o.id} value={o.nama} />
        ))}
        <option value="Pasbara 14" />
      </datalist>

      {/* ============================================================
          MODAL: KONFIRMASI HAPUS
         ============================================================ */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.title || 'Konfirmasi Hapus'}
        onClose={() => setDeleteTarget(null)}
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[#E5CDD5]">
              Apakah Anda yakin ingin menghapus data{' '}
              <span className="font-semibold text-white">{deleteTarget.label}</span>? Tindakan ini
              tidak dapat dibatalkan.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTarget.onConfirm();
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold"
              >
                Hapus Data
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
