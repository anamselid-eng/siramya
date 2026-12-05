import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  ChevronDown,
  Eye,
  Flag,
  Layers,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { INDONESIA_PROVINCES } from '../../data/indonesiaRegions';
import {
  Anggota,
  AnggotaPasbara,
  GenderCode,
  Organisasi,
  PasbaraAngkatan,
  Pembina,
  Pengurus,
  SipramukaData,
  SubmenuId,
  UserPermissions,
} from '../../types/sipramuka';
import { Modal } from '../Modal';

interface OrganisasiViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  permissions?: UserPermissions;
  onAddOrganisasi: (payload: Omit<Organisasi, 'id'>) => void;
  onUpdateOrganisasi: (id: number, updates: Partial<Organisasi>) => void;
  onDeleteOrganisasi: (id: number) => void;
  onAddPengurus: (payload: Omit<Pengurus, 'id'>) => void;
  onAddPasbaraAngkatan: (payload: Omit<PasbaraAngkatan, 'id'>) => void;
  onUpdatePasbaraAngkatan: (id: number, updates: Partial<PasbaraAngkatan>) => void;
  onDeletePasbaraAngkatan: (id: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const inputClass =
  'w-full px-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#14050A] text-[#FAF2F5] placeholder:text-[#8E6774] text-sm focus:outline-none focus:border-[#C81E4B] transition-colors disabled:opacity-60 disabled:cursor-not-allowed';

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

function normalizePersonName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(kak|dr\.|h\.|hj\.|ust\.|iptu)\s+/gi, '')
    .split(',')[0]
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getOrgTypeShortCode(jenis: Organisasi['jenis']): string {
  switch (jenis) {
    case 'Ambacana':
      return 'AMBC';
    case 'Ambalan (Pa)':
    case 'Ambalan (Pi)':
      return 'AMB';
    case 'Racana (Pa)':
    case 'Racana (Pi)':
      return 'RCN';
    case 'Satuan Karya (Saka)':
      return 'SAKA';
    case 'Satuan Komunitas (Sako)':
      return 'SAKO';
    default:
      return 'UNIT';
  }
}

type OrganisasiTabId = 'informasi' | 'pengurus';

interface OrganisasiFormProps {
  editing: Organisasi | null;
  defaultJenis: Organisasi['jenis'];
  anggotaList: Anggota[];
  pengurusList: Pengurus[];
  pembinaList: Pembina[];
  organisasiList: Organisasi[];
  defaultGugusDepan: string;
  canAddPengurus?: boolean;
  onAddPengurus: (payload: Omit<Pengurus, 'id'>) => void;
  onCancel: () => void;
  onSubmit: (payload: Omit<Organisasi, 'id'>) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const OrganisasiForm: React.FC<OrganisasiFormProps> = ({
  editing,
  defaultJenis,
  anggotaList,
  pengurusList,
  pembinaList,
  organisasiList,
  defaultGugusDepan,
  canAddPengurus = true,
  onAddPengurus,
  onCancel,
  onSubmit,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<OrganisasiTabId>('informasi');

  const [kode, setKode] = useState(editing?.kode ?? '');
  const [nama, setNama] = useState(editing?.nama ?? '');
  const [jenis, setJenis] = useState<Organisasi['jenis']>(editing?.jenis ?? defaultJenis);
  const [pangkalan, setPangkalan] = useState(editing?.pangkalan ?? defaultGugusDepan ?? '');
  const [ketua, setKetua] = useState(editing?.ketua ?? '');
  const [jumlahAnggota, setJumlahAnggota] = useState<string>(
    editing?.jumlahAnggota !== undefined ? String(editing.jumlahAnggota) : '0'
  );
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

  const registeredNtas = useMemo(
    () => new Set(matchingPengurus.map((p) => p.nta.trim().toLowerCase())),
    [matchingPengurus]
  );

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
    const targetUnit =
      nama.trim() || editing?.nama || defaultGugusDepan || selectedAnggota.ambalan;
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
      kode.trim() || `${getOrgTypeShortCode(jenis)}-${String(Date.now()).slice(-4)}`;

    onSubmit({
      kode: fallbackKode,
      nama: nama.trim(),
      jenis,
      provinsi: provinsi.trim() || undefined,
      kabupaten: kabupaten.trim() || undefined,
      email: email.trim() || undefined,
      telepon: telepon.trim() || undefined,
      alamat: alamat.trim() || undefined,
      pangkalan: pangkalan.trim() || defaultGugusDepan || '-',
      jumlahAnggota: Math.max(0, Number(jumlahAnggota) || 0),
      pembina: pembina.trim() || '-',
      ketua: ketua.trim() || undefined,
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
                {kode.trim() || 'Kode belum diisi'} · {jenis}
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

        {/* Tab Navigation */}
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
            <span className="text-[11px] font-mono text-[#B894A1] tabular-nums">
              ({matchingPengurus.length})
            </span>
          </button>
        </div>

        {activeTab === 'informasi' && (
          <div className="space-y-6">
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
                    placeholder="Contoh: Ambacana / Ambalan / Racana"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Kode</label>
                  <input
                    type="text"
                    value={kode}
                    onChange={(e) => setKode(e.target.value)}
                    placeholder="Contoh: 01.045 / AMB-01"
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
                    <option value="Ambacana">Ambacana</option>
                    <option value="Ambalan (Pa)">Ambalan (Pa)</option>
                    <option value="Ambalan (Pi)">Ambalan (Pi)</option>
                    <option value="Racana (Pa)">Racana (Pa)</option>
                    <option value="Racana (Pi)">Racana (Pi)</option>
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
                        ? 'Belum ada data pembina di submenu Kelola Pembina'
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

                <div>
                  <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                    Pangkalan / Gugus Depan
                  </label>
                  <input
                    type="text"
                    value={pangkalan}
                    onChange={(e) => setPangkalan(e.target.value)}
                    placeholder="Contoh: SMA Negeri 1 Nusantara"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                      Ketua / Pradana
                    </label>
                    <input
                      type="text"
                      value={ketua}
                      onChange={(e) => setKetua(e.target.value)}
                      placeholder="Nama ketua"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">
                      Jml. Anggota
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={jumlahAnggota}
                      onChange={(e) => setJumlahAnggota(e.target.value)}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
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
                    Provinsi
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
                      Kabupaten/Kota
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

              {canAddPengurus && (
                <button
                  type="button"
                  onClick={() => setShowAddPengurus((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showAddPengurus ? 'Tutup Pilihan' : 'Tambah Pengurus'}</span>
                </button>
              )}
            </div>

            {canAddPengurus && showAddPengurus && (
              <div className="glass-modal-subcard rounded-xl border border-[#4E2231] bg-[#18070D] p-4 space-y-3.5">
                <div>
                  <h5 className="text-xs font-semibold text-white">
                    Pilih Anggota dari Kelola Anggota
                  </h5>
                  <p className="text-[11px] text-[#B894A1] mt-0.5">
                    Biodata, NTA, dan foto anggota akan disinkronkan menjadi pengurus organisasi ini.
                  </p>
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
                      Tidak ada anggota yang sesuai pencarian.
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
                            <span className="text-[11px] font-medium text-[#B894A1] shrink-0">
                              Sudah Terdaftar
                            </span>
                          ) : isSelected ? (
                            <span className="text-[11px] font-semibold text-emerald-400 shrink-0">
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
                  Klik &ldquo;Tambah Pengurus&rdquo; untuk menambahkan pengurus dari Kelola Anggota.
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
                      className={`text-xs font-semibold shrink-0 ${
                        p.status === 'Aktif' ? 'text-emerald-400' : 'text-[#B894A1]'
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

      {/* Footer */}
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

export const OrganisasiView: React.FC<OrganisasiViewProps> = ({
  activeSubmenu,
  data,
  permissions = { canCreate: true, canEdit: true, canDelete: true },
  onAddOrganisasi,
  onUpdateOrganisasi,
  onDeleteOrganisasi,
  onAddPengurus,
  onAddPasbaraAngkatan,
  onUpdatePasbaraAngkatan,
  onDeletePasbaraAngkatan,
  onNotify,
}) => {
  const { canCreate, canEdit, canDelete } = permissions;
  const currentTab: 'ambacana' | 'ambalan-racana' | 'pasbara-14' =
    activeSubmenu === 'ambacana'
      ? 'ambacana'
      : activeSubmenu === 'pasbara-14'
        ? 'pasbara-14'
        : 'ambalan-racana';

  // Confirm delete modal
  const [deleteTarget, setDeleteTarget] = useState<{
    title: string;
    label: string;
    onConfirm: () => void;
  } | null>(null);

  // ==================== AMBACANA & AMBALAN-RACANA STATE ====================
  const [orgSearch, setOrgSearch] = useState('');
  const [orgJenisFilter, setOrgJenisFilter] = useState<string>('Semua');
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organisasi | null>(null);
  const [viewingOrg, setViewingOrg] = useState<Organisasi | null>(null);

  const ambacanaList = useMemo(
    () =>
      data.organisasi.filter(
        (o) => o.jenis === 'Ambacana' || o.nama.toLowerCase().includes('ambacana')
      ),
    [data.organisasi]
  );

  const ambalanRacanaList = useMemo(
    () =>
      data.organisasi.filter(
        (o) => o.jenis !== 'Ambacana' && !o.nama.toLowerCase().includes('ambacana')
      ),
    [data.organisasi]
  );

  const filteredOrgs = useMemo(() => {
    const base = currentTab === 'ambacana' ? ambacanaList : ambalanRacanaList;
    const q = orgSearch.trim().toLowerCase();
    return base.filter((o) => {
      const matchJenis =
        currentTab === 'ambacana' || orgJenisFilter === 'Semua' || o.jenis === orgJenisFilter;
      const matchQuery =
        !q ||
        o.nama.toLowerCase().includes(q) ||
        o.kode.toLowerCase().includes(q) ||
        o.pangkalan.toLowerCase().includes(q) ||
        o.pembina.toLowerCase().includes(q) ||
        (o.ketua ?? '').toLowerCase().includes(q);
      return matchJenis && matchQuery;
    });
  }, [currentTab, ambacanaList, ambalanRacanaList, orgSearch, orgJenisFilter]);

  const orgStats = useMemo(() => {
    if (currentTab === 'ambacana') {
      const totalUnit = ambacanaList.length;
      const totalAnggota = ambacanaList.reduce((sum, o) => sum + (o.jumlahAnggota || 0), 0);
      const denganPembina = ambacanaList.filter(
        (o) => o.pembina && o.pembina.trim() !== '-'
      ).length;
      return { totalUnit, totalAnggota, denganPembina };
    }
    const totalSatuan = ambalanRacanaList.length;
    const ambalanCount = ambalanRacanaList.filter((o) => o.jenis.startsWith('Ambalan')).length;
    const racanaCount = ambalanRacanaList.filter((o) => o.jenis.startsWith('Racana')).length;
    const lainnyaCount = totalSatuan - ambalanCount - racanaCount;
    return { totalSatuan, ambalanCount, racanaCount, lainnyaCount };
  }, [currentTab, ambacanaList, ambalanRacanaList]);

  // ==================== PASBARA 14 STATE ====================
  const [pasbaraSearch, setPasbaraSearch] = useState('');
  const [pasbaraStatusFilter, setPasbaraStatusFilter] = useState<'Semua' | 'Aktif' | 'Alumni'>(
    'Semua'
  );
  const [expandedAngkatanIds, setExpandedAngkatanIds] = useState<Record<number, boolean>>({});
  const [angkatanModalOpen, setAngkatanModalOpen] = useState(false);
  const [editingAngkatan, setEditingAngkatan] = useState<PasbaraAngkatan | null>(null);
  const [angkatanModalTab, setAngkatanModalTab] = useState<'informasi' | 'pasukan'>('informasi');
  const [panitiaModalOpen, setPanitiaModalOpen] = useState(false);
  const [panitiaNama, setPanitiaNama] = useState('');
  const [panitiaJabatan, setPanitiaJabatan] = useState('Panitia Pelaksana');
  const [panitiaTelepon, setPanitiaTelepon] = useState('');

  const [memberModalState, setMemberModalState] = useState<{
    angkatanId: number;
    angkatanLabel: string;
    editingMember: AnggotaPasbara | null;
  } | null>(null);
  const [memberNama, setMemberNama] = useState('');
  const [memberNta, setMemberNta] = useState('');
  const [memberGender, setMemberGender] = useState<GenderCode>('Pa');
  const [memberJabatan, setMemberJabatan] = useState('');
  const [memberTelepon, setMemberTelepon] = useState('');
  const [memberStatus, setMemberStatus] = useState<AnggotaPasbara['status']>('Aktif');
  const [memberFoto, setMemberFoto] = useState<string | undefined>(undefined);

  const angkatanList = useMemo(() => {
    return [...(data.pasbaraAngkatan ?? [])].sort((a, b) =>
      b.tahunMasuk.localeCompare(a.tahunMasuk)
    );
  }, [data.pasbaraAngkatan]);

  const filteredAngkatan = useMemo(() => {
    const q = pasbaraSearch.trim().toLowerCase();
    return angkatanList.filter((ang) => {
      const matchStatus = pasbaraStatusFilter === 'Semua' || ang.status === pasbaraStatusFilter;
      if (!matchStatus) return false;
      if (!q) return true;
      const memberList = Array.isArray(ang.anggota) ? ang.anggota : [];
      return (
        ang.namaAngkatan.toLowerCase().includes(q) ||
        ang.tahunMasuk.toLowerCase().includes(q) ||
        (ang.pembina ?? '').toLowerCase().includes(q) ||
        (ang.komandan ?? '').toLowerCase().includes(q) ||
        memberList.some(
          (m) =>
            m.nama.toLowerCase().includes(q) ||
            (m.nta ?? '').toLowerCase().includes(q) ||
            (m.jabatan ?? '').toLowerCase().includes(q)
        )
      );
    });
  }, [angkatanList, pasbaraSearch, pasbaraStatusFilter]);

  const pasbaraStats = useMemo(() => {
    const totalAngkatan = angkatanList.length;
    const aktifAngkatan = angkatanList.filter((a) => a.status === 'Aktif').length;
    let totalAnggota = 0;
    let totalPa = 0;
    let totalPi = 0;
    angkatanList.forEach((a) => {
      const list = Array.isArray(a.anggota) ? a.anggota : [];
      totalAnggota += list.length;
      list.forEach((m) => {
        if (m.gender === 'Pi') totalPi += 1;
        else totalPa += 1;
      });
    });
    return { totalAngkatan, aktifAngkatan, totalAnggota, totalPa, totalPi };
  }, [angkatanList]);

  const toggleAngkatanExpand = (id: number, defaultExpanded: boolean) => {
    setExpandedAngkatanIds((prev) => {
      const current = prev[id] !== undefined ? prev[id] : defaultExpanded;
      return { ...prev, [id]: !current };
    });
  };

  const openAddMemberModal = (angkatan: PasbaraAngkatan) => {
    setMemberModalState({
      angkatanId: angkatan.id,
      angkatanLabel: angkatan.namaAngkatan,
      editingMember: null,
    });
    setMemberNama('');
    setMemberNta('');
    setMemberGender('Pa');
    setMemberJabatan('');
    setMemberTelepon('');
    setMemberStatus(angkatan.status === 'Alumni' ? 'Alumni' : 'Aktif');
    setMemberFoto(undefined);
  };

  const openEditMemberModal = (angkatan: PasbaraAngkatan, member: AnggotaPasbara) => {
    setMemberModalState({
      angkatanId: angkatan.id,
      angkatanLabel: angkatan.namaAngkatan,
      editingMember: member,
    });
    setMemberNama(member.nama);
    setMemberNta(member.nta ?? '');
    setMemberGender(member.gender);
    setMemberJabatan(member.jabatan ?? '');
    setMemberTelepon(member.noTelepon ?? '');
    setMemberStatus(member.status);
    setMemberFoto(member.foto);
  };

  const handleSavePasbaraMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberModalState) return;
    const targetAngkatan = angkatanList.find((a) => a.id === memberModalState.angkatanId);
    if (!targetAngkatan) return;

    const currentList = Array.isArray(targetAngkatan.anggota) ? targetAngkatan.anggota : [];
    const payload: AnggotaPasbara = {
      id: memberModalState.editingMember?.id ?? Date.now(),
      nama: memberNama.trim(),
      nta: memberNta.trim() || undefined,
      gender: memberGender,
      jabatan: memberJabatan.trim() || undefined,
      noTelepon: memberTelepon.trim() || undefined,
      status: memberStatus,
      foto: memberFoto,
    };

    const nextAnggota = memberModalState.editingMember
      ? currentList.map((m) => (m.id === payload.id ? payload : m))
      : [...currentList, payload];

    onUpdatePasbaraAngkatan(targetAngkatan.id, { anggota: nextAnggota });
    setExpandedAngkatanIds((prev) => ({ ...prev, [targetAngkatan.id]: true }));
    setMemberModalState(null);
  };

  const handleDeletePasbaraMember = (angkatan: PasbaraAngkatan, memberId: number) => {
    const currentList = Array.isArray(angkatan.anggota) ? angkatan.anggota : [];
    onUpdatePasbaraAngkatan(angkatan.id, {
      anggota: currentList.filter((m) => m.id !== memberId),
    });
  };

  const defaultOrgJenis: Organisasi['jenis'] =
    currentTab === 'ambacana' ? 'Ambacana' : 'Ambalan (Pa)';

  return (
    <div className="space-y-5">
      {/* ============================================================
          SUBMENU 1 & 2: AMBACANA & AMBALAN & RACANA
         ============================================================ */}
      {(currentTab === 'ambacana' || currentTab === 'ambalan-racana') && (
        <>
          {currentTab === 'ambacana' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-[#B894A1]">
                  <span>Total Unit Ambacana</span>
                  <Shield className="w-4 h-4 text-rose-300" />
                </div>
                <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {orgStats.totalUnit}
                </div>
              </div>
              <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-[#B894A1]">
                  <span>Total Anggota Ambacana</span>
                  <Users className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {orgStats.totalAnggota}
                </div>
              </div>
              <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-[#B894A1]">
                  <span>Pembina Terhubung</span>
                  <Building2 className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {orgStats.denganPembina}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-[#B894A1]">
                  <span>Total Satuan</span>
                  <Building2 className="w-4 h-4 text-rose-300" />
                </div>
                <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {orgStats.totalSatuan}
                </div>
              </div>
              <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-[#B894A1]">
                  <span>Unit Ambalan</span>
                  <Flag className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {orgStats.ambalanCount}
                </div>
              </div>
              <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-[#B894A1]">
                  <span>Unit Racana</span>
                  <Layers className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {orgStats.racanaCount}
                </div>
              </div>
              <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-[#B894A1]">
                  <span>Saka / Sako / Lainnya</span>
                  <Users className="w-4 h-4 text-sky-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {orgStats.lainnyaCount}
                </div>
              </div>
            </div>
          )}

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder={
                    currentTab === 'ambacana'
                      ? 'Cari kode, nama Ambacana, ketua, atau pembina...'
                      : 'Cari kode, nama Ambalan, Racana, ketua, atau pembina...'
                  }
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              {currentTab === 'ambalan-racana' && (
                <select
                  value={orgJenisFilter}
                  onChange={(e) => setOrgJenisFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
                  aria-label="Filter jenis satuan"
                >
                  <option value="Semua">Semua Jenis Satuan</option>
                  <option value="Ambalan (Pa)">Ambalan (Pa)</option>
                  <option value="Ambalan (Pi)">Ambalan (Pi)</option>
                  <option value="Racana (Pa)">Racana (Pa)</option>
                  <option value="Racana (Pi)">Racana (Pi)</option>
                  <option value="Satuan Karya (Saka)">Satuan Karya (Saka)</option>
                  <option value="Satuan Komunitas (Sako)">Satuan Komunitas (Sako)</option>
                  <option value="Dewan Kerja Ranting">Dewan Kerja Ranting</option>
                  <option value="Unit Kegiatan">Unit Kegiatan</option>
                </select>
              )}
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingOrg(null);
                  setOrgModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {currentTab === 'ambacana' ? 'Tambah Ambacana' : 'Tambah Ambalan / Racana'}
                </span>
              </button>
            )}
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
            {filteredOrgs.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Building2 className="w-9 h-9 text-[#9C7683] mx-auto" />
                <p className="text-sm text-[#B894A1]">
                  {currentTab === 'ambacana'
                    ? 'Belum ada data organisasi Ambacana yang terdaftar.'
                    : 'Tidak ada data Ambalan atau Racana yang sesuai filter.'}
                </p>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOrg(null);
                      setOrgModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                  >
                    {currentTab === 'ambacana' ? 'Tambah Ambacana' : 'Tambah Ambalan / Racana'}
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#331520]">
                {filteredOrgs.map((org) => (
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
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrg(org);
                            setOrgModalOpen(true);
                          }}
                          title="Edit Organisasi"
                          aria-label={`Edit ${org.nama}`}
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
                              title: 'Hapus Organisasi',
                              label: org.nama,
                              onConfirm: () => onDeleteOrganisasi(org.id),
                            })
                          }
                          title="Hapus Organisasi"
                          aria-label={`Hapus ${org.nama}`}
                          className="p-2 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* ============================================================
          SUBMENU 3: PASBARA 14 (DATA ANGKATAN -> DATA ANGGOTA)
         ============================================================ */}
      {currentTab === 'pasbara-14' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Angkatan</span>
                <Layers className="w-4 h-4 text-rose-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {pasbaraStats.totalAngkatan}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Angkatan Aktif</span>
                <Flag className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {pasbaraStats.aktifAngkatan}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Total Anggota Pasbara 14</span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {pasbaraStats.totalAnggota}
              </div>
            </div>
            <div className="bg-[#1F0B12] border border-[#3D1A26] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#B894A1]">
                <span>Komposisi Pa / Pi</span>
                <Shield className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {pasbaraStats.totalPa} / {pasbaraStats.totalPi}
              </div>
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pasbaraSearch}
                  onChange={(e) => setPasbaraSearch(e.target.value)}
                  placeholder="Cari angkatan, tahun, komandan, atau nama/NTA anggota..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
                />
              </div>

              <div className="inline-flex items-center rounded-lg border border-[#3D1A26] bg-[#16070C] p-1">
                {(['Semua', 'Aktif', 'Alumni'] as const).map((statusOpt) => {
                  const active = pasbaraStatusFilter === statusOpt;
                  return (
                    <button
                      key={statusOpt}
                      type="button"
                      onClick={() => setPasbaraStatusFilter(statusOpt)}
                      className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        active ? 'bg-[#361320] text-white' : 'text-[#B894A1] hover:text-white'
                      }`}
                    >
                      {statusOpt}
                    </button>
                  );
                })}
              </div>
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingAngkatan(null);
                  setAngkatanModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Angkatan</span>
              </button>
            )}
          </div>

          {filteredAngkatan.length === 0 ? (
            <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-3">
              <Flag className="w-9 h-9 text-[#9C7683] mx-auto" />
              <p className="text-sm text-[#B894A1]">
                Belum ada data angkatan Pasbara 14 yang tercatat atau sesuai filter.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAngkatan(null);
                    setAngkatanModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Tambah Angkatan Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredAngkatan.map((angkatan, idx) => {
                const memberList = Array.isArray(angkatan.anggota) ? angkatan.anggota : [];
                const q = pasbaraSearch.trim().toLowerCase();
                const visibleMembers = q
                  ? memberList.filter(
                      (m) =>
                        m.nama.toLowerCase().includes(q) ||
                        (m.nta ?? '').toLowerCase().includes(q) ||
                        (m.jabatan ?? '').toLowerCase().includes(q) ||
                        angkatan.namaAngkatan.toLowerCase().includes(q) ||
                        angkatan.tahunMasuk.toLowerCase().includes(q)
                    )
                  : memberList;
                const defaultExpanded = idx === 0 || Boolean(q);
                const isExpanded =
                  expandedAngkatanIds[angkatan.id] !== undefined
                    ? expandedAngkatanIds[angkatan.id]
                    : defaultExpanded;
                const paCount = memberList.filter((m) => m.gender === 'Pa').length;
                const piCount = memberList.filter((m) => m.gender === 'Pi').length;

                return (
                  <div
                    key={angkatan.id}
                    className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden"
                  >
                    {/* Header Angkatan */}
                    <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#B894A1]">
                          <span className="font-mono font-semibold text-amber-400 tabular-nums">
                            Tahun {angkatan.tahunMasuk}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              angkatan.status === 'Aktif' ? 'text-emerald-400' : 'text-[#DFC7CF]'
                            }`}
                          >
                            {angkatan.status}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-white font-medium">
                            {memberList.length} Anggota ({paCount} Pa · {piCount} Pi)
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-white">
                          {angkatan.namaAngkatan}
                        </h3>

                        <p className="text-xs text-[#B894A1]">
                          Pembina: {angkatan.pembina || '-'}
                          {angkatan.komandan ? ` · Komandan: ${angkatan.komandan}` : ''}
                          {angkatan.catatan ? ` · ${angkatan.catatan}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleAngkatanExpand(angkatan.id, defaultExpanded)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                        >
                          <Users className="w-3.5 h-3.5 text-rose-300" />
                          <span>{isExpanded ? 'Tutup Anggota' : 'Lihat Anggota'}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#B894A1] transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => openAddMemberModal(angkatan)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold whitespace-nowrap"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Tambah Anggota</span>
                          </button>
                        )}

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAngkatan(angkatan);
                              setAngkatanModalOpen(true);
                            }}
                            title="Edit Angkatan"
                            aria-label={`Edit ${angkatan.namaAngkatan}`}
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
                                title: 'Hapus Angkatan Pasbara 14',
                                label: `${angkatan.namaAngkatan} (${memberList.length} anggota)`,
                                onConfirm: () => onDeletePasbaraAngkatan(angkatan.id),
                              })
                            }
                            title="Hapus Angkatan"
                            aria-label={`Hapus ${angkatan.namaAngkatan}`}
                            className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Tabel Data Anggota di dalam Angkatan */}
                    {isExpanded && (
                      <div className="border-t border-[#331520] bg-[#16070C]">
                        {visibleMembers.length === 0 ? (
                          <div className="p-6 text-center space-y-2">
                            <p className="text-xs text-[#B894A1]">
                              Belum ada data anggota pada angkatan ini.
                            </p>
                            {canCreate && (
                              <button
                                type="button"
                                onClick={() => openAddMemberModal(angkatan)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#1F0B12] hover:bg-[#2C101A] text-xs font-medium text-white"
                              >
                                <UserPlus className="w-3.5 h-3.5 text-rose-300" />
                                <span>Daftarkan Anggota Angkatan</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-sm">
                              <thead>
                                <tr className="border-b border-[#331520] text-[11px] uppercase tracking-wider text-[#B894A1]">
                                  <th className="py-2.5 px-4 font-semibold w-12">No</th>
                                  <th className="py-2.5 px-4 font-semibold">Nama Anggota</th>
                                  <th className="py-2.5 px-4 font-semibold">NTA</th>
                                  <th className="py-2.5 px-4 font-semibold">Pa/Pi</th>
                                  <th className="py-2.5 px-4 font-semibold">Jabatan / Posisi</th>
                                  <th className="py-2.5 px-4 font-semibold">No. Telepon</th>
                                  <th className="py-2.5 px-4 font-semibold">Status</th>
                                  {(canEdit || canDelete) && (
                                    <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#331520]">
                                {visibleMembers.map((member, mIdx) => (
                                  <tr
                                    key={member.id}
                                    className="hover:bg-[#2A1019] transition-colors"
                                  >
                                    <td className="py-3 px-4 text-xs text-[#9C7683] tabular-nums">
                                      {mIdx + 1}
                                    </td>
                                    <td className="py-3 px-4 min-w-[180px]">
                                      <div className="flex items-center gap-2.5">
                                        {member.foto ? (
                                          <img
                                            src={member.foto}
                                            alt={member.nama}
                                            referrerPolicy="no-referrer"
                                            className="w-7 h-7 rounded-lg object-cover border border-[#4E2231] shrink-0"
                                          />
                                        ) : (
                                          <div className="w-7 h-7 rounded-lg bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-[10px] font-bold text-rose-200 shrink-0">
                                            {getInitials(member.nama)}
                                          </div>
                                        )}
                                        <span className="font-medium text-white truncate">
                                          {member.nama}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 font-mono text-xs text-[#DFC7CF] tabular-nums whitespace-nowrap">
                                      {member.nta || '-'}
                                    </td>
                                    <td className="py-3 px-4 text-xs text-[#E5CDD5] whitespace-nowrap">
                                      {member.gender === 'Pa' ? 'Putra (Pa)' : 'Putri (Pi)'}
                                    </td>
                                    <td className="py-3 px-4 text-xs text-[#FAF2F5] min-w-[150px]">
                                      {member.jabatan || 'Anggota Pasukan'}
                                    </td>
                                    <td className="py-3 px-4 font-mono text-xs text-[#B894A1] tabular-nums whitespace-nowrap">
                                      {member.noTelepon || '-'}
                                    </td>
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <span
                                        className={`text-xs font-semibold ${
                                          member.status === 'Aktif'
                                            ? 'text-emerald-400'
                                            : member.status === 'Alumni'
                                              ? 'text-amber-400'
                                              : 'text-[#9C7683]'
                                        }`}
                                      >
                                        {member.status}
                                      </span>
                                    </td>
                                    {(canEdit || canDelete) && (
                                      <td className="py-3 px-4 whitespace-nowrap text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                          {canEdit && (
                                            <button
                                              type="button"
                                              onClick={() => openEditMemberModal(angkatan, member)}
                                              title="Edit Anggota Angkatan"
                                              aria-label={`Edit ${member.nama}`}
                                              className="p-1.5 rounded-lg border border-[#4E2231] bg-[#1F0B12] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          {canDelete && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setDeleteTarget({
                                                  title: 'Keluarkan Anggota dari Angkatan',
                                                  label: `${member.nama} (${angkatan.namaAngkatan})`,
                                                  onConfirm: () =>
                                                    handleDeletePasbaraMember(angkatan, member.id),
                                                })
                                              }
                                              title="Hapus Anggota dari Angkatan"
                                              aria-label={`Hapus ${member.nama}`}
                                              className="p-1.5 rounded-lg border border-rose-900/70 bg-[#1F0B12] hover:bg-rose-950/60 text-rose-400 transition-colors"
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
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ============================================================
          MODAL: FORM TAMBAH / EDIT ORGANISASI (AMBACANA / AMBALAN & RACANA)
         ============================================================ */}
      <Modal
        isOpen={orgModalOpen}
        title={editingOrg ? 'Edit Organisasi' : 'Tambah Organisasi'}
        subtitle={
          currentTab === 'ambacana'
            ? 'Kelola data organisasi Ambacana'
            : 'Kelola data organisasi Ambalan, Racana & satuan lainnya'
        }
        onClose={() => setOrgModalOpen(false)}
        maxWidthClass="max-w-3xl"
        noBodyPadding
      >
        {orgModalOpen && (
          <OrganisasiForm
            key={editingOrg ? `edit-org-${editingOrg.id}` : `create-org-${currentTab}`}
            editing={editingOrg}
            defaultJenis={defaultOrgJenis}
            anggotaList={data.anggota}
            pengurusList={data.pengurus}
            pembinaList={data.pembina}
            organisasiList={data.organisasi}
            defaultGugusDepan={data.pengaturanAgenda.namaGugusDepan}
            canAddPengurus={canCreate}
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

      {/* ============================================================
          MODAL: PROFIL ORGANISASI
         ============================================================ */}
      <Modal
        isOpen={Boolean(viewingOrg)}
        title="Profil Organisasi"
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
                <div>
                  <div className="text-[#9C7683]">Ketua (Pradana / Komandan)</div>
                  <div className="font-medium text-[#FAF2F5] mt-0.5">
                    {viewingOrg.ketua || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-[#9C7683]">Wilayah</div>
                  <div className="font-medium text-[#FAF2F5] mt-0.5">
                    {[viewingOrg.kabupaten, viewingOrg.provinsi].filter(Boolean).join(', ') || '-'}
                  </div>
                </div>
                {(viewingOrg.email || viewingOrg.telepon) && (
                  <div className="sm:col-span-2">
                    <div className="text-[#9C7683]">Kontak</div>
                    <div className="font-medium text-[#FAF2F5] mt-0.5">
                      {[viewingOrg.email, viewingOrg.telepon].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                )}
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

      <Modal
        isOpen={angkatanModalOpen}
        title={editingAngkatan ? 'Kelola Angkatan Pasbara 14' : 'Tambah Angkatan Pasbara 14'}
        subtitle="Manajemen data angkatan, panitia pelaksana, dan daftar pasukan"
        maxWidthClass="max-w-2xl"
        onClose={() => setAngkatanModalOpen(false)}
        noBodyPadding
      >
        {angkatanModalOpen && (
          <div className="flex flex-col max-h-[75vh]">
            <div className="px-6 pt-4 border-b border-[#3D1A26] flex items-center gap-6 bg-[#18080D]">
              <button
                type="button"
                onClick={() => setAngkatanModalTab('informasi')}
                className={`pb-3 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  angkatanModalTab === 'informasi'
                    ? 'border-[#E11D48] text-rose-400 font-semibold'
                    : 'border-transparent text-[#B894A1] hover:text-white'
                }`}
              >
                Menu Informasi
              </button>
              <button
                type="button"
                onClick={() => setAngkatanModalTab('pasukan')}
                className={`pb-3 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  angkatanModalTab === 'pasukan'
                    ? 'border-[#E11D48] text-rose-400 font-semibold'
                    : 'border-transparent text-[#B894A1] hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Menu Pasukan</span>
                <span className="px-1.5 py-0.5 rounded bg-[#2D101B] border border-[#4E2231] text-[10px] font-semibold text-[#DFC7CF] tabular-nums leading-none">
                  {editingAngkatan?.anggota?.length ?? 0}
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
              {angkatanModalTab === 'informasi' ? (
                <form
                  id="form-ang-info"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const payload: Omit<PasbaraAngkatan, 'id'> = {
                      namaAngkatan: String(fd.get('namaAngkatan') || '').trim(),
                      tahunMasuk: String(fd.get('tahunMasuk') || '').trim(),
                      pembina: String(fd.get('pembina') || '').trim() || undefined,
                      komandan: String(fd.get('komandan') || '').trim() || undefined,
                      status: (fd.get('status') as PasbaraAngkatan['status']) || 'Aktif',
                      catatan: String(fd.get('catatan') || '').trim() || undefined,
                      panitiaPelaksana: editingAngkatan?.panitiaPelaksana ?? [],
                      anggota: editingAngkatan?.anggota ?? [],
                    };
                    if (editingAngkatan) {
                      onUpdatePasbaraAngkatan(editingAngkatan.id, payload);
                      setEditingAngkatan({ ...editingAngkatan, ...payload });
                    } else {
                      onAddPasbaraAngkatan(payload);
                    }
                    onNotify('Informasi angkatan berhasil disimpan.', 'success');
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-[#3D1A26] bg-[#16070C]">
                      <div className="text-xs text-[#B894A1]">Tahun Angkatan</div>
                      <div className="text-xl font-bold font-mono text-amber-400 mt-0.5 tabular-nums">
                        {editingAngkatan?.tahunMasuk || 'Belum diisi'}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl border border-[#3D1A26] bg-[#16070C]">
                      <div className="text-xs text-[#B894A1]">Jumlah Pasukan Terdaftar</div>
                      <div className="text-xl font-bold text-white mt-0.5 tabular-nums">
                        {editingAngkatan?.anggota?.length ?? 0} Anggota
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                      Nama Angkatan <span className="text-rose-400">*</span>
                    </label>
                    <input
                      required
                      name="namaAngkatan"
                      defaultValue={editingAngkatan?.namaAngkatan ?? ''}
                      placeholder="Contoh: Angkatan XIV (2025 - 2026)"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                        Tahun Masuk / Periode <span className="text-rose-400">*</span>
                      </label>
                      <input
                        required
                        name="tahunMasuk"
                        defaultValue={editingAngkatan?.tahunMasuk ?? String(new Date().getFullYear())}
                        placeholder="2025"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                        Status Angkatan
                      </label>
                      <select
                        name="status"
                        defaultValue={editingAngkatan?.status ?? 'Aktif'}
                        className={inputClass}
                      >
                        <option value="Aktif">Aktif</option>
                        <option value="Alumni">Alumni</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                        Pembina Pasbara 14
                      </label>
                      <input
                        name="pembina"
                        list="pasbara-pembina-options"
                        defaultValue={editingAngkatan?.pembina ?? ''}
                        placeholder="Nama pembina"
                        className={inputClass}
                      />
                      <datalist id="pasbara-pembina-options">
                        {data.pembina.map((pb) => (
                          <option key={pb.id} value={pb.nama} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                        Komandan Angkatan (Danton)
                      </label>
                      <input
                        name="komandan"
                        defaultValue={editingAngkatan?.komandan ?? ''}
                        placeholder="Nama komandan angkatan"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Catatan</label>
                    <textarea
                      name="catatan"
                      rows={2}
                      defaultValue={editingAngkatan?.catatan ?? ''}
                      placeholder="Keterangan singkat angkatan..."
                      className={`${inputClass} resize-y`}
                    />
                  </div>

                  <div className="pt-3 border-t border-[#3D1A26] space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                          Panitia Pelaksana Angkatan
                        </h4>
                        <p className="text-[11px] text-[#B894A1]">
                          Daftar panitia atau pengurus kegiatan angkatan ini
                        </p>
                      </div>
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!editingAngkatan) {
                              onNotify('Simpan data angkatan terlebih dahulu sebelum menambah panitia.', 'info');
                              return;
                            }
                            setPanitiaNama('');
                            setPanitiaJabatan('Koordinator Panitia');
                            setPanitiaTelepon('');
                            setPanitiaModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Panitia Pelaksana</span>
                        </button>
                      )}
                    </div>

                    {!editingAngkatan?.panitiaPelaksana || editingAngkatan.panitiaPelaksana.length === 0 ? (
                      <div className="p-4 rounded-xl border border-[#3D1A26] bg-[#16070C] text-center text-xs text-[#B894A1]">
                        Belum ada panitia pelaksana ditambahkan.
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#3D1A26] bg-[#16070C] divide-y divide-[#331520] overflow-hidden">
                        {editingAngkatan.panitiaPelaksana.map((panitia) => (
                          <div
                            key={panitia.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-white">{panitia.nama}</div>
                              <div className="text-[#B894A1]">
                                {panitia.jabatan}
                                {panitia.noTelepon ? ` · ${panitia.noTelepon}` : ''}
                              </div>
                            </div>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  const updatedPanitia = editingAngkatan.panitiaPelaksana!.filter(
                                    (p) => p.id !== panitia.id
                                  );
                                  const updated = { ...editingAngkatan, panitiaPelaksana: updatedPanitia };
                                  setEditingAngkatan(updated);
                                  onUpdatePasbaraAngkatan(editingAngkatan.id, { panitiaPelaksana: updatedPanitia });
                                  onNotify('Panitia pelaksana dihapus.', 'info');
                                }}
                                className="p-1 rounded text-rose-400 hover:bg-rose-950/50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                        Daftar Pasukan / Anggota
                      </h4>
                      <p className="text-[11px] text-[#B894A1]">
                        Anggota yang tergabung dalam {editingAngkatan?.namaAngkatan || 'angkatan ini'}
                      </p>
                    </div>
                    {canCreate && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!editingAngkatan) {
                            onNotify('Simpan data angkatan terlebih dahulu sebelum menambah pasukan.', 'info');
                            return;
                          }
                          setAngkatanModalOpen(false);
                          openAddMemberModal(editingAngkatan);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Tambah Pasukan</span>
                      </button>
                    )}
                  </div>

                  {!editingAngkatan?.anggota || editingAngkatan.anggota.length === 0 ? (
                    <div className="p-8 rounded-xl border border-[#3D1A26] bg-[#16070C] text-center space-y-2">
                      <p className="text-xs text-[#B894A1]">Belum ada pasukan terdaftar di angkatan ini.</p>
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!editingAngkatan) return;
                            setAngkatanModalOpen(false);
                            openAddMemberModal(editingAngkatan);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#2D101B] border border-[#4E2231] text-xs font-medium text-white"
                        >
                          Tambah Pasukan Sekarang
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#3D1A26] bg-[#16070C] divide-y divide-[#331520] overflow-hidden">
                      {editingAngkatan.anggota.map((m, mIdx) => (
                        <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-[#9C7683] w-5">{mIdx + 1}.</span>
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{m.nama}</div>
                              <div className="text-[#B894A1]">
                                {m.jabatan || 'Anggota'} · <span className="font-mono">{m.nta || '-'}</span> · {m.gender === 'Pa' ? 'Putra' : 'Putri'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/60 border border-emerald-700/50 text-emerald-300">
                              {m.status}
                            </span>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAngkatanModalOpen(false);
                                  openEditMemberModal(editingAngkatan, m);
                                }}
                                className="p-1 rounded text-[#DFC7CF] hover:bg-[#2C101A]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-[#18080D] border-t border-[#3D1A26] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setAngkatanModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] text-xs font-medium"
              >
                Tutup
              </button>
              {angkatanModalTab === 'informasi' && (
                <button
                  type="submit"
                  form="form-ang-info"
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Simpan Informasi
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={panitiaModalOpen}
        title="Tambah Panitia Pelaksana"
        subtitle={editingAngkatan?.namaAngkatan}
        maxWidthClass="max-w-md"
        onClose={() => setPanitiaModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!panitiaNama.trim() || !editingAngkatan) return;
            const newPanitia = {
              id: Date.now(),
              nama: panitiaNama.trim(),
              jabatan: panitiaJabatan.trim() || 'Panitia Pelaksana',
              noTelepon: panitiaTelepon.trim() || undefined,
            };
            const updatedList = [...(editingAngkatan.panitiaPelaksana ?? []), newPanitia];
            const updated = { ...editingAngkatan, panitiaPelaksana: updatedList };
            setEditingAngkatan(updated);
            onUpdatePasbaraAngkatan(editingAngkatan.id, { panitiaPelaksana: updatedList });
            onNotify('Panitia pelaksana berhasil ditambahkan.', 'success');
            setPanitiaModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Nama Panitia <span className="text-rose-400">*</span>
            </label>
            <input
              required
              type="text"
              value={panitiaNama}
              onChange={(e) => setPanitiaNama(e.target.value)}
              placeholder="Nama lengkap panitia"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Jabatan / Peran</label>
            <input
              type="text"
              value={panitiaJabatan}
              onChange={(e) => setPanitiaJabatan(e.target.value)}
              placeholder="Koordinator / Sekretaris / Anggota Panitia"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">No. Telepon / WhatsApp</label>
            <input
              type="tel"
              value={panitiaTelepon}
              onChange={(e) => setPanitiaTelepon(e.target.value)}
              placeholder="081234567890"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPanitiaModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
            >
              Simpan Panitia
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: FORM TAMBAH / EDIT ANGGOTA DI DALAM ANGKATAN PASBARA 14
         ============================================================ */}
      <Modal
        isOpen={Boolean(memberModalState)}
        title={
          memberModalState?.editingMember
            ? 'Edit Anggota Angkatan'
            : 'Tambah Anggota ke Angkatan'
        }
        subtitle={memberModalState?.angkatanLabel}
        maxWidthClass="max-w-lg"
        onClose={() => setMemberModalState(null)}
      >
        {memberModalState && (
          <form onSubmit={handleSavePasbaraMember} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Pilih dari Database Keanggotaan (Opsional)
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = data.anggota.find((a) => String(a.id) === e.target.value);
                  if (found) {
                    setMemberNama(found.nama);
                    setMemberNta(found.nta);
                    setMemberGender(found.gender);
                    setMemberTelepon(found.noTelepon ?? '');
                    setMemberFoto(found.foto);
                  }
                }}
                className={inputClass}
              >
                <option value="">-- Pilih anggota untuk mengisi otomatis --</option>
                {data.anggota.map((ag) => (
                  <option key={ag.id} value={String(ag.id)}>
                    {ag.nama} ({ag.nta} · {ag.ambalan})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Nama Lengkap <span className="text-rose-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={memberNama}
                  onChange={(e) => setMemberNama(e.target.value)}
                  placeholder="Nama anggota Pasbara 14"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">NTA</label>
                <input
                  type="text"
                  value={memberNta}
                  onChange={(e) => setMemberNta(e.target.value)}
                  placeholder="09.01.045.202501"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Jenis Kelamin
                </label>
                <select
                  value={memberGender}
                  onChange={(e) => setMemberGender(e.target.value as GenderCode)}
                  className={inputClass}
                >
                  <option value="Pa">Putra (Pa)</option>
                  <option value="Pi">Putri (Pi)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Status</label>
                <select
                  value={memberStatus}
                  onChange={(e) => setMemberStatus(e.target.value as AnggotaPasbara['status'])}
                  className={inputClass}
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Alumni">Alumni</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Jabatan / Posisi Pasukan
                </label>
                <input
                  type="text"
                  value={memberJabatan}
                  onChange={(e) => setMemberJabatan(e.target.value)}
                  placeholder="Danton / Pengerek / Anggota"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  No. Telepon / WhatsApp
                </label>
                <input
                  type="tel"
                  value={memberTelepon}
                  onChange={(e) => setMemberTelepon(e.target.value)}
                  placeholder="081234567890"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMemberModalState(null)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
              >
                Simpan Anggota
              </button>
            </div>
          </form>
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
