export type GenderCode = 'Pa' | 'Pi';

export type MenuId =
  | 'dashboard'
  | 'kepengurusan'
  | 'organisasi'
  | 'keanggotaan'
  | 'pengembangan'
  | 'inventaris'
  | 'agenda'
  | 'administrasi'
  | 'karier';

export type SubmenuId =
  | 'ringkasan'
  | 'pengurus'
  | 'ambalan'
  | 'saka-sako'
  | 'presentase-papi'
  | 'kelola-pengurus'
  | 'pembina'
  | 'kelola-organisasi'
  | 'ambacana'
  | 'ambalan-racana'
  | 'pasbara-14'
  | 'kelola-anggota'
  | 'diklat'
  | 'karier-prestasi'
  | 'kelola-partisipan'
  | 'kelola-inventaris'
  | 'kelola-kategori'
  | 'tinjau-aset'
  | 'daftar-acara'
  | 'peserta-kegiatan'
  | 'cek-in-qr'
  | 'pengaturan'
  | 'surat-menyurat'
  | 'e-proposal-lpj'
  | 'notulensi-rapat';

export interface SubmenuItem {
  id: SubmenuId;
  label: string;
  isSubChild?: boolean;
}

export interface MenuSection {
  id: MenuId;
  code: string;
  label: string;
  icon: string;
  submenus: SubmenuItem[];
}

export interface KtaFotoAdjust {
  x: number;
  y: number;
  scale: number;
}

export interface Pengurus {
  id: number;
  nta: string;
  nama: string;
  jabatan: string;
  unit: string;
  gender: GenderCode;
  status: 'Aktif' | 'Nonaktif';
  masaBakti: string;
  kotaKelahiran?: string;
  tanggalLahir?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  kelurahan?: string;
  alamatLengkap?: string;
  noTelepon?: string;
  email?: string;
  rujukanNta?: string;
  foto?: string;
  ktaFotoAdjust?: KtaFotoAdjust;
}

export interface Pembina {
  id: number;
  nta: string;
  nama: string;
  jabatan?: string;
  unit?: string;
  gender: GenderCode;
  status: 'Aktif' | 'Nonaktif';
  masaBakti?: string;
  kotaKelahiran?: string;
  tanggalLahir?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  kelurahan?: string;
  alamatLengkap?: string;
  noTelepon?: string;
  email?: string;
  foto?: string;
  ktaFotoAdjust?: KtaFotoAdjust;
}

export interface Organisasi {
  id: number;
  kode: string;
  nama: string;
  jenis:
    | 'Ambacana'
    | 'Ambalan (Pa)'
    | 'Ambalan (Pi)'
    | 'Racana (Pa)'
    | 'Racana (Pi)'
    | 'Satuan Karya (Saka)'
    | 'Satuan Komunitas (Sako)'
    | 'Dewan Kerja Ranting'
    | 'Unit Kegiatan';
  organisasiInduk?: string;
  provinsi?: string;
  kabupaten?: string;
  email?: string;
  telepon?: string;
  alamat?: string;
  pangkalan: string;
  jumlahAnggota: number;
  pembina: string;
  ketua?: string;
  logo?: string;
  namaBank?: string;
  nomorRekening?: string;
  atasNamaRekening?: string;
  cabangBank?: string;
  catatanRekening?: string;
  alamatKantor?: string;
}

export interface AnggotaPasbara {
  id: number;
  nama: string;
  nta?: string;
  gender: GenderCode;
  jabatan?: string;
  noTelepon?: string;
  status: 'Aktif' | 'Alumni' | 'Nonaktif';
  foto?: string;
}

export interface PasbaraAngkatan {
  id: number;
  namaAngkatan: string;
  tahunMasuk: string;
  pembina?: string;
  komandan?: string;
  status: 'Aktif' | 'Alumni';
  catatan?: string;
  panitiaPelaksana?: {
    id: number;
    nama: string;
    jabatan: string;
    noTelepon?: string;
  }[];
  anggota: AnggotaPasbara[];
}

export interface Anggota {
  id: number;
  nta: string;
  nama: string;
  gender: GenderCode;
  golongan: 'Siaga' | 'Penggalang' | 'Penegak' | 'Pandega';
  tingkatan: 'Calon' | 'Bantara' | 'Laksana' | 'Garuda';
  ambalan: string;
  status: 'Aktif' | 'Alumni' | 'Cuti';
  kotaKelahiran?: string;
  tanggalLahir?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  kelurahan?: string;
  alamatLengkap?: string;
  noTelepon?: string;
  email?: string;
  rujukanNta?: string;
  foto?: string;
  ktaFotoAdjust?: KtaFotoAdjust;
}

export type KategoriKarier = 'SKU / SKK' | 'Pramuka Garuda' | 'Tanda Jasa';

export interface PartisipanKarier {
  id: number;
  nama: string;
  nta: string;
  kategori?: KategoriKarier;
  program: string;
  tingkatGolongan?: string;
  nomorSk?: string;
  tanggalPencapaian?: string;
  tkkWajib?: string;
  progres?: number;
  catatan?: string;
  status: 'Berjalan' | 'Uji SKU Tahap 2' | 'Lolos Verifikasi' | 'Selesai';
}

export type JenisSurat = 'Surat Masuk' | 'Surat Keluar';
export type SifatSurat = 'Biasa' | 'Penting' | 'Segera' | 'Rahasia';

export interface SuratMenyurat {
  id: number;
  jenis: JenisSurat;
  nomorSurat: string;
  perihal: string;
  pengirimTujuan: string;
  tanggal: string;
  sifat?: SifatSurat;
  ringkasan?: string;
  lampiranNama?: string;
  lampiranMime?: string;
  lampiranUkuran?: number;
  lampiranDataUrl?: string;
}

export type JenisDokumenKegiatan = 'Proposal' | 'LPJ';
export type StatusDokumenKegiatan = 'Diajukan' | 'Revisi' | 'Disetujui';

export interface DokumenKegiatan {
  id: number;
  jenis: JenisDokumenKegiatan;
  kodeDokumen?: string;
  judul: string;
  kegiatanTerkait?: string;
  pengaju: string;
  tanggalPengajuan: string;
  anggaran?: number;
  status: StatusDokumenKegiatan;
  catatanReview?: string;
  lampiranNama?: string;
  lampiranMime?: string;
  lampiranUkuran?: number;
  lampiranDataUrl?: string;
}

export interface PesertaNotulensi {
  nama: string;
  nta?: string;
  jabatanPeran?: string;
  hadir: boolean;
}

export interface NotulensiRapat {
  id: number;
  judulRapat: string;
  tanggal: string;
  waktu?: string;
  tempat: string;
  pimpinanRapat: string;
  notulis: string;
  agendaPembahasan: string;
  hasilKeputusan: string;
  tindakLanjut?: string;
  daftarHadir: PesertaNotulensi[];
}

export type JenisDiklat = 'KMD' | 'KML' | 'KPD' | 'KPL' | 'LPK' | 'Kursus Lainnya';
export type StatusDiklat = 'Lulus' | 'Sedang Mengikuti' | 'Terdaftar';

export interface RiwayatDiklat {
  id: number;
  namaPeserta: string;
  nta: string;
  jenisKursus: JenisDiklat;
  namaKursus: string;
  penyelenggara: string;
  tanggalMulai: string;
  tanggalSelesai?: string;
  nomorSertifikat?: string;
  status: StatusDiklat;
  sertifikatNama?: string;
  sertifikatMime?: string;
  sertifikatUkuran?: number;
  sertifikatDataUrl?: string;
}

export type KondisiAset = 'Baik' | 'Perlu Perbaikan' | 'Rusak';

export interface Inventaris {
  id: number;
  kode: string;
  nama: string;
  kategori: string;
  organisasi?: string;
  penanggungJawab?: string;
  jumlah: number;
  kondisi: KondisiAset;
  lokasi: string;
  terakhirInspeksi: string;
}

export interface KategoriInventaris {
  id: number;
  nama: string;
  deskripsi: string;
  penanggungJawab: string;
}

export interface Agenda {
  id: number;
  kode?: string;
  nama: string;
  tanggal: string;
  waktu?: string;
  lokasi: string;
  kuota: number;
  terdaftar: number;
  catatan?: string;
  status: 'Pendaftaran Dibuka' | 'Akan Datang' | 'Berlangsung' | 'Selesai';
}

export interface PesertaAgenda {
  id: number;
  kodeTiket: string;
  nama: string;
  nta: string;
  acara: string;
  sangga: string;
  checkin: boolean;
  waktuCheckin: string;
}

export interface CheckInResult {
  success: boolean;
  pesertaId?: number;
  testedCode?: string;
  nama?: string;
  waktu?: string;
  nta?: string;
  organisasi?: string;
  jabatan?: string;
  acara?: string;
  foto?: string;
  ktaFotoAdjust?: KtaFotoAdjust;
  kodeTiket?: string;
}

export interface PengaturanAgenda {
  autoGenerateQR: boolean;
  wajibVerifikasiNTA: boolean;
  templateKartu: 'Cokelat Klasik Pramuka' | 'Putih Minimalis' | 'Krem Eksekutif';
  gasWebAppUrl: string;
  namaGugusDepan: string;
  namaAdmin: string;
  jabatanAdmin: string;
  emailAdmin?: string;
  themeMode?: 'dark' | 'light';
}

export interface SipramukaData {
  pengurus: Pengurus[];
  pembina: Pembina[];
  organisasi: Organisasi[];
  pasbaraAngkatan: PasbaraAngkatan[];
  anggota: Anggota[];
  partisipanKarier: PartisipanKarier[];
  diklat: RiwayatDiklat[];
  inventaris: Inventaris[];
  kategoriInventaris: KategoriInventaris[];
  agenda: Agenda[];
  pesertaAgenda: PesertaAgenda[];
  suratMenyurat: SuratMenyurat[];
  dokumenKegiatan: DokumenKegiatan[];
  notulensiRapat: NotulensiRapat[];
  pengaturanAgenda: PengaturanAgenda;
  lastSyncedAt: string;
}

export interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type AccountType = 'admin_utama' | 'pengelola_data';

export interface UserPermissions {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface ManagedUserRecord {
  id: string;
  username: string;
  email: string;
  role: string;
  accountType: AccountType;
  permissions: UserPermissions;
  createdAt?: string;
  updatedAt?: string;
  isEnvAdmin?: boolean;
}

