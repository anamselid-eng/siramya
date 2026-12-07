import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  Inventaris,
  InventarisUnitItem,
  KategoriInventaris,
  KondisiAset,
  PerbaikanInventarisItem,
  SipramukaData,
  StatusPerbaikanAset,
  SubmenuId,
  UserPermissions,
} from '../../types/sipramuka';
import { todayISODate } from '../../utils/exportUtils';
import { Modal } from '../Modal';

interface InventarisViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  permissions?: UserPermissions;
  onAddInventaris: (payload: Omit<Inventaris, 'id'>) => void;
  onUpdateInventaris: (id: number, updates: Partial<Inventaris>) => void;
  onInspectInventaris: (id: number, kondisi: KondisiAset) => void;
  onDeleteInventaris: (id: number) => void;
  onAddKategori: (payload: Omit<KategoriInventaris, 'id'>) => void;
  onDeleteKategori: (id: number) => void;
}

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]';

function resolveUnitItems(item: Inventaris): InventarisUnitItem[] {
  const count = Math.max(0, Number(item.jumlah) || 0);
  const savedMap = new Map<number, InventarisUnitItem>();
  if (Array.isArray(item.unitItems)) {
    item.unitItems.forEach((u) => {
      savedMap.set(u.unitNomor, u);
    });
  }

  const units: InventarisUnitItem[] = [];
  for (let i = 1; i <= count; i += 1) {
    const existing = savedMap.get(i);
    units.push({
      unitNomor: i,
      kodeUnit: existing?.kodeUnit || `${item.kode}-${String(i).padStart(2, '0')}`,
      kondisi: existing?.kondisi || item.kondisi,
      catatan: existing?.catatan,
      terakhirInspeksi: existing?.terakhirInspeksi || item.terakhirInspeksi,
    });
  }
  return units;
}

function deriveOverallKondisi(units: InventarisUnitItem[], fallback: KondisiAset): KondisiAset {
  if (units.length === 0) return fallback;
  const allBaik = units.every((u) => u.kondisi === 'Baik');
  if (allBaik) return 'Baik';
  const allRusak = units.every((u) => u.kondisi === 'Rusak');
  if (allRusak) return 'Rusak';
  return 'Perlu Perbaikan';
}

export const InventarisView: React.FC<InventarisViewProps> = ({
  activeSubmenu,
  data,
  permissions = { canCreate: true, canEdit: true, canDelete: true },
  onAddInventaris,
  onUpdateInventaris,
  onInspectInventaris,
  onDeleteInventaris,
  onAddKategori,
  onDeleteKategori,
}) => {
  const { canCreate, canEdit, canDelete } = permissions;
  const [search, setSearch] = useState('');
  const [organisasiFilter, setOrganisasiFilter] = useState('Semua');
  const [kondisiFilter, setKondisiFilter] = useState('Semua');

  const [invModalOpen, setInvModalOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<Inventaris | null>(null);
  const [katModalOpen, setKatModalOpen] = useState(false);
  const [expandedAssetIds, setExpandedAssetIds] = useState<Record<number, boolean>>({});

  // State untuk submenu Perbaikan Inventaris
  const [repairStatusFilter, setRepairStatusFilter] = useState<'Semua' | StatusPerbaikanAset>(
    'Semua'
  );
  const [repairModalOpen, setRepairModalOpen] = useState(false);
  const [editingRepair, setEditingRepair] = useState<{
    itemId: number;
    record: PerbaikanInventarisItem;
  } | null>(null);
  const [repairTargetItemId, setRepairTargetItemId] = useState<number>(0);
  const [repairTargetUnitNomor, setRepairTargetUnitNomor] = useState<string>('');
  const [repairStatusInput, setRepairStatusInput] =
    useState<StatusPerbaikanAset>('Menunggu Perbaikan');

  const toggleAssetExpand = (id: number, defaultExpanded: boolean) => {
    setExpandedAssetIds((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? defaultExpanded),
    }));
  };

  const handleMarkUnitKondisi = (
    item: Inventaris,
    unitNomor: number,
    nextKondisi: KondisiAset
  ) => {
    const today = todayISODate();
    const nextUnits = resolveUnitItems(item).map((u) =>
      u.unitNomor === unitNomor
        ? {
            ...u,
            kondisi: nextKondisi,
            terakhirInspeksi: today,
          }
        : u
    );
    const derivedKondisi = deriveOverallKondisi(nextUnits, nextKondisi);
    onUpdateInventaris(item.id, {
      unitItems: nextUnits,
      kondisi: derivedKondisi,
      terakhirInspeksi: today,
    });
  };

  const applyRepairUnitSync = (
    item: Inventaris,
    unitNomor: number | undefined,
    repairStatus: StatusPerbaikanAset,
    today: string
  ): Pick<Inventaris, 'unitItems' | 'kondisi' | 'terakhirInspeksi'> => {
    const currentUnits = resolveUnitItems(item);
    let mappedCondition: KondisiAset | null = null;
    if (repairStatus === 'Selesai') mappedCondition = 'Baik';
    else if (repairStatus === 'Tidak Dapat Diperbaiki') mappedCondition = 'Rusak';
    else if (repairStatus === 'Menunggu Perbaikan' || repairStatus === 'Sedang Diperbaiki') {
      mappedCondition = 'Perlu Perbaikan';
    }

    if (!mappedCondition) {
      return {
        unitItems: item.unitItems,
        kondisi: item.kondisi,
        terakhirInspeksi: item.terakhirInspeksi,
      };
    }

    if (unitNomor !== undefined) {
      const nextUnits = currentUnits.map((u) => {
        if (u.unitNomor !== unitNomor) return u;
        const shouldKeepRusak =
          mappedCondition === 'Perlu Perbaikan' && u.kondisi === 'Rusak';
        return {
          ...u,
          kondisi: shouldKeepRusak ? 'Rusak' : mappedCondition,
          terakhirInspeksi: today,
        };
      });
      return {
        unitItems: nextUnits,
        kondisi: deriveOverallKondisi(nextUnits, mappedCondition),
        terakhirInspeksi: today,
      };
    }

    const nextUnits = currentUnits.map((u) => ({
      ...u,
      kondisi: mappedCondition,
      terakhirInspeksi: today,
    }));
    return {
      unitItems: currentUnits.length > 0 ? nextUnits : item.unitItems,
      kondisi: mappedCondition,
      terakhirInspeksi: today,
    };
  };

  const handleSaveRepair = (
    targetItemId: number,
    recordPayload: Omit<PerbaikanInventarisItem, 'id'>,
    editingRecordId?: number
  ) => {
    const today = todayISODate();
    const targetItem = data.inventaris.find((inv) => inv.id === targetItemId);
    if (!targetItem) return;

    const existingList = Array.isArray(targetItem.riwayatPerbaikan)
      ? targetItem.riwayatPerbaikan
      : [];

    const nextRecord: PerbaikanInventarisItem = {
      ...recordPayload,
      id: editingRecordId ?? Date.now(),
      tanggalSelesai:
        recordPayload.status === 'Selesai'
          ? recordPayload.tanggalSelesai || today
          : recordPayload.tanggalSelesai,
    };

    const nextRepairs = editingRecordId
      ? existingList.map((r) => (r.id === editingRecordId ? nextRecord : r))
      : [nextRecord, ...existingList];

    const synced = applyRepairUnitSync(
      targetItem,
      nextRecord.unitNomor,
      nextRecord.status,
      today
    );

    onUpdateInventaris(targetItem.id, {
      riwayatPerbaikan: nextRepairs,
      ...synced,
    });
  };

  const handleQuickRepairStatus = (
    item: Inventaris,
    recordId: number,
    nextStatus: StatusPerbaikanAset
  ) => {
    const today = todayISODate();
    const existingList = Array.isArray(item.riwayatPerbaikan) ? item.riwayatPerbaikan : [];
    const targetRecord = existingList.find((r) => r.id === recordId);
    if (!targetRecord) return;

    const nextRepairs = existingList.map((r) =>
      r.id === recordId
        ? {
            ...r,
            status: nextStatus,
            tanggalSelesai: nextStatus === 'Selesai' ? r.tanggalSelesai || today : r.tanggalSelesai,
          }
        : r
    );

    const synced = applyRepairUnitSync(item, targetRecord.unitNomor, nextStatus, today);
    onUpdateInventaris(item.id, {
      riwayatPerbaikan: nextRepairs,
      ...synced,
    });
  };

  const handleDeleteRepair = (item: Inventaris, recordId: number) => {
    const existingList = Array.isArray(item.riwayatPerbaikan) ? item.riwayatPerbaikan : [];
    onUpdateInventaris(item.id, {
      riwayatPerbaikan: existingList.filter((r) => r.id !== recordId),
    });
  };

  const resolvePenanggungJawab = (item: Inventaris): string => {
    if (item.penanggungJawab && item.penanggungJawab.trim()) {
      return item.penanggungJawab;
    }
    const matchedKategori = data.kategoriInventaris.find((k) => k.nama === item.kategori);
    return matchedKategori?.penanggungJawab || '-';
  };

  const organisasiOptions = useMemo(() => {
    const set = new Set<string>();
    data.organisasi.forEach((o) => set.add(o.nama));
    set.add('Umum / Gugus Depan');
    data.inventaris.forEach((i) => {
      if (i.organisasi) set.add(i.organisasi);
    });
    return Array.from(set);
  }, [data.organisasi, data.inventaris]);

  const filteredInventaris = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.inventaris.filter((item) => {
      const pj = resolvePenanggungJawab(item).toLowerCase();
      const org = (item.organisasi ?? 'Umum / Gugus Depan').toLowerCase();
      const matchOrg =
        organisasiFilter === 'Semua' || org === organisasiFilter.toLowerCase();
      const matchKon = kondisiFilter === 'Semua' || item.kondisi === kondisiFilter;
      const matchQuery =
        !q ||
        item.nama.toLowerCase().includes(q) ||
        item.kode.toLowerCase().includes(q) ||
        item.lokasi.toLowerCase().includes(q) ||
        (item.merkTipe ?? '').toLowerCase().includes(q) ||
        (item.bahan ?? '').toLowerCase().includes(q) ||
        (item.tahunPerolehan ?? '').toLowerCase().includes(q) ||
        pj.includes(q) ||
        org.includes(q);
      return matchOrg && matchKon && matchQuery;
    });
  }, [data.inventaris, data.kategoriInventaris, search, organisasiFilter, kondisiFilter]);

  const renderKondisiLabel = (kondisi: KondisiAset) => {
    if (kondisi === 'Baik') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Baik</span>
        </span>
      );
    }
    if (kondisi === 'Perlu Perbaikan') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
          <Wrench className="w-3.5 h-3.5" />
          <span>Perlu Perbaikan</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Rusak</span>
      </span>
    );
  };

  if (activeSubmenu === 'kelola-kategori') {
    return (
      <div className="space-y-5">
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Kategori Perlengkapan Sanggar</h2>
            <p className="text-xs text-[#B894A1] mt-0.5 tabular-nums">
              {data.kategoriInventaris.length} kategori aktif
            </p>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => setKatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kategori</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.kategoriInventaris.map((kat) => {
            const count = data.inventaris.filter((i) => i.kategori === kat.nama).length;
            return (
              <div
                key={kat.id}
                className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-white">{kat.nama}</h3>
                    <span className="text-xs font-mono text-[#B894A1] tabular-nums">
                      {count} jenis barang
                    </span>
                  </div>
                  <p className="text-sm text-[#DFC7CF] mt-1.5">{kat.deskripsi}</p>
                </div>

                <div className="pt-3 border-t border-[#331520] flex items-center justify-between text-xs">
                  <span className="text-[#B894A1]">PJ: {kat.penanggungJawab}</span>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteKategori(kat.id)}
                      title="Hapus Kategori"
                      aria-label={`Hapus kategori ${kat.nama}`}
                      className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <Modal
          isOpen={katModalOpen}
          title="Tambah Kategori Inventaris"
          onClose={() => setKatModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              onAddKategori({
                nama: String(fd.get('nama') || '').trim(),
                deskripsi: String(fd.get('deskripsi') || '').trim(),
                penanggungJawab: String(fd.get('penanggungJawab') || '').trim(),
              });
              setKatModalOpen(false);
            }}
            className="space-y-4 text-sm"
          >
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nama Kategori</label>
              <input
                required
                name="nama"
                placeholder="Contoh: P3K & Kesehatan"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Deskripsi Perlengkapan
              </label>
              <textarea
                required
                name="deskripsi"
                rows={3}
                placeholder="Daftar item yang termasuk kategori ini..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Penanggung Jawab
              </label>
              <input
                required
                name="penanggungJawab"
                placeholder="Contoh: Seksi Sarpras Pi"
                className={inputClass}
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setKatModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
              >
                Simpan Kategori
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (activeSubmenu === 'tinjau-aset') {
    let totalUnitBaik = 0;
    let totalUnitPerbaikan = 0;
    let totalUnitRusak = 0;

    data.inventaris.forEach((item) => {
      const units = resolveUnitItems(item);
      if (units.length === 0) {
        if (item.kondisi === 'Baik') totalUnitBaik += 1;
        else if (item.kondisi === 'Perlu Perbaikan') totalUnitPerbaikan += 1;
        else totalUnitRusak += 1;
        return;
      }
      units.forEach((u) => {
        if (u.kondisi === 'Baik') totalUnitBaik += 1;
        else if (u.kondisi === 'Perlu Perbaikan') totalUnitPerbaikan += 1;
        else totalUnitRusak += 1;
      });
    });

    const tinjauFilteredItems = data.inventaris.filter((item) => {
      const q = search.trim().toLowerCase();
      const pj = resolvePenanggungJawab(item).toLowerCase();
      const org = (item.organisasi ?? 'Umum / Gugus Depan').toLowerCase();
      const units = resolveUnitItems(item);

      const matchQuery =
        !q ||
        item.nama.toLowerCase().includes(q) ||
        item.kode.toLowerCase().includes(q) ||
        item.lokasi.toLowerCase().includes(q) ||
        pj.includes(q) ||
        org.includes(q) ||
        units.some((u) => u.kodeUnit.toLowerCase().includes(q));

      const matchKondisi =
        kondisiFilter === 'Semua' ||
        item.kondisi === kondisiFilter ||
        units.some((u) => u.kondisi === kondisiFilter);

      return matchQuery && matchKondisi;
    });

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="flex items-center justify-between text-xs text-[#B894A1]">
              <span>Siap Pakai (Baik)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-400 tabular-nums">
              {totalUnitBaik} unit
            </div>
          </div>
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="flex items-center justify-between text-xs text-[#B894A1]">
              <span>Perlu Perbaikan</span>
              <Wrench className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-amber-400 tabular-nums">
              {totalUnitPerbaikan} unit
            </div>
          </div>
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="flex items-center justify-between text-xs text-[#B894A1]">
              <span>Rusak / Nonaktif</span>
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-rose-400 tabular-nums">
              {totalUnitRusak} unit
            </div>
          </div>
        </div>

        {/* Bar Pencarian & Filter Kondisi bergaya Pasbara 14 */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode barang, kode satuan, nama, PJ, atau lokasi..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
              />
            </div>

            <div className="inline-flex flex-wrap items-center rounded-lg border border-[#3D1A26] bg-[#16070C] p-1">
              {(['Semua', 'Baik', 'Perlu Perbaikan', 'Rusak'] as const).map((statusOpt) => {
                const active = kondisiFilter === statusOpt;
                return (
                  <button
                    key={statusOpt}
                    type="button"
                    onClick={() => setKondisiFilter(statusOpt)}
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

          <div className="text-xs text-[#B894A1] tabular-nums shrink-0">
            {tinjauFilteredItems.length} jenis barang sanggar
          </div>
        </div>

        {tinjauFilteredItems.length === 0 ? (
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-2">
            <Package className="w-9 h-9 text-[#9C7683] mx-auto" />
            <p className="text-sm text-[#B894A1]">
              Tidak ada barang atau satuan aset yang sesuai filter kondisi.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {tinjauFilteredItems.map((item, idx) => {
              const allUnits = resolveUnitItems(item);
              const q = search.trim().toLowerCase();
              const itemSelfMatches =
                !q ||
                item.nama.toLowerCase().includes(q) ||
                item.kode.toLowerCase().includes(q) ||
                item.lokasi.toLowerCase().includes(q) ||
                resolvePenanggungJawab(item).toLowerCase().includes(q) ||
                (item.organisasi ?? '').toLowerCase().includes(q);

              const visibleUnits = allUnits.filter((u) => {
                const matchKon = kondisiFilter === 'Semua' || u.kondisi === kondisiFilter;
                const matchUnitQuery = !q || itemSelfMatches || u.kodeUnit.toLowerCase().includes(q);
                return matchKon && matchUnitQuery;
              });

              const unitBaik = allUnits.filter((u) => u.kondisi === 'Baik').length;
              const unitPerbaikan = allUnits.filter((u) => u.kondisi === 'Perlu Perbaikan').length;
              const unitRusak = allUnits.filter((u) => u.kondisi === 'Rusak').length;

              const defaultExpanded = idx === 0 || Boolean(q) || kondisiFilter !== 'Semua';
              const isExpanded =
                expandedAssetIds[item.id] !== undefined
                  ? expandedAssetIds[item.id]
                  : defaultExpanded;

              return (
                <div
                  key={item.id}
                  className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden"
                >
                  {/* Header Aset bergaya Pasbara 14 */}
                  <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#B894A1]">
                        <span className="font-mono font-semibold text-amber-400 tabular-nums">
                          {item.kode}
                        </span>
                        <span aria-hidden="true">·</span>
                        {renderKondisiLabel(item.kondisi)}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-white font-medium">
                          {allUnits.length} Unit ({unitBaik} Baik · {unitPerbaikan} Perbaikan ·{' '}
                          {unitRusak} Rusak)
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-white">{item.nama}</h3>

                      <p className="text-xs text-[#B894A1]">
                        PJ: {resolvePenanggungJawab(item)} · Lokasi: {item.lokasi} · Inspeksi:{' '}
                        {item.terakhirInspeksi}
                        {item.organisasi ? ` · ${item.organisasi}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleAssetExpand(item.id, defaultExpanded)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                      >
                        <Package className="w-3.5 h-3.5 text-rose-300" />
                        <span>{isExpanded ? 'Tutup Satuan' : 'Lihat Satuan'}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#B894A1] transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {canEdit && (
                        <select
                          value={item.kondisi}
                          onChange={(e) =>
                            onInspectInventaris(item.id, e.target.value as KondisiAset)
                          }
                          aria-label={`Ubah kondisi semua satuan ${item.nama}`}
                          title="Tandai semua satuan sekaligus"
                          className="px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-xs font-medium focus:outline-none focus:border-[#C81E4B]"
                        >
                          <option value="Baik">Semua: Baik</option>
                          <option value="Perlu Perbaikan">Semua: Perlu Perbaikan</option>
                          <option value="Rusak">Semua: Rusak</option>
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Tabel Rincian Satuan Barang bergaya Pasbara 14 */}
                  {isExpanded && (
                    <div className="border-t border-[#331520] bg-[#16070C]">
                      {visibleUnits.length === 0 ? (
                        <div className="p-6 text-center space-y-1.5">
                          <p className="text-xs text-[#B894A1]">
                            {allUnits.length === 0
                              ? 'Belum ada jumlah unit terdaftar untuk barang ini.'
                              : 'Tidak ada satuan barang yang cocok dengan filter kondisi saat ini.'}
                          </p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-sm">
                            <thead>
                              <tr className="border-b border-[#331520] text-[11px] uppercase tracking-wider text-[#B894A1]">
                                <th className="py-2.5 px-4 font-semibold w-12">No</th>
                                <th className="py-2.5 px-4 font-semibold">Kode Satuan</th>
                                <th className="py-2.5 px-4 font-semibold">Nama Satuan</th>
                                <th className="py-2.5 px-4 font-semibold">Lokasi</th>
                                <th className="py-2.5 px-4 font-semibold">Tgl. Inspeksi</th>
                                <th className="py-2.5 px-4 font-semibold">Kondisi</th>
                                {canEdit && (
                                  <th className="py-2.5 px-4 font-semibold text-right">
                                    Tandai Kelayakan
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#331520]">
                              {visibleUnits.map((unit) => (
                                <tr
                                  key={unit.unitNomor}
                                  className="hover:bg-[#2A1019] transition-colors"
                                >
                                  <td className="py-3 px-4 text-xs text-[#9C7683] tabular-nums">
                                    {unit.unitNomor}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-xs text-amber-400 tabular-nums whitespace-nowrap">
                                    {unit.kodeUnit}
                                  </td>
                                  <td className="py-3 px-4 min-w-[180px]">
                                    <div className="font-medium text-white">
                                      {item.nama} — Unit #{unit.unitNomor}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-xs text-[#DFC7CF] whitespace-nowrap">
                                    {item.lokasi}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-xs text-[#B894A1] tabular-nums whitespace-nowrap">
                                    {unit.terakhirInspeksi || item.terakhirInspeksi}
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    {renderKondisiLabel(unit.kondisi)}
                                  </td>
                                  {canEdit && (
                                    <td className="py-3 px-4 whitespace-nowrap text-right">
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleMarkUnitKondisi(item, unit.unitNomor, 'Baik')
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                            unit.kondisi === 'Baik'
                                              ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
                                              : 'bg-[#1F0B12] border-[#3D1A26] text-[#B894A1] hover:text-white hover:bg-[#2C101A]'
                                          }`}
                                        >
                                          <CheckCircle2 className="w-3 h-3" />
                                          <span>Baik</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleMarkUnitKondisi(
                                              item,
                                              unit.unitNomor,
                                              'Perlu Perbaikan'
                                            )
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                            unit.kondisi === 'Perlu Perbaikan'
                                              ? 'bg-amber-950/70 border-amber-500/60 text-amber-300'
                                              : 'bg-[#1F0B12] border-[#3D1A26] text-[#B894A1] hover:text-white hover:bg-[#2C101A]'
                                          }`}
                                        >
                                          <Wrench className="w-3 h-3" />
                                          <span>Perlu Perbaikan</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleMarkUnitKondisi(item, unit.unitNomor, 'Rusak')
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                            unit.kondisi === 'Rusak'
                                              ? 'bg-rose-950/70 border-rose-500/60 text-rose-300'
                                              : 'bg-[#1F0B12] border-[#3D1A26] text-[#B894A1] hover:text-white hover:bg-[#2C101A]'
                                          }`}
                                        >
                                          <AlertTriangle className="w-3 h-3" />
                                          <span>Rusak</span>
                                        </button>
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
      </div>
    );
  }

  if (activeSubmenu === 'perbaikan-inventaris') {
    const allRepairs: Array<{ item: Inventaris; record: PerbaikanInventarisItem }> = [];
    data.inventaris.forEach((item) => {
      if (Array.isArray(item.riwayatPerbaikan)) {
        item.riwayatPerbaikan.forEach((record) => {
          allRepairs.push({ item, record });
        });
      }
    });

    allRepairs.sort((a, b) =>
      (b.record.tanggalLapor || '').localeCompare(a.record.tanggalLapor || '')
    );

    const activeRepairKeys = new Set(
      allRepairs
        .filter(
          ({ record }) =>
            record.status === 'Menunggu Perbaikan' || record.status === 'Sedang Diperbaiki'
        )
        .map(({ item, record }) => `${item.id}:${record.unitNomor ?? 'all'}`)
    );

    const problematicUnits: Array<{
      item: Inventaris;
      unit: InventarisUnitItem;
    }> = [];
    data.inventaris.forEach((item) => {
      resolveUnitItems(item).forEach((unit) => {
        if (unit.kondisi !== 'Baik') {
          const hasActiveTicket =
            activeRepairKeys.has(`${item.id}:${unit.unitNomor}`) ||
            activeRepairKeys.has(`${item.id}:all`);
          if (!hasActiveTicket) {
            problematicUnits.push({ item, unit });
          }
        }
      });
    });

    const countMenunggu = allRepairs.filter(
      ({ record }) => record.status === 'Menunggu Perbaikan'
    ).length;
    const countProses = allRepairs.filter(
      ({ record }) => record.status === 'Sedang Diperbaiki'
    ).length;
    const countSelesai = allRepairs.filter(
      ({ record }) => record.status === 'Selesai'
    ).length;
    const totalBiayaPerbaikan = allRepairs.reduce(
      (sum, { record }) => sum + (Number(record.biaya) || 0),
      0
    );

    const q = search.trim().toLowerCase();
    const filteredRepairs = allRepairs.filter(({ item, record }) => {
      const matchStatus =
        repairStatusFilter === 'Semua' || record.status === repairStatusFilter;
      const matchQuery =
        !q ||
        item.nama.toLowerCase().includes(q) ||
        item.kode.toLowerCase().includes(q) ||
        (record.kodeUnit ?? '').toLowerCase().includes(q) ||
        record.keluhan.toLowerCase().includes(q) ||
        (record.tindakan ?? '').toLowerCase().includes(q) ||
        (record.teknisi ?? '').toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });

    const openCreateRepairModal = (prefillItem?: Inventaris, prefillUnit?: InventarisUnitItem) => {
      const fallbackItem = prefillItem ?? data.inventaris[0];
      const fallbackUnits = fallbackItem ? resolveUnitItems(fallbackItem) : [];
      const firstIssueUnit =
        prefillUnit ??
        fallbackUnits.find((u) => u.kondisi !== 'Baik') ??
        undefined;

      setEditingRepair(null);
      setRepairTargetItemId(fallbackItem?.id ?? 0);
      setRepairTargetUnitNomor(firstIssueUnit ? String(firstIssueUnit.unitNomor) : '');
      setRepairStatusInput('Menunggu Perbaikan');
      setRepairModalOpen(true);
    };

    const openEditRepairModal = (item: Inventaris, record: PerbaikanInventarisItem) => {
      setEditingRepair({ itemId: item.id, record });
      setRepairTargetItemId(item.id);
      setRepairTargetUnitNomor(record.unitNomor ? String(record.unitNomor) : '');
      setRepairStatusInput(record.status);
      setRepairModalOpen(true);
    };

    const selectedModalItem =
      data.inventaris.find((inv) => inv.id === repairTargetItemId) ?? data.inventaris[0];
    const selectedModalUnits = selectedModalItem ? resolveUnitItems(selectedModalItem) : [];

    return (
      <div className="space-y-5">
        {/* Ringkasan Statistik Perbaikan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="flex items-center justify-between text-xs text-[#B894A1]">
              <span>Menunggu Perbaikan</span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-amber-400 tabular-nums">
              {countMenunggu} tiket
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="flex items-center justify-between text-xs text-[#B894A1]">
              <span>Sedang Diperbaiki</span>
              <Wrench className="w-4 h-4 text-sky-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-sky-400 tabular-nums">
              {countProses} tiket
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="flex items-center justify-between text-xs text-[#B894A1]">
              <span>Selesai Diperbaiki</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-400 tabular-nums">
              {countSelesai} tiket
            </div>
          </div>

          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="flex items-center justify-between text-xs text-[#B894A1]">
              <span>Total Biaya Perbaikan</span>
              <Package className="w-4 h-4 text-rose-300" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-white tabular-nums">
              Rp {totalBiayaPerbaikan.toLocaleString('id-ID')}
            </div>
          </div>
        </div>

        {/* Unit Bermasalah dari Tinjau Aset (Belum Ada Tiket Perbaikan Aktif) */}
        {problematicUnits.length > 0 && (
          <div className="bg-[#1F0B12] rounded-xl border border-amber-500/35 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#3D1A26] flex flex-wrap items-center justify-between gap-2 bg-[#230D14]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <h3 className="text-sm font-semibold text-white">
                  Satuan Aset Membutuhkan Penanganan ({problematicUnits.length} unit)
                </h3>
              </div>
              <span className="text-xs text-[#B894A1]">
                Terdeteksi dari Tinjau Aset · Klik untuk buat tiket perbaikan
              </span>
            </div>

            <div className="divide-y divide-[#331520] max-h-60 overflow-y-auto">
              {problematicUnits.map(({ item, unit }) => (
                <div
                  key={`${item.id}-${unit.unitNomor}`}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#2A1019] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-amber-400">
                        {unit.kodeUnit}
                      </span>
                      <span className="text-[#B894A1]">·</span>
                      {renderKondisiLabel(unit.kondisi)}
                    </div>
                    <div className="text-sm font-medium text-white truncate mt-0.5">
                      {item.nama} — Unit #{unit.unitNomor}
                    </div>
                    <div className="text-xs text-[#B894A1] truncate">
                      Lokasi: {item.lokasi} · PJ: {resolvePenanggungJawab(item)}
                    </div>
                  </div>

                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => openCreateRepairModal(item, unit)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Catat Perbaikan</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Bar & Tombol Tambah Perbaikan */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari barang, kode unit, keluhan, atau teknisi..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
              />
            </div>

            <div className="inline-flex flex-wrap items-center rounded-lg border border-[#3D1A26] bg-[#16070C] p-1">
              {(
                [
                  'Semua',
                  'Menunggu Perbaikan',
                  'Sedang Diperbaiki',
                  'Selesai',
                  'Tidak Dapat Diperbaiki',
                ] as const
              ).map((st) => {
                const active = repairStatusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setRepairStatusFilter(st)}
                    className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'bg-[#361320] text-white' : 'text-[#B894A1] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          {canCreate && data.inventaris.length > 0 && (
            <button
              type="button"
              onClick={() => openCreateRepairModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Perbaikan</span>
            </button>
          )}
        </div>

        {/* Tabel Riwayat & Tiket Perbaikan Inventaris */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
          {filteredRepairs.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Wrench className="w-9 h-9 text-[#9C7683] mx-auto" />
              <p className="text-sm text-[#B894A1]">
                Belum ada catatan perbaikan inventaris yang tercatat atau sesuai filter.
              </p>
              {canCreate && data.inventaris.length > 0 && (
                <button
                  type="button"
                  onClick={() => openCreateRepairModal()}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                >
                  Catat Perbaikan Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#16070C] border-b border-[#3D1A26] text-[11px] uppercase tracking-wider text-[#B894A1]">
                    <th className="py-3 px-4">Barang / Satuan</th>
                    <th className="py-3 px-4">Keluhan &amp; Tindakan</th>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Teknisi / PJ</th>
                    <th className="py-3 px-4 text-right">Biaya</th>
                    <th className="py-3 px-4">Status Perbaikan</th>
                    {(canEdit || canDelete) && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#331520]">
                  {filteredRepairs.map(({ item, record }) => (
                    <tr key={`${item.id}-${record.id}`} className="hover:bg-[#2A1019] transition-colors">
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-mono text-xs font-semibold text-amber-400">
                          {record.kodeUnit || item.kode}
                        </div>
                        <div className="font-semibold text-white mt-0.5">
                          {item.nama}
                          {record.unitNomor ? ` (Unit #${record.unitNomor})` : ''}
                        </div>
                        <div className="text-[11px] text-[#9C7683]">{item.lokasi}</div>
                      </td>
                      <td className="py-3 px-4 min-w-[220px]">
                        <div className="text-xs font-medium text-[#FAF2F5]">{record.keluhan}</div>
                        {record.tindakan && (
                          <div className="text-[11px] text-[#B894A1] mt-0.5">
                            Tindakan: {record.tindakan}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-[#DFC7CF] tabular-nums whitespace-nowrap">
                        <div>Lapor: {record.tanggalLapor}</div>
                        {record.tanggalSelesai && (
                          <div className="text-[11px] text-emerald-400 mt-0.5">
                            Selesai: {record.tanggalSelesai}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#DFC7CF] whitespace-nowrap">
                        {record.teknisi || resolvePenanggungJawab(item)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#FAF2F5] tabular-nums whitespace-nowrap">
                        {record.biaya ? `Rp ${record.biaya.toLocaleString('id-ID')}` : '-'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {canEdit ? (
                          <select
                            value={record.status}
                            onChange={(e) =>
                              handleQuickRepairStatus(
                                item,
                                record.id,
                                e.target.value as StatusPerbaikanAset
                              )
                            }
                            aria-label={`Ubah status perbaikan ${item.nama}`}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold bg-[#16070C] focus:outline-none focus:border-[#C81E4B] ${
                              record.status === 'Selesai'
                                ? 'border-emerald-700/70 text-emerald-400'
                                : record.status === 'Sedang Diperbaiki'
                                  ? 'border-sky-700/70 text-sky-400'
                                  : record.status === 'Tidak Dapat Diperbaiki'
                                    ? 'border-rose-700/70 text-rose-400'
                                    : 'border-amber-700/70 text-amber-400'
                            }`}
                          >
                            <option value="Menunggu Perbaikan">Menunggu Perbaikan</option>
                            <option value="Sedang Diperbaiki">Sedang Diperbaiki</option>
                            <option value="Selesai">Selesai</option>
                            <option value="Tidak Dapat Diperbaiki">Tidak Dapat Diperbaiki</option>
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              record.status === 'Selesai'
                                ? 'text-emerald-400'
                                : record.status === 'Sedang Diperbaiki'
                                  ? 'text-sky-400'
                                  : record.status === 'Tidak Dapat Diperbaiki'
                                    ? 'text-rose-400'
                                    : 'text-amber-400'
                            }`}
                          >
                            {record.status}
                          </span>
                        )}
                      </td>
                      {(canEdit || canDelete) && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditRepairModal(item, record)}
                                title="Edit Catatan Perbaikan"
                                aria-label={`Edit perbaikan ${item.nama}`}
                                className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRepair(item, record.id)}
                                title="Hapus Catatan Perbaikan"
                                aria-label={`Hapus perbaikan ${item.nama}`}
                                className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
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

        {/* Modal Tambah / Edit Perbaikan Inventaris */}
        <Modal
          isOpen={repairModalOpen}
          title={editingRepair ? 'Edit Catatan Perbaikan' : 'Catat Perbaikan Inventaris'}
          onClose={() => setRepairModalOpen(false)}
        >
          <form
            key={
              editingRepair
                ? `edit-repair-${editingRepair.itemId}-${editingRepair.record.id}`
                : `create-repair-${repairTargetItemId}-${repairTargetUnitNomor}`
            }
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedModalItem) return;
              const fd = new FormData(e.currentTarget);
              const unitNumRaw = repairTargetUnitNomor ? Number(repairTargetUnitNomor) : undefined;
              const unitObj =
                unitNumRaw !== undefined
                  ? selectedModalUnits.find((u) => u.unitNomor === unitNumRaw)
                  : undefined;
              const rawBiaya = String(fd.get('biaya') || '').trim();

              handleSaveRepair(
                selectedModalItem.id,
                {
                  unitNomor: unitObj?.unitNomor,
                  kodeUnit: unitObj?.kodeUnit,
                  tanggalLapor: String(fd.get('tanggalLapor') || todayISODate()),
                  tanggalSelesai: String(fd.get('tanggalSelesai') || '').trim() || undefined,
                  keluhan: String(fd.get('keluhan') || '').trim(),
                  tindakan: String(fd.get('tindakan') || '').trim() || undefined,
                  teknisi: String(fd.get('teknisi') || '').trim() || undefined,
                  biaya: rawBiaya ? Math.max(0, Number(rawBiaya) || 0) : undefined,
                  status: repairStatusInput,
                },
                editingRepair?.record.id
              );
              setRepairModalOpen(false);
            }}
            className="space-y-4 text-sm"
          >
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Barang Inventaris
              </label>
              <select
                value={selectedModalItem?.id ?? ''}
                disabled={Boolean(editingRepair)}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setRepairTargetItemId(nextId);
                  setRepairTargetUnitNomor('');
                }}
                className={inputClass}
              >
                {data.inventaris.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.kode} — {inv.nama} ({inv.jumlah} unit)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Satuan / Unit Spesifik
                </label>
                <select
                  value={repairTargetUnitNomor}
                  onChange={(e) => setRepairTargetUnitNomor(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Semua / Umum ({selectedModalItem?.kode})</option>
                  {selectedModalUnits.map((u) => (
                    <option key={u.unitNomor} value={String(u.unitNomor)}>
                      {u.kodeUnit} (Unit #{u.unitNomor} · {u.kondisi})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Status Perbaikan
                </label>
                <select
                  value={repairStatusInput}
                  onChange={(e) =>
                    setRepairStatusInput(e.target.value as StatusPerbaikanAset)
                  }
                  className={inputClass}
                >
                  <option value="Menunggu Perbaikan">Menunggu Perbaikan</option>
                  <option value="Sedang Diperbaiki">Sedang Diperbaiki</option>
                  <option value="Selesai">Selesai</option>
                  <option value="Tidak Dapat Diperbaiki">Tidak Dapat Diperbaiki</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Keluhan / Kerusakan <span className="text-rose-400">*</span>
              </label>
              <textarea
                required
                rows={2}
                name="keluhan"
                defaultValue={editingRepair?.record.keluhan ?? ''}
                placeholder="Contoh: Resleting pintu tenda macet & pasak bengkok 2 buah"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tindakan / Catatan Perbaikan
              </label>
              <textarea
                rows={2}
                name="tindakan"
                defaultValue={editingRepair?.record.tindakan ?? ''}
                placeholder="Contoh: Ganti resleting YKK baru & luruskan pasak"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Teknisi / Penanggung Jawab
                </label>
                <input
                  name="teknisi"
                  list="repair-teknisi-list"
                  defaultValue={editingRepair?.record.teknisi ?? ''}
                  placeholder="Nama petugas / bengkel"
                  className={inputClass}
                />
                <datalist id="repair-teknisi-list">
                  {data.pengurus.map((p) => (
                    <option key={p.id} value={p.nama} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Biaya Perbaikan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  name="biaya"
                  defaultValue={editingRepair?.record.biaya ?? ''}
                  placeholder="Contoh: 75000"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Tanggal Lapor
                </label>
                <input
                  required
                  type="date"
                  name="tanggalLapor"
                  defaultValue={editingRepair?.record.tanggalLapor ?? todayISODate()}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                  Tanggal Selesai
                </label>
                <input
                  type="date"
                  name="tanggalSelesai"
                  defaultValue={editingRepair?.record.tanggalSelesai ?? ''}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepairModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
              >
                Simpan Perbaikan
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  const openCreateInv = () => {
    setEditingInv(null);
    setInvModalOpen(true);
  };

  const openEditInv = (item: Inventaris) => {
    setEditingInv(item);
    setInvModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, nama barang, penanggung jawab, atau lokasi..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
            />
          </div>

          <select
            value={organisasiFilter}
            onChange={(e) => setOrganisasiFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm"
            aria-label="Filter organisasi barang"
          >
            <option value="Semua">Semua Organisasi</option>
            {organisasiOptions.map((org) => (
              <option key={org} value={org}>
                {org}
              </option>
            ))}
          </select>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateInv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Barang</span>
          </button>
        )}
      </div>

      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
        {filteredInventaris.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#B894A1]">Tidak ada barang inventaris yang sesuai.</p>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateInv}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
              >
                Tambah Barang Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#16070C] border-b border-[#3D1A26] text-xs font-semibold text-[#B894A1]">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Nama Barang</th>
                  <th className="py-3 px-4">Merk / Bahan</th>
                  <th className="py-3 px-4">Perolehan</th>
                  <th className="py-3 px-4">Penanggung Jawab</th>
                  <th className="py-3 px-4 text-right">Jumlah</th>
                  <th className="py-3 px-4">Kondisi</th>
                  <th className="py-3 px-4">Lokasi</th>
                  {(canEdit || canDelete) && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#331520]">
                {filteredInventaris.map((item) => (
                  <tr key={item.id} className="hover:bg-[#2A1019] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-amber-400 whitespace-nowrap">
                      {item.kode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{item.nama}</div>
                      {item.organisasi && (
                        <div className="text-[11px] text-[#9C7683] mt-0.5">{item.organisasi}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#DFC7CF] whitespace-nowrap">
                      <div>{item.merkTipe || '-'}</div>
                      {item.bahan && (
                        <div className="text-[11px] text-[#9C7683] mt-0.5">Bahan: {item.bahan}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                      <div className="font-mono font-medium text-[#FAF2F5]">
                        {item.hargaBeli !== undefined
                          ? `Rp ${item.hargaBeli.toLocaleString('id-ID')}`
                          : '-'}
                      </div>
                      {item.tahunPerolehan && (
                        <div className="text-[11px] text-[#9C7683] mt-0.5">
                          Tahun {item.tahunPerolehan}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[#DFC7CF] whitespace-nowrap">
                      {resolvePenanggungJawab(item)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#FAF2F5] tabular-nums whitespace-nowrap">
                      {item.jumlah} Unit
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {renderKondisiLabel(item.kondisi)}
                    </td>
                    <td className="py-3 px-4 text-[#B894A1] whitespace-nowrap">{item.lokasi}</td>
                    {(canEdit || canDelete) && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditInv(item)}
                              title="Edit Barang"
                              aria-label={`Edit ${item.nama}`}
                              className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteInventaris(item.id)}
                              title="Hapus Barang"
                              aria-label={`Hapus ${item.nama}`}
                              className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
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

      <Modal
        isOpen={invModalOpen}
        title={editingInv ? 'Edit Barang Inventaris' : 'Tambah Barang Inventaris'}
        onClose={() => setInvModalOpen(false)}
      >
        <form
          key={editingInv ? `edit-inv-${editingInv.id}` : 'create-inv'}
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const orgValue = String(fd.get('organisasi') || '').trim();
            const pjValue = String(fd.get('penanggungJawab') || '').trim();
            const merkTipeValue = String(fd.get('merkTipe') || '').trim();
            const bahanValue = String(fd.get('bahan') || '').trim();
            const tahunValue = String(fd.get('tahunPerolehan') || '').trim();
            const rawHargaBeli = String(fd.get('hargaBeli') || '').trim();
            const nextJumlah = Math.max(0, Number(fd.get('jumlah') || 1));
            const nextKondisi = (fd.get('kondisi') as KondisiAset) || 'Baik';
            const nextKode = String(fd.get('kode') || '').trim();
            const payload: Omit<Inventaris, 'id'> = {
              kode: nextKode,
              nama: String(fd.get('nama') || '').trim(),
              kategori: editingInv?.kategori || 'Umum',
              organisasi: orgValue || 'Umum / Gugus Depan',
              penanggungJawab: pjValue || undefined,
              merkTipe: merkTipeValue || undefined,
              bahan: bahanValue || undefined,
              tahunPerolehan: tahunValue || undefined,
              hargaBeli: rawHargaBeli ? Math.max(0, Number(rawHargaBeli) || 0) : undefined,
              jumlah: nextJumlah,
              kondisi: nextKondisi,
              lokasi: String(fd.get('lokasi') || '').trim(),
              terakhirInspeksi: editingInv?.terakhirInspeksi || todayISODate(),
              ...(editingInv?.unitItems
                ? {
                    unitItems: resolveUnitItems({
                      ...editingInv,
                      kode: nextKode,
                      jumlah: nextJumlah,
                      kondisi: nextKondisi,
                    }),
                  }
                : {}),
            };
            if (editingInv) {
              onUpdateInventaris(editingInv.id, payload);
            } else {
              onAddInventaris(payload);
            }
            setInvModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Kode Barang</label>
              <input
                required
                name="kode"
                defaultValue={editingInv?.kode ?? ''}
                placeholder="INV-TND-05"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Jumlah Unit</label>
              <input
                required
                type="number"
                min={0}
                name="jumlah"
                defaultValue={editingInv?.jumlah ?? 1}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nama Barang</label>
            <input
              required
              name="nama"
              defaultValue={editingInv?.nama ?? ''}
              placeholder="Contoh: Tenda Dome Kapasitas 6 Orang"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Merk / Tipe</label>
              <input
                name="merkTipe"
                defaultValue={editingInv?.merkTipe ?? ''}
                placeholder="Contoh: Eiger Storm 6P"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Bahan</label>
              <input
                name="bahan"
                defaultValue={editingInv?.bahan ?? ''}
                placeholder="Contoh: Polyester Ripstop / Bambu"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Tahun Perolehan
              </label>
              <input
                type="number"
                min={1900}
                max={2100}
                name="tahunPerolehan"
                defaultValue={editingInv?.tahunPerolehan ?? ''}
                placeholder="Contoh: 2026"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
                Harga Beli (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                name="hargaBeli"
                defaultValue={editingInv?.hargaBeli ?? ''}
                placeholder="Contoh: 1500000"
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Organisasi</label>
              <select
                name="organisasi"
                defaultValue={
                  editingInv?.organisasi ?? organisasiOptions[0] ?? 'Umum / Gugus Depan'
                }
                className={inputClass}
              >
                {organisasiOptions.map((org) => (
                  <option key={org} value={org}>
                    {org}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Kondisi</label>
              <select
                name="kondisi"
                defaultValue={editingInv?.kondisi ?? 'Baik'}
                className={inputClass}
              >
                <option value="Baik">Baik</option>
                <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                <option value="Rusak">Rusak</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Penanggung Jawab
            </label>
            <input
              required
              name="penanggungJawab"
              list="pj-pengurus-list"
              defaultValue={
                editingInv
                  ? editingInv.penanggungJawab ||
                    data.kategoriInventaris.find((k) => k.nama === editingInv.kategori)
                      ?.penanggungJawab ||
                    ''
                  : ''
              }
              placeholder="Nama pengurus / pembina penanggung jawab"
              className={inputClass}
            />
            <datalist id="pj-pengurus-list">
              {data.pengurus.map((p) => (
                <option key={p.id} value={p.nama} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Lokasi Penyimpanan
            </label>
            <input
              required
              name="lokasi"
              defaultValue={editingInv?.lokasi ?? ''}
              placeholder="Gudang Sanggar Bakti"
              className={inputClass}
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setInvModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
            >
              Simpan Barang
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
