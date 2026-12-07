import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  INDONESIA_PROVINCES,
  RegionItem,
  fetchDistrictsByRegency,
  fetchVillagesByDistrict,
  findMatchingProvinceEntry,
  findMatchingRegencyEntry,
  findMatchingRegionItem,
  normalizeDistrictKey,
  normalizeVillageKey,
} from '../data/indonesiaRegions';

export interface IndonesiaAddressValue {
  provinsi: string;
  kabupaten: string;
  kecamatan: string;
  kelurahan: string;
}

interface IndonesiaAddressFieldsProps extends IndonesiaAddressValue {
  onChange: (next: IndonesiaAddressValue) => void;
  inputClass: string;
  layout?: 'stacked' | 'grid';
}

export const IndonesiaAddressFields: React.FC<IndonesiaAddressFieldsProps> = ({
  provinsi,
  kabupaten,
  kecamatan,
  kelurahan,
  onChange,
  inputClass,
  layout = 'stacked',
}) => {
  const matchedProvince = useMemo(() => findMatchingProvinceEntry(provinsi), [provinsi]);
  const selectedProvinsiValue = matchedProvince?.nama ?? provinsi;

  const regencyOptions = useMemo(() => matchedProvince?.regencies ?? [], [matchedProvince]);
  const matchedRegency = useMemo(
    () => findMatchingRegencyEntry(selectedProvinsiValue, kabupaten),
    [selectedProvinsiValue, kabupaten]
  );
  const selectedKabupatenValue = matchedRegency?.nama ?? kabupaten;

  const [manualKabupaten, setManualKabupaten] = useState(() => {
    if (!provinsi.trim() || !kabupaten.trim()) return false;
    return !findMatchingRegencyEntry(provinsi, kabupaten);
  });

  const [districtOptions, setDistrictOptions] = useState<RegionItem[]>([]);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [manualKecamatan, setManualKecamatan] = useState(false);

  const [villageOptions, setVillageOptions] = useState<RegionItem[]>([]);
  const [loadingVillages, setLoadingVillages] = useState(false);
  const [manualKelurahan, setManualKelurahan] = useState(false);

  const latestKecamatanRef = useRef(kecamatan);
  latestKecamatanRef.current = kecamatan;
  const latestKelurahanRef = useRef(kelurahan);
  latestKelurahanRef.current = kelurahan;

  const matchedDistrict = useMemo(
    () => findMatchingRegionItem(districtOptions, kecamatan, normalizeDistrictKey),
    [districtOptions, kecamatan]
  );
  const selectedKecamatanValue = matchedDistrict?.nama ?? kecamatan;

  const matchedVillage = useMemo(
    () => findMatchingRegionItem(villageOptions, kelurahan, normalizeVillageKey),
    [villageOptions, kelurahan]
  );
  const selectedKelurahanValue = matchedVillage?.nama ?? kelurahan;

  useEffect(() => {
    let cancelled = false;

    if (manualKabupaten || (!matchedRegency && !kabupaten.trim())) {
      setDistrictOptions([]);
      setLoadingDistricts(false);
      return;
    }

    setLoadingDistricts(true);
    fetchDistrictsByRegency({
      regencyCode: matchedRegency?.code,
      regencyName: selectedKabupatenValue,
      provinceCode: matchedProvince?.code,
      provinceName: selectedProvinsiValue,
    })
      .then((items) => {
        if (cancelled) return;
        setDistrictOptions(items);
        const currentKec = latestKecamatanRef.current.trim();
        if (
          currentKec &&
          items.length > 0 &&
          !findMatchingRegionItem(items, currentKec, normalizeDistrictKey)
        ) {
          setManualKecamatan(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDistricts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    manualKabupaten,
    matchedRegency?.code,
    matchedProvince?.code,
    selectedProvinsiValue,
    selectedKabupatenValue,
    kabupaten,
  ]);

  useEffect(() => {
    let cancelled = false;

    if (manualKabupaten || manualKecamatan || (!matchedDistrict && !kecamatan.trim())) {
      setVillageOptions([]);
      setLoadingVillages(false);
      return;
    }

    setLoadingVillages(true);
    fetchVillagesByDistrict({
      districtCode: matchedDistrict?.code,
      districtName: selectedKecamatanValue,
      regencyCode: matchedRegency?.code,
      regencyName: selectedKabupatenValue,
      provinceCode: matchedProvince?.code,
      provinceName: selectedProvinsiValue,
    })
      .then((items) => {
        if (cancelled) return;
        setVillageOptions(items);
        const currentKel = latestKelurahanRef.current.trim();
        if (
          currentKel &&
          items.length > 0 &&
          !findMatchingRegionItem(items, currentKel, normalizeVillageKey)
        ) {
          setManualKelurahan(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingVillages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    manualKabupaten,
    manualKecamatan,
    matchedDistrict?.code,
    matchedRegency?.code,
    matchedProvince?.code,
    selectedProvinsiValue,
    selectedKabupatenValue,
    selectedKecamatanValue,
    kecamatan,
  ]);

  const handleProvinceChange = (nextProv: string) => {
    setManualKabupaten(false);
    setManualKecamatan(false);
    setManualKelurahan(false);
    onChange({
      provinsi: nextProv,
      kabupaten: '',
      kecamatan: '',
      kelurahan: '',
    });
  };

  const handleKabupatenChange = (nextKab: string) => {
    setManualKecamatan(false);
    setManualKelurahan(false);
    onChange({
      provinsi: selectedProvinsiValue,
      kabupaten: nextKab,
      kecamatan: '',
      kelurahan: '',
    });
  };

  const handleKecamatanChange = (nextKec: string) => {
    setManualKelurahan(false);
    onChange({
      provinsi: selectedProvinsiValue,
      kabupaten: selectedKabupatenValue,
      kecamatan: nextKec,
      kelurahan: '',
    });
  };

  const handleKelurahanChange = (nextKel: string) => {
    onChange({
      provinsi: selectedProvinsiValue,
      kabupaten: selectedKabupatenValue,
      kecamatan: selectedKecamatanValue,
      kelurahan: nextKel,
    });
  };

  const provinsiField = (
    <div>
      <label className="block text-xs font-medium text-[#E5CDD5] mb-1.5">Provinsi</label>
      <select
        value={selectedProvinsiValue}
        onChange={(e) => handleProvinceChange(e.target.value)}
        className={inputClass}
      >
        <option value="">Pilih Provinsi</option>
        {INDONESIA_PROVINCES.map((prov) => (
          <option key={prov.code} value={prov.nama}>
            {prov.nama}
          </option>
        ))}
      </select>
    </div>
  );

  const kabupatenField = (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label className="block text-xs font-medium text-[#E5CDD5]">Kabupaten / Kota</label>
        {selectedProvinsiValue && (
          <button
            type="button"
            onClick={() => {
              setManualKabupaten((prev) => !prev);
              handleKabupatenChange('');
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
          onChange={(e) => handleKabupatenChange(e.target.value)}
          placeholder="Masukkan nama Kabupaten / Kota"
          className={inputClass}
        />
      ) : (
        <select
          value={selectedKabupatenValue}
          disabled={!selectedProvinsiValue}
          onChange={(e) => handleKabupatenChange(e.target.value)}
          className={inputClass}
        >
          <option value="">
            {selectedProvinsiValue ? 'Pilih Kabupaten / Kota' : 'Pilih Provinsi terlebih dahulu'}
          </option>
          {regencyOptions.map((item) => (
            <option key={item.code} value={item.nama}>
              {item.nama}
            </option>
          ))}
        </select>
      )}
    </div>
  );

  const kecamatanField = (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label className="block text-xs font-medium text-[#E5CDD5]">Kecamatan</label>
        {selectedKabupatenValue && (
          <button
            type="button"
            onClick={() => {
              setManualKecamatan((prev) => !prev);
              handleKecamatanChange('');
            }}
            className="text-[11px] text-rose-300 hover:text-rose-200 transition-colors"
          >
            {manualKecamatan ? 'Pilih dari daftar' : 'Ketik manual'}
          </button>
        )}
      </div>

      {manualKabupaten || manualKecamatan ? (
        <input
          type="text"
          value={kecamatan}
          disabled={!selectedKabupatenValue}
          onChange={(e) => handleKecamatanChange(e.target.value)}
          placeholder={
            selectedKabupatenValue ? 'Masukkan nama Kecamatan' : 'Pilih Kabupaten / Kota dahulu'
          }
          className={inputClass}
        />
      ) : (
        <select
          value={selectedKecamatanValue}
          disabled={!selectedKabupatenValue || loadingDistricts}
          onChange={(e) => handleKecamatanChange(e.target.value)}
          className={inputClass}
        >
          <option value="">
            {!selectedKabupatenValue
              ? 'Pilih Kabupaten / Kota terlebih dahulu'
              : loadingDistricts
                ? 'Memuat daftar Kecamatan...'
                : districtOptions.length === 0
                  ? 'Data Kecamatan tidak tersedia'
                  : 'Pilih Kecamatan'}
          </option>
          {districtOptions.map((item) => (
            <option key={item.code} value={item.nama}>
              {item.nama}
            </option>
          ))}
        </select>
      )}
    </div>
  );

  const kelurahanField = (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label className="block text-xs font-medium text-[#E5CDD5]">Desa / Kelurahan</label>
        {selectedKecamatanValue && (
          <button
            type="button"
            onClick={() => {
              setManualKelurahan((prev) => !prev);
              handleKelurahanChange('');
            }}
            className="text-[11px] text-rose-300 hover:text-rose-200 transition-colors"
          >
            {manualKelurahan ? 'Pilih dari daftar' : 'Ketik manual'}
          </button>
        )}
      </div>

      {manualKabupaten || manualKecamatan || manualKelurahan ? (
        <input
          type="text"
          value={kelurahan}
          disabled={!selectedKecamatanValue}
          onChange={(e) => handleKelurahanChange(e.target.value)}
          placeholder={
            selectedKecamatanValue
              ? 'Masukkan nama Desa / Kelurahan'
              : 'Pilih Kecamatan dahulu'
          }
          className={inputClass}
        />
      ) : (
        <select
          value={selectedKelurahanValue}
          disabled={!selectedKecamatanValue || loadingVillages}
          onChange={(e) => handleKelurahanChange(e.target.value)}
          className={inputClass}
        >
          <option value="">
            {!selectedKecamatanValue
              ? 'Pilih Kecamatan terlebih dahulu'
              : loadingVillages
                ? 'Memuat daftar Desa / Kelurahan...'
                : villageOptions.length === 0
                  ? 'Data Desa / Kelurahan tidak tersedia'
                  : 'Pilih Desa / Kelurahan'}
          </option>
          {villageOptions.map((item) => (
            <option key={item.code} value={item.nama}>
              {item.nama}
            </option>
          ))}
        </select>
      )}
    </div>
  );

  if (layout === 'grid') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {provinsiField}
        {kabupatenField}
        {kecamatanField}
        {kelurahanField}
      </div>
    );
  }

  return (
    <>
      {provinsiField}
      {kabupatenField}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {kecamatanField}
        {kelurahanField}
      </div>
    </>
  );
};
