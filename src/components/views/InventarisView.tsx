import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  Inventaris,
  KategoriInventaris,
  KondisiAset,
  SipramukaData,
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
    const countBaik = data.inventaris.filter((i) => i.kondisi === 'Baik').length;
    const countPerbaikan = data.inventaris.filter((i) => i.kondisi === 'Perlu Perbaikan').length;
    const countRusak = data.inventaris.filter((i) => i.kondisi === 'Rusak').length;

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="text-xs text-[#B894A1]">Siap Pakai (Baik)</div>
            <div className="mt-1 text-2xl font-bold text-emerald-400 tabular-nums">
              {countBaik} item
            </div>
          </div>
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="text-xs text-[#B894A1]">Perlu Perbaikan</div>
            <div className="mt-1 text-2xl font-bold text-amber-400 tabular-nums">
              {countPerbaikan} item
            </div>
          </div>
          <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5">
            <div className="text-xs text-[#B894A1]">Rusak / Nonaktif</div>
            <div className="mt-1 text-2xl font-bold text-rose-400 tabular-nums">
              {countRusak} item
            </div>
          </div>
        </div>

        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#3D1A26] flex items-center justify-between">
            <h2 className="font-semibold text-white">Tinjauan Kelayakan Aset Sanggar</h2>
            <select
              value={kondisiFilter}
              onChange={(e) => setKondisiFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-xs"
              aria-label="Filter kondisi aset"
            >
              <option value="Semua">Semua Kondisi</option>
              <option value="Baik">Baik</option>
              <option value="Perlu Perbaikan">Perlu Perbaikan</option>
              <option value="Rusak">Rusak</option>
            </select>
          </div>
          <div className="divide-y divide-[#331520]">
            {filteredInventaris.map((item) => (
              <div
                key={item.id}
                className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-white">
                    {item.nama}{' '}
                    <span className="font-mono text-xs text-[#B894A1]">({item.kode})</span>
                  </div>
                  <div className="text-xs text-[#B894A1] mt-0.5 tabular-nums">
                    PJ: {resolvePenanggungJawab(item)} · {item.jumlah} unit · Lokasi:{' '}
                    {item.lokasi} · Inspeksi: {item.terakhirInspeksi}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {renderKondisiLabel(item.kondisi)}
                  {canEdit && (
                    <select
                      value={item.kondisi}
                      onChange={(e) => onInspectInventaris(item.id, e.target.value as KondisiAset)}
                      aria-label={`Ubah kondisi ${item.nama}`}
                      className="px-2.5 py-1 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-xs focus:outline-none focus:border-[#C81E4B]"
                    >
                      <option value="Baik">Baik</option>
                      <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                      <option value="Rusak">Rusak</option>
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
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
            const payload: Omit<Inventaris, 'id'> = {
              kode: String(fd.get('kode') || '').trim(),
              nama: String(fd.get('nama') || '').trim(),
              kategori: editingInv?.kategori || 'Umum',
              organisasi: orgValue || 'Umum / Gugus Depan',
              penanggungJawab: pjValue || undefined,
              jumlah: Math.max(0, Number(fd.get('jumlah') || 1)),
              kondisi: (fd.get('kondisi') as KondisiAset) || 'Baik',
              lokasi: String(fd.get('lokasi') || '').trim(),
              terakhirInspeksi: editingInv?.terakhirInspeksi || todayISODate(),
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
