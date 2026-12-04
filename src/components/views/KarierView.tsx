import React, { useMemo, useState } from 'react';
import { FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { PartisipanKarier, SipramukaData } from '../../types/sipramuka';
import { Modal } from '../Modal';

interface KarierViewProps {
  data: SipramukaData;
  onAddPartisipan: (payload: Omit<PartisipanKarier, 'id'>) => void;
  onUpdatePartisipan: (id: number, updates: Partial<PartisipanKarier>) => void;
  onDeletePartisipan: (id: number) => void;
}

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]';

export const KarierView: React.FC<KarierViewProps> = ({
  data,
  onAddPartisipan,
  onUpdatePartisipan,
  onDeletePartisipan,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PartisipanKarier | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.partisipanKarier.filter((p) => {
      const matchStatus = statusFilter === 'Semua' || p.status === statusFilter;
      const matchQuery =
        !q ||
        p.nama.toLowerCase().includes(q) ||
        p.nta.toLowerCase().includes(q) ||
        p.program.toLowerCase().includes(q) ||
        (p.catatan ?? '').toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [data.partisipanKarier, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (item: PartisipanKarier) => {
    setEditing(item);
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#B894A1] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama peserta, NTA, program, atau catatan..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] text-sm focus:outline-none focus:border-[#C81E4B]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#F8EEF1] text-sm focus:outline-none focus:border-[#C81E4B]"
            aria-label="Filter status karier"
          >
            <option value="Semua">Semua Status</option>
            <option value="Berjalan">Berjalan</option>
            <option value="Uji SKU Tahap 2">Uji SKU Tahap 2</option>
            <option value="Lolos Verifikasi">Lolos Verifikasi</option>
            <option value="Selesai">Selesai</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Daftarkan Partisipan</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-10 text-center space-y-3">
          <p className="text-sm text-[#B894A1]">Belum ada partisipan program karier yang sesuai.</p>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
          >
            Daftarkan Partisipan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((p) => {
            const catatanText = p.catatan?.trim() || p.tkkWajib || 'Belum ada catatan pembina.';
            return (
              <div
                key={p.id}
                className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#B894A1] tabular-nums">{p.nta}</div>
                      <h3 className="font-semibold text-white mt-0.5 truncate">{p.nama}</h3>
                      <p className="text-sm text-amber-400 font-medium mt-0.5">{p.program}</p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        p.status === 'Lolos Verifikasi' || p.status === 'Selesai'
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>

                  <div className="rounded-lg bg-[#16070C] border border-[#331520] p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300 mb-1">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Catatan</span>
                    </div>
                    <p className="text-xs text-[#E5CDD5] leading-relaxed">{catatanText}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#331520] flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    title="Edit Partisipan"
                    aria-label={`Edit ${p.nama}`}
                    className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#DFC7CF] hover:text-white transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePartisipan(p.id)}
                    title="Hapus Partisipan"
                    aria-label={`Hapus ${p.nama}`}
                    className="p-1.5 rounded-lg border border-rose-900/70 bg-[#16070C] hover:bg-rose-950/60 text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        title={editing ? 'Edit Partisipan Karier' : 'Daftarkan Partisipan Karier'}
        onClose={() => setModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const payload: Omit<PartisipanKarier, 'id'> = {
              nama: String(fd.get('nama') || '').trim(),
              nta: String(fd.get('nta') || '').trim(),
              program: String(fd.get('program') || '').trim(),
              status: (fd.get('status') as PartisipanKarier['status']) || 'Berjalan',
              catatan: String(fd.get('catatan') || '').trim(),
            };
            if (editing) {
              onUpdatePartisipan(editing.id, payload);
            } else {
              onAddPartisipan(payload);
            }
            setModalOpen(false);
          }}
          className="space-y-4 text-sm"
        >
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Nama Anggota</label>
            <input
              required
              name="nama"
              defaultValue={editing?.nama ?? ''}
              placeholder="Nama lengkap"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">NTA</label>
              <input
                required
                name="nta"
                defaultValue={editing?.nta ?? ''}
                placeholder="09.01.046.202506"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Status</label>
              <select
                name="status"
                defaultValue={editing?.status ?? 'Berjalan'}
                className={inputClass}
              >
                <option value="Berjalan">Berjalan</option>
                <option value="Uji SKU Tahap 2">Uji SKU Tahap 2</option>
                <option value="Lolos Verifikasi">Lolos Verifikasi</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">
              Program Kenaikan / Seleksi
            </label>
            <input
              required
              name="program"
              defaultValue={editing?.program ?? ''}
              placeholder="Seleksi Pramuka Garuda 2026"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#E5CDD5] mb-1">Catatan</label>
            <textarea
              name="catatan"
              rows={3}
              defaultValue={editing?.catatan ?? editing?.tkkWajib ?? ''}
              placeholder="Tuliskan catatan penilaian SKU, berkas verifikasi, atau rekomendasi pembina..."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#4E2231] text-[#DFC7CF] hover:bg-[#2C101A] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white font-semibold"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
