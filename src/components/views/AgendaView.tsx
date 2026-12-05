import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Mail,
  MessageCircle,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Agenda,
  CheckInResult,
  MenuId,
  PengaturanAgenda,
  PesertaAgenda,
  SipramukaData,
  SubmenuId,
} from '../../types/sipramuka';
import { copyJSONToClipboard, downloadJSON } from '../../utils/exportUtils';
import { Modal } from '../Modal';
import { CheckInQrPanel } from './CheckInQrPanel';

export interface AuthAccountSummary {
  username: string;
  email: string;
  role: string;
  isEnvAdmin?: boolean;
}

export interface UpdateAuthAccountPayload {
  currentPassword: string;
  newUsername?: string;
  newEmail?: string;
  newPassword?: string;
}

interface AgendaViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  initialCheckInResult?: CheckInResult | null;
  isSyncing?: boolean;
  firestoreError?: string | null;
  authToken?: string | null;
  authUser?: AuthAccountSummary | null;
  onNavigate: (menuId: MenuId, submenuId: SubmenuId) => void;
  onAddAgenda: (payload: Omit<Agenda, 'id'>) => void;
  onUpdateAgenda: (id: number, updates: Partial<Agenda>) => void;
  onDeleteAgenda: (id: number) => void;
  onAddPeserta: (
    payload: Omit<PesertaAgenda, 'id' | 'kodeTiket' | 'checkin' | 'waktuCheckin'> & {
      kodeTiket?: string;
    }
  ) => void;
  onDeletePeserta: (id: number) => void;
  onCheckInByCode: (kodeOrNta: string) => CheckInResult;
  onUndoCheckIn: (id: number) => void;
  onOpenKtaPopup?: (rawCode: string, scannedAt?: string) => void;
  onUpdatePengaturan: (updates: Partial<PengaturanAgenda>) => void;
  onImportBackup: (jsonText: string) => boolean;
  onResetSeed: () => void;
  onSyncGas: (url?: string) => void;
  onUpdateAuthAccount?: (
    payload: UpdateAuthAccountPayload
  ) => Promise<{ ok: boolean; error?: string }>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]';

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTH_INDEX: Record<string, number> = {
  januari: 0,
  februari: 1,
  maret: 2,
  april: 3,
  mei: 4,
  juni: 5,
  juli: 6,
  agustus: 7,
  september: 8,
  oktober: 9,
  november: 10,
  desember: 11,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatISODatesToIndonesian(startISO: string, endISO?: string): string {
  if (!startISO) return '';
  const [y1, m1, d1] = startISO.split('-').map(Number);
  if (!y1 || !m1 || !d1) return startISO;
  const monthName1 = MONTHS_ID[m1 - 1] ?? '';

  if (endISO && endISO !== startISO) {
    const [y2, m2, d2] = endISO.split('-').map(Number);
    if (y2 && m2 && d2) {
      const monthName2 = MONTHS_ID[m2 - 1] ?? '';
      if (y1 === y2 && m1 === m2) {
        return `${d1} - ${d2} ${monthName1} ${y1}`;
      }
      if (y1 === y2) {
        return `${d1} ${monthName1} - ${d2} ${monthName2} ${y1}`;
      }
      return `${d1} ${monthName1} ${y1} - ${d2} ${monthName2} ${y2}`;
    }
  }
  return `${d1} ${monthName1} ${y1}`;
}

function parseIndonesianDateRangeToISO(tanggalStr?: string): { start: string; end: string } {
  if (!tanggalStr) return { start: '', end: '' };
  const trimmed = tanggalStr.trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { start: trimmed, end: '' };
  }

  const sameMonthRange = trimmed.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/);
  if (sameMonthRange) {
    const mIdx = MONTH_INDEX[sameMonthRange[3].toLowerCase()];
    if (mIdx !== undefined) {
      const year = Number(sameMonthRange[4]);
      const d1 = Number(sameMonthRange[1]);
      const d2 = Number(sameMonthRange[2]);
      return {
        start: `${year}-${pad2(mIdx + 1)}-${pad2(d1)}`,
        end: `${year}-${pad2(mIdx + 1)}-${pad2(d2)}`,
      };
    }
  }

  const singleDate = trimmed.match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/);
  if (singleDate) {
    const mIdx = MONTH_INDEX[singleDate[2].toLowerCase()];
    if (mIdx !== undefined) {
      const year = Number(singleDate[3]);
      const d1 = Number(singleDate[1]);
      return {
        start: `${year}-${pad2(mIdx + 1)}-${pad2(d1)}`,
        end: '',
      };
    }
  }

  return { start: '', end: '' };
}

function parseTimeRange(waktuStr?: string): { start: string; end: string } {
  if (!waktuStr) return { start: '08:00', end: '16:00' };
  const matches = waktuStr.match(/\d{2}:\d{2}/g);
  if (!matches || matches.length === 0) return { start: '08:00', end: '' };
  if (matches.length === 1) return { start: matches[0], end: '' };
  return { start: matches[0], end: matches[1] };
}

function normalizeWhatsAppNumber(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

function normalizeValidEmail(email?: string): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return null;
  return trimmed.toLowerCase();
}



const GAS_BRIDGE_SNIPPET = `function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'getAllAppData') {
    const data = getAllAppData();
    return ContentService
      .createTextOutput(JSON.stringify(data))
      .setMimeType(ContentService.MimeType.JSON);
  }
  initDatabase();
  return HtmlService.createHtmlOutputFromFile('Index');
}`;

interface AgendaFormModalContentProps {
  editingAcara: Agenda | null;
  onCancel: () => void;
  onSave: (payload: Omit<Agenda, 'id'>) => void;
}

const AgendaFormModalContent: React.FC<AgendaFormModalContentProps> = ({
  editingAcara,
  onCancel,
  onSave,
}) => {
  const parsedDates = parseIndonesianDateRangeToISO(editingAcara?.tanggal);
  const parsedTimes = parseTimeRange(editingAcara?.waktu);

  const [nama, setNama] = useState(editingAcara?.nama ?? '');
  const [status, setStatus] = useState<Agenda['status']>(
    editingAcara?.status ?? 'Pendaftaran Dibuka'
  );
  const [tanggalMulai, setTanggalMulai] = useState(parsedDates.start);
  const [tanggalSelesai, setTanggalSelesai] = useState(parsedDates.end);
  const [jamMulai, setJamMulai] = useState(parsedTimes.start);
  const [jamSelesai, setJamSelesai] = useState(parsedTimes.end);
  const [lokasi, setLokasi] = useState(editingAcara?.lokasi ?? '');
  const [kuota, setKuota] = useState(editingAcara?.kuota ?? 100);
  const [catatan, setCatatan] = useState(editingAcara?.catatan ?? '');

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formattedDate =
      formatISODatesToIndonesian(tanggalMulai, tanggalSelesai) ||
      editingAcara?.tanggal ||
      tanggalMulai;
    const formattedTime = jamMulai
      ? jamSelesai
        ? `${jamMulai} - ${jamSelesai} WIB`
        : `${jamMulai} WIB`
      : '';

    onSave({
      nama: nama.trim(),
      tanggal: formattedDate,
      waktu: formattedTime || undefined,
      lokasi: lokasi.trim(),
      kuota: Math.max(1, Number(kuota) || 100),
      terdaftar: editingAcara?.terdaftar ?? 0,
      status,
      catatan: catatan.trim() || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nama Kegiatan</label>
          <input
            required
            type="text"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: Perkemahan Bakti & Pelantikan"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as Agenda['status'])}
            className={inputClass}
          >
            <option value="Pendaftaran Dibuka">Pendaftaran Dibuka</option>
            <option value="Akan Datang">Akan Datang</option>
            <option value="Berlangsung">Berlangsung</option>
            <option value="Selesai">Selesai</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
            Tanggal Pelaksanaan (Mulai)
          </label>
          <input
            required
            type="date"
            value={tanggalMulai}
            onChange={(e) => setTanggalMulai(e.target.value)}
            className={`${inputClass} [color-scheme:dark]`}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
            Tanggal Selesai (Opsional)
          </label>
          <input
            type="date"
            value={tanggalSelesai}
            min={tanggalMulai || undefined}
            onChange={(e) => setTanggalSelesai(e.target.value)}
            className={`${inputClass} [color-scheme:dark]`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
            Waktu & Jam Mulai
          </label>
          <input
            required
            type="time"
            value={jamMulai}
            onChange={(e) => setJamMulai(e.target.value)}
            className={`${inputClass} [color-scheme:dark]`}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
            Jam Selesai (Opsional)
          </label>
          <input
            type="time"
            value={jamSelesai}
            onChange={(e) => setJamSelesai(e.target.value)}
            className={`${inputClass} [color-scheme:dark]`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Lokasi</label>
          <input
            required
            type="text"
            value={lokasi}
            onChange={(e) => setLokasi(e.target.value)}
            placeholder="Bumi Perkemahan Cibubur"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Kuota Peserta</label>
          <input
            required
            type="number"
            min={1}
            value={kuota}
            onChange={(e) => setKuota(Number(e.target.value))}
            className={`${inputClass} tabular-nums`}
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Catatan</label>
        <textarea
          rows={3}
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          placeholder="Perlengkapan wajib, dresscode seragam pramuka, atau informasi tambahan..."
          className={`${inputClass} resize-y`}
        />
      </div>

      <div className="pt-2 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
        >
          Batal
        </button>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
        >
          {editingAcara ? 'Simpan Perubahan' : 'Terbitkan Agenda'}
        </button>
      </div>
    </form>
  );
};

interface UndanganRecipient {
  key: string;
  nama: string;
  peran: string;
  kategori: 'Anggota' | 'Pembina';
  noTelepon?: string;
  email?: string;
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  activeSubmenu,
  data,
  initialCheckInResult,
  isSyncing = false,
  firestoreError = null,
  authToken = null,
  authUser = null,
  onNavigate,
  onAddAgenda,
  onUpdateAgenda,
  onDeleteAgenda,
  onAddPeserta,
  onDeletePeserta,
  onCheckInByCode,
  onUndoCheckIn,
  onOpenKtaPopup,
  onUpdatePengaturan,
  onImportBackup,
  onResetSeed,
  onSyncGas,
  onUpdateAuthAccount,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [kegiatanFilter, setKegiatanFilter] = useState<string>('Semua');

  const [acaraModalOpen, setAcaraModalOpen] = useState(false);
  const [editingAcara, setEditingAcara] = useState<Agenda | null>(null);
  const [pesertaModalOpen, setPesertaModalOpen] = useState(false);
  const [showGasSnippet, setShowGasSnippet] = useState(false);

  // Account credentials form state
  const [accountUsername, setAccountUsername] = useState(authUser?.username ?? '');
  const [accountEmail, setAccountEmail] = useState(authUser?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  // Undangan WhatsApp Modal state
  const [undanganModalOpen, setUndanganModalOpen] = useState(false);
  const [undanganAgendaName, setUndanganAgendaName] = useState(data.agenda[0]?.nama ?? '');
  const [undanganCatatan, setUndanganCatatan] = useState('');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>([]);
  const [waGatewayConfigured, setWaGatewayConfigured] = useState(false);
  const [waGatewayProvider, setWaGatewayProvider] = useState<string | null>(null);
  const [waGatewayChecked, setWaGatewayChecked] = useState(false);
  const [waBroadcastNotice, setWaBroadcastNotice] = useState<string | null>(null);
  const [isSendingWa, setIsSendingWa] = useState(false);
  const [waDeliveryStatus, setWaDeliveryStatus] = useState<
    Record<string, { status: 'sent' | 'opened' | 'failed'; detail?: string }>
  >({});
  const [emailGatewayConfigured, setEmailGatewayConfigured] = useState(false);
  const [emailGatewayProvider, setEmailGatewayProvider] = useState<string | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailDeliveryStatus, setEmailDeliveryStatus] = useState<
    Record<string, { status: 'sent' | 'opened' | 'failed'; detail?: string }>
  >({});

  useEffect(() => {
    if (!undanganModalOpen || !authToken) return;
    let active = true;
    fetch('/api/whatsapp/status', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { configured?: boolean; provider?: string | null } | null) => {
        if (!active || !json) return;
        setWaGatewayConfigured(Boolean(json.configured));
        setWaGatewayProvider(json.provider ?? null);
        setWaGatewayChecked(true);
      })
      .catch(() => {
        if (active) setWaGatewayChecked(true);
      });

    fetch('/api/email/status', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { configured?: boolean; provider?: string | null } | null) => {
        if (!active || !json) return;
        setEmailGatewayConfigured(Boolean(json.configured));
        setEmailGatewayProvider(json.provider ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [undanganModalOpen, authToken]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Hanya tampilkan data Anggota dan Pembina (tanpa data Pengurus)
  const allRecipients = useMemo<UndanganRecipient[]>(() => {
    const list: UndanganRecipient[] = [];
    data.anggota.forEach((a) => {
      list.push({
        key: `anggota-${a.id}`,
        nama: a.nama,
        peran: `${a.golongan} ${a.tingkatan} · ${a.ambalan}`,
        kategori: 'Anggota',
        noTelepon: a.noTelepon,
        email: a.email,
      });
    });
    data.pembina.forEach((pb) => {
      const unitInfo = pb.unit && pb.unit !== '-' ? pb.unit : null;
      list.push({
        key: `pembina-${pb.id}`,
        nama: pb.nama,
        peran: [pb.jabatan || 'Pembina', unitInfo].filter(Boolean).join(' · '),
        kategori: 'Pembina',
        noTelepon: pb.noTelepon,
        email: pb.email,
      });
    });
    return list;
  }, [data.anggota, data.pembina]);

  const filteredRecipients = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return allRecipients.filter(
      (r) =>
        !q ||
        r.nama.toLowerCase().includes(q) ||
        r.peran.toLowerCase().includes(q) ||
        (r.noTelepon ?? '').includes(q) ||
        (r.email ?? '').toLowerCase().includes(q)
    );
  }, [allRecipients, recipientSearch]);

  const selectedAgendaObj = useMemo(
    () => data.agenda.find((a) => a.nama === undanganAgendaName) ?? data.agenda[0] ?? null,
    [data.agenda, undanganAgendaName]
  );

  const authAccountEmail =
    authUser?.email && !authUser.email.toLowerCase().endsWith('.local')
      ? normalizeValidEmail(authUser.email) || ''
      : '';
  const adminSenderName =
    data.pengaturanAgenda.namaAdmin?.trim() || authUser?.username || 'Admin SIPRAMYA';
  const adminSenderEmail =
    normalizeValidEmail(data.pengaturanAgenda.emailAdmin) || authAccountEmail;

  const buildUndanganMessage = (recipientName?: string) => {
    const sapaan = recipientName ? `Salam Pramuka, ${recipientName}.` : 'Salam Pramuka.';
    const detailJadwal = selectedAgendaObj
      ? [
          `Kegiatan: *${selectedAgendaObj.nama}*`,
          `Tanggal: ${selectedAgendaObj.tanggal}`,
          selectedAgendaObj.waktu ? `Waktu: ${selectedAgendaObj.waktu}` : null,
          `Lokasi: ${selectedAgendaObj.lokasi}`,
        ]
          .filter(Boolean)
          .join('\n')
      : `Kegiatan: *${undanganAgendaName}*`;

    const noteLine = undanganCatatan.trim()
      ? `\n\nCatatan:\n${undanganCatatan.trim()}`
      : selectedAgendaObj?.catatan
      ? `\n\nCatatan:\n${selectedAgendaObj.catatan}`
      : '';

    const senderSignature = `\n\nHormat kami,\n${adminSenderName}${
      adminSenderEmail ? ` (${adminSenderEmail})` : ''
    }\n${data.pengaturanAgenda.namaGugusDepan}`;

    return `${sapaan}\n\nDengan hormat kami mengundang Kakak/Adik untuk menghadiri agenda ${data.pengaturanAgenda.namaGugusDepan}:\n${detailJadwal}${noteLine}\n\nTerima kasih atas kehadiran dan partisipasinya.${senderSignature}`;
  };

  const filteredPeserta = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.pesertaAgenda.filter((p) => {
      const matchKegiatan = kegiatanFilter === 'Semua' || p.acara === kegiatanFilter;
      const matchQuery =
        !q ||
        p.nama.toLowerCase().includes(q) ||
        p.nta.toLowerCase().includes(q) ||
        p.sangga.toLowerCase().includes(q) ||
        p.acara.toLowerCase().includes(q);
      return matchKegiatan && matchQuery;
    });
  }, [data.pesertaAgenda, search, kegiatanFilter]);

  const organisasiList = useMemo(() => {
    const set = new Set<string>();
    data.organisasi.forEach((o) => set.add(o.nama));
    set.add('Umum / Gugus Depan');
    return Array.from(set);
  }, [data.organisasi]);

  if (activeSubmenu === 'peserta-kegiatan') {
    return (
      <div className="space-y-5">
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama peserta, NTA, atau organisasi..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
              />
            </div>

            <select
              value={kegiatanFilter}
              onChange={(e) => setKegiatanFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
              aria-label="Filter pilihan kegiatan"
            >
              <option value="Semua">Semua Pilihan Kegiatan</option>
              {data.agenda.map((ev) => (
                <option key={ev.id} value={ev.nama}>
                  {ev.nama}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setPesertaModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Peserta</span>
          </button>
        </div>

        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
          {filteredPeserta.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-[#B894A1]">
                Belum ada peserta kegiatan yang sesuai filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#16070C] border-b border-[#3D1A26] text-xs font-semibold text-[#B894A1]">
                    <th className="py-3 px-4">Nama Peserta</th>
                    <th className="py-3 px-4">NTA</th>
                    <th className="py-3 px-4">Organisasi</th>
                    <th className="py-3 px-4">Kegiatan</th>
                    <th className="py-3 px-4">Kehadiran</th>
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#331520]">
                  {filteredPeserta.map((p) => (
                    <tr key={p.id} className="hover:bg-[#2A1019] transition-colors">
                      <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">
                        {p.nama}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#B894A1] tabular-nums whitespace-nowrap">
                        {p.nta}
                      </td>
                      <td className="py-3 px-4 text-[#DFC7CF] whitespace-nowrap">{p.sangga}</td>
                      <td className="py-3 px-4 text-xs text-[#B894A1]">{p.acara}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {p.checkin ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Hadir</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-[#B894A1]">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Belum</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#B894A1] tabular-nums whitespace-nowrap">
                        {p.waktuCheckin}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 text-xs font-medium">
                          {p.checkin ? (
                            <button
                              type="button"
                              onClick={() => onUndoCheckIn(p.id)}
                              className="px-2.5 py-1 rounded-md border border-[#4E2231] bg-[#16070C] text-[#DFC7CF] hover:text-white"
                            >
                              Batal Hadir
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onCheckInByCode(p.nta || p.kodeTiket)}
                              className="px-2.5 py-1 rounded-md bg-gradient-to-r from-[#800020] to-[#4C0519] text-white font-semibold"
                            >
                              Cek In
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeletePeserta(p.id)}
                            title="Hapus Peserta"
                            aria-label={`Hapus ${p.nama}`}
                            className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <Modal
          isOpen={pesertaModalOpen}
          title="Daftarkan Peserta Kegiatan"
          onClose={() => setPesertaModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              onAddPeserta({
                nama: String(fd.get('nama') || '').trim(),
                nta: String(fd.get('nta') || '').trim(),
                acara: String(fd.get('acara') || ''),
                sangga: String(fd.get('sangga') || '').trim(),
              });
              setPesertaModalOpen(false);
            }}
            className="space-y-4 text-sm"
          >
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nama Peserta</label>
              <input
                required
                name="nama"
                placeholder="Nama lengkap peserta"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">NTA</label>
              <input
                required
                name="nta"
                placeholder="09.01.045.202605"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Agenda Kegiatan
              </label>
              <select
                name="acara"
                defaultValue={data.agenda[0]?.nama ?? 'PERSAMI & Pelantikan Bantara'}
                className={inputClass}
              >
                {data.agenda.map((a) => (
                  <option key={a.id} value={a.nama}>
                    {a.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Organisasi</label>
              <select
                name="sangga"
                defaultValue={organisasiList[0] ?? 'Umum / Gugus Depan'}
                className={inputClass}
              >
                {organisasiList.map((org) => (
                  <option key={org} value={org}>
                    {org}
                  </option>
                ))}
              </select>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPesertaModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
              >
                Daftarkan Peserta
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (activeSubmenu === 'cek-in-qr') {
    return (
      <CheckInQrPanel
        namaGugusDepan={data.pengaturanAgenda.namaGugusDepan}
        initialResult={initialCheckInResult}
        onCheckInByCode={onCheckInByCode}
        onUndoCheckIn={onUndoCheckIn}
        onOpenKtaPopup={onOpenKtaPopup}
        onNotify={onNotify}
      />
    );
  }

  if (activeSubmenu === 'pengaturan') {
    const settings = data.pengaturanAgenda;
    const isLightMode = settings.themeMode === 'light';

    return (
      <div className="max-w-3xl space-y-6">
        {/* Pilihan Geser Mode Tampilan Gelap / Terang */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-semibold text-white">Mode Tampilan Aplikasi</h2>
              <p className="text-xs text-[#B894A1]">
                Geser tombol untuk beralih antara tampilan Mode Gelap dan Mode Terang.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
              <button
                type="button"
                onClick={() => onUpdatePengaturan({ themeMode: 'dark' })}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                  !isLightMode ? 'text-white' : 'text-[#9C7683] hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Gelap</span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={isLightMode}
                aria-label="Geser untuk memilih mode tampilan gelap atau terang"
                onClick={() =>
                  onUpdatePengaturan({ themeMode: isLightMode ? 'dark' : 'light' })
                }
                className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer items-center rounded-full border p-1 transition-colors duration-200 focus:outline-none ${
                  isLightMode
                    ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] border-[#9B1234]'
                    : 'bg-[#14050A] border-[#4E2231]'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#800020] shadow-md transition-transform duration-200 ${
                    isLightMode ? 'translate-x-8' : 'translate-x-0'
                  }`}
                >
                  {isLightMode ? (
                    <Sun className="w-3.5 h-3.5" />
                  ) : (
                    <Moon className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onUpdatePengaturan({ themeMode: 'light' })}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                  isLightMode ? 'text-white' : 'text-[#9C7683] hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Terang</span>
              </button>
            </div>
          </div>
        </div>

        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 space-y-5">
          <div>
            <h2 className="font-semibold text-white">Identitas Gugus Depan &amp; Modul Agenda</h2>
            <p className="text-xs text-[#B894A1] mt-0.5">
              Seluruh perubahan disimpan dan disinkronkan secara real-time ke Firebase Cloud
              Firestore (project <span className="font-mono text-white">siramya</span>) di semua
              perangkat.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nama Gugus Depan
              </label>
              <input
                type="text"
                value={settings.namaGugusDepan}
                onChange={(e) => onUpdatePengaturan({ namaGugusDepan: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Template Kartu Peserta
              </label>
              <select
                value={settings.templateKartu}
                onChange={(e) =>
                  onUpdatePengaturan({
                    templateKartu: e.target.value as PengaturanAgenda['templateKartu'],
                  })
                }
                className={inputClass}
              >
                <option value="Cokelat Klasik Pramuka">Cokelat Klasik Pramuka</option>
                <option value="Krem Eksekutif">Krem Eksekutif</option>
                <option value="Putih Minimalis">Putih Minimalis</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Nama Admin / Pembina
              </label>
              <input
                type="text"
                value={settings.namaAdmin}
                onChange={(e) => onUpdatePengaturan({ namaAdmin: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Jabatan Admin</label>
              <input
                type="text"
                value={settings.jabatanAdmin}
                onChange={(e) => onUpdatePengaturan({ jabatanAdmin: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Email Admin Pengirim (Atas Nama Pengiriman Undangan)
              </label>
              <input
                type="email"
                value={settings.emailAdmin ?? authAccountEmail}
                onChange={(e) => onUpdatePengaturan({ emailAdmin: e.target.value })}
                placeholder={authAccountEmail || 'admin@gugusdepan.sch.id'}
                className={inputClass}
              />
              <p className="text-[11px] text-[#9C7683] mt-1">
                Digunakan sebagai identitas pengirim &amp; alamat balasan (Reply-To) saat mengirim
                undangan email kepada Anggota dan Pembina.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#331520] space-y-3">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#FAF2F5]">
                  Otomatisasi Kode QR Peserta
                </div>
                <div className="text-xs text-[#B894A1]">
                  Buat kode QR & identitas peserta otomatis saat mendaftar
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoGenerateQR}
                onChange={(e) => onUpdatePengaturan({ autoGenerateQR: e.target.checked })}
                className="w-4 h-4 accent-[#800020]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#FAF2F5]">Wajib Validasi NTA Aktif</div>
                <div className="text-xs text-[#B894A1]">
                  Mengharuskan input NTA saat pendaftaran peserta
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.wajibVerifikasiNTA}
                onChange={(e) => onUpdatePengaturan({ wajibVerifikasiNTA: e.target.checked })}
                className="w-4 h-4 accent-[#800020]"
              />
            </label>
          </div>
        </div>

        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-white">
                Sinkronisasi Google Apps Script (Opsional)
              </h2>
              <p className="text-xs text-[#B894A1] mt-0.5">
                Tempel URL Web App Google Apps Script jika ingin menarik data langsung dari Google
                Sheets ke Vercel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGasSnippet((v) => !v)}
              className="text-xs font-medium text-rose-300 hover:underline"
            >
              {showGasSnippet ? 'Sembunyikan Kode GAS' : 'Lihat Kode Endpoint GAS'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={settings.gasWebAppUrl}
              onChange={(e) => onUpdatePengaturan({ gasWebAppUrl: e.target.value })}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="flex-1 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] font-mono text-xs focus:outline-none focus:border-[#C81E4B]"
            />
            <button
              type="button"
              onClick={() => onSyncGas(settings.gasWebAppUrl)}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold whitespace-nowrap"
            >
              Tarik Data Sheets
            </button>
          </div>

          {showGasSnippet && (
            <div className="rounded-lg bg-[#12060A] border border-[#3D1A26] text-[#F8EEF1] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Tambahkan ke Code.gs agar bisa diakses dari Vercel via fetch:</span>
                <button
                  type="button"
                  onClick={async () => {
                    await copyJSONToClipboard(GAS_BRIDGE_SNIPPET);
                    onNotify('Kode doGet GAS disalin.', 'success');
                  }}
                  className="inline-flex items-center gap-1 text-rose-300 hover:underline"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin</span>
                </button>
              </div>
              <pre className="text-xs font-mono overflow-x-auto leading-relaxed">
                {GAS_BRIDGE_SNIPPET}
              </pre>
            </div>
          )}
        </div>

        {/* Akun Login & Keamanan */}
        {authUser && onUpdateAuthAccount && (
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#800020]/30 border border-[#B91C4A]/35 flex items-center justify-center text-rose-300">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-semibold text-white">Akun Masuk &amp; Keamanan</h2>
                  <p className="text-xs text-[#B894A1]">
                    Ubah username, alamat email, atau kata sandi masuk dashboard SIPRAMYA.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{authUser.username}</span>
              </span>
            </div>

            {authUser.isEnvAdmin ? (
              <div className="rounded-lg border border-[#3D1A26] bg-[#16070C] p-3.5 text-xs text-[#DFC7CF]">
                Anda sedang masuk menggunakan kredensial Environment Variables (
                <code className="font-mono">ADMIN_USERNAME</code> /{' '}
                <code className="font-mono">ADMIN_PASSCODE</code>). Gunakan tab Daftar untuk
                membuat akun berbasis email OTP jika ingin mengelola kredensial langsung di
                aplikasi.
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!currentPassword) {
                    onNotify('Masukkan kata sandi saat ini untuk konfirmasi.', 'error');
                    return;
                  }
                  if (newPassword && newPassword.length < 6) {
                    onNotify('Kata sandi baru minimal 6 karakter.', 'error');
                    return;
                  }
                  if (newPassword && newPassword !== confirmNewPassword) {
                    onNotify('Konfirmasi kata sandi baru belum cocok.', 'error');
                    return;
                  }
                  setSavingAccount(true);
                  const res = await onUpdateAuthAccount({
                    currentPassword,
                    newUsername: accountUsername.trim() || undefined,
                    newEmail: accountEmail.trim() || undefined,
                    newPassword: newPassword || undefined,
                  });
                  setSavingAccount(false);
                  if (res.ok) {
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmNewPassword('');
                    onNotify('Kredensial akun berhasil diperbarui.', 'success');
                  } else {
                    onNotify(res.error || 'Gagal memperbarui kredensial akun.', 'error');
                  }
                }}
                className="space-y-4 text-sm"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                      Username Baru
                    </label>
                    <input
                      type="text"
                      value={accountUsername}
                      onChange={(e) => setAccountUsername(e.target.value)}
                      placeholder={authUser.username}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                      Email Baru
                    </label>
                    <input
                      type="email"
                      value={accountEmail}
                      onChange={(e) => setAccountEmail(e.target.value)}
                      placeholder={authUser.email}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                      Kata Sandi Baru (Opsional)
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Kosongkan jika tidak mengubah sandi"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                      Konfirmasi Kata Sandi Baru
                    </label>
                    <input
                      type="password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Ulangi kata sandi baru"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[#331520] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1 max-w-sm">
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                      Kata Sandi Saat Ini (Wajib Konfirmasi)
                    </label>
                    <input
                      required
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Masukkan kata sandi saat ini"
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {savingAccount ? 'Menyimpan...' : 'Simpan Perubahan Akun'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Status Sinkronisasi Cloud Firestore */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Cloud className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-semibold text-white">
                  Firebase Cloud Firestore (<span className="font-mono">siramya</span>)
                </h2>
                <p className="text-xs text-[#B894A1] mt-0.5">
                  {firestoreError
                    ? `Gangguan sinkronisasi: ${firestoreError}`
                    : 'Sinkronisasi real-time aktif. Data tidak ditimpa template saat aplikasi dimuat.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSyncing}
              onClick={() => onSyncGas('')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Firestore'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
            <div className="rounded-lg border border-[#3D1A26] bg-[#16070C] px-3 py-2">
              <div className="text-[#9C7683]">Pengurus &amp; Pembina</div>
              <div className="font-mono font-semibold text-white mt-0.5">
                {data.pengurus.length} / {data.pembina.length}
              </div>
            </div>
            <div className="rounded-lg border border-[#3D1A26] bg-[#16070C] px-3 py-2">
              <div className="text-[#9C7683]">Anggota &amp; Org</div>
              <div className="font-mono font-semibold text-white mt-0.5">
                {data.anggota.length} / {data.organisasi.length}
              </div>
            </div>
            <div className="rounded-lg border border-[#3D1A26] bg-[#16070C] px-3 py-2">
              <div className="text-[#9C7683]">Inventaris</div>
              <div className="font-mono font-semibold text-white mt-0.5">
                {data.inventaris.length} item
              </div>
            </div>
            <div className="rounded-lg border border-[#3D1A26] bg-[#16070C] px-3 py-2">
              <div className="text-[#9C7683]">Agenda &amp; Peserta</div>
              <div className="font-mono font-semibold text-white mt-0.5">
                {data.agenda.length} / {data.pesertaAgenda.length}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-white">Cadangan &amp; Pemulihan Database (JSON)</h2>
            <p className="text-xs text-[#B894A1] mt-0.5">
              Unduh seluruh data SIPRAMYA sebagai JSON atau pulihkan cadangan langsung ke Cloud
              Firestore.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadJSON('backup_sipramuka_lengkap', data);
                onNotify('File cadangan JSON berhasil diunduh.', 'success');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-semibold text-[#F8EEF1]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Backup JSON</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    onImportBackup(reader.result);
                  }
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-semibold text-[#F8EEF1]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Pulihkan JSON</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Muat ulang data template awal ke Cloud Firestore? Tindakan ini akan menimpa koleksi Firestore saat ini dengan data template.'
                  )
                ) {
                  onResetSeed();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-900/70 text-rose-400 hover:bg-rose-950/60 text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Muat Template Awal</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const openCreateAcara = () => {
    setEditingAcara(null);
    setAcaraModalOpen(true);
  };

  const openEditAcara = (ev: Agenda) => {
    setEditingAcara(ev);
    setAcaraModalOpen(true);
  };

  const openUndanganModal = (defaultAgendaName?: string) => {
    setUndanganAgendaName(defaultAgendaName || data.agenda[0]?.nama || '');
    setUndanganCatatan('');
    setRecipientSearch('');
    setSelectedRecipients([]);
    setWaDeliveryStatus({});
    setWaBroadcastNotice(null);
    setIsSendingWa(false);
    setEmailDeliveryStatus({});
    setIsSendingEmail(false);
    setUndanganModalOpen(true);
  };

  const toggleRecipient = (key: string) => {
    setSelectedRecipients((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const selectedRecipientObjects = allRecipients.filter((r) => selectedRecipients.includes(r.key));

  return (
    <div className="space-y-5">
      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-white">Daftar Agenda Kegiatan Pramuka</h2>
          <p className="text-xs text-[#B894A1] mt-0.5 tabular-nums">
            {data.agenda.length} kegiatan terjadwal
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openUndanganModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-rose-200 text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>Buat Undangan</span>
          </button>
          <button
            type="button"
            onClick={openCreateAcara}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Agenda</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.agenda.map((ev) => {
          const pct = ev.kuota > 0 ? Math.min(100, Math.round((ev.terdaftar / ev.kuota) * 100)) : 0;
          return (
            <div key={ev.id} className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-amber-400">{ev.status}</div>
                  <h3 className="font-semibold text-white mt-1">{ev.nama}</h3>
                  <div className="mt-1.5 space-y-1 text-xs text-[#B894A1]">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      <span>
                        {ev.tanggal}
                        {ev.waktu ? ` · ${ev.waktu}` : ''}
                      </span>
                    </p>
                    <p className="text-[#DFC7CF]">{ev.lokasi}</p>
                    {ev.catatan && (
                      <p className="text-[11px] text-[#9C7683] italic pt-0.5">{ev.catatan}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#B894A1] tabular-nums">
                  <span>Kapasitas Terisi</span>
                  <span className="font-mono font-semibold text-white">
                    {ev.terdaftar} / {ev.kuota} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-[#331520] rounded-sm overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full bg-gradient-to-r from-[#C81E4B] to-[#6B0F2B]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#331520] flex items-center justify-between text-xs font-medium">
                <button
                  type="button"
                  onClick={() => onNavigate('agenda', 'peserta-kegiatan')}
                  className="text-rose-300 hover:underline font-semibold"
                >
                  Lihat Peserta →
                </button>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openUndanganModal(ev.nama)}
                    title="Buat Undangan WhatsApp"
                    aria-label={`Buat undangan ${ev.nama}`}
                    className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#361320] text-emerald-400 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditAcara(ev)}
                    title="Edit Agenda"
                    aria-label={`Edit ${ev.nama}`}
                    className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAgenda(ev.id)}
                    title="Hapus Agenda"
                    aria-label={`Hapus ${ev.nama}`}
                    className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Buat / Edit Agenda */}
      <Modal
        isOpen={acaraModalOpen}
        title={editingAcara ? 'Edit Agenda Kegiatan' : 'Buat Agenda Kegiatan'}
        onClose={() => setAcaraModalOpen(false)}
        maxWidthClass="max-w-xl"
      >
        {acaraModalOpen && (
          <AgendaFormModalContent
            key={editingAcara ? `edit-agenda-${editingAcara.id}` : 'create-agenda'}
            editingAcara={editingAcara}
            onCancel={() => setAcaraModalOpen(false)}
            onSave={(payload) => {
              if (editingAcara) {
                onUpdateAgenda(editingAcara.id, payload);
              } else {
                onAddAgenda(payload);
              }
              setAcaraModalOpen(false);
            }}
          />
        )}
      </Modal>

      {/* Modal Buat Undangan WhatsApp & Email */}
      <Modal
        isOpen={undanganModalOpen}
        title="Buat Undangan Kegiatan (WhatsApp & Email)"
        onClose={() => setUndanganModalOpen(false)}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nama Agenda</label>
              <select
                value={undanganAgendaName}
                onChange={(e) => setUndanganAgendaName(e.target.value)}
                className={inputClass}
              >
                {data.agenda.map((ev) => (
                  <option key={ev.id} value={ev.nama}>
                    {ev.nama} ({ev.tanggal})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Email Pengirim (Admin: {adminSenderName})
              </label>
              <input
                type="email"
                value={data.pengaturanAgenda.emailAdmin ?? authAccountEmail}
                onChange={(e) => onUpdatePengaturan({ emailAdmin: e.target.value })}
                placeholder={authAccountEmail || 'admin@gugusdepan.sch.id'}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Catatan Undangan</label>
            <textarea
              rows={2}
              value={undanganCatatan}
              onChange={(e) => setUndanganCatatan(e.target.value)}
              placeholder="Contoh: Harap memakai Seragam Pramuka Lengkap dan hadir 15 menit lebih awal."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#E5CDD5]">
                Tabel Pilihan Penerima (Anggota &amp; Pembina)
              </label>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedRecipients(
                      allRecipients
                        .filter((r) => Boolean(normalizeWhatsAppNumber(r.noTelepon)))
                        .map((r) => r.key)
                    )
                  }
                  className="text-rose-300 hover:underline font-medium"
                >
                  Pilih Semua (Ada WA)
                </button>
                <span className="text-[#5E3A47]">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedRecipients(
                      allRecipients
                        .filter((r) => Boolean(normalizeValidEmail(r.email)))
                        .map((r) => r.key)
                    )
                  }
                  className="text-rose-300 hover:underline font-medium"
                >
                  Pilih Semua (Ada Email)
                </button>
                <span className="text-[#5E3A47]">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedRecipients([])}
                  className="text-[#B894A1] hover:text-white"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={recipientSearch}
                onChange={(e) => setRecipientSearch(e.target.value)}
                placeholder="Cari nama anggota / pembina, nomor WhatsApp, atau email..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#14050A] text-[#FAF2F5] placeholder:text-[#9C7683] text-xs focus:outline-none focus:border-[#C81E4B]"
              />
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-[#3D1A26] bg-[#14050A]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#1B080F] border-b border-[#3D1A26] text-[11px] font-semibold text-[#B894A1]">
                  <tr>
                    <th className="py-2 px-3 w-8">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua penerima yang tampil"
                        checked={
                          filteredRecipients.length > 0 &&
                          filteredRecipients.every((r) => selectedRecipients.includes(r.key))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            const visibleKeys = filteredRecipients.map((r) => r.key);
                            setSelectedRecipients((prev) =>
                              Array.from(new Set([...prev, ...visibleKeys]))
                            );
                          } else {
                            const visibleSet = new Set(filteredRecipients.map((r) => r.key));
                            setSelectedRecipients((prev) =>
                              prev.filter((k) => !visibleSet.has(k))
                            );
                          }
                        }}
                        className="w-4 h-4 accent-[#800020]"
                      />
                    </th>
                    <th className="py-2 px-2">Nama</th>
                    <th className="py-2 px-2">Kategori</th>
                    <th className="py-2 px-2">No. WhatsApp</th>
                    <th className="py-2 px-2">Email</th>
                    <th className="py-2 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B1019]">
                  {filteredRecipients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-[#9C7683]">
                        Tidak ada data anggota atau pembina yang sesuai pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredRecipients.map((r) => {
                      const checked = selectedRecipients.includes(r.key);
                      const hasWa = Boolean(normalizeWhatsAppNumber(r.noTelepon));
                      const validEmail = normalizeValidEmail(r.email);
                      const waDeliv = waDeliveryStatus[r.key];
                      const emailDeliv = emailDeliveryStatus[r.key];
                      return (
                        <tr
                          key={r.key}
                          onClick={() => toggleRecipient(r.key)}
                          className={`cursor-pointer hover:bg-[#230B14] transition-colors ${
                            checked ? 'bg-[#2C101A]/75' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRecipient(r.key)}
                              aria-label={`Pilih ${r.nama}`}
                              className="w-4 h-4 accent-[#800020]"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="font-medium text-white whitespace-nowrap">{r.nama}</div>
                            <div className="text-[10px] text-[#9C7683] max-w-[180px] truncate">
                              {r.peran}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                                r.kategori === 'Pembina'
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-[#361320] text-rose-200'
                              }`}
                            >
                              {r.kategori}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-2 font-mono tabular-nums whitespace-nowrap ${
                              hasWa ? 'text-emerald-400' : 'text-[#7A5662]'
                            }`}
                          >
                            {r.noTelepon || 'Belum ada WA'}
                          </td>
                          <td
                            className={`py-2.5 px-2 max-w-[175px] truncate ${
                              validEmail ? 'text-sky-300' : 'text-[#7A5662]'
                            }`}
                            title={validEmail || undefined}
                          >
                            {validEmail || 'Belum ada email'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              {waDeliv?.status === 'sent' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                                  Broadcast WA ✓
                                </span>
                              )}
                              {waDeliv?.status === 'opened' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                                  WA Dibuka ✓
                                </span>
                              )}
                              {waDeliv?.status === 'failed' && (
                                <span
                                  title={waDeliv.detail}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold"
                                >
                                  WA Gagal
                                </span>
                              )}
                              {emailDeliv?.status === 'sent' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-semibold">
                                  Email ✓
                                </span>
                              )}
                              {emailDeliv?.status === 'opened' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-semibold">
                                  Email Dibuka ✓
                                </span>
                              )}
                              {emailDeliv?.status === 'failed' && (
                                <span
                                  title={emailDeliv.detail}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold"
                                >
                                  Email Gagal
                                </span>
                              )}
                              {!waDeliv && !emailDeliv && (
                                <span className="text-[10px] text-[#7A5662]">-</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-[#3D1A26] bg-[#14050A] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-rose-200">Pratinjau Pesan Undangan</span>
              <button
                type="button"
                onClick={async () => {
                  await copyJSONToClipboard(buildUndanganMessage());
                  onNotify('Teks undangan berhasil disalin.', 'success');
                }}
                className="inline-flex items-center gap-1 text-xs text-rose-300 hover:underline"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Pesan</span>
              </button>
            </div>
            <pre className="text-xs text-[#DFC7CF] whitespace-pre-wrap font-sans leading-relaxed">
              {buildUndanganMessage()}
            </pre>
          </div>

          {selectedRecipientObjects.length > 0 && (() => {
            const validRecipients = selectedRecipientObjects
              .map((rec) => ({
                rec,
                waDigits: normalizeWhatsAppNumber(rec.noTelepon),
              }))
              .filter(
                (item): item is { rec: UndanganRecipient; waDigits: string } =>
                  Boolean(item.waDigits)
              );

            const validEmailRecipients = selectedRecipientObjects
              .map((rec) => ({
                rec,
                emailAddress: normalizeValidEmail(rec.email),
              }))
              .filter(
                (item): item is { rec: UndanganRecipient; emailAddress: string } =>
                  Boolean(item.emailAddress)
              );

            const missingWaCount = selectedRecipientObjects.length - validRecipients.length;
            const missingEmailCount =
              selectedRecipientObjects.length - validEmailRecipients.length;

            const emailSubject = `Undangan Kegiatan ${
              selectedAgendaObj?.nama || undanganAgendaName || 'Pramuka'
            } — ${data.pengaturanAgenda.namaGugusDepan}`;
            const plainInvitationBody = buildUndanganMessage();
            const mailtoUrl = (() => {
              if (validEmailRecipients.length === 0) return '';
              const primaryTo = validEmailRecipients[0].emailAddress;
              const bccOthers = validEmailRecipients
                .slice(1)
                .map((item) => item.emailAddress)
                .join(',');
              const params = new URLSearchParams();
              if (bccOthers) params.set('bcc', bccOthers);
              params.set('subject', emailSubject);
              params.set('body', plainInvitationBody);
              return `mailto:${encodeURIComponent(primaryTo)}?${params
                .toString()
                .replace(/\+/g, '%20')}`;
            })();

            const handleBroadcastWhatsApp = async () => {
              if (!authToken || validRecipients.length === 0 || isSendingWa) return;
              setIsSendingWa(true);
              setWaBroadcastNotice(null);
              try {
                const res = await fetch('/api/whatsapp/send-invitations', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authToken}`,
                  },
                  body: JSON.stringify({
                    mode: 'broadcast',
                    agendaName: selectedAgendaObj?.nama || undanganAgendaName,
                    defaultMessage: plainInvitationBody,
                    recipients: validRecipients.map((v) => ({
                      key: v.rec.key,
                      nama: v.rec.nama,
                      kategori: v.rec.kategori,
                      phone: v.waDigits,
                      message: buildUndanganMessage(v.rec.nama),
                    })),
                  }),
                });
                const json = (await res.json().catch(() => ({}))) as {
                  ok?: boolean;
                  configured?: boolean;
                  sentCount?: number;
                  failedCount?: number;
                  error?: string;
                  results?: Array<{
                    key: string;
                    status: 'sent' | 'failed';
                    detail?: string;
                  }>;
                };

                if (json.configured === false) {
                  setWaGatewayConfigured(false);
                  setWaBroadcastNotice(
                    'Gateway WhatsApp server belum dikonfigurasi. Tambahkan FONNTE_TOKEN atau WHATSAPP_API_TOKEN pada Environment Variables server agar broadcast terkirim langsung dari WebApp tanpa membuka aplikasi WhatsApp.'
                  );
                  onNotify(
                    'Gateway WhatsApp server belum dikonfigurasi di Environment Variables.',
                    'info'
                  );
                  return;
                }

                if (Array.isArray(json.results)) {
                  setWaDeliveryStatus((prev) => {
                    const next = { ...prev };
                    for (const r of json.results!) {
                      next[r.key] = { status: r.status, detail: r.detail };
                    }
                    return next;
                  });
                }

                if (res.ok && json.ok) {
                  setWaBroadcastNotice(
                    `Broadcast selesai dikirim langsung ke ${
                      json.sentCount ?? validRecipients.length
                    } nomor WhatsApp terpilih.${
                      json.failedCount ? ` (${json.failedCount} gagal)` : ''
                    }`
                  );
                  onNotify(
                    `Broadcast WhatsApp terkirim ke ${json.sentCount ?? validRecipients.length} nomor.${
                      json.failedCount ? ` (${json.failedCount} gagal)` : ''
                    }`,
                    'success'
                  );
                } else {
                  setWaBroadcastNotice(
                    json.error || 'Sebagian atau seluruh pengiriman broadcast WhatsApp gagal.'
                  );
                  onNotify(
                    json.error || 'Sebagian atau seluruh pengiriman broadcast WhatsApp gagal.',
                    'error'
                  );
                }
              } catch {
                setWaBroadcastNotice('Koneksi ke layanan broadcast WhatsApp server gagal.');
                onNotify('Koneksi ke server WhatsApp gagal.', 'error');
              } finally {
                setIsSendingWa(false);
              }
            };

            const handleSendAllViaEmail = async () => {
              if (!authToken || validEmailRecipients.length === 0 || isSendingEmail) return;
              setIsSendingEmail(true);
              try {
                const res = await fetch('/api/email/send-invitations', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authToken}`,
                  },
                  body: JSON.stringify({
                    agendaName: selectedAgendaObj?.nama || undanganAgendaName,
                    tanggal: selectedAgendaObj?.tanggal || '',
                    waktu: selectedAgendaObj?.waktu || '',
                    lokasi: selectedAgendaObj?.lokasi || '',
                    catatan: undanganCatatan.trim() || selectedAgendaObj?.catatan || '',
                    namaGugusDepan: data.pengaturanAgenda.namaGugusDepan,
                    senderName: adminSenderName,
                    senderEmail: adminSenderEmail || undefined,
                    defaultMessage: plainInvitationBody,
                    recipients: validEmailRecipients.map((v) => ({
                      key: v.rec.key,
                      nama: v.rec.nama,
                      kategori: v.rec.kategori,
                      email: v.emailAddress,
                      message: buildUndanganMessage(v.rec.nama),
                    })),
                  }),
                });
                const json = (await res.json().catch(() => ({}))) as {
                  ok?: boolean;
                  configured?: boolean;
                  senderEmail?: string | null;
                  sentCount?: number;
                  failedCount?: number;
                  error?: string;
                  results?: Array<{
                    key: string;
                    status: 'sent' | 'failed';
                    detail?: string;
                  }>;
                };

                if (json.configured === false) {
                  setEmailGatewayConfigured(false);
                  onNotify(
                    'Layanan email server belum aktif; gunakan tombol aplikasi email.',
                    'info'
                  );
                  return;
                }

                if (Array.isArray(json.results)) {
                  setEmailDeliveryStatus((prev) => {
                    const next = { ...prev };
                    for (const r of json.results!) {
                      next[r.key] = { status: r.status, detail: r.detail };
                    }
                    return next;
                  });
                }

                if (res.ok && json.ok) {
                  const usedSender = json.senderEmail || adminSenderEmail || adminSenderName;
                  onNotify(
                    `Undangan berhasil dikirim ke ${json.sentCount ?? validEmailRecipients.length} email atas nama ${usedSender}.${
                      json.failedCount ? ` (${json.failedCount} gagal)` : ''
                    }`,
                    'success'
                  );
                } else {
                  onNotify(
                    json.error || 'Sebagian atau seluruh pengiriman email gagal.',
                    'error'
                  );
                }
              } catch {
                onNotify('Koneksi ke server email gagal.', 'error');
              } finally {
                setIsSendingEmail(false);
              }
            };

            return (
              <div className="rounded-xl border border-[#3D1A26] bg-[#14050A] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-400">
                    WA: {validRecipients.length} siap
                    {missingWaCount > 0 ? ` (${missingWaCount} kosong)` : ''}
                    <span className="text-[#5E3A47] mx-2">|</span>
                    <span className="text-sky-300">
                      Email: {validEmailRecipients.length} siap
                      {missingEmailCount > 0 ? ` (${missingEmailCount} kosong)` : ''}
                    </span>
                  </span>
                  <span className="text-[11px] text-[#B894A1] truncate max-w-xs">
                    {selectedRecipientObjects.map((r) => r.nama).join(', ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Tombol Kirim Broadcast WhatsApp Langsung (In-App) */}
                  <div className="space-y-2">
                    {validRecipients.length === 0 ? (
                      <button
                        type="button"
                        disabled
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2C101A] text-[#9C7683] text-xs font-semibold cursor-not-allowed"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>Tidak ada No. WhatsApp terpilih</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isSendingWa}
                        onClick={handleBroadcastWhatsApp}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span>
                          {isSendingWa
                            ? `Mengirim Broadcast (${validRecipients.length} Nomor)...`
                            : `Kirim Broadcast WhatsApp (${validRecipients.length} Nomor)`}
                        </span>
                      </button>
                    )}

                    {waGatewayChecked && !waGatewayConfigured && (
                      <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 leading-relaxed space-y-1.5">
                        <p>
                          Gateway WhatsApp server belum dikonfigurasi. Tambahkan{' '}
                          <code className="font-mono font-semibold text-white">FONNTE_TOKEN</code>{' '}
                          atau{' '}
                          <code className="font-mono font-semibold text-white">
                            WHATSAPP_API_TOKEN
                          </code>{' '}
                          pada Environment Variables server agar broadcast terkirim langsung dari
                          WebApp tanpa membuka aplikasi WhatsApp.
                        </p>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!authToken) return;
                            try {
                              const res = await fetch('/api/whatsapp/status', {
                                headers: { Authorization: `Bearer ${authToken}` },
                              });
                              const json = (await res.json().catch(() => ({}))) as {
                                configured?: boolean;
                                provider?: string | null;
                              };
                              setWaGatewayConfigured(Boolean(json.configured));
                              setWaGatewayProvider(json.provider ?? null);
                              if (json.configured) {
                                setWaBroadcastNotice(null);
                                onNotify(
                                  `Gateway WhatsApp (${(json.provider || 'server').toUpperCase()}) aktif dan siap broadcast.`,
                                  'success'
                                );
                              } else {
                                onNotify(
                                  'FONNTE_TOKEN / WHATSAPP_API_TOKEN belum terdeteksi di server.',
                                  'info'
                                );
                              }
                            } catch {
                              onNotify('Gagal memeriksa status gateway WhatsApp.', 'error');
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-white underline"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Periksa Ulang Status Gateway</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Tombol Kirim Email */}
                  <div>
                    {validEmailRecipients.length === 0 ? (
                      <button
                        type="button"
                        disabled
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2C101A] text-[#9C7683] text-xs font-semibold cursor-not-allowed"
                      >
                        <Mail className="w-4 h-4 shrink-0" />
                        <span>Tidak ada Email terpilih</span>
                      </button>
                    ) : emailGatewayConfigured ? (
                      <button
                        type="button"
                        disabled={isSendingEmail}
                        onClick={handleSendAllViaEmail}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                      >
                        <Mail className="w-4 h-4 shrink-0" />
                        <span>
                          {isSendingEmail
                            ? 'Mengirim Email...'
                            : `Kirim via Email (${validEmailRecipients.length} Penerima)`}
                        </span>
                      </button>
                    ) : (
                      <a
                        href={mailtoUrl}
                        onClick={() => {
                          const keys = validEmailRecipients.map((v) => ({
                            key: v.rec.key,
                            email: v.emailAddress,
                          }));
                          window.setTimeout(() => {
                            setEmailDeliveryStatus((prev) => {
                              const next = { ...prev };
                              for (const item of keys) {
                                next[item.key] = { status: 'opened', detail: item.email };
                              }
                              return next;
                            });
                          }, 80);
                          onNotify(
                            `Membuka aplikasi email dengan ${validEmailRecipients.length} alamat penerima terpilih.`,
                            'success'
                          );
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-semibold transition-colors"
                      >
                        <Mail className="w-4 h-4 shrink-0" />
                        <span>
                          Kirim via Email ({validEmailRecipients.length} Penerima)
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
                      </a>
                    )}
                  </div>
                </div>

                {waBroadcastNotice && (
                  <div className="rounded-lg border border-[#4E2231] bg-[#1B080F] px-3 py-2 text-[11px] text-[#E5CDD5] leading-relaxed">
                    {waBroadcastNotice}
                  </div>
                )}

                <p className="text-[11px] text-[#B894A1] leading-relaxed">
                  {waGatewayConfigured
                    ? `Broadcast WA langsung aktif (${waGatewayProvider?.toUpperCase() || 'SERVER'}): pesan dikirim serentak ke semua nomor terpilih tanpa beralih ke WhatsApp · `
                    : waGatewayChecked
                    ? 'Siapkan FONNTE_TOKEN atau WHATSAPP_API_TOKEN di Environment Variables server untuk broadcast WA otomatis · '
                    : 'Memeriksa kesiapan broadcast WhatsApp server · '}
                  {emailGatewayConfigured
                    ? `Email dikirim atas nama ${adminSenderName}${
                        adminSenderEmail ? ` (${adminSenderEmail})` : ''
                      } via ${emailGatewayProvider?.toUpperCase() || 'SERVER'}.`
                    : `Email membuka draf atas nama ${adminSenderName}${
                        adminSenderEmail ? ` (${adminSenderEmail})` : ''
                      } ke seluruh penerima terpilih.`}
                </p>
              </div>
            );
          })()}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setUndanganModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
            >
              Selesai
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
