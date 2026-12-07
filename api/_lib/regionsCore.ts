import { getDistricts, getProvinces, getRegencies, getVillages } from 'idn-area-data';
import type { AuthRequestLike, AuthResponseLike } from './authCore.js';

export interface RegionProvinceItem {
  code: string;
  name: string;
}

export interface RegionRegencyItem {
  code: string;
  provinceCode: string;
  name: string;
}

export interface RegionDistrictItem {
  code: string;
  regencyCode: string;
  name: string;
}

export interface RegionVillageItem {
  code: string;
  districtCode: string;
  name: string;
}

interface RegionsIndex {
  provinces: RegionProvinceItem[];
  regenciesByProvince: Map<string, RegionRegencyItem[]>;
  districtsByRegency: Map<string, RegionDistrictItem[]>;
  villagesByDistrict: Map<string, RegionVillageItem[]>;
  allRegencies: RegionRegencyItem[];
}

let regionsIndexPromise: Promise<RegionsIndex> | null = null;

function normalizeSpaces(value: string): string {
  return value.toLowerCase().trim().replace(/\s+/g, ' ');
}

function normalizeProvinceKey(value: string): string {
  const s = normalizeSpaces(value);
  if (s === 'dki jakarta' || s === 'jakarta') return 'daerah khusus ibukota jakarta';
  if (s === 'di yogyakarta' || s === 'yogyakarta' || s === 'jogjakarta') {
    return 'daerah istimewa yogyakarta';
  }
  if (s === 'nad' || s === 'nanggroe aceh darussalam') return 'aceh';
  if (s === 'bangka belitung') return 'kepulauan bangka belitung';
  return s;
}

function normalizeRegencyKey(value: string): string {
  let s = normalizeSpaces(value);
  s = s.replace(/^kab\.\s+/i, 'kabupaten ');
  s = s.replace(/^kota administrasi\s+/i, 'kota ');
  s = s.replace(/^kabupaten administrasi\s+/i, 'kabupaten ');
  return s;
}

function normalizeDistrictKey(value: string): string {
  return normalizeSpaces(value).replace(/^(kec\.|kecamatan)\s+/i, '');
}

async function getRegionsIndex(): Promise<RegionsIndex> {
  if (!regionsIndexPromise) {
    regionsIndexPromise = (async () => {
      const [rawProvinces, rawRegencies, rawDistricts, rawVillages] = await Promise.all([
        getProvinces(),
        getRegencies(),
        getDistricts(),
        getVillages(),
      ]);

      const provinces: RegionProvinceItem[] = rawProvinces
        .map((p) => ({ code: String(p.code), name: p.name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));

      const regenciesByProvince = new Map<string, RegionRegencyItem[]>();
      const allRegencies: RegionRegencyItem[] = [];
      for (const r of rawRegencies) {
        const item: RegionRegencyItem = {
          code: String(r.code),
          provinceCode: String(r.province_code),
          name: r.name,
        };
        allRegencies.push(item);
        const list = regenciesByProvince.get(item.provinceCode);
        if (list) list.push(item);
        else regenciesByProvince.set(item.provinceCode, [item]);
      }
      for (const list of regenciesByProvince.values()) {
        list.sort((a, b) => a.name.localeCompare(b.name, 'id'));
      }

      const districtsByRegency = new Map<string, RegionDistrictItem[]>();
      for (const d of rawDistricts) {
        const item: RegionDistrictItem = {
          code: String(d.code),
          regencyCode: String(d.regency_code),
          name: d.name,
        };
        const list = districtsByRegency.get(item.regencyCode);
        if (list) list.push(item);
        else districtsByRegency.set(item.regencyCode, [item]);
      }
      for (const list of districtsByRegency.values()) {
        list.sort((a, b) => a.name.localeCompare(b.name, 'id'));
      }

      const villagesByDistrict = new Map<string, RegionVillageItem[]>();
      for (const v of rawVillages) {
        const item: RegionVillageItem = {
          code: String(v.code),
          districtCode: String(v.district_code),
          name: v.name,
        };
        const list = villagesByDistrict.get(item.districtCode);
        if (list) list.push(item);
        else villagesByDistrict.set(item.districtCode, [item]);
      }
      for (const list of villagesByDistrict.values()) {
        list.sort((a, b) => a.name.localeCompare(b.name, 'id'));
      }

      return {
        provinces,
        regenciesByProvince,
        districtsByRegency,
        villagesByDistrict,
        allRegencies,
      };
    })().catch((err) => {
      regionsIndexPromise = null;
      throw err;
    });
  }

  return regionsIndexPromise;
}

function getQueryString(
  query: Record<string, string | string[] | undefined> | undefined,
  key: string
): string {
  if (!query) return '';
  const raw = query[key];
  const val = Array.isArray(raw) ? raw[0] : raw;
  return typeof val === 'string' ? val.trim().slice(0, 120) : '';
}

function resolveProvinceCode(index: RegionsIndex, code: string, name: string): string {
  if (code && index.regenciesByProvince.has(code)) return code;
  if (!name) return '';
  const targetKey = normalizeProvinceKey(name);
  const found = index.provinces.find((p) => normalizeProvinceKey(p.name) === targetKey);
  return found?.code ?? '';
}

function resolveRegencyCode(
  index: RegionsIndex,
  regencyCode: string,
  regencyName: string,
  provinceCode: string,
  provinceName: string
): string {
  if (regencyCode && index.districtsByRegency.has(regencyCode)) return regencyCode;
  if (!regencyName) return '';
  const targetKey = normalizeRegencyKey(regencyName);
  const resolvedProvCode = resolveProvinceCode(index, provinceCode, provinceName);
  const pool = resolvedProvCode
    ? index.regenciesByProvince.get(resolvedProvCode) ?? []
    : index.allRegencies;
  const exact = pool.find((r) => normalizeRegencyKey(r.name) === targetKey);
  if (exact) return exact.code;
  const fallback = index.allRegencies.find((r) => normalizeRegencyKey(r.name) === targetKey);
  return fallback?.code ?? '';
}

function resolveDistrictCode(
  index: RegionsIndex,
  districtCode: string,
  districtName: string,
  regencyCode: string,
  regencyName: string,
  provinceCode: string,
  provinceName: string
): string {
  if (districtCode && index.villagesByDistrict.has(districtCode)) return districtCode;
  if (!districtName) return '';
  const targetKey = normalizeDistrictKey(districtName);
  const resolvedRegCode = resolveRegencyCode(
    index,
    regencyCode,
    regencyName,
    provinceCode,
    provinceName
  );
  if (!resolvedRegCode) return '';
  const districts = index.districtsByRegency.get(resolvedRegCode) ?? [];
  const found = districts.find((d) => normalizeDistrictKey(d.name) === targetKey);
  return found?.code ?? '';
}

export async function handleRegionsAction(
  action: string,
  req: AuthRequestLike & { query?: Record<string, string | string[] | undefined> },
  res: AuthResponseLike
) {
  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    res.status(405).json({ error: 'Method tidak diizinkan.' });
    return;
  }

  try {
    const index = await getRegionsIndex();
    const q = req.query;

    switch (action) {
      case 'provinces': {
        res.status(200).json({ provinces: index.provinces });
        return;
      }

      case 'regencies': {
        const provinceCode = getQueryString(q, 'provinceCode');
        const provinceName = getQueryString(q, 'provinceName');
        const resolvedProv = resolveProvinceCode(index, provinceCode, provinceName);
        if (!resolvedProv) {
          res.status(200).json({ provinceCode: '', regencies: [] });
          return;
        }
        res.status(200).json({
          provinceCode: resolvedProv,
          regencies: index.regenciesByProvince.get(resolvedProv) ?? [],
        });
        return;
      }

      case 'districts': {
        const regencyCode = getQueryString(q, 'regencyCode');
        const regencyName = getQueryString(q, 'regencyName');
        const provinceCode = getQueryString(q, 'provinceCode');
        const provinceName = getQueryString(q, 'provinceName');
        const resolvedReg = resolveRegencyCode(
          index,
          regencyCode,
          regencyName,
          provinceCode,
          provinceName
        );
        if (!resolvedReg) {
          res.status(200).json({ regencyCode: '', districts: [] });
          return;
        }
        res.status(200).json({
          regencyCode: resolvedReg,
          districts: index.districtsByRegency.get(resolvedReg) ?? [],
        });
        return;
      }

      case 'villages': {
        const districtCode = getQueryString(q, 'districtCode');
        const districtName = getQueryString(q, 'districtName');
        const regencyCode = getQueryString(q, 'regencyCode');
        const regencyName = getQueryString(q, 'regencyName');
        const provinceCode = getQueryString(q, 'provinceCode');
        const provinceName = getQueryString(q, 'provinceName');
        const resolvedDist = resolveDistrictCode(
          index,
          districtCode,
          districtName,
          regencyCode,
          regencyName,
          provinceCode,
          provinceName
        );
        if (!resolvedDist) {
          res.status(200).json({ districtCode: '', villages: [] });
          return;
        }
        res.status(200).json({
          districtCode: resolvedDist,
          villages: index.villagesByDistrict.get(resolvedDist) ?? [],
        });
        return;
      }

      default:
        res.status(404).json({ error: 'Endpoint wilayah tidak ditemukan.' });
    }
  } catch (err) {
    console.error('Failed to load Indonesia regions:', err);
    res.status(500).json({ error: 'Gagal memuat data wilayah Indonesia.' });
  }
}
