/**
 * ============================================================================
 * SIPRAMUKA - GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * Sistem Informasi Manajemen Organisasi Gerakan Pramuka
 * ============================================================================
 * Fitur:
 * - Otomatis membuat & menginisialisasi tab Google Sheets jika belum ada
 * - CRUD lengkap untuk Pengurus, Organisasi, Anggota, Karier, Inventaris, Agenda
 * - Endpoint Web App (doGet) untuk merender Index.html
 */

const SHEET_NAMES = {
  PENGURUS: 'Pengurus',
  ORGANISASI: 'Organisasi',
  ANGGOTA: 'Anggota',
  KARIER: 'Karier',
  INVENTARIS: 'Inventaris',
  AGENDA: 'Agenda',
  PESERTA_AGENDA: 'Peserta_Agenda'
};

/**
 * Menampilkan halaman utama Web App
 */
function doGet(e) {
  initDatabase(); // Pastikan sheet & data awal tersedia
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('SIPRAMUKA - Dashboard Organisasi Pramuka')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

/**
 * Mendapatkan Spreadsheet aktif atau membuat baru jika dijalankan standalone
 */
function getDbSpreadsheet() {
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    const props = PropertiesService.getScriptProperties();
    let ssId = props.getProperty('SIPRAMUKA_SS_ID');
    if (ssId) {
      try {
        ss = SpreadsheetApp.openById(ssId);
      } catch (err) {
        ss = null;
      }
    }
    if (!ss) {
      ss = SpreadsheetApp.create('Database_SIPRAMUKA_2026');
      props.setProperty('SIPRAMUKA_SS_ID', ss.getId());
    }
  }
  return ss;
}

/**
 * Inisialisasi seluruh tab sheet dan isi data sampel awal jika sheet baru dibuat
 */
function initDatabase() {
  const ss = getDbSpreadsheet();

  const schemas = {
    [SHEET_NAMES.PENGURUS]: {
      headers: ['id', 'nta', 'nama', 'jabatan', 'unit', 'gender', 'status', 'masaBakti'],
      seed: [
        [1, '09.01.001.0012', 'Kak Dr. H. Ahmad Fauzi', 'Ketua Majelis Pembimbing (Kamabigus)', 'Gugus Depan 01.045', 'Pa', 'Aktif', '2024-2027'],
        [2, '09.01.001.0045', 'Kak Siti Aminah, M.Pd', 'Pembina Putri (Pi)', 'Ambalan Cut Nyak Dien', 'Pi', 'Aktif', '2024-2027'],
        [3, '09.01.001.0078', 'Kak Budi Santoso, S.Pd', 'Pembina Putra (Pa)', 'Ambalan Diponegoro', 'Pa', 'Aktif', '2024-2027'],
        [4, '09.01.001.0102', 'Kak Rina Marlina', 'Sekretaris & Bendahara', 'Dewan Ambalan', 'Pi', 'Aktif', '2025-2026']
      ]
    },
    [SHEET_NAMES.ORGANISASI]: {
      headers: ['id', 'kode', 'nama', 'jenis', 'pangkalan', 'jumlahAnggota', 'pembina'],
      seed: [
        [1, '01.045', 'Ambalan Pangeran Diponegoro', 'Ambalan (Pa)', 'SMA Negeri 1 Nusantara', 68, 'Kak Budi Santoso'],
        [2, '01.046', 'Ambalan Cut Nyak Dien', 'Ambalan (Pi)', 'SMA Negeri 1 Nusantara', 74, 'Kak Siti Aminah'],
        [3, 'SAKA-BH', 'Saka Bhayangkara Ranting', 'Satuan Karya (Saka)', 'Polsek Kota', 42, 'Kak Iptu Hendra'],
        [4, 'SAKO-MI', 'Sako Ma\'arif NU', 'Satuan Komunitas (Sako)', 'Kwarcab Kota', 55, 'Kak Ust. Syarif']
      ]
    },
    [SHEET_NAMES.ANGGOTA]: {
      headers: ['id', 'nta', 'nama', 'gender', 'golongan', 'tingkatan', 'ambalan', 'status'],
      seed: [
        [1, '09.01.045.202401', 'Muhammad Rizky Fadillah', 'Pa', 'Penegak', 'Laksana', 'Diponegoro', 'Aktif'],
        [2, '09.01.046.202402', 'Aisyah Putri Maharani', 'Pi', 'Penegak', 'Laksana', 'Cut Nyak Dien', 'Aktif'],
        [3, '09.01.045.202403', 'Bagas Kara Wijaya', 'Pa', 'Penegak', 'Bantara', 'Diponegoro', 'Aktif'],
        [4, '09.01.046.202404', 'Nadia Safira', 'Pi', 'Penegak', 'Bantara', 'Cut Nyak Dien', 'Aktif']
      ]
    },
    [SHEET_NAMES.KARIER]: {
      headers: ['id', 'nama', 'nta', 'program', 'tkkWajib', 'progres', 'status'],
      seed: [
        [1, 'Zahra Khairunnisa', '09.01.046.202506', 'Seleksi Pramuka Garuda 2026', '10/10 Tuntas', 95, 'Lolos Verifikasi'],
        [2, 'Muhammad Rizky Fadillah', '09.01.045.202401', 'Kenaikan Tingkat Penegak Laksana', '8/10 Tuntas', 80, 'Uji SKU Tahap 2']
      ]
    },
    [SHEET_NAMES.INVENTARIS]: {
      headers: ['id', 'kode', 'nama', 'kategori', 'jumlah', 'kondisi', 'lokasi', 'terakhirInspeksi'],
      seed: [
        [1, 'INV-TND-01', 'Tenda Regu Kapasitas 10 Orang', 'Perkemahan', 8, 'Baik', 'Gudang Sanggar Bakti', '2026-11-15'],
        [2, 'INV-TLI-02', 'Tali Pramuka Rami 10 Meter', 'Pioneering', 45, 'Baik', 'Rak B - Sanggar', '2026-11-20'],
        [3, 'INV-TKT-03', 'Tongkat Bambu Standar 160cm', 'Pioneering', 60, 'Perlu Perbaikan', 'Gudang Luar', '2026-10-10'],
        [4, 'INV-KMP-04', 'Kompas Bidik Prisma Militer', 'Navigasi & Peta', 12, 'Baik', 'Lemari Kaca Utama', '2026-11-28']
      ]
    },
    [SHEET_NAMES.AGENDA]: {
      headers: ['id', 'kode', 'nama', 'tanggal', 'lokasi', 'kuota', 'terdaftar', 'status'],
      seed: [
        [1, 'EVT-2026-01', 'Perkemahan Sabtu Minggu (PERSAMI) & Pelantikan Bantara', '12 - 13 Desember 2026', 'Bumi Perkemahan Cibubur', 120, 108, 'Pendaftaran Dibuka'],
        [2, 'EVT-2026-02', 'Lomba Tingkat II & Jelajah Alam Nusantara', '20 Januari 2027', 'Kawasan Wisata Alam', 80, 64, 'Akan Datang']
      ]
    },
    [SHEET_NAMES.PESERTA_AGENDA]: {
      headers: ['id', 'kodeTiket', 'nama', 'nta', 'acara', 'sangga', 'checkin', 'waktuCheckin'],
      seed: [
        [1, 'PRK-8821', 'Muhammad Rizky Fadillah', '09.01.045.202401', 'PERSAMI & Pelantikan Bantara', 'Sangga Perintis Pa', true, '07:45 WIB'],
        [2, 'PRK-8822', 'Aisyah Putri Maharani', '09.01.046.202402', 'PERSAMI & Pelantikan Bantara', 'Sangga Pendobrak Pi', true, '07:52 WIB'],
        [3, 'PRK-8823', 'Bagas Kara Wijaya', '09.01.045.202403', 'PERSAMI & Pelantikan Bantara', 'Sangga Penegas Pa', false, '-'],
        [4, 'PRK-8824', 'Nadia Safira', '09.01.046.202404', 'PERSAMI & Pelantikan Bantara', 'Sangga Pelaksana Pi', false, '-']
      ]
    }
  };

  Object.keys(schemas).forEach(sheetName => {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      const { headers, seed } = schemas[sheetName];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      if (seed && seed.length > 0) {
        sheet.getRange(2, 1, seed.length, headers.length).setValues(seed);
      }
    }
  });
}

/**
 * Helper membaca satu sheet menjadi array of objects
 */
function readSheetAsObjects(sheetName) {
  const ss = getDbSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];

  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = row[idx];
    });
    return obj;
  });
}

/**
 * API: Mengambil seluruh data dari Google Sheets sekaligus untuk Frontend
 */
function getAllAppData() {
  initDatabase();
  const ss = getDbSpreadsheet();
  return {
    spreadsheetUrl: ss.getUrl(),
    pengurus: readSheetAsObjects(SHEET_NAMES.PENGURUS),
    organisasi: readSheetAsObjects(SHEET_NAMES.ORGANISASI),
    anggota: readSheetAsObjects(SHEET_NAMES.ANGGOTA),
    partisipanKarier: readSheetAsObjects(SHEET_NAMES.KARIER),
    inventaris: readSheetAsObjects(SHEET_NAMES.INVENTARIS),
    agenda: readSheetAsObjects(SHEET_NAMES.AGENDA),
    pesertaAgenda: readSheetAsObjects(SHEET_NAMES.PESERTA_AGENDA)
  };
}

/**
 * API: Menambahkan baris baru ke Sheet tertentu
 */
function addRecord(sheetName, recordObj) {
  const ss = getDbSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Sheet tidak ditemukan: ' + sheetName);

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  recordObj.id = Date.now();
  const newRow = headers.map(h => recordObj[h] !== undefined ? recordObj[h] : '');
  sheet.appendRow(newRow);
  return getAllAppData();
}

/**
 * API: Menghapus baris berdasarkan ID
 */
function deleteRecordById(sheetName, id) {
  const ss = getDbSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Sheet tidak ditemukan: ' + sheetName);

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      break;
    }
  }
  return getAllAppData();
}

/**
 * API: Memperbarui satu atau beberapa kolom berdasarkan ID
 */
function updateRecordById(sheetName, id, updatesObj) {
  const ss = getDbSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Sheet tidak ditemukan: ' + sheetName);

  const data = sheet.getDataRange().getValues();
  const headers = data[0];

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      Object.keys(updatesObj).forEach(key => {
        const colIdx = headers.indexOf(key);
        if (colIdx !== -1) {
          sheet.getRange(i + 1, colIdx + 1).setValue(updatesObj[key]);
        }
      });
      break;
    }
  }
  return getAllAppData();
}

/**
 * API: Cek-In QR berdasarkan kodeTiket
 */
function checkInPesertaByCode(kodeTiket) {
  const ss = getDbSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.PESERTA_AGENDA);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const codeCol = headers.indexOf('kodeTiket');
  const checkinCol = headers.indexOf('checkin');
  const timeCol = headers.indexOf('waktuCheckin');
  const namaCol = headers.indexOf('nama');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][codeCol]).toUpperCase() === String(kodeTiket).toUpperCase()) {
      const waktu = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'HH:mm') + ' WIB';
      sheet.getRange(i + 1, checkinCol + 1).setValue(true);
      sheet.getRange(i + 1, timeCol + 1).setValue(waktu);
      return {
        success: true,
        nama: data[i][namaCol],
        waktu: waktu,
        data: getAllAppData()
      };
    }
  }
  return { success: false, message: 'Kode tiket tidak ditemukan di database.' };
}