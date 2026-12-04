import { useCallback, useEffect, useState } from 'react';
import { INITIAL_SEED_DATA } from '../data/seedData';
import {
  Agenda,
  Anggota,
  CheckInResult,
  Inventaris,
  KategoriInventaris,
  KondisiAset,
  Organisasi,
  PartisipanKarier,
  Pembina,
  PengaturanAgenda,
  Pengurus,
  PesertaAgenda,
  SipramukaData,
  ToastItem,
} from '../types/sipramuka';
import { formatJakartaTimeNow, generateTicketCode, todayISODate } from '../utils/exportUtils';

const STORAGE_KEY = 'sipramuka_webapp_state_v1';

function isPembinaJabatan(jabatan: string | undefined): boolean {
  const lower = (jabatan ?? '').toLowerCase();
  return (
    lower.includes('pembina') ||
    lower.includes('pembimbing') ||
    lower.includes('kamabigus') ||
    lower.includes('mabigus')
  );
}

function normalizeNtaKey(nta: string | undefined): string {
  return (nta ?? '').trim().toUpperCase();
}

function buildAnggotaFromPengurus(
  payload: Omit<Pengurus, 'id'> | Pengurus,
  id: number
): Anggota {
  return {
    id,
    nta: payload.nta,
    nama: payload.nama,
    gender: payload.gender,
    golongan: 'Penegak',
    tingkatan: 'Bantara',
    ambalan: payload.unit && payload.unit !== '-' ? payload.unit : '-',
    status: payload.status === 'Aktif' ? 'Aktif' : 'Cuti',
    kotaKelahiran: payload.kotaKelahiran,
    tanggalLahir: payload.tanggalLahir,
    provinsi: payload.provinsi,
    kabupaten: payload.kabupaten,
    kecamatan: payload.kecamatan,
    kelurahan: payload.kelurahan,
    alamatLengkap: payload.alamatLengkap,
    noTelepon: payload.noTelepon,
    email: payload.email,
    rujukanNta: payload.rujukanNta,
    foto: payload.foto,
    ktaFotoAdjust: payload.ktaFotoAdjust,
  };
}

function loadInitialData(): SipramukaData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_SEED_DATA;
    const parsed = JSON.parse(raw) as Partial<SipramukaData>;
    const rawPengurus = Array.isArray(parsed.pengurus)
      ? parsed.pengurus
      : INITIAL_SEED_DATA.pengurus;
    const hasExplicitPembina = Array.isArray(parsed.pembina);
    const pembina: Pembina[] = hasExplicitPembina
      ? (parsed.pembina as Pembina[])
      : rawPengurus.filter((p) => isPembinaJabatan(p.jabatan));
    const pengurus: Pengurus[] = rawPengurus.filter((p) => !isPembinaJabatan(p.jabatan));

    const pembinaNtaSet = new Set(pembina.map((pb) => normalizeNtaKey(pb.nta)).filter(Boolean));
    const rawAnggota = Array.isArray(parsed.anggota)
      ? parsed.anggota
      : INITIAL_SEED_DATA.anggota;
    const anggotaMap = new Map<string, Anggota>();
    const anggota: Anggota[] = [];

    for (const ag of rawAnggota) {
      const key = normalizeNtaKey(ag.nta);
      if (key && pembinaNtaSet.has(key)) continue;
      anggota.push(ag);
      if (key) anggotaMap.set(key, ag);
    }

    let extraIdOffset = 1;
    for (const pg of pengurus) {
      const key = normalizeNtaKey(pg.nta);
      if (key && !anggotaMap.has(key)) {
        const synced = buildAnggotaFromPengurus(pg, Date.now() + extraIdOffset);
        extraIdOffset += 1;
        anggota.push(synced);
        anggotaMap.set(key, synced);
      }
    }

    return {
      pengurus,
      pembina,
      organisasi: Array.isArray(parsed.organisasi) ? parsed.organisasi : INITIAL_SEED_DATA.organisasi,
      anggota,
      partisipanKarier: Array.isArray(parsed.partisipanKarier)
        ? parsed.partisipanKarier
        : INITIAL_SEED_DATA.partisipanKarier,
      inventaris: Array.isArray(parsed.inventaris) ? parsed.inventaris : INITIAL_SEED_DATA.inventaris,
      kategoriInventaris: Array.isArray(parsed.kategoriInventaris)
        ? parsed.kategoriInventaris
        : INITIAL_SEED_DATA.kategoriInventaris,
      agenda: Array.isArray(parsed.agenda) ? parsed.agenda : INITIAL_SEED_DATA.agenda,
      pesertaAgenda: Array.isArray(parsed.pesertaAgenda)
        ? parsed.pesertaAgenda
        : INITIAL_SEED_DATA.pesertaAgenda,
      pengaturanAgenda: {
        ...INITIAL_SEED_DATA.pengaturanAgenda,
        ...(parsed.pengaturanAgenda ?? {}),
      },
      lastSyncedAt: parsed.lastSyncedAt || INITIAL_SEED_DATA.lastSyncedAt,
    };
  } catch {
    return INITIAL_SEED_DATA;
  }
}

export function useSipramukaStore() {
  const [data, setData] = useState<SipramukaData>(loadInitialData);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors in restricted browsing modes
    }
  }, [data]);

  const addToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Pengurus CRUD (Pengurus = Anggota, terpisah dari Pembina)
  const addPengurus = useCallback(
    (payload: Omit<Pengurus, 'id'>) => {
      const nowId = Date.now();
      setData((prev) => {
        const key = normalizeNtaKey(payload.nta);
        const existingAnggotaIndex = key
          ? prev.anggota.findIndex((a) => normalizeNtaKey(a.nta) === key)
          : -1;

        let nextAnggota = prev.anggota;
        if (existingAnggotaIndex >= 0) {
          nextAnggota = prev.anggota.map((a, idx) =>
            idx === existingAnggotaIndex
              ? {
                  ...a,
                  nama: payload.nama,
                  gender: payload.gender,
                  ambalan: payload.unit && payload.unit !== '-' ? payload.unit : a.ambalan,
                  status: payload.status === 'Aktif' ? 'Aktif' : a.status,
                  kotaKelahiran: payload.kotaKelahiran ?? a.kotaKelahiran,
                  tanggalLahir: payload.tanggalLahir ?? a.tanggalLahir,
                  provinsi: payload.provinsi ?? a.provinsi,
                  kabupaten: payload.kabupaten ?? a.kabupaten,
                  kecamatan: payload.kecamatan ?? a.kecamatan,
                  kelurahan: payload.kelurahan ?? a.kelurahan,
                  alamatLengkap: payload.alamatLengkap ?? a.alamatLengkap,
                  noTelepon: payload.noTelepon ?? a.noTelepon,
                  email: payload.email ?? a.email,
                  foto: payload.foto ?? a.foto,
                  ktaFotoAdjust: payload.ktaFotoAdjust ?? a.ktaFotoAdjust,
                }
              : a
          );
        } else {
          nextAnggota = [...prev.anggota, buildAnggotaFromPengurus(payload, nowId + 1)];
        }

        return {
          ...prev,
          pengurus: [...prev.pengurus, { ...payload, id: nowId }],
          anggota: nextAnggota,
        };
      });
      addToast('Data pengurus berhasil ditambahkan dan disinkronkan dengan anggota.', 'success');
    },
    [addToast]
  );

  const updatePengurus = useCallback(
    (id: number, updates: Partial<Pengurus>) => {
      setData((prev) => {
        const target = prev.pengurus.find((item) => item.id === id);
        const oldKey = normalizeNtaKey(target?.nta);
        const newKey = normalizeNtaKey(updates.nta ?? target?.nta);

        const nextPengurus = prev.pengurus.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        );

        const nextAnggota = prev.anggota.map((ag) => {
          const agKey = normalizeNtaKey(ag.nta);
          if (!agKey || (agKey !== oldKey && agKey !== newKey)) return ag;
          return {
            ...ag,
            ...(updates.nta !== undefined ? { nta: updates.nta } : {}),
            ...(updates.nama !== undefined ? { nama: updates.nama } : {}),
            ...(updates.gender !== undefined ? { gender: updates.gender } : {}),
            ...(updates.unit !== undefined && updates.unit !== '-'
              ? { ambalan: updates.unit }
              : {}),
            ...(updates.status !== undefined
              ? { status: updates.status === 'Aktif' ? ('Aktif' as const) : ('Cuti' as const) }
              : {}),
            ...(updates.kotaKelahiran !== undefined
              ? { kotaKelahiran: updates.kotaKelahiran }
              : {}),
            ...(updates.tanggalLahir !== undefined ? { tanggalLahir: updates.tanggalLahir } : {}),
            ...(updates.provinsi !== undefined ? { provinsi: updates.provinsi } : {}),
            ...(updates.kabupaten !== undefined ? { kabupaten: updates.kabupaten } : {}),
            ...(updates.kecamatan !== undefined ? { kecamatan: updates.kecamatan } : {}),
            ...(updates.kelurahan !== undefined ? { kelurahan: updates.kelurahan } : {}),
            ...(updates.alamatLengkap !== undefined
              ? { alamatLengkap: updates.alamatLengkap }
              : {}),
            ...(updates.noTelepon !== undefined ? { noTelepon: updates.noTelepon } : {}),
            ...(updates.email !== undefined ? { email: updates.email } : {}),
            ...(updates.foto !== undefined ? { foto: updates.foto } : {}),
            ...(updates.ktaFotoAdjust !== undefined
              ? { ktaFotoAdjust: updates.ktaFotoAdjust }
              : {}),
          };
        });

        return {
          ...prev,
          pengurus: nextPengurus,
          anggota: nextAnggota,
        };
      });
      addToast('Data pengurus berhasil diperbarui.', 'success');
    },
    [addToast]
  );

  const deletePengurus = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pengurus: prev.pengurus.filter((item) => item.id !== id),
      }));
      addToast('Data pengurus dihapus.', 'info');
    },
    [addToast]
  );

  // Pembina CRUD (Terpisah dari Pengurus dan Anggota)
  const addPembina = useCallback(
    (payload: Omit<Pembina, 'id'>) => {
      setData((prev) => ({
        ...prev,
        pembina: [...prev.pembina, { ...payload, id: Date.now() }],
      }));
      addToast('Data pembina berhasil ditambahkan.', 'success');
    },
    [addToast]
  );

  const updatePembina = useCallback(
    (id: number, updates: Partial<Pembina>) => {
      setData((prev) => ({
        ...prev,
        pembina: prev.pembina.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      addToast('Data pembina berhasil diperbarui.', 'success');
    },
    [addToast]
  );

  const deletePembina = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pembina: prev.pembina.filter((item) => item.id !== id),
      }));
      addToast('Data pembina dihapus.', 'info');
    },
    [addToast]
  );

  // Organisasi CRUD
  const addOrganisasi = useCallback(
    (payload: Omit<Organisasi, 'id'>) => {
      setData((prev) => ({
        ...prev,
        organisasi: [...prev.organisasi, { ...payload, id: Date.now() }],
      }));
      addToast('Satuan organisasi berhasil ditambahkan.', 'success');
    },
    [addToast]
  );

  const updateOrganisasi = useCallback(
    (id: number, updates: Partial<Organisasi>) => {
      setData((prev) => ({
        ...prev,
        organisasi: prev.organisasi.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      addToast('Satuan organisasi diperbarui.', 'success');
    },
    [addToast]
  );

  const deleteOrganisasi = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        organisasi: prev.organisasi.filter((item) => item.id !== id),
      }));
      addToast('Satuan organisasi dihapus.', 'info');
    },
    [addToast]
  );

  // Anggota CRUD (Tersinkronisasi dengan Pengurus)
  const addAnggota = useCallback(
    (payload: Omit<Anggota, 'id'>) => {
      setData((prev) => ({
        ...prev,
        anggota: [...prev.anggota, { ...payload, id: Date.now() }],
      }));
      addToast('Anggota baru berhasil disimpan.', 'success');
    },
    [addToast]
  );

  const updateAnggota = useCallback(
    (id: number, updates: Partial<Anggota>) => {
      setData((prev) => {
        const target = prev.anggota.find((item) => item.id === id);
        const oldKey = normalizeNtaKey(target?.nta);
        const newKey = normalizeNtaKey(updates.nta ?? target?.nta);

        const nextAnggota = prev.anggota.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        );

        const nextPengurus = prev.pengurus.map((pg) => {
          const pgKey = normalizeNtaKey(pg.nta);
          if (!pgKey || (pgKey !== oldKey && pgKey !== newKey)) return pg;
          return {
            ...pg,
            ...(updates.nta !== undefined ? { nta: updates.nta } : {}),
            ...(updates.nama !== undefined ? { nama: updates.nama } : {}),
            ...(updates.gender !== undefined ? { gender: updates.gender } : {}),
            ...(updates.ambalan !== undefined ? { unit: updates.ambalan } : {}),
            ...(updates.status !== undefined
              ? {
                  status:
                    updates.status === 'Aktif' ? ('Aktif' as const) : ('Nonaktif' as const),
                }
              : {}),
            ...(updates.kotaKelahiran !== undefined
              ? { kotaKelahiran: updates.kotaKelahiran }
              : {}),
            ...(updates.tanggalLahir !== undefined ? { tanggalLahir: updates.tanggalLahir } : {}),
            ...(updates.provinsi !== undefined ? { provinsi: updates.provinsi } : {}),
            ...(updates.kabupaten !== undefined ? { kabupaten: updates.kabupaten } : {}),
            ...(updates.kecamatan !== undefined ? { kecamatan: updates.kecamatan } : {}),
            ...(updates.kelurahan !== undefined ? { kelurahan: updates.kelurahan } : {}),
            ...(updates.alamatLengkap !== undefined
              ? { alamatLengkap: updates.alamatLengkap }
              : {}),
            ...(updates.noTelepon !== undefined ? { noTelepon: updates.noTelepon } : {}),
            ...(updates.email !== undefined ? { email: updates.email } : {}),
            ...(updates.foto !== undefined ? { foto: updates.foto } : {}),
            ...(updates.ktaFotoAdjust !== undefined
              ? { ktaFotoAdjust: updates.ktaFotoAdjust }
              : {}),
          };
        });

        return {
          ...prev,
          anggota: nextAnggota,
          pengurus: nextPengurus,
        };
      });
      addToast('Data anggota diperbarui.', 'success');
    },
    [addToast]
  );

  const deleteAnggota = useCallback(
    (id: number) => {
      setData((prev) => {
        const target = prev.anggota.find((item) => item.id === id);
        const key = normalizeNtaKey(target?.nta);
        return {
          ...prev,
          anggota: prev.anggota.filter((item) => item.id !== id),
          pengurus: key
            ? prev.pengurus.filter((pg) => normalizeNtaKey(pg.nta) !== key)
            : prev.pengurus,
        };
      });
      addToast('Data anggota dihapus.', 'info');
    },
    [addToast]
  );

  // Karier CRUD
  const addPartisipanKarier = useCallback(
    (payload: Omit<PartisipanKarier, 'id'>) => {
      setData((prev) => ({
        ...prev,
        partisipanKarier: [...prev.partisipanKarier, { ...payload, id: Date.now() }],
      }));
      addToast('Partisipan karier berhasil didaftarkan.', 'success');
    },
    [addToast]
  );

  const updatePartisipanKarier = useCallback(
    (id: number, updates: Partial<PartisipanKarier>) => {
      setData((prev) => ({
        ...prev,
        partisipanKarier: prev.partisipanKarier.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        ),
      }));
      addToast('Progres karier diperbarui.', 'success');
    },
    [addToast]
  );

  const deletePartisipanKarier = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        partisipanKarier: prev.partisipanKarier.filter((item) => item.id !== id),
      }));
      addToast('Partisipan karier dihapus.', 'info');
    },
    [addToast]
  );

  // Inventaris CRUD
  const addInventaris = useCallback(
    (payload: Omit<Inventaris, 'id'>) => {
      setData((prev) => ({
        ...prev,
        inventaris: [...prev.inventaris, { ...payload, id: Date.now() }],
      }));
      addToast('Barang inventaris ditambahkan.', 'success');
    },
    [addToast]
  );

  const updateInventaris = useCallback(
    (id: number, updates: Partial<Inventaris>) => {
      setData((prev) => ({
        ...prev,
        inventaris: prev.inventaris.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      addToast('Data inventaris diperbarui.', 'success');
    },
    [addToast]
  );

  const inspectInventaris = useCallback(
    (id: number, kondisi: KondisiAset) => {
      const today = todayISODate();
      setData((prev) => ({
        ...prev,
        inventaris: prev.inventaris.map((item) =>
          item.id === id ? { ...item, kondisi, terakhirInspeksi: today } : item
        ),
      }));
      addToast(`Inspeksi tercatat: ${kondisi} (${today})`, 'success');
    },
    [addToast]
  );

  const deleteInventaris = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        inventaris: prev.inventaris.filter((item) => item.id !== id),
      }));
      addToast('Barang inventaris dihapus.', 'info');
    },
    [addToast]
  );

  // Kategori Inventaris CRUD
  const addKategori = useCallback(
    (payload: Omit<KategoriInventaris, 'id'>) => {
      setData((prev) => ({
        ...prev,
        kategoriInventaris: [...prev.kategoriInventaris, { ...payload, id: Date.now() }],
      }));
      addToast('Kategori inventaris ditambahkan.', 'success');
    },
    [addToast]
  );

  const deleteKategori = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        kategoriInventaris: prev.kategoriInventaris.filter((item) => item.id !== id),
      }));
      addToast('Kategori inventaris dihapus.', 'info');
    },
    [addToast]
  );

  // Agenda CRUD
  const addAgenda = useCallback(
    (payload: Omit<Agenda, 'id'>) => {
      setData((prev) => {
        const autoKode =
          payload.kode?.trim() ||
          `EVT-${new Date().getFullYear()}-${String(prev.agenda.length + 1).padStart(2, '0')}`;
        return {
          ...prev,
          agenda: [...prev.agenda, { ...payload, kode: autoKode, id: Date.now() }],
        };
      });
      addToast('Agenda kegiatan berhasil diterbitkan.', 'success');
    },
    [addToast]
  );

  const updateAgenda = useCallback(
    (id: number, updates: Partial<Agenda>) => {
      setData((prev) => ({
        ...prev,
        agenda: prev.agenda.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      addToast('Agenda kegiatan diperbarui.', 'success');
    },
    [addToast]
  );

  const deleteAgenda = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        agenda: prev.agenda.filter((item) => item.id !== id),
      }));
      addToast('Agenda kegiatan dihapus.', 'info');
    },
    [addToast]
  );

  // Peserta Agenda & Check-In QR
  const addPesertaAgenda = useCallback(
    (payload: Omit<PesertaAgenda, 'id' | 'kodeTiket' | 'checkin' | 'waktuCheckin'> & { kodeTiket?: string }) => {
      setData((prev) => {
        const ticket =
          payload.kodeTiket?.trim() ||
          generateTicketCode(prev.pesertaAgenda.map((p) => p.kodeTiket));
        return {
          ...prev,
          pesertaAgenda: [
            ...prev.pesertaAgenda,
            {
              id: Date.now(),
              kodeTiket: ticket.toUpperCase(),
              nama: payload.nama,
              nta: payload.nta,
              acara: payload.acara,
              sangga: payload.sangga,
              checkin: false,
              waktuCheckin: '-',
            },
          ],
        };
      });
      addToast('Peserta kegiatan berhasil ditambahkan.', 'success');
    },
    [addToast]
  );

  const deletePesertaAgenda = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pesertaAgenda: prev.pesertaAgenda.filter((item) => item.id !== id),
      }));
      addToast('Peserta dihapus dari daftar kegiatan.', 'info');
    },
    [addToast]
  );

  const checkInByTicketCode = useCallback(
    (kodeOrNta: string): CheckInResult => {
      const raw = kodeOrNta.trim();
      let extracted = raw;

      if (raw) {
        try {
          if (/^https?:\/\//i.test(raw) || raw.includes('?') || raw.includes('checkin=')) {
            const url = new URL(raw.startsWith('http') ? raw : `https://sipramuka.local/${raw.replace(/^\/+/, '')}`);
            const param =
              url.searchParams.get('checkin') ||
              url.searchParams.get('nta') ||
              url.searchParams.get('code') ||
              url.searchParams.get('token');
            if (param) {
              extracted = param.trim();
            } else {
              const segments = url.pathname.split('/').filter(Boolean);
              if (segments.length > 0) {
                extracted = segments[segments.length - 1].trim();
              }
            }
          }
        } catch {
          extracted = raw;
        }
      }

      const normalized = extracted.trim().toUpperCase();
      if (!normalized) {
        addToast('Masukkan No. NTA, kode tiket, atau URL hasil scan terlebih dahulu.', 'error');
        return { success: false };
      }

      const waktu = formatJakartaTimeNow();
      const target = data.pesertaAgenda.find(
        (p) => p.kodeTiket.toUpperCase() === normalized || p.nta.toUpperCase() === normalized
      );

      if (target) {
        const matchedPengurus = data.pengurus.find(
          (pg) => pg.nta.toUpperCase() === target.nta.toUpperCase()
        );
        const matchedPembina = data.pembina.find(
          (pb) => pb.nta.toUpperCase() === target.nta.toUpperCase()
        );
        const matchedAnggota = data.anggota.find(
          (ag) => ag.nta.toUpperCase() === target.nta.toUpperCase()
        );

        setData((prev) => ({
          ...prev,
          pesertaAgenda: prev.pesertaAgenda.map((p) =>
            p.id === target.id ? { ...p, checkin: true, waktuCheckin: waktu } : p
          ),
        }));

        addToast(`Cek-In Berhasil: ${target.nama} (${waktu})`, 'success');
        return {
          success: true,
          pesertaId: target.id,
          testedCode: normalized,
          nama: target.nama,
          waktu,
          nta: target.nta,
          organisasi: target.sangga,
          jabatan: matchedPengurus?.jabatan || (matchedPembina ? matchedPembina.jabatan || 'Pembina' : undefined),
          acara: target.acara,
          foto: matchedPengurus?.foto || matchedPembina?.foto || matchedAnggota?.foto,
          ktaFotoAdjust:
            matchedPengurus?.ktaFotoAdjust ||
            matchedPembina?.ktaFotoAdjust ||
            matchedAnggota?.ktaFotoAdjust,
          kodeTiket: target.kodeTiket,
        };
      }

      const matchedPengurus = data.pengurus.find((pg) => pg.nta.toUpperCase() === normalized);
      const matchedPembina = data.pembina.find((pb) => pb.nta.toUpperCase() === normalized);
      const matchedAnggota = data.anggota.find((ag) => ag.nta.toUpperCase() === normalized);
      const matchedPerson = matchedPengurus ?? matchedPembina ?? matchedAnggota;

      if (matchedPerson) {
        const acaraName = data.agenda[0]?.nama ?? 'Kegiatan Gugus Depan';
        const orgName = matchedPengurus
          ? matchedPengurus.unit
          : matchedPembina
            ? matchedPembina.unit || data.pengaturanAgenda.namaGugusDepan
            : matchedAnggota!.ambalan;
        const ticket = generateTicketCode(data.pesertaAgenda.map((p) => p.kodeTiket));
        const newPesertaId = Date.now();

        setData((prev) => ({
          ...prev,
          pesertaAgenda: [
            ...prev.pesertaAgenda,
            {
              id: newPesertaId,
              kodeTiket: ticket,
              nama: matchedPerson.nama,
              nta: matchedPerson.nta,
              acara: acaraName,
              sangga: orgName,
              checkin: true,
              waktuCheckin: waktu,
            },
          ],
        }));

        addToast(`Cek-In KTA Berhasil: ${matchedPerson.nama} (${waktu})`, 'success');
        return {
          success: true,
          pesertaId: newPesertaId,
          testedCode: normalized,
          nama: matchedPerson.nama,
          waktu,
          nta: matchedPerson.nta,
          organisasi: orgName,
          jabatan:
            matchedPengurus?.jabatan ||
            (matchedPembina ? matchedPembina.jabatan || 'Pembina' : undefined),
          acara: acaraName,
          foto: matchedPerson.foto,
          ktaFotoAdjust: matchedPerson.ktaFotoAdjust,
          kodeTiket: ticket,
        };
      }

      addToast(`Data "${normalized}" tidak ditemukan di database peserta maupun KTA.`, 'error');
      return { success: false, testedCode: normalized, waktu };
    },
    [
      data.pesertaAgenda,
      data.pengurus,
      data.pembina,
      data.anggota,
      data.agenda,
      data.pengaturanAgenda.namaGugusDepan,
      addToast,
    ]
  );

  const undoCheckIn = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pesertaAgenda: prev.pesertaAgenda.map((p) =>
          p.id === id ? { ...p, checkin: false, waktuCheckin: '-' } : p
        ),
      }));
      addToast('Status cek-in dibatalkan.', 'info');
    },
    [addToast]
  );

  // Settings & Sync
  const updatePengaturan = useCallback(
    (updates: Partial<PengaturanAgenda>) => {
      setData((prev) => ({
        ...prev,
        pengaturanAgenda: { ...prev.pengaturanAgenda, ...updates },
      }));
      addToast('Pengaturan berhasil disimpan.', 'success');
    },
    [addToast]
  );

  const importFullBackup = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<SipramukaData>;
        if (!Array.isArray(parsed.anggota) || !Array.isArray(parsed.pengurus)) {
          addToast('Format file backup JSON tidak valid.', 'error');
          return false;
        }
        setData((prev) => {
          const importedPembina = Array.isArray(parsed.pembina)
            ? parsed.pembina
            : parsed.pengurus!.filter((p) => isPembinaJabatan(p.jabatan));
          const importedPengurus = parsed.pengurus!.filter((p) => !isPembinaJabatan(p.jabatan));
          return {
            ...prev,
            ...parsed,
            pengurus: importedPengurus,
            pembina: importedPembina,
            pengaturanAgenda: {
              ...prev.pengaturanAgenda,
              ...(parsed.pengaturanAgenda ?? {}),
            },
            lastSyncedAt: new Date().toISOString(),
          };
        });
        addToast('Backup JSON berhasil dipulihkan.', 'success');
        return true;
      } catch {
        addToast('Gagal membaca file JSON.', 'error');
        return false;
      }
    },
    [addToast]
  );

  const resetToSeedData = useCallback(() => {
    setData({
      ...INITIAL_SEED_DATA,
      lastSyncedAt: new Date().toISOString(),
    });
    addToast('Database dikembalikan ke data awal SIPRAMUKA.', 'info');
  }, [addToast]);

  const syncWithGasEndpoint = useCallback(
    async (customUrl?: string) => {
      const targetUrl = (customUrl ?? data.pengaturanAgenda.gasWebAppUrl).trim();
      if (!targetUrl) {
        setData((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
        addToast('Data lokal tersimpan dan tersinkronisasi.', 'success');
        return;
      }

      setIsSyncing(true);
      try {
        const separator = targetUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${targetUrl}${separator}action=getAllAppData`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as Partial<SipramukaData>;
        setData((prev) => ({
          ...prev,
          pengurus: Array.isArray(json.pengurus)
            ? json.pengurus.filter((p) => !isPembinaJabatan(p.jabatan))
            : prev.pengurus,
          pembina: Array.isArray(json.pembina) ? json.pembina : prev.pembina,
          organisasi: Array.isArray(json.organisasi) ? json.organisasi : prev.organisasi,
          anggota: Array.isArray(json.anggota) ? json.anggota : prev.anggota,
          partisipanKarier: Array.isArray(json.partisipanKarier)
            ? json.partisipanKarier
            : prev.partisipanKarier,
          inventaris: Array.isArray(json.inventaris) ? json.inventaris : prev.inventaris,
          agenda: Array.isArray(json.agenda) ? json.agenda : prev.agenda,
          pesertaAgenda: Array.isArray(json.pesertaAgenda)
            ? json.pesertaAgenda
            : prev.pesertaAgenda,
          lastSyncedAt: new Date().toISOString(),
        }));
        addToast('Berhasil menyinkronkan data dari Google Apps Script.', 'success');
      } catch (err) {
        addToast(
          `Sinkronisasi GAS gagal (${err instanceof Error ? err.message : 'Network error'}). Pastikan CORS & URL Web App benar.`,
          'error'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [data.pengaturanAgenda.gasWebAppUrl, addToast]
  );

  return {
    data,
    toasts,
    isSyncing,
    addToast,
    dismissToast,
    addPengurus,
    updatePengurus,
    deletePengurus,
    addPembina,
    updatePembina,
    deletePembina,
    addOrganisasi,
    updateOrganisasi,
    deleteOrganisasi,
    addAnggota,
    updateAnggota,
    deleteAnggota,
    addPartisipanKarier,
    updatePartisipanKarier,
    deletePartisipanKarier,
    addInventaris,
    updateInventaris,
    inspectInventaris,
    deleteInventaris,
    addKategori,
    deleteKategori,
    addAgenda,
    updateAgenda,
    deleteAgenda,
    addPesertaAgenda,
    deletePesertaAgenda,
    checkInByTicketCode,
    undoCheckIn,
    updatePengaturan,
    importFullBackup,
    resetToSeedData,
    syncWithGasEndpoint,
  };
}
