export interface ProvinceRegion {
  nama: string;
  kabupatenKota: string[];
}

export const INDONESIA_PROVINCES: ProvinceRegion[] = [
  {
    nama: 'Aceh',
    kabupatenKota: ['Kota Banda Aceh', 'Kota Sabang', 'Kota Lhokseumawe', 'Kota Langsa', 'Kab. Aceh Besar', 'Kab. Pidie', 'Kab. Bireuen', 'Kab. Aceh Tengah'],
  },
  {
    nama: 'Sumatera Utara',
    kabupatenKota: ['Kota Medan', 'Kota Binjai', 'Kota Pematangsiantar', 'Kota Tebing Tinggi', 'Kota Padangsidimpuan', 'Kab. Deli Serdang', 'Kab. Langkat', 'Kab. Karo', 'Kab. Simalungun'],
  },
  {
    nama: 'Sumatera Barat',
    kabupatenKota: ['Kota Padang', 'Kota Bukittinggi', 'Kota Payakumbuh', 'Kota Pariaman', 'Kota Solok', 'Kab. Agam', 'Kab. Tanah Datar', 'Kab. Lima Puluh Kota'],
  },
  {
    nama: 'Riau',
    kabupatenKota: ['Kota Pekanbaru', 'Kota Dumai', 'Kab. Kampar', 'Kab. Siak', 'Kab. Bengkalis', 'Kab. Pelalawan', 'Kab. Indragiri Hulu'],
  },
  {
    nama: 'Kepulauan Riau',
    kabupatenKota: ['Kota Batam', 'Kota Tanjungpinang', 'Kab. Bintan', 'Kab. Karimun', 'Kab. Natuna'],
  },
  {
    nama: 'Jambi',
    kabupatenKota: ['Kota Jambi', 'Kota Sungai Penuh', 'Kab. Muaro Jambi', 'Kab. Batanghari', 'Kab. Bungo', 'Kab. Kerinci'],
  },
  {
    nama: 'Sumatera Selatan',
    kabupatenKota: ['Kota Palembang', 'Kota Prabumulih', 'Kota Lubuklinggau', 'Kota Pagar Alam', 'Kab. Banyuasin', 'Kab. Ogan Ilir', 'Kab. Muara Enim'],
  },
  {
    nama: 'Kepulauan Bangka Belitung',
    kabupatenKota: ['Kota Pangkalpinang', 'Kab. Bangka', 'Kab. Bangka Tengah', 'Kab. Belitung'],
  },
  {
    nama: 'Bengkulu',
    kabupatenKota: ['Kota Bengkulu', 'Kab. Rejang Lebong', 'Kab. Bengkulu Utara', 'Kab. Kepahiang'],
  },
  {
    nama: 'Lampung',
    kabupatenKota: ['Kota Bandar Lampung', 'Kota Metro', 'Kab. Lampung Selatan', 'Kab. Lampung Tengah', 'Kab. Lampung Timur', 'Kab. Pringsewu'],
  },
  {
    nama: 'DKI Jakarta',
    kabupatenKota: ['Kota Jakarta Pusat', 'Kota Jakarta Utara', 'Kota Jakarta Barat', 'Kota Jakarta Selatan', 'Kota Jakarta Timur', 'Kab. Kepulauan Seribu'],
  },
  {
    nama: 'Banten',
    kabupatenKota: ['Kota Serang', 'Kota Tangerang', 'Kota Tangerang Selatan', 'Kota Cilegon', 'Kab. Tangerang', 'Kab. Serang', 'Kab. Lebak', 'Kab. Pandeglang'],
  },
  {
    nama: 'Jawa Barat',
    kabupatenKota: ['Kota Bandung', 'Kota Bekasi', 'Kota Bogor', 'Kota Depok', 'Kota Cimahi', 'Kota Tasikmalaya', 'Kota Cirebon', 'Kota Sukabumi', 'Kota Banjar', 'Kab. Garut', 'Kab. Bandung', 'Kab. Bandung Barat', 'Kab. Bogor', 'Kab. Bekasi', 'Kab. Karawang', 'Kab. Cianjur', 'Kab. Sumedang', 'Kab. Tasikmalaya', 'Kab. Cirebon', 'Kab. Purwakarta', 'Kab. Subang', 'Kab. Indramayu', 'Kab. Majalengka', 'Kab. Kuningan', 'Kab. Ciamis', 'Kab. Pangandaran'],
  },
  {
    nama: 'Jawa Tengah',
    kabupatenKota: ['Kota Semarang', 'Kota Surakarta', 'Kota Magelang', 'Kota Salatiga', 'Kota Pekalongan', 'Kota Tegal', 'Kab. Banyumas', 'Kab. Cilacap', 'Kab. Kebumen', 'Kab. Klaten', 'Kab. Kudus', 'Kab. Pati', 'Kab. Boyolali', 'Kab. Brebes'],
  },
  {
    nama: 'DI Yogyakarta',
    kabupatenKota: ['Kota Yogyakarta', 'Kab. Sleman', 'Kab. Bantul', 'Kab. Kulon Progo', 'Kab. Gunungkidul'],
  },
  {
    nama: 'Jawa Timur',
    kabupatenKota: ['Kota Surabaya', 'Kota Malang', 'Kota Kediri', 'Kota Blitar', 'Kota Madiun', 'Kota Mojokerto', 'Kota Pasuruan', 'Kota Probolinggo', 'Kota Batu', 'Kab. Sidoarjo', 'Kab. Gresik', 'Kab. Malang', 'Kab. Jember', 'Kab. Banyuwangi', 'Kab. Lamongan'],
  },
  {
    nama: 'Bali',
    kabupatenKota: ['Kota Denpasar', 'Kab. Badung', 'Kab. Gianyar', 'Kab. Tabanan', 'Kab. Buleleng', 'Kab. Klungkung', 'Kab. Karangasem'],
  },
  {
    nama: 'Nusa Tenggara Barat',
    kabupatenKota: ['Kota Mataram', 'Kota Bima', 'Kab. Lombok Barat', 'Kab. Lombok Tengah', 'Kab. Lombok Timur', 'Kab. Sumbawa'],
  },
  {
    nama: 'Nusa Tenggara Timur',
    kabupatenKota: ['Kota Kupang', 'Kab. Kupang', 'Kab. Ende', 'Kab. Manggarai', 'Kab. Manggarai Barat', 'Kab. Sikka'],
  },
  {
    nama: 'Kalimantan Barat',
    kabupatenKota: ['Kota Pontianak', 'Kota Singkawang', 'Kab. Kubu Raya', 'Kab. Mempawah', 'Kab. Sambas', 'Kab. Ketapang'],
  },
  {
    nama: 'Kalimantan Tengah',
    kabupatenKota: ['Kota Palangka Raya', 'Kab. Kotawaringin Timur', 'Kab. Kotawaringin Barat', 'Kab. Kapuas'],
  },
  {
    nama: 'Kalimantan Selatan',
    kabupatenKota: ['Kota Banjarmasin', 'Kota Banjarbaru', 'Kab. Banjar', 'Kab. Tanah Laut', 'Kab. Barito Kuala'],
  },
  {
    nama: 'Kalimantan Timur',
    kabupatenKota: ['Kota Samarinda', 'Kota Balikpapan', 'Kota Bontang', 'Kab. Kutai Kartanegara', 'Kab. Penajam Paser Utara', 'Kab. Berau'],
  },
  {
    nama: 'Kalimantan Utara',
    kabupatenKota: ['Kota Tarakan', 'Kab. Bulungan', 'Kab. Malinau', 'Kab. Nunukan'],
  },
  {
    nama: 'Sulawesi Utara',
    kabupatenKota: ['Kota Manado', 'Kota Bitung', 'Kota Tomohon', 'Kota Kotamobagu', 'Kab. Minahasa', 'Kab. Minahasa Utara'],
  },
  {
    nama: 'Gorontalo',
    kabupatenKota: ['Kota Gorontalo', 'Kab. Gorontalo', 'Kab. Bone Bolango', 'Kab. Boalemo'],
  },
  {
    nama: 'Sulawesi Tengah',
    kabupatenKota: ['Kota Palu', 'Kab. Donggala', 'Kab. Sigi', 'Kab. Poso', 'Kab. Banggai'],
  },
  {
    nama: 'Sulawesi Barat',
    kabupatenKota: ['Kab. Mamuju', 'Kab. Polewali Mandar', 'Kab. Majene', 'Kab. Mamasa'],
  },
  {
    nama: 'Sulawesi Selatan',
    kabupatenKota: ['Kota Makassar', 'Kota Parepare', 'Kota Palopo', 'Kab. Gowa', 'Kab. Maros', 'Kab. Bone', 'Kab. Bulukumba'],
  },
  {
    nama: 'Sulawesi Tenggara',
    kabupatenKota: ['Kota Kendari', 'Kota Baubau', 'Kab. Konawe', 'Kab. Kolaka', 'Kab. Muna'],
  },
  {
    nama: 'Maluku',
    kabupatenKota: ['Kota Ambon', 'Kota Tual', 'Kab. Maluku Tengah', 'Kab. Buru'],
  },
  {
    nama: 'Maluku Utara',
    kabupatenKota: ['Kota Ternate', 'Kota Tidore Kepulauan', 'Kab. Halmahera Barat', 'Kab. Halmahera Tengah'],
  },
  {
    nama: 'Papua',
    kabupatenKota: ['Kota Jayapura', 'Kab. Jayapura', 'Kab. Biak Numfor', 'Kab. Kepulauan Yapen'],
  },
  {
    nama: 'Papua Barat',
    kabupatenKota: ['Kab. Manokwari', 'Kab. Fakfak', 'Kab. Kaimana', 'Kab. Teluk Bintuni'],
  },
  {
    nama: 'Papua Selatan',
    kabupatenKota: ['Kab. Merauke', 'Kab. Boven Digoel', 'Kab. Mappi', 'Kab. Asmat'],
  },
  {
    nama: 'Papua Tengah',
    kabupatenKota: ['Kab. Nabire', 'Kab. Mimika', 'Kab. Paniai', 'Kab. Dogiyai'],
  },
  {
    nama: 'Papua Pegunungan',
    kabupatenKota: ['Kab. Jayawijaya', 'Kab. Yahukimo', 'Kab. Tolikara', 'Kab. Lanny Jaya'],
  },
  {
    nama: 'Papua Barat Daya',
    kabupatenKota: ['Kota Sorong', 'Kab. Sorong', 'Kab. Raja Ampat', 'Kab. Sorong Selatan'],
  },
];

export const KECAMATAN_BY_KABUPATEN: Record<string, string[]> = {
  'Kab. Garut': [
    'Garut Kota',
    'Tarogong Kidul',
    'Tarogong Kaler',
    'Karangpawitan',
    'Banyuresmi',
    'Wanaraja',
    'Samarang',
    'Pasirwangi',
    'Leles',
    'Kadungora',
    'Limbangan',
    'Cibatu',
    'Malangbong',
    'Cisurupan',
    'Cikajang',
    'Bayongbong',
    'Cilawu',
    'Pameungpeuk',
  ],
  'Kota Bandung': [
    'Coblong',
    'Cicendo',
    'Bandung Wetan',
    'Sumur Bandung',
    'Buahbatu',
    'Antapani',
    'Arcamanik',
    'Cibeunying Kaler',
    'Sukasari',
    'Andir',
    'Regol',
    'Lengkong',
  ],
  'Kab. Bandung': [
    'Soreang',
    'Baleendah',
    'Dayeuhkolot',
    'Bojongsoang',
    'Cileunyi',
    'Rancaekek',
    'Majalaya',
    'Banjaran',
    'Ciparay',
    'Margahayu',
  ],
  'Kab. Bandung Barat': [
    'Ngamprah',
    'Padalarang',
    'Lembang',
    'Cisarua',
    'Parongpong',
    'Batujajar',
    'Cililin',
  ],
  'Kota Cimahi': ['Cimahi Utara', 'Cimahi Tengah', 'Cimahi Selatan'],
  'Kota Tasikmalaya': [
    'Cihideung',
    'Tawang',
    'Cipedes',
    'Indihiang',
    'Kawalu',
    'Mangkubumi',
    'Tamansari',
  ],
  'Kab. Tasikmalaya': [
    'Singaparna',
    'Manonjaya',
    'Rajapolah',
    'Ciawi',
    'Sukaraja',
    'Karangnunggal',
  ],
  'Kota Bogor': [
    'Bogor Tengah',
    'Bogor Utara',
    'Bogor Selatan',
    'Bogor Timur',
    'Bogor Barat',
    'Tanah Sareal',
  ],
  'Kab. Bogor': ['Cibinong', 'Citeureup', 'Gunung Putri', 'Cileungsi', 'Bojonggede', 'Dramaga', 'Ciawi'],
  'Kota Bekasi': [
    'Bekasi Barat',
    'Bekasi Timur',
    'Bekasi Selatan',
    'Bekasi Utara',
    'Rawalumbu',
    'Jatiasih',
    'Pondok Gede',
  ],
  'Kota Depok': ['Beji', 'Pancoran Mas', 'Sukmajaya', 'Cimanggis', 'Sawangan', 'Cinere', 'Limo'],
  'Kota Jakarta Pusat': ['Gambir', 'Tanah Abang', 'Menteng', 'Senen', 'Cempaka Putih', 'Kemayoran'],
  'Kota Jakarta Selatan': ['Kebayoran Baru', 'Kebayoran Lama', 'Cilandak', 'Pasar Minggu', 'Tebet', 'Setiabudi'],
  'Kota Jakarta Timur': ['Matraman', 'Jatinegara', 'Cakung', 'Duren Sawit', 'Kramat Jati', 'Ciracas'],
  'Kota Jakarta Barat': ['Cengkareng', 'Grogol Petamburan', 'Kalideres', 'Kebon Jeruk', 'Palmerah'],
  'Kota Jakarta Utara': ['Kelapa Gading', 'Koja', 'Penjaringan', 'Tanjung Priok', 'Cilincing'],
  'Kota Tangerang': ['Tangerang', 'Karawaci', 'Cipondoh', 'Ciledug', 'Batuceper', 'Pinang'],
  'Kota Tangerang Selatan': ['Serpong', 'Serpong Utara', 'Pondok Aren', 'Ciputat', 'Pamulang'],
  'Kota Semarang': ['Semarang Tengah', 'Semarang Selatan', 'Banyumanik', 'Tembalang', 'Pedurungan'],
  'Kota Surakarta': ['Banjarsari', 'Jebres', 'Laweyan', 'Pasar Kliwon', 'Serengan'],
  'Kota Yogyakarta': ['Gondokusuman', 'Jetis', 'Umbulharjo', 'Kotagede', 'Danurejan', 'Wirobrajan'],
  'Kab. Sleman': ['Depok', 'Mlati', 'Gamping', 'Ngaglik', 'Kalasan', 'Sleman'],
  'Kota Surabaya': ['Genteng', 'Tegalsari', 'Gubeng', 'Wonokromo', 'Rungkut', 'Sukolilo', 'Tandes'],
  'Kota Malang': ['Klojen', 'Blimbing', 'Lowokwaru', 'Sukun', 'Kedungkandang'],
  'Kota Denpasar': ['Denpasar Selatan', 'Denpasar Timur', 'Denpasar Barat', 'Denpasar Utara'],
  'Kota Medan': ['Medan Baru', 'Medan Barat', 'Medan Timur', 'Medan Kota', 'Medan Selayang', 'Medan Johor'],
  'Kota Palembang': ['Ilir Barat I', 'Ilir Timur I', 'Seberang Ulu I', 'Sukarami', 'Jakabaring'],
  'Kota Makassar': ['Panakkukang', 'Rappocini', 'Tamalanrea', 'Biringkanaya', 'Ujung Pandang'],
};

export const DESA_BY_KECAMATAN: Record<string, string[]> = {
  'Garut Kota': ['Kota Kulon', 'Kota Wetan', 'Regol', 'Pakuwon', 'Muara Sanding', 'Sukamentri', 'Ciwalen', 'Margawati', 'Cimuncang', 'Sukanegla'],
  'Tarogong Kidul': ['Sukagalih', 'Sukakarya', 'Sukajaya', 'Jayawaras', 'Haurpanggung', 'Kersamenak', 'Mekargalih', 'Patapan', 'Tarogong', 'Cibunar', 'Jayaraga', 'Sukabakti'],
  'Tarogong Kaler': ['Cimanganten', 'Jati', 'Langensari', 'Mekarwangi', 'Pananjung', 'Pasawahan', 'Rancabango', 'Sirnajaya', 'Sukajadi', 'Sukawangi', 'Tanjung Kamuning', 'Panjiwangi'],
  'Karangpawitan': ['Karangpawitan', 'Lengkongjaya', 'Suci', 'Sucikaler', 'Sindanglaya', 'Lebakjaya', 'Situgede', 'Situsari', 'Godog', 'Cimurah'],
  'Banyuresmi': ['Bagendit', 'Banyuresmi', 'Binakarya', 'Cimareme', 'Cipicung', 'Dangdeur', 'Karyamukti', 'Sukaraja', 'Sukasenang'],
  'Samarang': ['Cintaasih', 'Cintakarya', 'Cintarakyat', 'Cintarasa', 'Parakan', 'Samarang', 'Sirnasari', 'Sukakarya', 'Sukarasa'],
  'Leles': ['Cangkuang', 'Ciburial', 'Cipancar', 'Haruman', 'Jangkurang', 'Leles', 'Mandalasari', 'Margaluyu', 'Salamnunggal'],
  'Kadungora': ['Cikembulan', 'Gandamekar', 'Harumansari', 'Hegarsari', 'Kadungora', 'Karangmulya', 'Mandalaasih', 'Mekarsari', 'Rancasalak'],
  'Cilawu': ['Cilawu', 'Dangiang', 'Dawungsari', 'Dayeuhmanggung', 'Desakolot', 'Karyamekar', 'Mekarsari', 'Ngamplang', 'Ngamplangsari', 'Sukamaju'],
  'Coblong': ['Cipaganti', 'Dago', 'Lebakgede', 'Lebaksiliwangi', 'Sadangserang', 'Sekeloa'],
  'Cicendo': ['Arjuna', 'Husen Sastranegara', 'Pajajaran', 'Pamoyanan', 'Pasirkaliki', 'Sukaraja'],
  'Bandung Wetan': ['Cihapit', 'Citarum', 'Tamansari'],
  'Soreang': ['Cingcin', 'Karamatmulya', 'Pamekaran', 'Panyirapan', 'Parungserab', 'Sadu', 'Sekarwangi', 'Soreang', 'Sukajadi'],
  'Cileunyi': ['Cibiru Hilir', 'Cibiru Wetan', 'Cileunyi Kulon', 'Cileunyi Wetan', 'Cimekar', 'Cinunuk'],
  'Lembang': ['Cibodas', 'Cikidang', 'Cikole', 'Gudangkahuripan', 'Jayagiri', 'Kayuambon', 'Lembang', 'Mekarwangi', 'Pagerwangi'],
  'Cihideung': ['Argasari', 'Cilembang', 'Nagarawangi', 'Tugujaya', 'Tuguraja', 'Yudanagara'],
  'Singaparna': ['Cikadongdong', 'Cikunir', 'Cintaraja', 'Cipakat', 'Singaparna', 'Singasari', 'Sukaasih', 'Sukaherang'],
  'Cibinong': ['Cibinong', 'Cirimekar', 'Ciriung', 'Harapan Jaya', 'Karadenan', 'Nanggewer', 'Pabuaran', 'Pakansari', 'Pondok Rajeg', 'Sukahati'],
  'Menteng': ['Cikini', 'Gondangdia', 'Kebon Sirih', 'Menteng', 'Pegangsaan'],
  'Kebayoran Baru': ['Gandaria Utara', 'Gunung', 'Kramat Pela', 'Melawai', 'Petogogan', 'Pulo', 'Rawa Barat', 'Selong', 'Senayan'],
  'Tebet': ['Bukit Duri', 'Kebon Baru', 'Manggarai', 'Manggarai Selatan', 'Menteng Dalam', 'Tebet Barat', 'Tebet Timur'],
  'Ciracas': ['Cibubur', 'Ciracas', 'Kelapa Dua Wetan', 'Rambutan', 'Susukan'],
  'Serpong': ['Buaran', 'Ciater', 'Cilenggang', 'Lengkong Gudang', 'Lengkong Wetan', 'Rawa Buntu', 'Serpong'],
  'Banyumanik': ['Banyumanik', 'Gedawang', 'Jabungan', 'Ngesrep', 'Padangsari', 'Pedalangan', 'Pudakpayung', 'Srondol Kulon', 'Srondol Wetan', 'Sumurboto'],
  'Depok': ['Caturtunggal', 'Condongcatur', 'Maguwoharjo'],
  'Gubeng': ['Airlangga', 'Baratajaya', 'Gubeng', 'Kertajaya', 'Mojo', 'Pucang Sewu'],
  'Klojen': ['Bareng', 'Gadingkasri', 'Kasin', 'Kauman', 'Kiduldalem', 'Klojen', 'Oro-Oro Dowo', 'Penanggungan', 'Rampal Celaket', 'Samaan'],
  'Denpasar Selatan': ['Panjer', 'Pedungan', 'Pemogan', 'Renon', 'Sanur', 'Serangan', 'Sesetan', 'Sidakarya'],
  'Panakkukang': ['Karampuang', 'Masale', 'Panaikang', 'Pandang', 'Paropo', 'Sinrijala', 'Tamamaung', 'Tello Baru'],
};

export function getKecamatanByKabupaten(kabupaten: string): string[] {
  const key = kabupaten.trim();
  if (!key) return [];
  if (KECAMATAN_BY_KABUPATEN[key]) return KECAMATAN_BY_KABUPATEN[key];
  const cleanName = key.replace(/^(Kab\.|Kota)\s+/i, '').trim();
  return [
    `${cleanName} Kota`,
    `${cleanName} Barat`,
    `${cleanName} Timur`,
    `${cleanName} Utara`,
    `${cleanName} Selatan`,
  ];
}

export function getDesaByKecamatan(kecamatan: string): string[] {
  const key = kecamatan.trim();
  if (!key) return [];
  if (DESA_BY_KECAMATAN[key]) return DESA_BY_KECAMATAN[key];
  return [
    `${key} I`,
    `${key} II`,
    `Sukamaju`,
    `Mekarjaya`,
    `Sukasari`,
    `Sukagalih`,
    `Harapan Jaya`,
  ];
}
