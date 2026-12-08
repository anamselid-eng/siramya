import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  Info,
  Lightbulb,
  Move,
  Package,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { AccountType, ManagedMenuId, MenuId, SubmenuId } from '../types/sipramuka';
import { canAccessMenu, getDefaultRouteForUser, normalizeAccountType } from '../utils/accessControl';
import { Modal } from './Modal';

interface PusatBantuanModalProps {
  isOpen: boolean;
  accountType?: AccountType;
  allowedMenus?: ManagedMenuId[];
  onClose: () => void;
  onNavigate: (menuId: MenuId, submenuId: SubmenuId) => void;
}

type TabKey = 'ringkasan' | 'kepengurusan' | 'keanggotaan' | 'inventaris' | 'agenda';

export const PusatBantuanModal: React.FC<PusatBantuanModalProps> = ({
  isOpen,
  accountType = 'admin_utama',
  allowedMenus,
  onClose,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('ringkasan');
  const [searchQuery, setSearchQuery] = useState('');

  const isAdminUtama = normalizeAccountType(accountType) === 'admin_utama';
  const canOrganisasi = canAccessMenu(accountType, allowedMenus, 'organisasi');
  const canInventaris = canAccessMenu(accountType, allowedMenus, 'inventaris');
  const canAgenda = canAccessMenu(accountType, allowedMenus, 'agenda');
  const defaultRoute = getDefaultRouteForUser(accountType, allowedMenus);

  const handleAction = (menuId: MenuId, submenuId: SubmenuId) => {
    onNavigate(menuId, submenuId);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Pusat Bantuan & Panduan Penggunaan"
      subtitle="Panduan komprehensif langkah demi langkah bagi admin baru SIPRAMYA"
      maxWidthClass="max-w-4xl"
      noBodyPadding
    >
      <div className="flex flex-col md:flex-row h-[72vh] min-h-[500px] overflow-hidden">
        {/* Kolom Kiri: Navigasi Kategori Panduan */}
        <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#3D1A26] bg-[#18080D]/80 p-3 sm:p-4 flex flex-col gap-1.5 shrink-0 overflow-y-auto">
          <div className="pb-2">
            <span className="text-[11px] font-semibold text-[#B894A1] uppercase tracking-wider px-2">
              Kategori Panduan
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('ringkasan')}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-all ${
              activeTab === 'ringkasan'
                ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                : 'text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0 text-amber-300" />
            <div className="truncate">
              <div className="font-semibold">Mulai Cepat</div>
              <div className="text-[10px] opacity-80">Konsep dasar aplikasi</div>
            </div>
          </button>

          {canOrganisasi && (
            <button
              type="button"
              onClick={() => setActiveTab('kepengurusan')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-all ${
                activeTab === 'kepengurusan'
                  ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                  : 'text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white'
              }`}
            >
              <Award className="w-4 h-4 shrink-0 text-rose-300" />
              <div className="truncate">
                <div className="font-semibold">Kelola Kepengurusan</div>
                <div className="text-[10px] opacity-80">Pembina, Pengurus & SK</div>
              </div>
            </button>
          )}

          {canOrganisasi && (
            <button
              type="button"
              onClick={() => setActiveTab('keanggotaan')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-all ${
                activeTab === 'keanggotaan'
                  ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                  : 'text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0 text-emerald-300" />
              <div className="truncate">
                <div className="font-semibold">Kelola Keanggotaan</div>
                <div className="text-[10px] opacity-80">NTA, Foto & KTA Virtual</div>
              </div>
            </button>
          )}

          {canInventaris && (
            <button
              type="button"
              onClick={() => setActiveTab('inventaris')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-all ${
                activeTab === 'inventaris'
                  ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                  : 'text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white'
              }`}
            >
              <Package className="w-4 h-4 shrink-0 text-sky-300" />
              <div className="truncate">
                <div className="font-semibold">Kelola Inventaris</div>
                <div className="text-[10px] opacity-80">Aset, Kondisi & Inspeksi</div>
              </div>
            </button>
          )}

          {canAgenda && (
            <button
              type="button"
              onClick={() => setActiveTab('agenda')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-all ${
                activeTab === 'agenda'
                  ? 'bg-gradient-to-r from-[#800020] to-[#4C0519] text-white shadow-md'
                  : 'text-[#DFC7CF] hover:bg-[#2C101A] hover:text-white'
              }`}
            >
              <CalendarDays className="w-4 h-4 shrink-0 text-violet-300" />
              <div className="truncate">
                <div className="font-semibold">Agenda & Tiket QR</div>
                <div className="text-[10px] opacity-80">Kegiatan & Presensi</div>
              </div>
            </button>
          )}

          <div className="mt-auto pt-4 border-t border-[#331520] hidden md:block">
            <div className="p-3 rounded-xl bg-[#230C15] border border-[#3D1A26] text-[11px] text-[#B894A1] space-y-1">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                <span>Navigasi Kilat</span>
              </div>
              <p>Tekan <kbd className="px-1.5 py-0.5 rounded bg-[#2D101B] border border-[#4E2231] text-[10px] text-white">⌘K</kbd> untuk mencari data anggota atau menu kapan saja.</p>
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Isi Dokumen Panduan */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 text-sm">
          {/* TAB 1: RINGKASAN MEMULAI */}
          {activeTab === 'ringkasan' && (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs font-semibold mb-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Selamat Datang Admin SIPRAMYA</span>
                </div>
                <h3 className="text-xl font-bold text-white tracking-tight">
                  Alur Kerja & Pengenalan Sistem
                </h3>
                <p className="text-xs text-[#B894A1] mt-1 leading-relaxed">
                  SIPRAMYA dirancang untuk menyederhanakan tata kelola administrasi organisasi Gerakan Pramuka
                  dari tingkat Gugus Depan hingga Ranting secara terpusat, modern, dan aman.
                </p>
              </div>

              {/* 3 Pilar Utama */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-rose-900/30 border border-rose-500/30 flex items-center justify-center text-rose-300">
                    <Award className="w-4 h-4" />
                  </div>
                  <h4 className="font-semibold text-white text-xs">1. Kepengurusan</h4>
                  <p className="text-[11px] text-[#B894A1] leading-relaxed">
                    Mencatat profil Pembina & Pengurus, nomor SK, masa bakti, serta mencetak kartu identitas resmi.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-900/30 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
                    <Users className="w-4 h-4" />
                  </div>
                  <h4 className="font-semibold text-white text-xs">2. Keanggotaan</h4>
                  <p className="text-[11px] text-[#B894A1] leading-relaxed">
                    Database anggota dengan NTA unik, foto otomatis transparan, kartu KTA Virtual instan PNG, dan status keaktifan.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-sky-900/30 border border-sky-500/30 flex items-center justify-center text-sky-300">
                    <Package className="w-4 h-4" />
                  </div>
                  <h4 className="font-semibold text-white text-xs">3. Inventaris</h4>
                  <p className="text-[11px] text-[#B894A1] leading-relaxed">
                    Pencatatan aset sarana & prasarana, pelacakan kondisi fisik, serta peringatan inspeksi berkala.
                  </p>
                </div>
              </div>

              {/* Fitur Utama Lainnya */}
              <div className="p-4 rounded-xl bg-[#230C15] border border-[#4E2231] space-y-2.5">
                <h4 className="font-semibold text-white text-xs flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>Kiat Penting untuk Pengelolaan Data</span>
                </h4>
                <ul className="text-xs text-[#DFC7CF] space-y-1.5 list-disc list-inside">
                  <li>Semua perubahan data disimpan secara otomatis di peramban Anda.</li>
                  <li>Untuk mencadangkan seluruh data, buka menu <strong>Agenda → Pengaturan → Cadangkan Data (JSON)</strong>.</li>
                  <li>Jika Anda berpindah perangkat, cukup impor file JSON tersebut untuk memulihkan seluruh data secara utuh.</li>
                  <li>KTA Virtual dapat diunduh dalam format PNG resolusi tinggi dengan QR Code terverifikasi.</li>
                </ul>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleAction(defaultRoute.menuId, defaultRoute.submenuId)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#800020] to-[#4C0519] text-white text-xs font-semibold hover:from-[#9B1234] hover:to-[#630922] transition-all"
                >
                  <span>{isAdminUtama ? 'Buka Beranda Dashboard' : 'Buka Menu Utama Anda'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: PENGURUSAN */}
          {activeTab === 'kepengurusan' && (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs font-semibold mb-2">
                  <Award className="w-3.5 h-3.5" />
                  <span>Modul Kepengurusan</span>
                </div>
                <h3 className="text-xl font-bold text-white tracking-tight">
                  Cara Mengelola Data Pengurus & Pembina
                </h3>
                <p className="text-xs text-[#B894A1] mt-1 leading-relaxed">
                  Modul kepengurusan mengelompokkan Pembina Gugus Depan, Pengurus Organisasi/Ranting, dan Satuan Binaan.
                </p>
              </div>

              {/* Langkah demi Langkah */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#800020] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="font-semibold text-white text-sm">Menambah atau Mengedit Pembina</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Organisasi → Kelola Pembina</strong>.</p>
                    <p>Klik tombol <strong>+ Tambah Pembina</strong> di kanan atas tabel.</p>
                    <p>Lengkapi Nama Lengkap, NTA, Satuan Binaan (misal: Pasukan Penggalang Putra), Status Kualifikasi (KPD/KPL/KMD/KML), No Telepon, dan unggah foto profil.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#800020] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h4 className="font-semibold text-white text-sm">Menambah Pengurus Organisasi</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Organisasi → Kelola Organisasi</strong>.</p>
                    <p>Klik <strong>Tambah Pengurus</strong> pada kartu organisasi terkait.</p>
                    <p>Pilih anggota serta tentukan Jabatan (misal: Ketua Dewan Kerja, Sekretaris, Bendahara) dan Masa Bakti.</p>
                    <p>Daftar pengurus dapat langsung ditinjau melalui tombol <strong>Lihat Pengurus</strong> maupun profil organisasi.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#800020] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="font-semibold text-white text-sm">Melihat Kartu KTA Pembina</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Klik tombol <strong>Lihat Profil & KTA</strong> pada baris tabel Pembina.</p>
                    <p>Dialog Pop-up di tengah akan menampilkan KTA Virtual lengkap dengan tombol <strong>Unduh PNG</strong> dan <strong>Cetak Kartu</strong>.</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => handleAction('organisasi', 'pembina')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2A1019] border border-[#4E2231] hover:bg-[#361320] text-xs font-semibold text-white transition-all"
                >
                  <span>Buka Kelola Pembina</span>
                  <ChevronRight className="w-3.5 h-3.5 text-rose-400" />
                </button>
                <button
                  type="button"
                  onClick={() => handleAction('organisasi', 'ambacana')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-xs font-semibold text-white transition-all"
                >
                  <span>Buka Kelola Organisasi</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: KEANGGOTAAN */}
          {activeTab === 'keanggotaan' && (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs font-semibold mb-2">
                  <Users className="w-3.5 h-3.5" />
                  <span>Modul Keanggotaan & KTA</span>
                </div>
                <h3 className="text-xl font-bold text-white tracking-tight">
                  Cara Mengelola Data Anggota & KTA Virtual
                </h3>
                <p className="text-xs text-[#B894A1] mt-1 leading-relaxed">
                  Menyimpan biodata anggota, NTA unik, foto profil potret, hingga pencetakan Kartu Tanda Anggota (KTA) digital.
                </p>
              </div>

              {/* Langkah demi Langkah */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="font-semibold text-white text-sm">Pendaftaran Anggota Baru</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Organisasi → Kelola Anggota</strong>.</p>
                    <p>Klik tombol <strong>+ Tambah Anggota</strong>.</p>
                    <p>Isi <strong>NTA</strong> (Nomor Tanda Anggota), <strong>Nama Lengkap</strong>, <strong>Golongan</strong> (Siaga, Penggalang, Penegak, atau Pandega), <strong>Gugus Depan</strong>, dan tanggal lahir.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h4 className="font-semibold text-white text-sm">Unggah Foto & Penghapusan Latar Otomatis</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Unggah pas foto formal anggota berlatar polos.</p>
                    <p>Sistem SIPRAMYA secara cerdas akan mengekstrak siluet potret anggota tanpa latar belakang agar serasi dengan kartu KTA.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="font-semibold text-white text-sm">Menyesuaikan Posisi Foto KTA</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka dialog detail anggota, lalu aktifkan tombol <strong>Sesuaikan Foto KTA</strong>.</p>
                    <p>Gunakan slider Zoom atau seret (drag) foto langsung di kartu untuk mengatur tinggi dan lebar yang sempurna.</p>
                    <p>Klik <strong>Simpan Penyesuaian Foto</strong> setelah pas.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      4
                    </span>
                    <h4 className="font-semibold text-white text-sm">Unduh & Cetak Kartu KTA Virtual</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Klik tombol <strong>Unduh KTA (PNG)</strong> untuk menyimpan gambar beresolusi tinggi (1000x1600 piksel) yang siap cetak di PVC card atau kertas laminasi.</p>
                    <p>Gunakan tombol <strong>Cetak Kartu</strong> untuk langsung mencetak dokumen fisik melalui dialog printer.</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => handleAction('organisasi', 'kelola-anggota')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-800 to-emerald-950 text-white text-xs font-semibold hover:from-emerald-700 hover:to-emerald-900 transition-all"
                >
                  <span>Buka Kelola Anggota</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: INVENTARIS */}
          {activeTab === 'inventaris' && (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-950/40 border border-sky-500/30 text-sky-200 text-xs font-semibold mb-2">
                  <Package className="w-3.5 h-3.5" />
                  <span>Modul Inventaris & Sarpras</span>
                </div>
                <h3 className="text-xl font-bold text-white tracking-tight">
                  Cara Mengelola Aset & Inventaris Pramuka
                </h3>
                <p className="text-xs text-[#B894A1] mt-1 leading-relaxed">
                  Menjaga kerapian barang milik gugus depan/ranting seperti tenda, tongkat, bendera, alat perkemahan, dan media pelatihan.
                </p>
              </div>

              {/* Langkah demi Langkah */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-sky-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="font-semibold text-white text-sm">Menambahkan Barang Baru</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Inventaris → Daftar Barang</strong>.</p>
                    <p>Klik tombol <strong>+ Tambah Barang</strong>.</p>
                    <p>Isi <strong>Kode Barang</strong> (misal: TND-01), <strong>Nama Barang</strong> (Tenda Dome Kapasitas 4 Orang), <strong>Kategori</strong>, <strong>Jumlah Unit</strong>, dan <strong>Lokasi Penyimpanan</strong>.</p>
                    <p>Pilih status awal kondisi: <strong>Baik</strong>, <strong>Rusak Ringan</strong>, atau <strong>Perlu Perbaikan</strong>.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-sky-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h4 className="font-semibold text-white text-sm">Inspeksi & Tinjau Aset Berkala</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Inventaris → Tinjau Aset</strong>.</p>
                    <p>Setiap setelah kegiatan perkemahan atau latihan mingguan, catat kondisi terbaru barang dengan klik tombol <strong>Inspeksi</strong>.</p>
                    <p>Jika kondisi diubah menjadi Rusak atau Perlu Perbaikan, sistem otomatis memunculkan peringatan pada lonceng notifikasi bilah atas.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-sky-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="font-semibold text-white text-sm">Mengatur Kategori Inventaris</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Inventaris → Kategori</strong>.</p>
                    <p>Anda dapat membuat kategori baru seperti <em>Pionering, Perlengkapan Berkemah, Elektronik, Seragam</em> untuk memudahkan klasifikasi barang.</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => handleAction('inventaris', 'kelola-inventaris')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-sky-800 to-sky-950 text-white text-xs font-semibold hover:from-sky-700 hover:to-sky-900 transition-all"
                >
                  <span>Buka Kelola Inventaris</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleAction('inventaris', 'tinjau-aset')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2A1019] border border-[#4E2231] text-xs font-semibold text-white hover:bg-[#361320] transition-all"
                >
                  <span>Buka Tinjau Aset</span>
                  <ChevronRight className="w-3.5 h-3.5 text-rose-400" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 5: AGENDA & QR */}
          {activeTab === 'agenda' && (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-950/40 border border-violet-500/30 text-violet-200 text-xs font-semibold mb-2">
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Modul Agenda & Presensi QR</span>
                </div>
                <h3 className="text-xl font-bold text-white tracking-tight">
                  Cara Mengatur Jadwal Acara & Tiket Cek-In
                </h3>
                <p className="text-xs text-[#B894A1] mt-1 leading-relaxed">
                  Membuat kegiatan kepramukaan, mengelola kuota peserta, dan mencatat kehadiran secara cepat lewat kode QR.
                </p>
              </div>

              {/* Langkah demi Langkah */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-violet-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="font-semibold text-white text-sm">Membuat Agenda Baru</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Agenda → Daftar Acara</strong>.</p>
                    <p>Klik tombol <strong>+ Tambah Acara</strong>.</p>
                    <p>Isi Nama Kegiatan, Tanggal Pelaksanaan, Lokasi, Kuota Peserta, dan Status Kegiatan.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-violet-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h4 className="font-semibold text-white text-sm">Mendaftarkan Peserta & Mendapatkan Tiket QR</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Agenda → Peserta Kegiatan</strong>.</p>
                    <p>Tambahkan peserta ke agenda yang sesuai.</p>
                    <p>Sistem secara otomatis membuat Kode Tiket unik dan kartu QR Code untuk peserta tersebut.</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#18080D] border border-[#3D1A26] space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-violet-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="font-semibold text-white text-sm">Presensi / Cek-In Loket QR</h4>
                  </div>
                  <div className="text-xs text-[#DFC7CF] pl-8 space-y-1.5">
                    <p>Buka submenu <strong>Agenda → Loket Cek In QR</strong> saat hari pelaksanaan acara.</p>
                    <p>Arahkan kamera ke QR Code peserta, atau ketik langsung kode tiket / NTA untuk mencatat kehadiran seketika.</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => handleAction('agenda', 'daftar-acara')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-800 to-violet-950 text-white text-xs font-semibold hover:from-violet-700 hover:to-violet-900 transition-all"
                >
                  <span>Buka Daftar Acara</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleAction('agenda', 'cek-in-qr')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2A1019] border border-[#4E2231] text-xs font-semibold text-white hover:bg-[#361320] transition-all"
                >
                  <span>Buka Loket Cek-In QR</span>
                  <ChevronRight className="w-3.5 h-3.5 text-rose-400" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
