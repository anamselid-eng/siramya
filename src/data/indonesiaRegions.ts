import { INDONESIA_PROVINCES_514 } from './indonesiaProvinces514';

export interface RegionItem {
  code: string;
  nama: string;
}

export interface ProvinceRegion {
  code: string;
  nama: string;
  kabupatenKota: string[];
  regencies: RegionItem[];
}

export const INDONESIA_PROVINCES: ProvinceRegion[] = INDONESIA_PROVINCES_514.map((prov) => ({
  code: prov.code,
  nama: prov.nama,
  kabupatenKota: prov.regencies.map((r) => r.nama),
  regencies: prov.regencies,
}));

export const KECAMATAN_BY_KABUPATEN: Record<string, string[]> = {
  'Kabupaten Garut': [
    'Banjarwangi',
    'Banyuresmi',
    'Bayongbong',
    'Bl. Limbangan',
    'Bungbulang',
    'Caringin',
    'Cibalong',
    'Cibatu',
    'Cibiuk',
    'Cigedug',
    'Cihurip',
    'Cikajang',
    'Cikelet',
    'Cilawu',
    'Cisewu',
    'Cisompet',
    'Cisurupan',
    'Garut Kota',
    'Kadungora',
    'Karangpawitan',
    'Karangtengah',
    'Kersamanah',
    'Leles',
    'Leuwigoong',
    'Malangbong',
    'Mekarmukti',
    'Pakenjeng',
    'Pameungpeuk',
    'Pamulihan',
    'Pangatikan',
    'Pasirwangi',
    'Peundeuy',
    'Samarang',
    'Selaawi',
    'Singajaya',
    'Sucinaraja',
    'Sukaresmi',
    'Sukawening',
    'Talegong',
    'Tarogong Kaler',
    'Tarogong Kidul',
    'Wanaraja',
  ],
  'Kota Bandung': [
    'Andir',
    'Antapani',
    'Arcamanik',
    'Astanaanyar',
    'Babakan Ciparay',
    'Bandung Kidul',
    'Bandung Kulon',
    'Bandung Wetan',
    'Batununggal',
    'Bojongloa Kaler',
    'Bojongloa Kidul',
    'Buahbatu',
    'Cibeunying Kaler',
    'Cibeunying Kidul',
    'Cibiru',
    'Cicendo',
    'Cidadap',
    'Cinambo',
    'Coblong',
    'Gedebage',
    'Kiaracondong',
    'Lengkong',
    'Mandalajati',
    'Panyileukan',
    'Rancasari',
    'Regol',
    'Sukajadi',
    'Sukasari',
    'Sumur Bandung',
    'Ujungberung',
  ],
};

export const DESA_BY_KECAMATAN: Record<string, string[]> = {
  'Garut Kota': [
    'Cimuncang',
    'Ciwalen',
    'Kota Kulon',
    'Kota Wetan',
    'Margawati',
    'Muara Sanding',
    'Pakuwon',
    'Regol',
    'Sukamantri',
    'Sukamentri',
    'Sukanegla',
  ],
  'Tarogong Kidul': [
    'Cibunar',
    'Haurpanggung',
    'Jayaraga',
    'Jayawaras',
    'Kersamenak',
    'Mekargalih',
    'Pataruman',
    'Sukabakti',
    'Sukagalih',
    'Sukajaya',
    'Sukakarya',
    'Tarogong',
  ],
  'Tarogong Kaler': [
    'Cimanganten',
    'Jati',
    'Langensari',
    'Mekarwangi',
    'Pananjung',
    'Panjiwangi',
    'Pasawahan',
    'Rancabango',
    'Sirnajaya',
    'Sukajadi',
    'Sukawangi',
    'Tanjung Kamuning',
  ],
  Karangpawitan: [
    'Cimurah',
    'Godog',
    'Jatisari',
    'Karangmulya',
    'Karangpawitan',
    'Karangsari',
    'Lebakagung',
    'Lebakjaya',
    'Lengkongjaya',
    'Mekarsari',
    'Sindanggalih',
    'Sindanglaya',
    'Sindangpalay',
    'Situgede',
    'Situjaya',
    'Situsaeur',
    'Situsari',
    'Suci',
    'Sucikaler',
    'Tanjungsari',
  ],
};

function cleanSpaces(value: string): string {
  return value.toLowerCase().trim().replace(/\s+/g, ' ');
}

export function normalizeProvinceKey(value: string): string {
  const s = cleanSpaces(value);
  if (s === 'dki jakarta' || s === 'jakarta') return 'daerah khusus ibukota jakarta';
  if (s === 'di yogyakarta' || s === 'yogyakarta' || s === 'jogjakarta') {
    return 'daerah istimewa yogyakarta';
  }
  if (s === 'nad' || s === 'nanggroe aceh darussalam') return 'aceh';
  if (s === 'bangka belitung') return 'kepulauan bangka belitung';
  return s;
}

export function normalizeRegencyKey(value: string): string {
  let s = cleanSpaces(value);
  s = s.replace(/^kab\.\s+/i, 'kabupaten ');
  s = s.replace(/^kota administrasi\s+/i, 'kota ');
  s = s.replace(/^kabupaten administrasi\s+/i, 'kabupaten ');
  return s;
}

export function normalizeDistrictKey(value: string): string {
  return cleanSpaces(value).replace(/^(kec\.|kecamatan)\s+/i, '');
}

export function normalizeVillageKey(value: string): string {
  return cleanSpaces(value).replace(/^(kel\.|kelurahan|desa)\s+/i, '');
}

export function findMatchingProvinceEntry(provinsi: string): ProvinceRegion | undefined {
  const target = normalizeProvinceKey(provinsi);
  if (!target) return undefined;
  return INDONESIA_PROVINCES.find((p) => normalizeProvinceKey(p.nama) === target);
}

export function findMatchingRegencyEntry(
  provinsi: string,
  kabupaten: string
): RegionItem | undefined {
  const target = normalizeRegencyKey(kabupaten);
  if (!target) return undefined;
  const prov = findMatchingProvinceEntry(provinsi);
  const pool = prov ? prov.regencies : INDONESIA_PROVINCES.flatMap((p) => p.regencies);
  return pool.find((r) => normalizeRegencyKey(r.nama) === target);
}

export function findMatchingRegionItem(
  items: RegionItem[],
  value: string,
  normalizer: (val: string) => string
): RegionItem | undefined {
  const target = normalizer(value);
  if (!target) return undefined;
  return items.find((item) => normalizer(item.nama) === target);
}

const districtsCache = new Map<string, RegionItem[]>();
const villagesCache = new Map<string, RegionItem[]>();

export async function fetchDistrictsByRegency(params: {
  regencyCode?: string;
  regencyName?: string;
  provinceCode?: string;
  provinceName?: string;
}): Promise<RegionItem[]> {
  const regencyCode = (params.regencyCode || '').trim();
  const regencyName = (params.regencyName || '').trim();
  const provinceCode = (params.provinceCode || '').trim();
  const provinceName = (params.provinceName || '').trim();

  if (!regencyCode && !regencyName) return [];

  const cacheKey = regencyCode
    ? `code:${regencyCode}`
    : `name:${normalizeProvinceKey(provinceName)}|${normalizeRegencyKey(regencyName)}`;
  const cached = districtsCache.get(cacheKey);
  if (cached) return cached;

  try {
    const qs = new URLSearchParams();
    if (regencyCode) qs.set('regencyCode', regencyCode);
    if (regencyName) qs.set('regencyName', regencyName);
    if (provinceCode) qs.set('provinceCode', provinceCode);
    if (provinceName) qs.set('provinceName', provinceName);

    const res = await fetch(`/api/regions/districts?${qs.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as {
        regencyCode?: string;
        districts?: { code: string; name: string }[];
      };
      if (Array.isArray(data.districts)) {
        const mapped = data.districts.map((d) => ({ code: d.code, nama: d.name }));
        districtsCache.set(cacheKey, mapped);
        if (data.regencyCode) {
          districtsCache.set(`code:${data.regencyCode}`, mapped);
        }
        return mapped;
      }
    }
  } catch {
    // Fallback to offline static subset if network is unavailable
  }

  const normalizedReg = normalizeRegencyKey(regencyName);
  const fallbackEntry = Object.entries(KECAMATAN_BY_KABUPATEN).find(
    ([key]) => normalizeRegencyKey(key) === normalizedReg
  );
  if (fallbackEntry) {
    return fallbackEntry[1].map((nama, idx) => ({ code: `offline-d-${idx}`, nama }));
  }

  return [];
}

export async function fetchVillagesByDistrict(params: {
  districtCode?: string;
  districtName?: string;
  regencyCode?: string;
  regencyName?: string;
  provinceCode?: string;
  provinceName?: string;
}): Promise<RegionItem[]> {
  const districtCode = (params.districtCode || '').trim();
  const districtName = (params.districtName || '').trim();
  const regencyCode = (params.regencyCode || '').trim();
  const regencyName = (params.regencyName || '').trim();
  const provinceCode = (params.provinceCode || '').trim();
  const provinceName = (params.provinceName || '').trim();

  if (!districtCode && !districtName) return [];

  const cacheKey = districtCode
    ? `code:${districtCode}`
    : `name:${normalizeRegencyKey(regencyName)}|${normalizeDistrictKey(districtName)}`;
  const cached = villagesCache.get(cacheKey);
  if (cached) return cached;

  try {
    const qs = new URLSearchParams();
    if (districtCode) qs.set('districtCode', districtCode);
    if (districtName) qs.set('districtName', districtName);
    if (regencyCode) qs.set('regencyCode', regencyCode);
    if (regencyName) qs.set('regencyName', regencyName);
    if (provinceCode) qs.set('provinceCode', provinceCode);
    if (provinceName) qs.set('provinceName', provinceName);

    const res = await fetch(`/api/regions/villages?${qs.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as {
        districtCode?: string;
        villages?: { code: string; name: string }[];
      };
      if (Array.isArray(data.villages)) {
        const mapped = data.villages.map((v) => ({ code: v.code, nama: v.name }));
        villagesCache.set(cacheKey, mapped);
        if (data.districtCode) {
          villagesCache.set(`code:${data.districtCode}`, mapped);
        }
        return mapped;
      }
    }
  } catch {
    // Fallback to offline static subset if network is unavailable
  }

  const normalizedDist = normalizeDistrictKey(districtName);
  const fallbackEntry = Object.entries(DESA_BY_KECAMATAN).find(
    ([key]) => normalizeDistrictKey(key) === normalizedDist
  );
  if (fallbackEntry) {
    return fallbackEntry[1].map((nama, idx) => ({ code: `offline-v-${idx}`, nama }));
  }

  return [];
}

export function getKecamatanByKabupaten(kabupaten: string): string[] {
  const key = normalizeRegencyKey(kabupaten);
  if (!key) return [];
  const entry = Object.entries(KECAMATAN_BY_KABUPATEN).find(
    ([k]) => normalizeRegencyKey(k) === key
  );
  return entry ? entry[1] : [];
}

export function getDesaByKecamatan(kecamatan: string): string[] {
  const key = normalizeDistrictKey(kecamatan);
  if (!key) return [];
  const entry = Object.entries(DESA_BY_KECAMATAN).find(
    ([k]) => normalizeDistrictKey(k) === key
  );
  return entry ? entry[1] : [];
}
