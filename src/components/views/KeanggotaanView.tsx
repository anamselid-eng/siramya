import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  IdCard,
  Loader2,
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
} from 'lucide-react';
import { IndonesiaAddressFields } from '../IndonesiaAddressFields';
import {
  Anggota,
  GenderCode,
  KtaFotoAdjust,
  SipramukaData,
  SubmenuId,
  UserPermissions,
} from '../../types/sipramuka';
import { downloadKartuAnggotaPng } from '../../utils/ktaDownload';
import { buildKtaQrUrl } from '../../utils/ktaQrUtils';
import { processUploadedPortraitPhoto } from '../../utils/removePhotoBackground';
import { KartuAnggotaVirtual } from '../KartuAnggotaVirtual';
import { KtaPhotoEditorPanel } from '../KtaPhotoEditorPanel';
import { Modal } from '../Modal';

interface KeanggotaanViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  permissions?: UserPermissions;
  onAddAnggota: (payload: Omit<Anggota, 'id'>) => void;
  onUpdateAnggota: (id: number, updates: Partial<Anggota>) => void;
  onDeleteAnggota: (id: number) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
  onPreviewQrScan?: (code: string) => void;
}

const inputClass =
  'w-full px-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#14050A] text-[#FAF2F5] placeholder:text-[#8E6774] text-sm focus:outline-none focus:border-[#C81E4B] transition-colors disabled:opacity-60 disabled:cursor-not-allowed';

const sectionCardClass = 'rounded-xl border border-[#3D1A26] bg-[#18070D] overflow-hidden';

const sectionHeaderClass = 'px-5 py-3.5 border-b border-[#331520] flex items-center gap-2.5';

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'];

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

interface AnggotaFormProps {
  editing: Anggota | null;
  pangkalanSuggestions: string[];
  ambacanaSuggestions: string[];
  onCancel: () => void;
  onSubmit: (payload: Omit<Anggota, 'id'>) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

const AnggotaForm: React.FC<AnggotaFormProps> = ({
  editing,
  pangkalanSuggestions,
  ambacanaSuggestions,
  onCancel,
  onSubmit,
  onNotify,
}) => {
  const [nta, setNta] = useState(editing?.nta ?? '');
  const [nama, setNama] = useState(editing?.nama ?? '');
  const [kotaKelahiran, setKotaKelahiran] = useState(editing?.kotaKelahiran ?? '');
  const [tanggalLahir, setTanggalLahir] = useState(editing?.tanggalLahir ?? '');
  const [gender, setGender] = useState<GenderCode>(editing?.gender ?? 'Pa');
  const [golongan, setGolongan] = useState<Anggota['golongan']>(editing?.golongan ?? 'Penegak');
  const [tingkatan, setTingkatan] = useState<Anggota['tingkatan']>(
    editing?.tingkatan ?? (editing?.golongan === 'Pandega' ? '-' : 'Bantara')
  );
  const [ambalan, setAmbalan] = useState(editing?.ambalan ?? '');
  const [pangkalan, setPangkalan] = useState(editing?.pangkalan ?? '');
  const [ambacana, setAmbacana] = useState(editing?.ambacana ?? '');

  const [provinsi, setProvinsi] = useState(editing?.provinsi ?? '');
  const [kabupaten, setKabupaten] = useState(editing?.kabupaten ?? '');
  const [kecamatan, setKecamatan] = useState(editing?.kecamatan ?? '');
  const [kelurahan, setKelurahan] = useState(editing?.kelurahan ?? '');

  const [alamatLengkap, setAlamatLengkap] = useState(editing?.alamatLengkap ?? '');
  const [status, setStatus] = useState<Anggota['status']>(editing?.status ?? 'Aktif');
  const [noTelepon, setNoTelepon] = useState(editing?.noTelepon ?? '');
  const [email, setEmail] = useState(editing?.email ?? '');
  const [rujukanNta, setRujukanNta] = useState(editing?.rujukanNta ?? '');
  const [foto, setFoto] = useState(editing?.foto ?? '');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [photoStatusLabel, setPhotoStatusLabel] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadJobRef = useRef(0);

  const processPhotoFile = async (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      onNotify('Format foto harus JPG, JPEG, PNG, WEBP, atau AVIF.', 'error');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      onNotify('Ukuran foto maksimal 3MB.', 'error');
      return;
    }

    const jobId = ++uploadJobRef.current;
    setIsProcessingPhoto(true);
    setPhotoStatusLabel('Menghapus background foto otomatis...');

    try {
      const result = await processUploadedPortraitPhoto(file, (label) => {
        if (uploadJobRef.current === jobId) {
          setPhotoStatusLabel(label);
        }
      });
      if (uploadJobRef.current !== jobId) return;
      setFoto(result.dataUrl);
      if (result.backgroundRemoved) {
        onNotify('Background foto otomatis dihapus — siap tampil rapi di KTA.', 'success');
      } else if (result.alreadyTransparent) {
        onNotify('Foto transparan siap digunakan untuk KTA.', 'success');
      } else if (result.fallbackUsed) {
        onNotify('Foto diunggah. Penghapusan background otomatis belum dapat dijalankan.', 'info');
      }
    } catch {
      if (uploadJobRef.current === jobId) {
        onNotify('Gagal memproses file foto.', 'error');
      }
    } finally {
      if (uploadJobRef.current === jobId) {
        setIsProcessingPhoto(false);
        setPhotoStatusLabel('');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isProcessingPhoto) return;
    onSubmit({
      nta: nta.trim(),
      nama: nama.trim(),
      gender,
      golongan,
      tingkatan,
      ambalan: ambalan.trim(),
      pangkalan: pangkalan.trim(),
      ambacana: ambacana.trim(),
      status,
      kotaKelahiran: kotaKelahiran.trim() || undefined,
      tanggalLahir: tanggalLahir.trim() || undefined,
      provinsi: provinsi.trim() || undefined,
      kabupaten: kabupaten.trim() || undefined,
      kecamatan: kecamatan.trim() || undefined,
      kelurahan: kelurahan.trim() || undefined,
      alamatLengkap: alamatLengkap.trim() || undefined,
      noTelepon: noTelepon.trim() || undefined,
      email: email.trim() || undefined,
      rujukanNta: rujukanNta.trim() || undefined,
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
              placeholder="Masukkan No. NTA (contoh: 09.01.045.202601)"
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
              placeholder="Contoh: Ahmad Sulaiman"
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
                placeholder="Contoh: Jakarta / Garut"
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

          <div className="pt-2 border-t border-[#331520] grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Golongan</label>
              <select
                value={golongan}
                onChange={(e) => {
                  const nextGolongan = e.target.value as Anggota['golongan'];
                  setGolongan(nextGolongan);
                  if (nextGolongan === 'Pandega') {
                    setTingkatan('-');
                  } else if (tingkatan === '-') {
                    setTingkatan('Bantara');
                  }
                }}
                className={inputClass}
              >
                <option value="Siaga">Siaga</option>
                <option value="Penggalang">Penggalang</option>
                <option value="Penegak">Penegak</option>
                <option value="Pandega">Pandega</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Tingkatan SKU
              </label>
              <select
                value={tingkatan}
                onChange={(e) => setTingkatan(e.target.value as Anggota['tingkatan'])}
                className={inputClass}
              >
                <option value="Calon">Calon</option>
                <option value="Bantara">Bantara</option>
                <option value="Laksana">Laksana</option>
                <option value="Garuda">Garuda</option>
                <option value="-">-</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Organisasi <span className="text-rose-400">*</span>
              </label>
              <input
                required
                type="text"
                value={ambalan}
                onChange={(e) => setAmbalan(e.target.value)}
                placeholder="Diponegoro / Cut Nyak Dien"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Pangkalan
              </label>
              <input
                type="text"
                list="anggota-pangkalan-options"
                value={pangkalan}
                onChange={(e) => setPangkalan(e.target.value)}
                placeholder="Contoh: SMA Negeri 1 Nusantara"
                className={inputClass}
              />
              <datalist id="anggota-pangkalan-options">
                {pangkalanSuggestions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                Ambacana
              </label>
              <input
                type="text"
                list="anggota-ambacana-options"
                value={ambacana}
                onChange={(e) => setAmbacana(e.target.value)}
                placeholder="Contoh: Ambacana Ramya Ratgata Selaawi"
                className={inputClass}
              />
              <datalist id="anggota-ambacana-options">
                {ambacanaSuggestions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
          </div>
        </div>
      </div>

      {/* Bagian 2: Alamat */}
      <div className={sectionCardClass}>
        <div className={sectionHeaderClass}>
          <MapPin className="w-4 h-4 text-rose-400 shrink-0" />
          <h3 className="text-sm font-semibold text-white">Alamat</h3>
        </div>

        <div className="p-5 space-y-4">
          <IndonesiaAddressFields
            provinsi={provinsi}
            kabupaten={kabupaten}
            kecamatan={kecamatan}
            kelurahan={kelurahan}
            onChange={(next) => {
              setProvinsi(next.provinsi);
              setKabupaten(next.kabupaten);
              setKecamatan(next.kecamatan);
              setKelurahan(next.kelurahan);
            }}
            inputClass={inputClass}
            layout="stacked"
          />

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
              Status Keanggotaan <span className="text-rose-400">*</span>
            </span>
            <div className="flex flex-wrap items-center gap-6">
              {(['Aktif', 'Cuti', 'Alumni'] as const).map((opt) => (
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
              Disarankan nomor Indonesia (+62) untuk koordinasi kegiatan & undangan WhatsApp
            </p>
          </div>

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <label className="text-xs font-medium text-[#E5CDD5]">Email</label>
              <span className="text-[11px] text-[#9C7683]">
                Digunakan untuk pengiriman kartu anggota & informasi kegiatan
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
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <label className="text-xs font-medium text-[#E5CDD5]">
                No. NTA Pembina / Rujukan
              </label>
              <span className="text-[11px] text-[#9C7683]">
                Masukkan No. NTA pembina atau anggota yang mereferensikan (jika ada).
              </span>
            </div>
            <input
              type="text"
              value={rujukanNta}
              onChange={(e) => setRujukanNta(e.target.value)}
              placeholder="Contoh: 09.01.001.0150"
              className={`${inputClass} font-mono`}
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

            {isProcessingPhoto ? (
              <div className="rounded-xl border border-[#4E2231] bg-[#14050A] p-6 flex flex-col items-center justify-center text-center gap-2.5">
                <div className="w-11 h-11 rounded-full bg-[#361320] border border-[#7A233E] flex items-center justify-center text-rose-200">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
                <div className="text-xs font-semibold text-white">
                  {photoStatusLabel || 'Menghapus background foto otomatis...'}
                </div>
                <p className="text-[11px] text-[#B894A1] max-w-xs">
                  Memproses foto tanpa mengubah wajah, seragam, atau proporsi objek agar rapi di KTA.
                </p>
              </div>
            ) : foto ? (
              <div className="rounded-xl border border-[#4E2231] bg-[#14050A] p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-24 h-24 rounded-lg border border-[#4E2231] bg-[#1D0B12] bg-[radial-gradient(#4E2231_1px,transparent_1px)] [background-size:10px_10px] overflow-hidden shrink-0 flex items-end justify-center">
                  <img
                    src={foto}
                    alt={`Preview foto ${nama || 'anggota'}`}
                    className="w-full h-full object-contain object-bottom"
                  />
                </div>
                <div className="flex-1 text-center sm:text-left space-y-2">
                  <div className="text-xs font-semibold text-white">
                    Foto Anggota Terpasang (Tanpa Background)
                  </div>
                  <p className="text-[11px] text-[#B894A1]">
                    Background otomatis dihapus tanpa mengubah objek agar KTA terlihat rapi.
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
                  void processPhotoFile(e.dataTransfer.files?.[0]);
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
                <div className="text-sm font-medium text-white">Foto Anggota</div>
                <div className="text-xs text-[#DFC7CF] mt-1">Klik atau seret file ke sini</div>
                <div className="text-[11px] text-[#9C7683] mt-2">
                  JPG, JPEG, PNG, WEBP, AVIF · Maks. 3MB · Background dihapus otomatis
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
          disabled={isProcessingPhoto}
          className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold"
        >
          {isProcessingPhoto ? 'Memproses Foto...' : 'Simpan Anggota'}
        </button>
      </div>
    </form>
  );
};

export const KeanggotaanView: React.FC<KeanggotaanViewProps> = ({
  data,
  permissions = { canCreate: true, canEdit: true, canDelete: true },
  onAddAnggota,
  onUpdateAnggota,
  onDeleteAnggota,
  onNotify,
  onPreviewQrScan,
}) => {
  const { canCreate, canEdit, canDelete } = permissions;
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'Semua' | GenderCode>('Semua');
  const [ambalanFilter, setAmbalanFilter] = useState<string>('Semua');
  const [tingkatanFilter, setTingkatanFilter] = useState<string>('Semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Anggota | null>(null);
  const [viewingAnggota, setViewingAnggota] = useState<Anggota | null>(null);
  const [isEditingKtaPhoto, setIsEditingKtaPhoto] = useState(false);
  const [downloadingKta, setDownloadingKta] = useState(false);
  const [copiedNta, setCopiedNta] = useState(false);
  const ktaCardRef = useRef<HTMLDivElement | null>(null);

  const handleUpdateKtaFotoAdjust = (next: KtaFotoAdjust) => {
    if (!viewingAnggota) return;
    setViewingAnggota((prev) => (prev ? { ...prev, ktaFotoAdjust: next } : null));
    onUpdateAnggota(viewingAnggota.id, { ktaFotoAdjust: next });
  };

  const ambalanOptions = useMemo(() => {
    const set = new Set<string>();
    data.organisasi.forEach((o) => {
      const cleaned = o.nama.replace(/^Ambalan\s+/i, '').trim();
      if (cleaned) set.add(cleaned);
    });
    data.anggota.forEach((a) => {
      if (a.ambalan.trim()) set.add(a.ambalan.trim());
    });
    return Array.from(set);
  }, [data.organisasi, data.anggota]);

  const pangkalanSuggestions = useMemo(() => {
    const set = new Set<string>();
    data.organisasi.forEach((o) => {
      if (o.pangkalan?.trim()) set.add(o.pangkalan.trim());
    });
    data.anggota.forEach((a) => {
      if (a.pangkalan?.trim()) set.add(a.pangkalan.trim());
    });
    return Array.from(set);
  }, [data.organisasi, data.anggota]);

  const ambacanaSuggestions = useMemo(() => {
    const set = new Set<string>();
    data.organisasi.forEach((o) => {
      const isAmbalanOrRacana = o.jenis.startsWith('Ambalan') || o.jenis.startsWith('Racana');
      if (!isAmbalanOrRacana && o.nama.trim()) {
        set.add(o.nama.trim());
      }
    });
    data.anggota.forEach((a) => {
      if (a.ambacana?.trim()) set.add(a.ambacana.trim());
    });
    return Array.from(set);
  }, [data.organisasi, data.anggota]);

  const filteredAnggota = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.anggota.filter((a) => {
      const matchGender = genderFilter === 'Semua' || a.gender === genderFilter;
      const matchTingkatan = tingkatanFilter === 'Semua' || a.tingkatan === tingkatanFilter;
      const matchAmbalan =
        ambalanFilter === 'Semua' ||
        a.ambalan.toLowerCase().includes(ambalanFilter.toLowerCase()) ||
        ambalanFilter.toLowerCase().includes(a.ambalan.toLowerCase());
      const matchQuery =
        !q ||
        a.nama.toLowerCase().includes(q) ||
        a.nta.toLowerCase().includes(q) ||
        a.ambalan.toLowerCase().includes(q) ||
        (a.pangkalan ?? '').toLowerCase().includes(q) ||
        (a.ambacana ?? '').toLowerCase().includes(q) ||
        (a.kabupaten ?? '').toLowerCase().includes(q);
      return matchGender && matchTingkatan && matchAmbalan && matchQuery;
    });
  }, [data.anggota, search, genderFilter, ambalanFilter, tingkatanFilter]);

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (anggota: Anggota) => {
    setEditing(anggota);
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari No. NTA, nama anggota, organisasi, pangkalan, atau ambacana..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#16070C] border border-[#3D1A26] rounded-lg">
            {(
              [
                { value: 'Semua', label: 'Semua' },
                { value: 'Pa', label: 'Laki-laki' },
                { value: 'Pi', label: 'Perempuan' },
              ] as const
            ).map((g) => (
              <button
                key={g.value}
                type="button"
                onClick={() => setGenderFilter(g.value)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  genderFilter === g.value
                    ? 'bg-[#361320] text-white'
                    : 'text-[#B894A1] hover:text-[#F8EEF1]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <select
            value={ambalanFilter}
            onChange={(e) => setAmbalanFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
            aria-label="Filter ambalan"
          >
            <option value="Semua">Semua Organisasi</option>
            {ambalanOptions.map((amb) => (
              <option key={amb} value={amb}>
                {amb}
              </option>
            ))}
          </select>

          <select
            value={tingkatanFilter}
            onChange={(e) => setTingkatanFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
            aria-label="Filter tingkatan"
          >
            <option value="Semua">Semua Tingkatan</option>
            <option value="Calon">Calon</option>
            <option value="Bantara">Bantara</option>
            <option value="Laksana">Laksana</option>
            <option value="Garuda">Garuda</option>
            <option value="-">-</option>
          </select>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Anggota</span>
          </button>
        )}
      </div>

      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
        {filteredAnggota.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#B894A1]">Tidak ada data anggota yang sesuai pencarian.</p>
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
              >
                Daftarkan Anggota Baru
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#16070C] border-b border-[#3D1A26] text-xs font-semibold text-[#B894A1]">
                  <th className="py-3 px-4">No. NTA</th>
                  <th className="py-3 px-4">Nama Anggota</th>
                  <th className="py-3 px-4">Jenis Kelamin</th>
                  <th className="py-3 px-4">Golongan</th>
                  <th className="py-3 px-4">Tingkatan</th>
                  <th className="py-3 px-4">Organisasi</th>
                  <th className="py-3 px-4">Pangkalan</th>
                  <th className="py-3 px-4">Ambacana</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#331520]">
                {filteredAnggota.map((a) => (
                  <tr key={a.id} className="hover:bg-[#2A1019] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#E5CDD5] tabular-nums whitespace-nowrap">
                      {a.nta}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        {a.foto ? (
                          <img
                            src={a.foto}
                            alt={a.nama}
                            className="w-8 h-8 rounded-lg object-cover object-top bg-[#2D101B] border border-[#4E2231] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-[11px] font-bold text-rose-200 shrink-0">
                            {getInitials(a.nama)}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-white">{a.nama}</div>
                          {(a.noTelepon || a.kabupaten) && (
                            <div className="text-[11px] text-[#9C7683]">
                              {[a.kabupaten, a.noTelepon].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#F8EEF1] whitespace-nowrap">
                      {formatGenderLabel(a.gender)}
                    </td>
                    <td className="py-3 px-4 text-[#B894A1] whitespace-nowrap">{a.golongan}</td>
                    <td className="py-3 px-4 font-medium text-amber-400 whitespace-nowrap">
                      {a.tingkatan}
                    </td>
                    <td className="py-3 px-4 text-[#DFC7CF] whitespace-nowrap">{a.ambalan}</td>
                    <td className="py-3 px-4 text-[#DFC7CF] whitespace-nowrap">
                      {a.pangkalan || '-'}
                    </td>
                    <td className="py-3 px-4 text-[#DFC7CF] whitespace-nowrap">
                      {a.ambacana || '-'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          a.status === 'Aktif' ? 'text-emerald-400' : 'text-[#9C7683]'
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingKtaPhoto(false);
                            setViewingAnggota(a);
                          }}
                          title="Lihat Profil Anggota"
                          aria-label={`Lihat profil ${a.nama}`}
                          className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#361320] text-rose-300 hover:text-white transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(a)}
                            title="Edit Anggota"
                            aria-label={`Edit ${a.nama}`}
                            className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteAnggota(a.id)}
                            title="Hapus Anggota"
                            aria-label={`Hapus ${a.nama}`}
                            className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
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
        isOpen={modalOpen}
        title={editing ? 'Edit Data Anggota' : 'Tambah Anggota Pramuka'}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        {modalOpen && (
          <AnggotaForm
            key={editing ? `edit-${editing.id}` : 'create'}
            editing={editing}
            pangkalanSuggestions={pangkalanSuggestions}
            ambacanaSuggestions={ambacanaSuggestions}
            onCancel={() => setModalOpen(false)}
            onNotify={onNotify}
            onSubmit={(payload) => {
              if (editing) {
                onUpdateAnggota(editing.id, payload);
              } else {
                onAddAnggota(payload);
              }
              setModalOpen(false);
            }}
          />
        )}
      </Modal>

      {/* Pop-up Detail Anggota & KTA Digital */}
      <Modal
        isOpen={Boolean(viewingAnggota)}
        title="Detail Anggota"
        subtitle="Lihat detail informasi anggota"
        onClose={() => {
          setIsEditingKtaPhoto(false);
          setCopiedNta(false);
          setViewingAnggota(null);
        }}
        maxWidthClass="max-w-5xl"
        noBodyPadding
      >
        {viewingAnggota &&
          (() => {
            const matchedPengurus = data.pengurus.find(
              (p) => p.nta.trim().toLowerCase() === viewingAnggota.nta.trim().toLowerCase()
            );
            const matchedKarier = data.partisipanKarier.filter(
              (k) => k.nta.trim().toLowerCase() === viewingAnggota.nta.trim().toLowerCase()
            );
            const matchedAgenda = data.pesertaAgenda.filter(
              (a) => a.nta.trim().toLowerCase() === viewingAnggota.nta.trim().toLowerCase()
            );
            const matchedOrgLogo = viewingAnggota.ambalan.trim()
              ? data.organisasi.find(
                  (o) =>
                    o.nama.toLowerCase().includes(viewingAnggota.ambalan.trim().toLowerCase()) ||
                    viewingAnggota.ambalan.trim().toLowerCase().includes(o.nama.toLowerCase())
                )?.logo
              : undefined;
            const ktaOrganisasi = viewingAnggota.ambalan.trim()
              ? /^ambalan\b/i.test(viewingAnggota.ambalan.trim())
                ? viewingAnggota.ambalan.trim()
                : `Ambalan ${viewingAnggota.ambalan.trim()}`
              : data.pengaturanAgenda.namaGugusDepan;
            const fullAddressDisplay =
              viewingAnggota.alamatLengkap ||
              [
                viewingAnggota.kelurahan,
                viewingAnggota.kecamatan,
                viewingAnggota.kabupaten,
                viewingAnggota.provinsi,
              ]
                .filter(Boolean)
                .join(', ') ||
              '-';

            const handleCopyNta = async () => {
              try {
                await navigator.clipboard.writeText(viewingAnggota.nta);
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
                        {viewingAnggota.foto ? (
                          <img
                            src={viewingAnggota.foto}
                            alt={viewingAnggota.nama}
                            className="w-14 h-14 rounded-full object-cover object-top bg-[#2D101B] border border-[#4E2231] shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-full bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-base font-bold text-rose-200 shrink-0">
                            {getInitials(viewingAnggota.nama)}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold uppercase tracking-tight text-white leading-snug break-words">
                            {viewingAnggota.nama}
                          </h3>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#B894A1] min-w-0">
                            <span className="truncate">
                              {viewingAnggota.email || viewingAnggota.noTelepon || ktaOrganisasi}
                            </span>
                            {viewingAnggota.status === 'Aktif' && (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                                aria-label="Anggota Aktif Terverifikasi"
                              />
                            )}
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                viewingAnggota.status === 'Aktif'
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                                  : viewingAnggota.status === 'Cuti'
                                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                    : 'bg-[#2A1019] border-[#4E2231] text-[#DFC7CF]'
                              }`}
                            >
                              {viewingAnggota.status}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-rose-950/60 border border-rose-500/40 text-rose-300 font-mono text-[11px] font-medium tabular-nums">
                              {viewingAnggota.nta}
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
                            nama={viewingAnggota.nama}
                            nta={viewingAnggota.nta}
                            organisasi={ktaOrganisasi}
                            gugusDepan={data.pengaturanAgenda.namaGugusDepan}
                            foto={viewingAnggota.foto}
                            fotoAdjust={viewingAnggota.ktaFotoAdjust}
                            isEditingPhoto={isEditingKtaPhoto}
                            onChangeFotoAdjust={handleUpdateKtaFotoAdjust}
                            orgLogo={matchedOrgLogo}
                            qrValue={buildKtaQrUrl(viewingAnggota.nta)}
                          />

                          {isEditingKtaPhoto && viewingAnggota.foto && (
                            <KtaPhotoEditorPanel
                              value={viewingAnggota.ktaFotoAdjust ?? { x: 0, y: 0, scale: 1 }}
                              onChange={handleUpdateKtaFotoAdjust}
                              onDone={() => {
                                setIsEditingKtaPhoto(false);
                                onNotify('Posisi foto KTA disimpan.', 'success');
                              }}
                            />
                          )}
                        </div>

                        <div className={`grid ${canEdit ? 'grid-cols-3' : 'grid-cols-2'} gap-2 no-print`}>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!viewingAnggota.foto) {
                                  onNotify(
                                    'Unggah foto anggota terlebih dahulu untuk menggeser foto KTA.',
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
                          )}

                          <button
                            type="button"
                            disabled={downloadingKta}
                            onClick={async () => {
                              setDownloadingKta(true);
                              try {
                                await downloadKartuAnggotaPng({
                                  cardElement: ktaCardRef.current,
                                  nama: viewingAnggota.nama,
                                  nta: viewingAnggota.nta,
                                  organisasi: ktaOrganisasi,
                                  gugusDepan: data.pengaturanAgenda.namaGugusDepan,
                                  foto: viewingAnggota.foto,
                                  fotoAdjust: viewingAnggota.ktaFotoAdjust,
                                  orgLogo: matchedOrgLogo,
                                });
                                onNotify(`KTA ${viewingAnggota.nama} berhasil diunduh.`, 'success');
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
                            onClick={() => onPreviewQrScan(viewingAnggota.nta)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#14050A] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white text-[11px] font-medium transition-colors no-print"
                          >
                            <QrCode className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                            <span>Pratinjau Pop-up Hasil Scan QR</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Kolom Kanan: Identitas, Data Pribadi, Alamat & Keaktifan */}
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
                                {viewingAnggota.nta}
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

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Golongan</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {viewingAnggota.golongan}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Tingkatan SKU</div>
                            <div className="text-sm font-medium text-amber-400 mt-0.5">
                              {viewingAnggota.tingkatan}
                            </div>
                          </div>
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
                              {viewingAnggota.noTelepon || '-'}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Jenis Kelamin</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {formatGenderLabel(viewingAnggota.gender)}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Tanggal Lahir</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {formatIndonesianDate(viewingAnggota.tanggalLahir)}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Tempat Lahir</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {viewingAnggota.kotaKelahiran || '-'}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Ambalan / Satuan</div>
                            <div className="text-sm font-medium text-white mt-0.5 truncate">
                              {viewingAnggota.ambalan || '-'}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Pangkalan</div>
                            <div className="text-sm font-medium text-white mt-0.5 truncate">
                              {viewingAnggota.pangkalan || '-'}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Ambacana</div>
                            <div className="text-sm font-medium text-white mt-0.5 truncate">
                              {viewingAnggota.ambacana || '-'}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#9C7683]">Status Keanggotaan</div>
                            <div className="text-sm font-medium text-white mt-0.5">
                              {viewingAnggota.status}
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
                                {viewingAnggota.provinsi || '-'}
                              </div>
                            </div>

                            <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                              <div className="text-[11px] text-[#9C7683]">Kab/Kota</div>
                              <div className="text-sm font-medium text-white mt-0.5">
                                {viewingAnggota.kabupaten || '-'}
                              </div>
                            </div>

                            <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                              <div className="text-[11px] text-[#9C7683]">Kecamatan</div>
                              <div className="text-sm font-medium text-white mt-0.5">
                                {viewingAnggota.kecamatan || '-'}
                              </div>
                            </div>

                            <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                              <div className="text-[11px] text-[#9C7683]">Kelurahan</div>
                              <div className="text-sm font-medium text-white mt-0.5">
                                {viewingAnggota.kelurahan || '-'}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bagian: KEAKTIFAN & KEPENGURUSAN */}
                      <div>
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                          KEAKTIFAN & KEPENGURUSAN
                        </h4>
                        <div className="glass-modal-subcard rounded-xl border border-[#3D1A26] bg-[#14050A] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[#2A1019] border border-[#4E2231] flex items-center justify-center text-rose-300 shrink-0">
                              <Award className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                    matchedPengurus
                                      ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                                  }`}
                                >
                                  {matchedPengurus
                                    ? `Pengurus · ${matchedPengurus.jabatan}`
                                    : 'Anggota Terdaftar'}
                                </span>
                                {viewingAnggota.rujukanNta && (
                                  <span className="text-[11px] font-mono text-[#9C7683]">
                                    Rujukan: {viewingAnggota.rujukanNta}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#B894A1] truncate">
                                {[
                                  matchedPengurus
                                    ? `${matchedPengurus.unit} (${matchedPengurus.masaBakti})`
                                    : ktaOrganisasi,
                                  `${matchedKarier.length} program SKU/TKK`,
                                  `${matchedAgenda.length} agenda kegiatan`,
                                ].join(' · ')}
                              </p>
                            </div>
                          </div>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                const target = viewingAnggota;
                                setIsEditingKtaPhoto(false);
                                setCopiedNta(false);
                                setViewingAnggota(null);
                                openEdit(target);
                              }}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#2A1019] hover:bg-[#361320] text-xs font-medium text-white transition-colors shrink-0 no-print"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit Anggota</span>
                            </button>
                          )}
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
                      setViewingAnggota(null);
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
