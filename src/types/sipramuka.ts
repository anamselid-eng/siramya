export type GenderCode = 'Pa' | 'Pi';

export type MenuId =
  | 'dashboard'
  | 'kepengurusan'
  | 'keanggotaan'
  | 'karier'
  | 'inventaris'
  | 'agenda';

export type SubmenuId =
  | 'ringkasan'
  | 'pengurus'
  | 'ambalan'
  | 'saka-sako'
  | 'presentase-papi'
  | 'kelola-pengurus'
  | 'pembina'
  | 'kelola-organisasi'
  | 'kelola-anggota'
  | 'kelola-partisipan'
  | 'kelola-inventaris'
  | 'kelola-kategori'
  | 'tinjau-aset'
  | 'daftar-acara'
  | 'peserta-kegiatan'
  | 'cek-in-qr'
  | 'pengaturan';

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
    | 'Ambalan (Pa)'
    | 'Ambalan (Pi)'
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

export interface PartisipanKarier {
  id: number;
  nama: string;
  nta: string;
  program: string;
  tkkWajib?: string;
  progres?: number;
  catatan?: string;
  status: 'Berjalan' | 'Uji SKU Tahap 2' | 'Lolos Verifikasi' | 'Selesai';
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
  anggota: Anggota[];
  partisipanKarier: PartisipanKarier[];
  inventaris: Inventaris[];
  kategoriInventaris: KategoriInventaris[];
  agenda: Agenda[];
  pesertaAgenda: PesertaAgenda[];
  pengaturanAgenda: PengaturanAgenda;
  lastSyncedAt: string;
}

export interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}
