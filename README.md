# SIPRAMUKA — Sistem Informasi Manajemen Organisasi Gerakan Pramuka

Aplikasi Web Manajemen Organisasi Gerakan Pramuka berbasis React, TypeScript, Vite, dan Tailwind CSS yang siap disinkronkan ke GitHub dan dideploy ke Vercel (`vercel.app`).

## Fitur Utama

- **Dashboard**: Ringkasan Utama, Pengurus, Ambalan, Saka / Sako, dan Presentase Pa / Pi.
- **Kepengurusan**: Kelola Pengurus, Kelola Organisasi, serta Ekspor Data CSV & JSON.
- **Keanggotaan**: Kelola Anggota dengan pencarian & filter Pa/Pi serta tingkatan SKU, plus Ekspor Data.
- **Karier**: Pemantauan progres SKU/TKK dan seleksi Pramuka Garuda.
- **Inventaris**: Kelola Inventaris, Kelola Kategori, Tinjau Aset, dan Inspeksi Rutin.
- **Agenda**: Daftar Acara, Peserta Kegiatan, Kartu Peserta dengan QR Code siap cetak, Cek-In QR, dan Pengaturan (termasuk Backup/Restore JSON dan jembatan sinkronisasi Google Apps Script opsional).

## Pengembangan Lokal

```bash
npm install
npm run dev
```

## Build Produksi

```bash
npm run build
npm run preview
```

## Deploy ke GitHub & Vercel

1. Push repositori ini ke GitHub.
2. Buka [vercel.com](https://vercel.com), klik **Add New Project**, lalu pilih repositori GitHub Anda.
3. Vercel akan otomatis mendeteksi konfigurasi dari `vercel.json` (`npm run build` -> output `dist`). Klik **Deploy**.
