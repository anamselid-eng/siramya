import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  IdCard,
  MapPin,
  Move,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { INDONESIA_PROVINCES } from '../../data/indonesiaRegions';
import {
  Anggota,
  GenderCode,
  KtaFotoAdjust,
  Organisasi,
  Pembina,
  Pengurus,
  SipramukaData,
  SubmenuId,
} from '../../types/sipramuka';
import { downloadKartuAnggotaPng } from '../../utils/ktaDownload';
import { buildKtaQrUrl } from '../../utils/ktaQrUtils';
import { KartuAnggotaVirtual } from '../KartuAnggotaVirtual';
import { KtaPhotoEditorPanel } from '../KtaPhotoEditorPanel';
import { Modal } from '../Modal';

interface KepengurusanViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  onAddPengurus: (payload: Omit<Pengurus, 'id'>) => void;
  onUpdatePengurus: (id: number, updates: Partial<Pengurus>) => void;
  onDeletePengurus: (id: number) => void;
  onAddPembina: (payload: Omit<Pembina, 'id'>) => void;
  onUpdatePembina: (id: number, updates: Partial<Pembina>) => void;
  onDeletePembina: (id: number) => void;
  onAddOrganisasi: (payload: Omit<Organisasi, 'id'>) => void;
  onUpdateOrganisasi: (id: number, updates: Partial<Organisasi>) => void;
  onDeleteOrganisasi: (id: number) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
  onPreviewQrScan?: (code: string) => void;
}

const inputClass =
  'w-full px-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#14050A] text-[#FAF2F5] placeholder:text-[#8E6774] text-sm focus:outline-none focus:border-[#C81E4B] transition-colors disabled:opacity-60 disabled:cursor-not-allowed';

const sectionCardClass = 'rounded-xl border border-[#3D1A26] bg-[#18070D] overflow-hidden';

const sectionHeaderClass = 'px-5 py-3.5 border-b border-[#331520] flex items-center gap-2.5';

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/svg+xml',
];

function getInitials(name: string): string {
  const cleaned = name.replace(/^(Kak|Dr\.|H\.|Hj\.)\s+/gi, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatGenderLabel(gender: GenderCode): string {
  return gender === 'Pa' ? 'Laki-laki' : 'Perempuan';
}

const BULAN_ID = [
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

function formatIndonesianDate(value?: string): string {
  if (!value) return '-';
  const trimmed = value.trim();
  if (!trimmed) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    const year = match[1];
    const monthIdx = Number(match[2]) - 1;
    const day = Number(match[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${BULAN_ID[monthIdx]} ${year}`;
    }
  }
  return trimmed;
}

function normalizePersonName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(kak|dr\.|h\.|hj\.|ust\.|iptu)\s+/gi, '')
    .split(',')[0]
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface PengurusFormProps {
  editing: Pengurus | Pembina | null;
  initialValues?: Partial<Pengurus | Pembina> | null;
  organisasiList: Organisasi[];
  hideRoleFields?: boolean;
  onCancel: () => void;
  onSubmit: (payload: Omit<Pengurus, 'id'>) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

const PengurusForm: React.FC<PengurusFormProps> = ({
  editing,
  initialValues,
  organisasiList,
  hideRoleFields = false,
  onCancel,
  onSubmit,
  onNotify,
}) => {
  const seed = editing ?? initialValues ?? null;

  const [nta, setNta] = useState(seed?.nta ?? '');
  const [nama, setNama] = useState(seed?.nama ?? '');
  const [kotaKelahiran, setKotaKelahiran] = useState(seed?.kotaKelahiran ?? '');
  const [tanggalLahir, setTanggalLahir] = useState(seed?.tanggalLahir ?? '');
  const [gender, setGender] = useState<GenderCode>(seed?.gender ?? 'Pa');
  const [jabatan, setJabatan] = useState(seed?.jabatan ?? '');
  const [unit, setUnit] = useState(seed?.unit ?? '');
  const [masaBakti, setMasaBakti] = useState(seed?.masaBakti ?? '2026-2029');

  const [provinsi, setProvinsi] = useState(seed?.provinsi ?? '');
  const [kabupaten, setKabupaten] = useState(seed?.kabupaten ?? '');
  const [manualKabupaten, setManualKabupaten] = useState(() => {
    if (!seed?.provinsi || !seed?.kabupaten) return false;
    const found = INDONESIA_PROVINCES.find((p) => p.nama === seed.provinsi);
    return found ? !found.kabupatenKota.includes(seed.kabupaten) : true;
  });

  const [kecamatan, setKecamatan] = useState(seed?.kecamatan ?? '');
  const [kelurahan, setKelurahan] = useState(seed?.kelurahan ?? '');

  const [alamatLengkap, setAlamatLengkap] = useState(seed?.alamatLengkap ?? '');
  const [status, setStatus] = useState<Pengurus['status']>(seed?.status ?? 'Aktif');
  const [noTelepon, setNoTelepon] = useState(seed?.noTelepon ?? '');
  const [email, setEmail] = useState(seed?.email ?? '');
  const [foto, setFoto] = useState(seed?.foto ?? '');
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const kabupatenOptions = useMemo(() => {
    const found = INDONESIA_PROVINCES.find((p) => p.nama === provinsi);
    return found?.kabupatenKota ?? [];
  }, [provinsi]);

  const processPhotoFile = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      onNotify('Format foto harus JPG, JPEG, PNG, WEBP, atau AVIF.', 'error');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      onNotify('Ukuran foto maksimal 3MB.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFoto(reader.result);
      }
    };
    reader.onerror = () => {
      onNotify('Gagal membaca file foto.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit({
      nta: nta.trim(),
      nama: nama.trim(),
      jabatan: jabatan.trim() || (hideRoleFields ? 'Pembina' : 'Pengurus'),
      unit: unit.trim() || (hideRoleFields ? '' : '-'),
      gender,
      status,
      masaBakti: masaBakti.trim() || '2026-2029',
      kotaKelahiran: kotaKelahiran.trim() || undefined,
      tanggalLahir: tanggalLahir.trim() || undefined,
      provinsi: provinsi.trim() || undefined,
      kabupaten: kabupaten.trim() || undefined,
      kecamatan: kecamatan.trim() || undefined,
      kelurahan: kelurahan.trim() || undefined,
      alamatLengkap: alamatLengkap.trim() || undefined,
      noTelepon: noTelepon.trim() || undefined,
      email: email.trim() || undefined,
      foto: foto || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 text-sm">
      {/* Bagian 1: Data Pribadi */}
      <div className={sectionCardClass}>
        <div className={sectionHeaderClass}>
          <User className="w-4 h-4 text-rose-400 shrink-0" />
          <h3 className="text-sm font-semibold text-white">Data Pribadi</h3>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
              No. NTA <span className="text-rose-400">*</span>
            </label>
            <input
              required
              type="text"
              value={nta}
              onChange={(e) => setNta(e.target.value)}
              placeholder="Masukkan No. NTA (contoh: 09.01.001.0150)"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
              Nama Lengkap <span className="text-rose-400">*</span>
            </label>
            <input
              required
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Kakak Pembina / Pengurus"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Kota Kelahiran
              </label>
              <input
                type="text"
                value={kotaKelahiran}
                onChange={(e) => setKotaKelahiran(e.target.value)}
                placeholder="Contoh: Garut / Bandung"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Tanggal Lahir
              </label>
              <input
                type="date"
                value={tanggalLahir}
                onChange={(e) => setTanggalLahir(e.target.value)}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#E5CDD5] mb-2">
              Jenis Kelamin <span className="text-rose-400">*</span>
            </span>
            <div className="flex flex-wrap items-center gap-6">
              {(
                [
                  { value: 'Pa', label: 'Laki-laki' },
                  { value: 'Pi', label: 'Perempuan' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.value}
                  className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm text-[#FAF2F5]"
                >
                  <input
                    type="radio"
                    name="gender"
                    value={opt.value}
                    checked={gender === opt.value}
                    onChange={() => setGender(opt.value)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                      gender === opt.value
                        ? 'border-rose-400 bg-[#800020]'
                        : 'border-[#5E3A47] bg-[#14050A]'
                    }`}
                  >
                    {gender === opt.value && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {!hideRoleFields && (
            <div className="pt-2 border-t border-[#331520] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                  Jabatan <span className="text-rose-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value)}
                  placeholder="Ketua / Sekretaris / Bendahara"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                  Organisasi <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  aria-label="Organisasi"
                  className={inputClass}
                >
                  <option value="">
                    {organisasiList.length === 0
                      ? 'Belum ada data di Kelola Organisasi'
                      : 'Pilih Organisasi'}
                  </option>
                  {organisasiList.map((org) => (
                    <option key={org.id} value={org.nama}>
                      {org.nama}
                    </option>
                  ))}
                  {unit &&
                    unit !== '-' &&
                    !organisasiList.some((org) => org.nama === unit) && (
                      <option value={unit}>{unit}</option>
                    )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                  Masa Bakti <span className="text-rose-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={masaBakti}
                  onChange={(e) => setMasaBakti(e.target.value)}
                  placeholder="2026-2029"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bagian 2: Alamat */}
      <div className={sectionCardClass}>
        <div className={sectionHeaderClass}>
          <MapPin className="w-4 h-4 text-rose-400 shrink-0" />
          <h3 className="text-sm font-semibold text-white">Alamat</h3>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Provinsi</label>
            <select
              value={provinsi}
              onChange={(e) => {
                setProvinsi(e.target.value);
                setKabupaten('');
                setManualKabupaten(false);
              }}
              className={inputClass}
            >
              <option value="">Pilih Provinsi</option>
              {INDONESIA_PROVINCES.map((prov) => (
                <option key={prov.nama} value={prov.nama}>
                  {prov.nama}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#E5CDD5]">Kabupaten / Kota</label>
              {provinsi && (
                <button
                  type="button"
                  onClick={() => {
                    setManualKabupaten((prev) => !prev);
                    setKabupaten('');
                  }}
                  className="text-[11px] text-rose-300 hover:text-rose-200 transition-colors"
                >
                  {manualKabupaten ? 'Pilih dari daftar' : 'Ketik manual'}
                </button>
              )}
            </div>

            {manualKabupaten ? (
              <input
                type="text"
                value={kabupaten}
                onChange={(e) => setKabupaten(e.target.value)}
                placeholder="Masukkan nama Kabupaten / Kota"
                className={inputClass}
              />
            ) : (
              <select
                value={kabupaten}
                disabled={!provinsi}
                onChange={(e) => {
                  setKabupaten(e.target.value);
                }}
                className={inputClass}
              >
                <option value="">
                  {provinsi ? 'Pilih Kabupaten / Kota' : 'Pilih Provinsi terlebih dahulu'}
                </option>
                {kabupatenOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Kecamatan
              </label>
              <input
                type="text"
                value={kecamatan}
                onChange={(e) => setKecamatan(e.target.value)}
                placeholder="Masukkan nama Kecamatan"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Desa / Kelurahan
              </label>
              <input
                type="text"
                value={kelurahan}
                onChange={(e) => setKelurahan(e.target.value)}
                placeholder="Masukkan nama Desa / Kelurahan"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
              Alamat Lengkap
            </label>
            <textarea
              rows={3}
              value={alamatLengkap}
              onChange={(e) => setAlamatLengkap(e.target.value)}
              placeholder="Masukkan alamat lengkap (Jalan, RT/RW, Nomor Rumah)"
              className={`${inputClass} resize-y`}
            />
          </div>
        </div>
      </div>

      {/* Bagian 3: Informasi Kontak & Lainnya */}
      <div className={sectionCardClass}>
        <div className={sectionHeaderClass}>
          <Phone className="w-4 h-4 text-rose-400 shrink-0" />
          <h3 className="text-sm font-semibold text-white">Informasi Kontak & Lainnya</h3>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <span className="block text-xs font-medium text-[#E5CDD5] mb-2">
              Status Pengurus <span className="text-rose-400">*</span>
            </span>
            <div className="flex flex-wrap items-center gap-6">
              {(['Aktif', 'Nonaktif'] as const).map((opt) => (
                <label
                  key={opt}
                  className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm text-[#FAF2F5]"
                >
                  <input
                    type="radio"
                    name="status"
                    value={opt}
                    checked={status === opt}
                    onChange={() => setStatus(opt)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                      status === opt
                        ? 'border-rose-400 bg-[#800020]'
                        : 'border-[#5E3A47] bg-[#14050A]'
                    }`}
                  >
                    {status === opt && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                  <span>{opt}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
              No. Telepon / WhatsApp
            </label>
            <input
              type="tel"
              value={noTelepon}
              onChange={(e) => setNoTelepon(e.target.value)}
              placeholder="Contoh: 081234567890"
              className={inputClass}
            />
            <p className="text-[11px] text-[#9C7683] mt-1">
              Digunakan untuk pengiriman undangan kegiatan via WhatsApp
            </p>
          </div>

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <label className="text-xs font-medium text-[#E5CDD5]">Email</label>
              <span className="text-[11px] text-[#9C7683]">
                Digunakan untuk pengiriman SK kepengurusan & akses koordinasi
              </span>
            </div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Contoh: nama@gmail.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Upload Foto</label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={(e) => {
                processPhotoFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            {foto ? (
              <div className="rounded-xl border border-[#4E2231] bg-[#14050A] p-4 flex flex-col sm:flex-row items-center gap-4">
                <img
                  src={foto}
                  alt={`Preview foto ${nama || 'pengurus'}`}
                  className="w-24 h-24 rounded-lg object-cover border border-[#4E2231] shrink-0"
                />
                <div className="flex-1 text-center sm:text-left space-y-2">
                  <div className="text-xs font-semibold text-white">Foto Pengurus Terpasang</div>
                  <p className="text-[11px] text-[#B894A1]">
                    Foto tersimpan untuk arsip kepengurusan dan pencetakan KTA.
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-[#2A1019] border border-[#4E2231] hover:bg-[#361320] text-xs font-medium text-white transition-colors"
                    >
                      Ganti Foto
                    </button>
                    <button
                      type="button"
                      onClick={() => setFoto('')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-900/70 hover:bg-rose-950/60 text-xs font-medium text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  processPhotoFile(e.dataTransfer.files?.[0]);
                }}
                className={`rounded-xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-rose-400 bg-[#3A1523]/75'
                    : 'border-[#8E2A48] bg-[#2D101B]/45 hover:bg-[#361320]/65'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-[#4A1829] border border-[#7A233E] flex items-center justify-center text-rose-200 mb-3">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="text-sm font-medium text-white">Foto Pengurus</div>
                <div className="text-xs text-[#DFC7CF] mt-1">Klik atau seret file ke sini</div>
                <div className="text-[11px] text-[#9C7683] mt-2">
                  JPG, JPEG, PNG, WEBP, AVIF · Maks. 3MB
                </div>
              </div>
            )}
          </div>
        </div>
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
          className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
        >
          Simpan Data
        </button>
      </div>
    </form>
  );
};

type OrganisasiTabId = 'informasi' | 'pengurus';

interface OrganisasiFormProps {
  editing: Organisasi | null;
  anggotaList: Anggota[];
  pengurusList: Pengurus[];
  pembinaList: Pembina[];
  organisasiList: Organisasi[];
  defaultGugusDepan: string;
  onAddPengurus: (payload: Omit<Pengurus, 'id'>) => void;
  onCancel: () => void;
  onSubmit: (payload: Omit<Organisasi, 'id'>) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

function getOrgTypeShortCode(jenis: Organisasi['jenis']): string {
  switch (jenis) {
    case 'Ambalan (Pa)':
    case 'Ambalan (Pi)':
      return 'AMB';
    case 'Satuan Karya (Saka)':
      return 'SAKA';
    case 'Satuan Komunitas (Sako)':
      return 'SAKO';
    default:
      return 'UNIT';
  }
}

const OrganisasiForm: React.FC<OrganisasiFormProps> = ({
  editing,
  anggotaList,
  pengurusList,
  pembinaList,
  organisasiList,
  defaultGugusDepan,
  onAddPengurus,
  onCancel,
  onSubmit,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<OrganisasiTabId>('informasi');

  const [kode, setKode] = useState(editing?.kode ?? '');
  const [nama, setNama] = useState(editing?.nama ?? '');
  const [jenis, setJenis] = useState<Organisasi['jenis']>(editing?.jenis ?? 'Ambalan (Pa)');
  const [pembina, setPembina] = useState(() => {
    const raw = (editing?.pembina ?? '').trim();
    if (!raw || raw === '-') return '';
    const normRaw = normalizePersonName(raw);
    const matched = pembinaList.find((pb) => {
      const normP = normalizePersonName(pb.nama);
      return normP === normRaw || normP.includes(normRaw) || normRaw.includes(normP);
    });
    return matched ? matched.nama : raw;
  });

  const [provinsi, setProvinsi] = useState(editing?.provinsi ?? '');
  const [kabupaten, setKabupaten] = useState(editing?.kabupaten ?? '');
  const [manualKabupaten, setManualKabupaten] = useState(() => {
    if (!editing?.provinsi || !editing?.kabupaten) return false;
    const found = INDONESIA_PROVINCES.find((p) => p.nama === editing.provinsi);
    return found ? !found.kabupatenKota.includes(editing.kabupaten) : true;
  });

  const [email, setEmail] = useState(editing?.email ?? '');
  const [telepon, setTelepon] = useState(editing?.telepon ?? '');
  const [alamat, setAlamat] = useState(editing?.alamat ?? '');
  const [logo, setLogo] = useState(editing?.logo ?? '');

  // State Tambah Pengurus dari Kelola Anggota
  const [showAddPengurus, setShowAddPengurus] = useState(false);
  const [anggotaSearch, setAnggotaSearch] = useState('');
  const [selectedAnggotaId, setSelectedAnggotaId] = useState<number | null>(null);
  const [newJabatan, setNewJabatan] = useState('');
  const [newMasaBakti, setNewMasaBakti] = useState('2026-2029');

  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const kabupatenOptions = useMemo(() => {
    const found = INDONESIA_PROVINCES.find((p) => p.nama === provinsi);
    return found?.kabupatenKota ?? [];
  }, [provinsi]);

  const unlinkedOrgPembina = useMemo(() => {
    const existingNames = pembinaList.map((pb) => normalizePersonName(pb.nama));
    const unique = new Set<string>();

    const addIfUnlinked = (rawName: string | undefined) => {
      const trimmed = (rawName || '').trim();
      if (!trimmed || trimmed === '-') return;
      const norm = normalizePersonName(trimmed);
      const isLinked = existingNames.some(
        (n) => n === norm || n.includes(norm) || norm.includes(n)
      );
      if (!isLinked) unique.add(trimmed);
    };

    organisasiList.forEach((org) => addIfUnlinked(org.pembina));
    addIfUnlinked(editing?.pembina);
    return Array.from(unique);
  }, [organisasiList, pembinaList, editing?.pembina]);

  const matchingPengurus = useMemo(() => {
    const targetName = (nama || editing?.nama || '').trim().toLowerCase();
    if (!targetName) return [];
    return pengurusList.filter((p) => {
      const unitLower = p.unit.trim().toLowerCase();
      return (
        unitLower === targetName ||
        unitLower.includes(targetName) ||
        targetName.includes(unitLower)
      );
    });
  }, [pengurusList, nama, editing?.nama]);

  const registeredNtas = useMemo(() => {
    return new Set(matchingPengurus.map((p) => p.nta.trim().toLowerCase()));
  }, [matchingPengurus]);

  const filteredAnggota = useMemo(() => {
    const q = anggotaSearch.trim().toLowerCase();
    return anggotaList.filter((a) => {
      if (!q) return true;
      return (
        a.nama.toLowerCase().includes(q) ||
        a.nta.toLowerCase().includes(q) ||
        a.ambalan.toLowerCase().includes(q)
      );
    });
  }, [anggotaList, anggotaSearch]);

  const selectedAnggota = useMemo(
    () => anggotaList.find((a) => a.id === selectedAnggotaId) ?? null,
    [anggotaList, selectedAnggotaId]
  );

  const handleAddPengurusFromAnggota = () => {
    if (!selectedAnggota) {
      onNotify('Pilih anggota dari daftar Kelola Anggota terlebih dahulu.', 'error');
      return;
    }
    if (!newJabatan.trim()) {
      onNotify('Masukkan jabatan pengurus terlebih dahulu.', 'error');
      return;
    }
    const targetUnit = nama.trim() || editing?.nama || defaultGugusDepan || selectedAnggota.ambalan;
    onAddPengurus({
      nta: selectedAnggota.nta,
      nama: selectedAnggota.nama,
      jabatan: newJabatan.trim(),
      unit: targetUnit,
      gender: selectedAnggota.gender,
      status: 'Aktif',
      masaBakti: newMasaBakti.trim() || '2026-2029',
      kotaKelahiran: selectedAnggota.kotaKelahiran,
      tanggalLahir: selectedAnggota.tanggalLahir,
      provinsi: selectedAnggota.provinsi,
      kabupaten: selectedAnggota.kabupaten,
      kecamatan: selectedAnggota.kecamatan,
      kelurahan: selectedAnggota.kelurahan,
      alamatLengkap: selectedAnggota.alamatLengkap,
      noTelepon: selectedAnggota.noTelepon,
      email: selectedAnggota.email,
      rujukanNta: selectedAnggota.rujukanNta,
      foto: selectedAnggota.foto,
      ktaFotoAdjust: selectedAnggota.ktaFotoAdjust,
    });
    setSelectedAnggotaId(null);
    setNewJabatan('');
    setAnggotaSearch('');
    setShowAddPengurus(false);
  };

  const handleLogoFile = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      onNotify('Format logo harus JPG, JPEG, PNG, WEBP, AVIF, atau SVG.', 'error');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      onNotify('Ukuran file logo maksimal 3MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogo(reader.result);
        onNotify('Logo satuan berhasil dimuat.', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) {
      onNotify('Nama Organisasi wajib diisi.', 'error');
      setActiveTab('informasi');
      return;
    }

    const fallbackKode =
      kode.trim() ||
      `${getOrgTypeShortCode(jenis)}-${String(Date.now()).slice(-4)}`;

    onSubmit({
      kode: fallbackKode,
      nama: nama.trim(),
      jenis,
      provinsi: provinsi.trim() || undefined,
      kabupaten: kabupaten.trim() || undefined,
      email: email.trim() || undefined,
      telepon: telepon.trim() || undefined,
      alamat: alamat.trim() || undefined,
      pangkalan: editing?.pangkalan || defaultGugusDepan || '-',
      jumlahAnggota: editing?.jumlahAnggota ?? 0,
      pembina: pembina.trim() || '-',
      ketua: editing?.ketua,
      logo: logo || undefined,
    });
  };

  const badgeCode = getOrgTypeShortCode(jenis);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-sm">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp,image/avif,image/svg+xml"
        onChange={(e) => {
          handleLogoFile(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* Banner Identitas Organisasi */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              title="Klik untuk upload atau ubah logo organisasi"
              className="group relative w-12 h-12 rounded-xl overflow-hidden shrink-0 focus:outline-none focus:ring-2 focus:ring-rose-400"
            >
              {logo ? (
                <img
                  src={logo}
                  alt={`Logo ${nama || 'Organisasi'}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover border border-[#7A233E] bg-[#16070C] rounded-xl"
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center font-extrabold text-xs tracking-wider text-white shadow-md rounded-xl"
                  style={{
                    background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
                  }}
                >
                  {badgeCode}
                </div>
              )}
              <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera className="w-4 h-4" />
              </span>
            </button>

            <div className="min-w-0">
              <h3 className="text-base font-bold text-white uppercase tracking-tight truncate">
                {nama.trim() || 'ORGANISASI BARU'}
              </h3>
              <div className="text-xs font-mono text-[#B894A1] mt-0.5 truncate">
                {kode.trim() || 'Kode belum diisi'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-medium text-[#E5CDD5] shrink-0 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-rose-400" />
            <span>{logo ? 'Ubah Logo' : 'Upload Logo'}</span>
          </button>
        </div>

        {/* Underline Tab Navigation (Informasi & Pengurus) */}
        <div className="border-b border-[#3D1A26] flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('informasi')}
            className={`pb-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'informasi'
                ? 'border-[#E11D48] text-rose-400 font-semibold'
                : 'border-transparent text-[#B894A1] hover:text-white'
            }`}
          >
            Informasi
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pengurus')}
            className={`pb-2.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'pengurus'
                ? 'border-[#E11D48] text-rose-400 font-semibold'
                : 'border-transparent text-[#B894A1] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Pengurus</span>
            <span className="px-1.5 py-0.5 rounded bg-[#2D101B] border border-[#4E2231] text-[10px] font-semibold text-[#DFC7CF] tabular-nums leading-none">
              {matchingPengurus.length}
            </span>
          </button>
        </div>

        {/* Tab 1: Informasi */}
        {activeTab === 'informasi' && (
          <div className="space-y-6">
            {/* Informasi Dasar */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Building2 className="w-4 h-4 text-rose-400 shrink-0" />
                <h4>Informasi Dasar</h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                    Nama Organisasi <span className="text-rose-400">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Ambalan Pangeran Diponegoro"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Kode</label>
                  <input
                    type="text"
                    value={kode}
                    onChange={(e) => setKode(e.target.value)}
                    placeholder="Contoh: 09.05.18.01"
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                    Tipe Organisasi <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={jenis}
                    onChange={(e) => setJenis(e.target.value as Organisasi['jenis'])}
                    className={inputClass}
                  >
                    <option value="Ambalan (Pa)">Ambalan (Pa)</option>
                    <option value="Ambalan (Pi)">Ambalan (Pi)</option>
                    <option value="Satuan Karya (Saka)">Satuan Karya (Saka)</option>
                    <option value="Satuan Komunitas (Sako)">Satuan Komunitas (Sako)</option>
                    <option value="Dewan Kerja Ranting">Dewan Kerja Ranting</option>
                    <option value="Unit Kegiatan">Unit Kegiatan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                    Nama Pembina
                  </label>
                  <select
                    value={pembina}
                    onChange={(e) => setPembina(e.target.value)}
                    aria-label="Nama Pembina"
                    className={inputClass}
                  >
                    <option value="">
                      {pembinaList.length === 0 && unlinkedOrgPembina.length === 0
                        ? 'Belum ada data pembina di submenu Pembina'
                        : 'Pilih Pembina'}
                    </option>
                    {pembinaList.map((pb) => (
                      <option key={pb.id} value={pb.nama}>
                        {pb.nama}
                      </option>
                    ))}
                    {unlinkedOrgPembina.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Wilayah */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <MapPin className="w-4 h-4 text-rose-400 shrink-0" />
                <h4>Wilayah</h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                    Provinsi <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={provinsi}
                    onChange={(e) => {
                      setProvinsi(e.target.value);
                      setKabupaten('');
                      setManualKabupaten(false);
                    }}
                    className={inputClass}
                  >
                    <option value="">Pilih Provinsi</option>
                    {INDONESIA_PROVINCES.map((prov) => (
                      <option key={prov.nama} value={prov.nama}>
                        {prov.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-medium text-[#E5CDD5]">
                      Kabupaten/Kota <span className="text-rose-400">*</span>
                    </label>
                    {provinsi && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualKabupaten((prev) => !prev);
                          setKabupaten('');
                        }}
                        className="text-[11px] text-rose-300 hover:text-rose-200 transition-colors"
                      >
                        {manualKabupaten ? 'Pilih dari daftar' : 'Ketik manual'}
                      </button>
                    )}
                  </div>

                  {manualKabupaten ? (
                    <input
                      type="text"
                      value={kabupaten}
                      onChange={(e) => setKabupaten(e.target.value)}
                      placeholder="Masukkan nama Kabupaten / Kota"
                      className={inputClass}
                    />
                  ) : (
                    <select
                      value={kabupaten}
                      disabled={!provinsi}
                      onChange={(e) => setKabupaten(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">
                        {provinsi ? 'Pilih Kabupaten/Kota' : 'Pilih Provinsi terlebih dahulu'}
                      </option>
                      {kabupatenOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>

            {/* Kontak */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Phone className="w-4 h-4 text-rose-400 shrink-0" />
                <h4>Kontak</h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Contoh: organisasi@sipramya.id"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                    Telepon
                  </label>
                  <input
                    type="tel"
                    value={telepon}
                    onChange={(e) => setTelepon(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Alamat</label>
                <input
                  type="text"
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder="Masukkan alamat lengkap sekretariat / sanggar"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Pengurus Terkait (Tersambung dengan data Kelola Anggota) */}
        {activeTab === 'pengurus' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="w-4 h-4 text-rose-400 shrink-0" />
                <h4>Daftar Pengurus Terdaftar</h4>
                <span className="text-xs font-normal text-[#B894A1] tabular-nums">
                  ({matchingPengurus.length} personel)
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowAddPengurus((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddPengurus ? 'Tutup Pilihan' : 'Tambah Pengurus'}</span>
              </button>
            </div>

            {showAddPengurus && (
              <div className="glass-modal-subcard rounded-xl border border-[#4E2231] bg-[#18070D] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h5 className="text-xs font-semibold text-white">
                      Pilih Anggota dari Kelola Anggota
                    </h5>
                    <p className="text-[11px] text-[#B894A1] mt-0.5">
                      Biodata, NTA, dan foto anggota akan langsung disinkronkan menjadi pengurus
                      organisasi ini.
                    </p>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={anggotaSearch}
                    onChange={(e) => setAnggotaSearch(e.target.value)}
                    placeholder="Cari nama, No. NTA, atau ambalan anggota..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#14050A] text-[#FAF2F5] placeholder:text-[#8E6774] text-xs focus:outline-none focus:border-[#C81E4B]"
                  />
                </div>

                <div className="max-h-44 overflow-y-auto rounded-lg border border-[#3D1A26] bg-[#14050A] divide-y divide-[#331520]">
                  {filteredAnggota.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#B894A1]">
                      Tidak ada anggota di Kelola Anggota yang sesuai pencarian.
                    </div>
                  ) : (
                    filteredAnggota.map((a) => {
                      const alreadyRegistered = registeredNtas.has(a.nta.trim().toLowerCase());
                      const isSelected = selectedAnggotaId === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          disabled={alreadyRegistered}
                          onClick={() => setSelectedAnggotaId(a.id)}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                            alreadyRegistered
                              ? 'opacity-50 cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#361320]'
                                : 'hover:bg-[#2A1019]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {a.foto ? (
                              <img
                                src={a.foto}
                                alt={a.nama}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-lg object-cover border border-[#4E2231] shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-[10px] font-bold text-rose-200 shrink-0">
                                {getInitials(a.nama)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {a.nama}
                              </div>
                              <div className="text-[11px] text-[#B894A1] truncate">
                                <span className="font-mono">{a.nta}</span> · {a.ambalan}
                              </div>
                            </div>
                          </div>

                          {alreadyRegistered ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-[#4E2231] text-[#B894A1] shrink-0">
                              Sudah Terdaftar
                            </span>
                          ) : isSelected ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shrink-0">
                              Dipilih
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-rose-300 shrink-0">
                              Pilih
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {selectedAnggota && (
                  <div className="pt-2 border-t border-[#331520] space-y-3">
                    <div className="text-xs text-[#DFC7CF]">
                      Anggota terpilih:{' '}
                      <span className="font-semibold text-white">{selectedAnggota.nama}</span> (
                      <span className="font-mono">{selectedAnggota.nta}</span>)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                          Jabatan Pengurus <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={newJabatan}
                          onChange={(e) => setNewJabatan(e.target.value)}
                          placeholder="Contoh: Ketua / Sekretaris / Bendahara"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                          Masa Bakti
                        </label>
                        <input
                          type="text"
                          value={newMasaBakti}
                          onChange={(e) => setNewMasaBakti(e.target.value)}
                          placeholder="2026-2029"
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddPengurus(false);
                      setSelectedAnggotaId(null);
                      setNewJabatan('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#4E2231] text-xs font-medium text-[#DFC7CF] hover:bg-[#2C101A]"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleAddPengurusFromAnggota}
                    className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                  >
                    Tambahkan ke Pengurus
                  </button>
                </div>
              </div>
            )}

            {matchingPengurus.length === 0 ? (
              <div className="glass-modal-subcard rounded-xl border border-[#3D1A26] bg-[#18070D] p-6 text-center space-y-1.5">
                <p className="text-xs font-medium text-[#FAF2F5]">
                  Belum ada pengurus yang terhubung dengan satuan ini.
                </p>
                <p className="text-[11px] text-[#B894A1]">
                  Klik tombol &ldquo;Tambah Pengurus&rdquo; di atas untuk menambahkan pengurus
                  langsung dari data Kelola Anggota.
                </p>
              </div>
            ) : (
              <div className="glass-modal-subcard rounded-xl border border-[#3D1A26] bg-[#18070D] divide-y divide-[#331520] overflow-hidden">
                {matchingPengurus.map((p) => (
                  <div
                    key={p.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#2A1019] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {p.foto ? (
                        <img
                          src={p.foto}
                          alt={p.nama}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover border border-[#4E2231] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-[11px] font-bold text-rose-200 shrink-0">
                          {getInitials(p.nama)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{p.nama}</div>
                        <div className="text-[11px] text-[#B894A1] truncate">
                          {p.jabatan} · <span className="font-mono">{p.nta}</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                        p.status === 'Aktif'
                          ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-300'
                          : 'bg-[#2C101A] border-[#4E2231] text-[#B894A1]'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Pinned Bar (Tutup & Simpan Informasi) */}
      <div className="glass-modal-header shrink-0 px-6 py-3.5 border-t border-[#3D1A26] flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white transition-colors"
        >
          Tutup
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold transition-all"
        >
          {editing ? 'Simpan Informasi' : 'Simpan Organisasi'}
        </button>
      </div>
    </form>
  );
};

export const KepengurusanView: React.FC<KepengurusanViewProps> = ({
  activeSubmenu,
  data,
  onAddPengurus,
  onUpdatePengurus,
  onDeletePengurus,
  onAddPembina,
  onUpdatePembina,
  onDeletePembina,
  onAddOrganisasi,
  onUpdateOrganisasi,
  onDeleteOrganisasi,
  onNotify,
  onPreviewQrScan,
}) => {
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'Semua' | GenderCode>('Semua');
  const [jenisFilter, setJenisFilter] = useState<string>('Semua');

  const [pengurusModalOpen, setPengurusModalOpen] = useState(false);
  const [editingPengurus, setEditingPengurus] = useState<Pengurus | Pembina | null>(null);
  const [pengurusPrefill, setPengurusPrefill] = useState<Partial<Pengurus | Pembina> | null>(null);
  const [viewingPengurus, setViewingPengurus] = useState<Pengurus | Pembina | null>(null);
  const [viewingKind, setViewingKind] = useState<'pengurus' | 'pembina'>('pengurus');
  const [isEditingKtaPhoto, setIsEditingKtaPhoto] = useState(false);
  const [downloadingKta, setDownloadingKta] = useState(false);
  const [copiedNta, setCopiedNta] = useState(false);
  const ktaCardRef = useRef<HTMLDivElement | null>(null);

  const handleUpdateKtaFotoAdjust = (next: KtaFotoAdjust) => {
    if (!viewingPengurus) return;
    setViewingPengurus((prev) => (prev ? { ...prev, ktaFotoAdjust: next } : null));
    if (viewingKind === 'pembina') {
      onUpdatePembina(viewingPengurus.id, { ktaFotoAdjust: next });
    } else {
      onUpdatePengurus(viewingPengurus.id, { ktaFotoAdjust: next });
    }
  };

  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organisasi | null>(null);
  const [viewingOrg, setViewingOrg] = useState<Organisasi | null>(null);

  const filteredPengurus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.pengurus.filter((p) => {
      const matchGender = genderFilter === 'Semua' || p.gender === genderFilter;
      const matchQuery =
        !q ||
        p.nama.toLowerCase().includes(q) ||
        p.nta.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q);
      return matchGender && matchQuery;
    });
  }, [data.pengurus, search, genderFilter]);

  const filteredPembina = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.pembina.filter((pb) => {
      const matchGender = genderFilter === 'Semua' || pb.gender === genderFilter;
      const normPb = normalizePersonName(pb.nama);
      const managedOrgNames = data.organisasi
        .filter((o) => {
          const normOrg = normalizePersonName(o.pembina || '');
          return normOrg && (normOrg === normPb || normOrg.includes(normPb) || normPb.includes(normOrg));
        })
        .map((o) => o.nama.toLowerCase());
      const matchQuery =
        !q ||
        pb.nama.toLowerCase().includes(q) ||
        pb.nta.toLowerCase().includes(q) ||
        (pb.unit ?? '').toLowerCase().includes(q) ||
        managedOrgNames.some((orgName) => orgName.includes(q));
      return matchGender && matchQuery;
    });
  }, [data.pembina, data.organisasi, search, genderFilter]);

  const orgPembinaUnlinked = useMemo(() => {
    const existingNames = data.pembina.map((pb) => normalizePersonName(pb.nama));
    const q = search.trim().toLowerCase();
    return data.organisasi.filter((org) => {
      const pembinaName = (org.pembina || '').trim();
      if (!pembinaName || pembinaName === '-') return false;
      const normalized = normalizePersonName(pembinaName);
      const alreadyInPembina = existingNames.some(
        (n) => n === normalized || n.includes(normalized) || normalized.includes(n)
      );
      if (alreadyInPembina) return false;
      if (!q) return true;
      return (
        pembinaName.toLowerCase().includes(q) ||
        org.nama.toLowerCase().includes(q) ||
        org.kode.toLowerCase().includes(q) ||
        org.pangkalan.toLowerCase().includes(q)
      );
    });
  }, [data.organisasi, data.pembina, search]);

  const filteredOrganisasi = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.organisasi.filter((o) => {
      const matchJenis = jenisFilter === 'Semua' || o.jenis === jenisFilter;
      const matchQuery =
        !q ||
        o.nama.toLowerCase().includes(q) ||
        o.kode.toLowerCase().includes(q) ||
        o.pangkalan.toLowerCase().includes(q) ||
        o.pembina.toLowerCase().includes(q) ||
        (o.ketua ?? '').toLowerCase().includes(q);
      return matchJenis && matchQuery;
    });
  }, [data.organisasi, search, jenisFilter]);

  if (activeSubmenu === 'kelola-organisasi') {
    const openCreateOrg = () => {
      setEditingOrg(null);
      setOrgModalOpen(true);
    };

    const openEditOrg = (org: Organisasi) => {
      setEditingOrg(org);
      setOrgModalOpen(true);
    };

    return (
      <div className="space-y-5">
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode, nama ambalan, ketua, atau pembina..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
              />
            </div>

            <select
              value={jenisFilter}
              onChange={(e) => setJenisFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
              aria-label="Filter jenis satuan"
            >
              <option value="Semua">Semua Jenis Satuan</option>
              <option value="Ambalan (Pa)">Ambalan (Pa)</option>
              <option value="Ambalan (Pi)">Ambalan (Pi)</option>
              <option value="Satuan Karya (Saka)">Satuan Karya (Saka)</option>
              <option value="Satuan Komunitas (Sako)">Satuan Komunitas (Sako)</option>
              <option value="Dewan Kerja Ranting">Dewan Kerja Ranting</option>
              <option value="Unit Kegiatan">Unit Kegiatan</option>
            </select>
          </div>

          <button
            type="button"
            onClick={openCreateOrg}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Ambalan / Satuan</span>
          </button>
        </div>

        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
          {filteredOrganisasi.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-[#B894A1]">Tidak ada organisasi yang sesuai filter.</p>
              <button
                type="button"
                onClick={openCreateOrg}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
              >
                Tambah Ambalan / Satuan
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#331520]">
              {filteredOrganisasi.map((org) => (
                <div
                  key={org.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#2A1019] transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    {org.logo ? (
                      <img
                        src={org.logo}
                        alt={`Logo ${org.nama}`}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-[#4E2231] bg-[#16070C] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-xs font-bold text-rose-200 shrink-0">
                        {getInitials(org.nama)}
                      </div>
                    )}

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#B894A1]">
                        <span className="font-mono font-semibold text-amber-400">{org.kode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{org.jenis}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-medium text-[#F8EEF1]">
                          {org.jumlahAnggota} Anggota
                        </span>
                      </div>
                      <h3 className="font-semibold text-white truncate">{org.nama}</h3>
                      <p className="text-xs text-[#B894A1] truncate">
                        Pangkalan: {org.pangkalan} · Pembina: {org.pembina}
                        {org.ketua ? ` · Ketua: ${org.ketua}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewingOrg(org)}
                      title="Lihat Profil Organisasi"
                      aria-label={`Lihat profil ${org.nama}`}
                      className="p-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#361320] text-rose-300 hover:text-white transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditOrg(org)}
                      title="Edit Organisasi"
                      aria-label={`Edit ${org.nama}`}
                      className="p-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteOrganisasi(org.id)}
                      title="Hapus Organisasi"
                      aria-label={`Hapus ${org.nama}`}
                      className="p-2 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Modal
          isOpen={orgModalOpen}
          title={editingOrg ? 'Edit Organisasi' : 'Tambah Organisasi'}
          subtitle="Kelola data organisasi"
          onClose={() => setOrgModalOpen(false)}
          maxWidthClass="max-w-3xl"
          noBodyPadding
        >
          {orgModalOpen && (
            <OrganisasiForm
              key={editingOrg ? `edit-org-${editingOrg.id}` : 'create-org'}
              editing={editingOrg}
              anggotaList={data.anggota}
              pengurusList={data.pengurus}
              pembinaList={data.pembina}
              organisasiList={data.organisasi}
              defaultGugusDepan={data.pengaturanAgenda.namaGugusDepan}
              onAddPengurus={onAddPengurus}
              onCancel={() => setOrgModalOpen(false)}
              onNotify={onNotify}
              onSubmit={(payload) => {
                if (editingOrg) {
                  onUpdateOrganisasi(editingOrg.id, payload);
                } else {
                  onAddOrganisasi(payload);
                }
                setOrgModalOpen(false);
              }}
            />
          )}
        </Modal>

        <Modal
          isOpen={Boolean(viewingOrg)}
          title="Profil Ambalan / Organisasi"
          onClose={() => setViewingOrg(null)}
        >
          {viewingOrg && (
            <div className="space-y-4 text-sm">
              <div className="rounded-xl border border-[#3D1A26] bg-[#18070D] p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {viewingOrg.logo ? (
                      <img
                        src={viewingOrg.logo}
                        alt={`Logo ${viewingOrg.nama}`}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-xl object-cover border border-[#4E2231] bg-[#16070C] shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-sm font-bold text-rose-200 shrink-0">
                        {getInitials(viewingOrg.nama)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-amber-400">{viewingOrg.kode}</div>
                      <h3 className="text-lg font-bold text-white mt-0.5 truncate">
                        {viewingOrg.nama}
                      </h3>
                      <p className="text-xs text-[#B894A1] mt-0.5">{viewingOrg.jenis}</p>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="text-2xl font-bold text-white">
                      {viewingOrg.jumlahAnggota}
                    </div>
                    <div className="text-[11px] text-[#B894A1]">Anggota</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#331520] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[#9C7683]">Pangkalan</div>
                    <div className="font-medium text-[#FAF2F5] mt-0.5">{viewingOrg.pangkalan}</div>
                  </div>
                  <div>
                    <div className="text-[#9C7683]">Pembina</div>
                    <div className="font-medium text-[#FAF2F5] mt-0.5">{viewingOrg.pembina}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-[#9C7683]">Ketua (Pradana / Komandan)</div>
                    <div className="font-medium text-[#FAF2F5] mt-0.5">
                      {viewingOrg.ketua || '-'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setViewingOrg(null)}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  const openCreatePengurus = (prefill?: Partial<Pengurus | Pembina>) => {
    setEditingPengurus(null);
    setPengurusPrefill(prefill ?? null);
    setPengurusModalOpen(true);
  };

  const openEditPengurus = (p: Pengurus | Pembina) => {
    setEditingPengurus(p);
    setPengurusPrefill(null);
    setPengurusModalOpen(true);
  };

  const isPembinaTab = activeSubmenu === 'pembina';
  const totalPembinaAktif = data.pembina.filter((pb) => pb.status === 'Aktif').length;
  const totalSatuanTerbina = data.organisasi.filter(
    (o) => o.pembina.trim() && o.pembina.trim() !== '-'
  ).length;
  const totalSeluruhPembina = data.pembina.length + orgPembinaUnlinked.length;

  return (
    <div className="space-y-5">
      {isPembinaTab ? (
        <>
          {/* Ringkasan Statistik Pembina */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4">
              <div className="text-xs text-[#B894A1]">Total Pembina Terdata</div>
              <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                {totalSeluruhPembina}
              </div>
              <div className="text-[11px] text-[#9C7683] mt-0.5">
                Terpisah dari data pengurus &amp; anggota
              </div>
            </div>
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4">
              <div className="text-xs text-[#B894A1]">Pembina Aktif (Ber-NTA)</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                {totalPembinaAktif}
              </div>
              <div className="text-[11px] text-[#9C7683] mt-0.5">
                Siap cetak &amp; unduh KTA Pembina
              </div>
            </div>
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4">
              <div className="text-xs text-[#B894A1]">Satuan / Ambalan Terbina</div>
              <div className="text-2xl font-bold text-amber-400 mt-1 tabular-nums">
                {totalSatuanTerbina}
              </div>
              <div className="text-[11px] text-[#9C7683] mt-0.5">
                Dari {data.organisasi.length} organisasi terdaftar
              </div>
            </div>
          </div>

          {/* Toolbar Pencarian & Tambah Pembina */}
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama pembina, No. NTA, atau satuan binaan..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#16070C] border border-[#3D1A26] rounded-lg">
                {(['Semua', 'Pa', 'Pi'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenderFilter(g)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      genderFilter === g
                        ? 'bg-[#361320] text-white'
                        : 'text-[#B894A1] hover:text-[#F8EEF1]'
                    }`}
                  >
                    {g === 'Semua' ? 'Semua' : g === 'Pa' ? 'Laki-laki' : 'Perempuan'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => openCreatePengurus()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pembina</span>
            </button>
          </div>

          {/* Tabel Utama Data Pembina */}
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#3D1A26] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-rose-400" />
                <h2 className="text-sm font-semibold text-white">Data Pembina</h2>
              </div>
              <span className="text-xs text-[#B894A1] tabular-nums">
                {filteredPembina.length} pembina
              </span>
            </div>

            {filteredPembina.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-[#B894A1]">
                  Belum ada data pembina ber-NTA yang cocok dengan pencarian.
                </p>
                <button
                  type="button"
                  onClick={() => openCreatePengurus()}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Tambah Pembina Pertama
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#16070C] border-b border-[#3D1A26] text-xs font-semibold text-[#B894A1]">
                      <th className="py-3 px-4">Foto</th>
                      <th className="py-3 px-4">No. NTA</th>
                      <th className="py-3 px-4">Nama Pembina</th>
                      <th className="py-3 px-4">Organisasi / Satuan Binaan</th>
                      <th className="py-3 px-4">Jenis Kelamin</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#331520]">
                    {filteredPembina.map((pb) => {
                      const normPembina = normalizePersonName(pb.nama);
                      const managedOrgs = data.organisasi.filter((o) => {
                        const normOrgPembina = normalizePersonName(o.pembina || '');
                        return (
                          normOrgPembina &&
                          (normOrgPembina === normPembina ||
                            normOrgPembina.includes(normPembina) ||
                            normPembina.includes(normOrgPembina))
                        );
                      });
                      const displayOrg =
                        managedOrgs.length > 0
                          ? managedOrgs.map((o) => o.nama).join(', ')
                          : pb.unit && pb.unit !== '-'
                            ? pb.unit
                            : 'Belum ditugaskan';
                      return (
                        <tr key={pb.id} className="hover:bg-[#2A1019] transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            {pb.foto ? (
                              <img
                                src={pb.foto}
                                alt={pb.nama}
                                className="w-9 h-9 rounded-lg object-cover border border-[#4E2231]"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-xs font-bold text-rose-200">
                                {getInitials(pb.nama)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#E5CDD5] tabular-nums whitespace-nowrap">
                            {pb.nta}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-semibold text-white">{pb.nama}</div>
                            {(pb.noTelepon || pb.kabupaten) && (
                              <div className="text-[11px] text-[#9C7683]">
                                {[pb.kabupaten, pb.noTelepon].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#B894A1]">
                            <div className="truncate max-w-[260px]">{displayOrg}</div>
                          </td>
                          <td className="py-3 px-4 text-[#F8EEF1] font-medium whitespace-nowrap">
                            {formatGenderLabel(pb.gender)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`text-xs font-semibold ${
                                pb.status === 'Aktif' ? 'text-emerald-400' : 'text-[#9C7683]'
                              }`}
                            >
                              {pb.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsEditingKtaPhoto(false);
                                  setCopiedNta(false);
                                  setViewingKind('pembina');
                                  setViewingPengurus(pb);
                                }}
                                title="Lihat Profil & KTA"
                                aria-label={`Lihat profil ${pb.nama}`}
                                className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#361320] text-rose-300 hover:text-white transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditPengurus(pb)}
                                title="Edit Pembina"
                                aria-label={`Edit ${pb.nama}`}
                                className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeletePembina(pb.id)}
                                title="Hapus Pembina"
                                aria-label={`Hapus ${pb.nama}`}
                                className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pembina Tercatat pada Kelola Organisasi (belum punya entri NTA/KTA di Pembina) */}
          {orgPembinaUnlinked.length > 0 && (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#3D1A26] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Pembina Tercatat di Kelola Organisasi
                  </h3>
                </div>
                <span className="text-xs text-[#B894A1] tabular-nums">
                  {orgPembinaUnlinked.length} satuan
                </span>
              </div>

              <div className="divide-y divide-[#331520]">
                {orgPembinaUnlinked.map((org) => (
                  <div
                    key={org.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#2A1019] transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {org.logo ? (
                        <img
                          src={org.logo}
                          alt={`Logo ${org.nama}`}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-cover border border-[#4E2231] bg-[#16070C] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-xs font-bold text-rose-200 shrink-0">
                          {getInitials(org.pembina)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{org.pembina}</div>
                        <div className="text-xs text-[#B894A1] truncate">
                          Pembina {org.nama} ·{' '}
                          <span className="font-mono text-amber-400">{org.kode}</span> ·{' '}
                          {org.pangkalan}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openCreatePengurus({
                          nama: org.pembina,
                          unit: org.nama,
                          jabatan: `Pembina ${org.jenis.split(' ')[0]}`,
                          provinsi: org.provinsi,
                          kabupaten: org.kabupaten,
                          email: org.email,
                          noTelepon: org.telepon,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#361320] text-xs font-medium text-rose-200 hover:text-white shrink-0 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Lengkapi Data &amp; KTA</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari No. NTA, nama, jabatan, atau unit..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#16070C] border border-[#3D1A26] rounded-lg">
                {(['Semua', 'Pa', 'Pi'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenderFilter(g)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      genderFilter === g
                        ? 'bg-[#361320] text-white'
                        : 'text-[#B894A1] hover:text-[#F8EEF1]'
                    }`}
                  >
                    {g === 'Semua' ? 'Semua' : g === 'Pa' ? 'Laki-laki' : 'Perempuan'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => openCreatePengurus()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pengurus</span>
            </button>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
            {filteredPengurus.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-[#B894A1]">Belum ada data pengurus yang cocok.</p>
                <button
                  type="button"
                  onClick={() => openCreatePengurus()}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Tambah Pengurus Pertama
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#16070C] border-b border-[#3D1A26] text-xs font-semibold text-[#B894A1]">
                      <th className="py-3 px-4">Foto</th>
                      <th className="py-3 px-4">No. NTA</th>
                      <th className="py-3 px-4">Nama Lengkap</th>
                      <th className="py-3 px-4">Jabatan</th>
                      <th className="py-3 px-4">Unit</th>
                      <th className="py-3 px-4">Jenis Kelamin</th>
                      <th className="py-3 px-4">Masa Bakti</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#331520]">
                    {filteredPengurus.map((p) => (
                      <tr key={p.id} className="hover:bg-[#2A1019] transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          {p.foto ? (
                            <img
                              src={p.foto}
                              alt={p.nama}
                              className="w-9 h-9 rounded-lg object-cover border border-[#4E2231]"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-xs font-bold text-rose-200">
                              {getInitials(p.nama)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#E5CDD5] tabular-nums whitespace-nowrap">
                          {p.nta}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-white">{p.nama}</div>
                          {(p.noTelepon || p.kabupaten) && (
                            <div className="text-[11px] text-[#9C7683]">
                              {[p.kabupaten, p.noTelepon].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#DFC7CF]">{p.jabatan}</td>
                        <td className="py-3 px-4 text-[#B894A1] whitespace-nowrap">{p.unit}</td>
                        <td className="py-3 px-4 text-[#F8EEF1] font-medium whitespace-nowrap">
                          {formatGenderLabel(p.gender)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#B894A1] tabular-nums whitespace-nowrap">
                          {p.masaBakti}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              p.status === 'Aktif' ? 'text-emerald-400' : 'text-[#9C7683]'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setIsEditingKtaPhoto(false);
                                setCopiedNta(false);
                                setViewingKind('pengurus');
                                setViewingPengurus(p);
                              }}
                              title="Lihat Profil & KTA"
                              aria-label={`Lihat profil ${p.nama}`}
                              className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#361320] text-rose-300 hover:text-white transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditPengurus(p)}
                              title="Edit Pengurus"
                              aria-label={`Edit ${p.nama}`}
                              className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeletePengurus(p.id)}
                              title="Hapus Pengurus"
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
        </>
      )}

      <Modal
        isOpen={pengurusModalOpen}
        title={
          editingPengurus
            ? isPembinaTab
              ? 'Edit Data Pembina'
              : 'Edit Data Pengurus'
            : isPembinaTab
              ? 'Tambah Pembina Baru'
              : 'Tambah Pengurus Baru'
        }
        onClose={() => {
          setPengurusModalOpen(false);
          setPengurusPrefill(null);
        }}
        maxWidthClass="max-w-2xl"
      >
        {pengurusModalOpen && (
          <PengurusForm
            key={
              editingPengurus
                ? `edit-${isPembinaTab ? 'pembina' : 'pengurus'}-${editingPengurus.id}`
                : `create-${isPembinaTab ? 'pembina' : 'pengurus'}-${pengurusPrefill?.nama || pengurusPrefill?.jabatan || 'new'}`
            }
            editing={editingPengurus}
            initialValues={pengurusPrefill}
            organisasiList={data.organisasi}
            hideRoleFields={isPembinaTab}
            onCancel={() => {
              setPengurusModalOpen(false);
              setPengurusPrefill(null);
            }}
            onNotify={onNotify}
            onSubmit={(payload) => {
              if (isPembinaTab) {
                if (editingPengurus) {
                  onUpdatePembina(editingPengurus.id, payload);
                } else {
                  onAddPembina(payload);
                }
              } else {
                if (editingPengurus) {
                  onUpdatePengurus(editingPengurus.id, payload);
                } else {
                  onAddPengurus(payload);
                }
              }
              setPengurusModalOpen(false);
              setPengurusPrefill(null);
            }}
          />
        )}
      </Modal>

      {/* Pop-up Detail Pengurus / Pembina & KTA Digital */}
      <Modal
        isOpen={Boolean(viewingPengurus)}
        title={viewingKind === 'pembina' ? 'Detail Pembina' : 'Detail Pengurus'}
        subtitle={
          viewingKind === 'pembina'
            ? 'Lihat detail informasi pembina'
            : 'Lihat detail informasi pengurus'
        }
        onClose={() => {
          setIsEditingKtaPhoto(false);
          setCopiedNta(false);
          setViewingPengurus(null);
        }}
        maxWidthClass="max-w-5xl"
        noBodyPadding
      >
        {viewingPengurus &&
          (() => {
            const normName = normalizePersonName(viewingPengurus.nama);
            const managedOrgs = data.organisasi.filter((o) => {
              const normOrgPembina = normalizePersonName(o.pembina || '');
              return (
                normOrgPembina &&
                (normOrgPembina === normName ||
                  normOrgPembina.includes(normName) ||
                  normName.includes(normOrgPembina))
              );
            });

            const matchedOrg =
              (viewingKind === 'pembina' ? managedOrgs[0] : undefined) ??
              data.organisasi.find((o) => {
                const unitStr = (viewingPengurus.unit ?? '').trim().toLowerCase();
                return (
                  Boolean(unitStr) &&
                  (o.nama.toLowerCase().includes(unitStr) || unitStr.includes(o.nama.toLowerCase()))
                );
              }) ??
              undefined;

            const resolvedJabatan =
              viewingPengurus.jabatan?.trim() ||
              (viewingKind === 'pembina' ? 'Pembina' : 'Pengurus');
            const resolvedOrg =
              viewingKind === 'pembina'
                ? matchedOrg?.nama ||
                  (viewingPengurus.unit && viewingPengurus.unit !== '-'
                    ? viewingPengurus.unit
                    : data.pengaturanAgenda.namaGugusDepan)
                : viewingPengurus.unit || '-';
            const resolvedSubLabel = viewingPengurus.masaBakti
              ? `Masa Bakti ${viewingPengurus.masaBakti}`
              : undefined;

            const matchedAnggota =
              viewingKind === 'pengurus'
                ? data.anggota.find(
                    (a) => a.nta.trim().toLowerCase() === viewingPengurus.nta.trim().toLowerCase()
                  )
                : undefined;
            const matchedKarier = data.partisipanKarier.filter(
              (k) => k.nta.trim().toLowerCase() === viewingPengurus.nta.trim().toLowerCase()
            );
            const matchedAgenda = data.pesertaAgenda.filter(
              (a) => a.nta.trim().toLowerCase() === viewingPengurus.nta.trim().toLowerCase()
            );

            const pembinaSatuanSummary =
              managedOrgs.length > 0
                ? managedOrgs.map((o) => o.nama).join(', ')
                : viewingPengurus.unit && viewingPengurus.unit !== '-'
                  ? viewingPengurus.unit
                  : 'Belum ditugaskan';

            const fullAddressDisplay =
              viewingPengurus.alamatLengkap ||
              [
                viewingPengurus.kelurahan,
                viewingPengurus.kecamatan,
                viewingPengurus.kabupaten,
                viewingPengurus.provinsi,
              ]
                .filter(Boolean)
                .join(', ') ||
              '-';

            const handleCopyNta = async () => {
              try {
                await navigator.clipboard.writeText(viewingPengurus.nta);
                setCopiedNta(true);
                onNotify('No. NTA disalin ke clipboard.', 'success');
                window.setTimeout(() => setCopiedNta(false), 1800);
              } catch {
                onNotify('Gagal menyalin No. NTA.', 'error');
              }
            };

            return (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr]">
                    {/* Kolom Kiri: Ringkasan Profil & Kartu Anggota */}
                    <div className="p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-[#3D1A26] bg-[#18070D]/40 space-y-5">
                      <div className="flex items-start gap-3.5">
                        {viewingPengurus.foto ? (
                          <img
                            src={viewingPengurus.foto}
                            alt={viewingPengurus.nama}
                            className="w-14 h-14 rounded-full object-cover border border-[#4E2231] shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-full bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-base font-bold text-rose-200 shrink-0">
                            {getInitials(viewingPengurus.nama)}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold uppercase tracking-tight text-white leading-snug break-words">
                            {viewingPengurus.nama}
                          </h3>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#B894A1] min-w-0">
                            <span className="truncate">
                              {viewingPengurus.email || viewingPengurus.noTelepon || resolvedOrg}
                            </span>
                            {viewingPengurus.status === 'Aktif' && (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                                aria-label="Status Aktif Terverifikasi"
                              />
                            )}
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                viewingPengurus.status === 'Aktif'
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                                  : 'bg-[#2A1019] border-[#4E2231] text-[#DFC7CF]'
                              }`}
                            >
                              {viewingPengurus.status}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-rose-950/60 border border-rose-500/40 text-rose-300 font-mono text-[11px] font-medium tabular-nums">
                              {viewingPengurus.nta}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-[#3D1A26] pt-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9C7683]">
                            <IdCard className="w-3.5 h-3.5 text-rose-300" />
                            <span>KARTU ANGGOTA</span>
                          </span>
                          <span className="text-[11px] text-[#9C7683]">KTA Digital</span>
                        </div>

                        <div className="rounded-xl border border-[#3D1A26] bg-[#14050A] p-2.5">
                          <KartuAnggotaVirtual
                            cardRef={ktaCardRef}
                            nama={viewingPengurus.nama}
                            nta={viewingPengurus.nta}
                            jabatan={viewingKind === 'pembina' ? undefined : resolvedJabatan}
                            organisasi={resolvedOrg}
                            gugusDepan={data.pengaturanAgenda.namaGugusDepan}
                            foto={viewingPengurus.foto}
                            fotoAdjust={viewingPengurus.ktaFotoAdjust}
                            isEditingPhoto={isEditingKtaPhoto}
                            onChangeFotoAdjust={handleUpdateKtaFotoAdjust}
                            orgLogo={matchedOrg?.logo}
                            qrValue={buildKtaQrUrl(viewingPengurus.nta)}
                            subLabel={resolvedSubLabel}
                          />

                          {isEditingKtaPhoto && viewingPengurus.foto && (
                            <KtaPhotoEditorPanel
                              value={viewingPengurus.ktaFotoAdjust ?? { x: 0, y: 0, scale: 1 }}
                              onChange={handleUpdateKtaFotoAdjust}
                              onDone={() => {
                                setIsEditingKtaPhoto(false);
                                onNotify('Posisi foto KTA disimpan.', 'success');
                              }}
                            />
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2 no-print">
                          <button
                            type="button"
                            onClick={() => {
                              if (!viewingPengurus.foto) {
                                onNotify(
                                  'Unggah foto terlebih dahulu untuk menggeser foto KTA.',
                                  'info'
                                );
                                return;
                              }
                              setIsEditingKtaPhoto((prev) => !prev);
                            }}
                            className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border text-[11px] font-medium transition-colors ${
                              isEditingKtaPhoto
                                ? 'border-rose-400/70 bg-gradient-to-r from-[#800020] to-[#4C0519] text-white'
                                : 'border-[#4E2231] bg-[#2A1019] hover:bg-[#361320] text-white'
                            }`}
                          >
                            <Move className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {isEditingKtaPhoto ? 'Selesai' : 'Edit Foto'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={downloadingKta}
                            onClick={async () => {
                              setDownloadingKta(true);
                              try {
                                await downloadKartuAnggotaPng({
                                  cardElement: ktaCardRef.current,
                                  nama: viewingPengurus.nama,
                                  nta: viewingPengurus.nta,
                                  jabatan: viewingKind === 'pembina' ? undefined : resolvedJabatan,
                                  organisasi: resolvedOrg,
                                  gugusDepan: data.pengaturanAgenda.namaGugusDepan,
                                  foto: viewingPengurus.foto,
                                  fotoAdjust: viewingPengurus.ktaFotoAdjust,
                                  orgLogo: matchedOrg?.logo,
                                  subLabel: resolvedSubLabel,
                                });
                                onNotify(`KTA ${viewingPengurus.nama} berhasil diunduh.`, 'success');
                              } catch {
                                onNotify('Gagal mengunduh gambar KTA.', 'error');
                              } finally {
                                setDownloadingKta(false);
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-[#4E2231] bg-[#2A1019] hover:bg-[#361320] text-white text-[11px] font-medium disabled:opacity-60 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {downloadingKta ? 'Proses...' : 'Unduh'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-white text-[11px] font-medium transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Cetak</span>
                          </button>
                        </div>

                        {onPreviewQrScan && (
                          <button
                            type="button"
                            onClick={() => onPreviewQrScan(viewingPengurus.nta)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#14050A] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white text-[11px] font-medium transition-colors no-print"
                          >
                            <QrCode className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                            <span>Pratinjau Pop-up Hasil Scan QR</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Kolom Kanan: Identitas, Data Pribadi, Alamat & Tugas */}
                    <div className="p-5 sm:p-6 space-y-5">
                      {/* Bagian: IDENTITAS */}
                      <div>
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                          IDENTITAS
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] text-[#9C7683]">No. NTA</div>
                              <div className="text-sm font-mono font-medium text-white mt-0.5 truncate tabular-nums">
                                {viewingPengurus.nta}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleCopyNta}
                              title="Salin No. NTA"
                              aria-label="Salin No. NTA"
                              className="p-1.5 rounded-md border border-[#4E2231] bg-[#2A1019] hover:bg-[#361320] text-[#DFC7CF] hover:text-white transition-colors shrink-0 no-print"
                            >
                              {copiedNta ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          {viewingKind === 'pembina' ? (
                            <>
                              <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                                <div className="text-[11px] text-[#9C7683]">Peran</div>
                                <div className="text-sm font-medium text-amber-400 mt-0.5">
                                  Pembina
                                </div>
                              </div>

                              <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                                <div className="text-[11px] text-[#9C7683]">Status Pembina</div>
                                <div className="text-sm font-medium text-white mt-0.5">
                                  {viewingPengurus.status}
                                </div>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                                <div className="text-[11px] text-[#9C7683]">Jabatan</div>
                                <div className="text-sm font-medium text-amber-400 mt-0.5 truncate">
                                  {resolvedJabatan}
                                </div>
                              </div>

                              <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                                <div className="text-[11px] text-[#9C7683]">Masa Bakti</div>
                                <div className="text-sm font-mono font-medium text-white mt-0.5 tabular-nums">
                                  {viewingPengurus.masaBakti || '-'}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Bagian: DATA PRIBADI */}
                      <div>
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                          DATA PRIBADI
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Telepon</div>
                            <div className="text-sm font-mono font-medium text-white mt-0.5 tabular-nums">
                              {viewingPengurus.noTelepon || '-'}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Jenis Kelamin</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {formatGenderLabel(viewingPengurus.gender)}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Tanggal Lahir</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {formatIndonesianDate(viewingPengurus.tanggalLahir)}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Tempat Lahir</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {viewingPengurus.kotaKelahiran || '-'}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">
                              {viewingKind === 'pembina' ? 'Satuan Binaan' : 'Organisasi'}
                            </div>
                            <div className="text-sm font-medium text-white mt-0.5 truncate">
                              {viewingKind === 'pembina' ? pembinaSatuanSummary : resolvedOrg}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">
                              {viewingKind === 'pembina' ? 'Email' : 'Status Pengurus'}
                            </div>
                            <div className="text-sm font-medium text-white mt-0.5 truncate">
                              {viewingKind === 'pembina'
                                ? viewingPengurus.email || '-'
                                : viewingPengurus.status}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bagian: ALAMAT */}
                      <div>
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                          ALAMAT
                        </h4>
                        <div className="space-y-2.5">
                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Alamat Lengkap</div>
                            <div className="text-sm font-medium text-white mt-0.5 leading-relaxed">
                              {fullAddressDisplay}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                              <div className="text-[11px] text-[#9C7683]">Provinsi</div>
                              <div className="text-sm font-medium text-white mt-0.5">
                                {viewingPengurus.provinsi || '-'}
                              </div>
                            </div>

                            <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                              <div className="text-[11px] text-[#9C7683]">Kab/Kota</div>
                              <div className="text-sm font-medium text-white mt-0.5">
                                {viewingPengurus.kabupaten || '-'}
                              </div>
                            </div>

                            <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                              <div className="text-[11px] text-[#9C7683]">Kecamatan</div>
                              <div className="text-sm font-medium text-white mt-0.5">
                                {viewingPengurus.kecamatan || '-'}
                              </div>
                            </div>

                            <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                              <div className="text-[11px] text-[#9C7683]">Kelurahan</div>
                              <div className="text-sm font-medium text-white mt-0.5">
                                {viewingPengurus.kelurahan || '-'}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bagian Bawah: Tugas Pembinaan (Pembina) / Keaktifan & Keanggotaan (Pengurus) */}
                      <div>
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                          {viewingKind === 'pembina'
                            ? 'SATUAN BINAAN & TUGAS PEMBINAAN'
                            : 'KEAKTIFAN & KEANGGOTAAN'}
                        </h4>
                        <div className="glass-modal-subcard rounded-xl border border-[#3D1A26] bg-[#14050A] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[#2A1019] border border-[#4E2231] flex items-center justify-center text-rose-300 shrink-0">
                              <Award className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              {viewingKind === 'pembina' ? (
                                <>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                        managedOrgs.length > 0
                                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                                          : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                      }`}
                                    >
                                      {managedOrgs.length > 0
                                        ? `${managedOrgs.length} Satuan Terbina`
                                        : 'Pembina Terdaftar'}
                                    </span>
                                    <span className="text-[11px] text-[#9C7683]">
                                      Non-Anggota · Pembina Gugus Depan
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#B894A1] truncate">
                                    {managedOrgs.length > 0
                                      ? managedOrgs.map((o) => `${o.nama} (${o.kode})`).join(' · ')
                                      : 'Belum ditugaskan pada organisasi di Kelola Organisasi'}
                                  </p>
                                </>
                              ) : (
                                <>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border bg-amber-500/15 border-amber-500/35 text-amber-300">
                                      Pengurus · {resolvedJabatan}
                                    </span>
                                    {matchedAnggota && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border bg-emerald-500/15 border-emerald-500/35 text-emerald-400">
                                        {matchedAnggota.golongan} {matchedAnggota.tingkatan}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#B894A1] truncate">
                                    {[
                                      `${resolvedOrg} (${viewingPengurus.masaBakti || '-'})`,
                                      `${matchedKarier.length} program SKU/TKK`,
                                      `${matchedAgenda.length} agenda kegiatan`,
                                    ].join(' · ')}
                                  </p>
                                </>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const target = viewingPengurus;
                              setIsEditingKtaPhoto(false);
                              setCopiedNta(false);
                              setViewingPengurus(null);
                              openEditPengurus(target);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#2A1019] hover:bg-[#361320] text-xs font-medium text-white transition-colors shrink-0 no-print"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>
                              {viewingKind === 'pembina' ? 'Edit Pembina' : 'Edit Pengurus'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Modal */}
                <div className="glass-modal-header shrink-0 px-6 py-3.5 bg-[#18080D] border-t border-[#3D1A26] flex items-center justify-end gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingKtaPhoto(false);
                      setCopiedNta(false);
                      setViewingPengurus(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-colors"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            );
          })()}
      </Modal>
    </div>
  );
};
