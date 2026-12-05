import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { INITIAL_SEED_DATA } from '../data/seedData';
import {
  DATA_COLLECTION_KEYS,
  DataCollectionKey,
  db,
  FIRESTORE_COLLECTIONS,
} from '../lib/firebase';
import {
  Agenda,
  Anggota,
  CheckInResult,
  DokumenKegiatan,
  Inventaris,
  KategoriInventaris,
  KondisiAset,
  NotulensiRapat,
  Organisasi,
  PartisipanKarier,
  PasbaraAngkatan,
  Pembina,
  PengaturanAgenda,
  Pengurus,
  PesertaAgenda,
  RiwayatDiklat,
  SipramukaData,
  SuratMenyurat,
  ToastItem,
} from '../types/sipramuka';
import { formatJakartaTimeNow, generateTicketCode, todayISODate } from '../utils/exportUtils';
import {
  fetchAllFromFirestoreOnce,
  patchFirestoreDoc,
  removeFirestoreDoc,
  savePengaturanToFirestore,
  seedFirestoreIfEmpty,
  upsertFirestoreDoc,
  writeFullDatasetToFirestore,
} from '../utils/firestoreSync';
import { parseQrCodePayload } from '../utils/ktaQrUtils';

const LOCAL_CACHE_KEY = 'sipramuka_firestore_cache_v1';
const THEME_CACHE_KEY = 'sipramuka_theme_mode_v1';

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

function getInitialEmptyState(): SipramukaData {
  let cachedTheme: 'dark' | 'light' = INITIAL_SEED_DATA.pengaturanAgenda.themeMode ?? 'dark';
  try {
    const savedTheme = localStorage.getItem(THEME_CACHE_KEY);
    if (savedTheme === 'light' || savedTheme === 'dark') {
      cachedTheme = savedTheme;
    }
  } catch {
    // Ignore restricted storage access
  }

  return {
    pengurus: [],
    pembina: [],
    organisasi: [],
    pasbaraAngkatan: [],
    anggota: [],
    partisipanKarier: [],
    diklat: [],
    inventaris: [],
    kategoriInventaris: [],
    agenda: [],
    pesertaAgenda: [],
    suratMenyurat: [],
    dokumenKegiatan: [],
    notulensiRapat: [],
    pengaturanAgenda: {
      ...INITIAL_SEED_DATA.pengaturanAgenda,
      themeMode: cachedTheme,
    },
    lastSyncedAt: new Date().toISOString(),
  };
}

function readOfflineCache(): SipramukaData | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SipramukaData>;
    return {
      pengurus: Array.isArray(parsed.pengurus) ? parsed.pengurus : [],
      pembina: Array.isArray(parsed.pembina) ? parsed.pembina : [],
      organisasi: Array.isArray(parsed.organisasi) ? parsed.organisasi : [],
      pasbaraAngkatan: Array.isArray(parsed.pasbaraAngkatan) ? parsed.pasbaraAngkatan : [],
      anggota: Array.isArray(parsed.anggota) ? parsed.anggota : [],
      partisipanKarier: Array.isArray(parsed.partisipanKarier) ? parsed.partisipanKarier : [],
      diklat: Array.isArray(parsed.diklat) ? parsed.diklat : [],
      inventaris: Array.isArray(parsed.inventaris) ? parsed.inventaris : [],
      kategoriInventaris: Array.isArray(parsed.kategoriInventaris) ? parsed.kategoriInventaris : [],
      agenda: Array.isArray(parsed.agenda) ? parsed.agenda : [],
      pesertaAgenda: Array.isArray(parsed.pesertaAgenda) ? parsed.pesertaAgenda : [],
      suratMenyurat: Array.isArray(parsed.suratMenyurat) ? parsed.suratMenyurat : [],
      dokumenKegiatan: Array.isArray(parsed.dokumenKegiatan) ? parsed.dokumenKegiatan : [],
      notulensiRapat: Array.isArray(parsed.notulensiRapat) ? parsed.notulensiRapat : [],
      pengaturanAgenda: {
        ...INITIAL_SEED_DATA.pengaturanAgenda,
        ...(parsed.pengaturanAgenda ?? {}),
      },
      lastSyncedAt: parsed.lastSyncedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function useSipramukaStore() {
  const [data, setData] = useState<SipramukaData>(getInitialEmptyState);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const dataRef = useRef<SipramukaData>(data);
  dataRef.current = data;

  const pendingSettingsRef = useRef<Partial<PengaturanAgenda>>({});
  const settingsDebounceRef = useRef<number | null>(null);

  const addToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Cache read-only local snapshot once Firestore has loaded (never written back to Firestore automatically)
  useEffect(() => {
    if (isInitialLoading) return;
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(data));
      if (data.pengaturanAgenda.themeMode) {
        localStorage.setItem(THEME_CACHE_KEY, data.pengaturanAgenda.themeMode);
      }
    } catch {
      // Ignore quota errors in restricted browsing modes
    }
  }, [data, isInitialLoading]);

  // Connect to Cloud Firestore: check empty -> seed ONLY if 100% empty -> attach real-time listeners
  useEffect(() => {
    let cancelled = false;
    const unsubscribers: Array<() => void> = [];
    const loadedSlices = new Set<string>();
    const totalExpectedSlices = DATA_COLLECTION_KEYS.length + 1;

    const markSliceLoaded = (sliceKey: string) => {
      loadedSlices.add(sliceKey);
      if (loadedSlices.size >= totalExpectedSlices && !cancelled) {
        setIsInitialLoading(false);
      }
    };

    const startFirestoreSync = async () => {
      try {
        // Seed template data ONLY if Firestore is completely empty (never overwrite existing Firestore docs)
        const seeded = await seedFirestoreIfEmpty(INITIAL_SEED_DATA);
        if (seeded && !cancelled) {
          addToast('Koleksi Firestore kosong terdeteksi. Data template awal dimuat ke cloud.', 'info');
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Gagal memeriksa koneksi Firestore';
          setFirestoreError(msg);
          addToast(`Koneksi Cloud Firestore bermasalah: ${msg}`, 'error');
          const offline = readOfflineCache();
          if (offline) {
            setData(offline);
          }
          setIsInitialLoading(false);
        }
        return;
      }

      if (cancelled) return;

      // Subscribe to each Firestore collection for real-time cross-device sync
      for (const colKey of DATA_COLLECTION_KEYS) {
        const colName = FIRESTORE_COLLECTIONS[colKey];
        const unsub = onSnapshot(
          collection(db, colName),
          (snapshot) => {
            if (cancelled) return;
            const items = snapshot.docs.map((d) => d.data());
            items.sort((a, b) => Number(a.id ?? 0) - Number(b.id ?? 0));
            setData((prev) => ({
              ...prev,
              [colKey]: items,
              lastSyncedAt: new Date().toISOString(),
            }));
            setFirestoreError(null);
            markSliceLoaded(colKey);
          },
          (err) => {
            if (cancelled) return;
            setFirestoreError(err.message);
            addToast(`Gagal menyinkronkan ${colKey}: ${err.message}`, 'error');
            markSliceLoaded(colKey);
          }
        );
        unsubscribers.push(unsub);
      }

      // Subscribe to pengaturan/default
      const unsubSettings = onSnapshot(
        doc(db, FIRESTORE_COLLECTIONS.pengaturan, 'default'),
        (docSnap) => {
          if (cancelled) return;
          if (docSnap.exists()) {
            const remote = docSnap.data() as Partial<PengaturanAgenda>;
            setData((prev) => ({
              ...prev,
              pengaturanAgenda: {
                ...INITIAL_SEED_DATA.pengaturanAgenda,
                ...remote,
              },
              lastSyncedAt: new Date().toISOString(),
            }));
          }
          setFirestoreError(null);
          markSliceLoaded('pengaturan');
        },
        (err) => {
          if (cancelled) return;
          setFirestoreError(err.message);
          markSliceLoaded('pengaturan');
        }
      );
      unsubscribers.push(unsubSettings);
    };

    void startFirestoreSync();

    return () => {
      cancelled = true;
      unsubscribers.forEach((unsub) => unsub());
      if (settingsDebounceRef.current !== null) {
        window.clearTimeout(settingsDebounceRef.current);
      }
    };
  }, [addToast]);

  const handlePersistError = useCallback(
    (actionLabel: string, err: unknown) => {
      const message = err instanceof Error ? err.message : 'Error tidak diketahui';
      addToast(`Gagal menyimpan ${actionLabel} ke Firestore: ${message}`, 'error');
    },
    [addToast]
  );

  // Pengurus CRUD (Pengurus = Anggota, terpisah dari Pembina)
  const addPengurus = useCallback(
    (payload: Omit<Pengurus, 'id'>) => {
      const nowId = Date.now();
      const newPengurus: Pengurus = { ...payload, id: nowId };
      const current = dataRef.current;
      const key = normalizeNtaKey(payload.nta);
      const existingAnggota = key
        ? current.anggota.find((a) => normalizeNtaKey(a.nta) === key)
        : undefined;

      const syncedAnggota: Anggota = existingAnggota
        ? {
            ...existingAnggota,
            nama: payload.nama,
            gender: payload.gender,
            ambalan:
              payload.unit && payload.unit !== '-' ? payload.unit : existingAnggota.ambalan,
            status: payload.status === 'Aktif' ? 'Aktif' : existingAnggota.status,
            kotaKelahiran: payload.kotaKelahiran ?? existingAnggota.kotaKelahiran,
            tanggalLahir: payload.tanggalLahir ?? existingAnggota.tanggalLahir,
            provinsi: payload.provinsi ?? existingAnggota.provinsi,
            kabupaten: payload.kabupaten ?? existingAnggota.kabupaten,
            kecamatan: payload.kecamatan ?? existingAnggota.kecamatan,
            kelurahan: payload.kelurahan ?? existingAnggota.kelurahan,
            alamatLengkap: payload.alamatLengkap ?? existingAnggota.alamatLengkap,
            noTelepon: payload.noTelepon ?? existingAnggota.noTelepon,
            email: payload.email ?? existingAnggota.email,
            foto: payload.foto ?? existingAnggota.foto,
            ktaFotoAdjust: payload.ktaFotoAdjust ?? existingAnggota.ktaFotoAdjust,
          }
        : buildAnggotaFromPengurus(payload, nowId + 1);

      setData((prev) => ({
        ...prev,
        pengurus: [...prev.pengurus, newPengurus],
        anggota: existingAnggota
          ? prev.anggota.map((a) => (a.id === existingAnggota.id ? syncedAnggota : a))
          : [...prev.anggota, syncedAnggota],
      }));

      void Promise.all([
        upsertFirestoreDoc('pengurus', newPengurus),
        upsertFirestoreDoc('anggota', syncedAnggota),
      ]).catch((err) => handlePersistError('data pengurus', err));

      addToast('Data pengurus disimpan ke Cloud Firestore & disinkronkan.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updatePengurus = useCallback(
    (id: number, updates: Partial<Pengurus>) => {
      const current = dataRef.current;
      const target = current.pengurus.find((item) => item.id === id);
      const oldKey = normalizeNtaKey(target?.nta);
      const newKey = normalizeNtaKey(updates.nta ?? target?.nta);

      const updatedPengurus = target ? { ...target, ...updates } : undefined;
      const matchingAnggota: Anggota[] = [];

      setData((prev) => {
        const nextPengurus = prev.pengurus.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        );

        const nextAnggota = prev.anggota.map((ag) => {
          const agKey = normalizeNtaKey(ag.nta);
          if (!agKey || (agKey !== oldKey && agKey !== newKey)) return ag;
          const nextAg: Anggota = {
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
          matchingAnggota.push(nextAg);
          return nextAg;
        });

        return {
          ...prev,
          pengurus: nextPengurus,
          anggota: nextAnggota,
        };
      });

      const tasks: Array<Promise<void>> = [
        updatedPengurus
          ? upsertFirestoreDoc('pengurus', updatedPengurus)
          : patchFirestoreDoc('pengurus', id, updates as Record<string, unknown>),
      ];
      for (const ag of current.anggota) {
        const agKey = normalizeNtaKey(ag.nta);
        if (agKey && (agKey === oldKey || agKey === newKey)) {
          tasks.push(
            upsertFirestoreDoc('anggota', {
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
            })
          );
        }
      }
      void Promise.all(tasks).catch((err) => handlePersistError('pembaruan pengurus', err));

      addToast('Data pengurus berhasil diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deletePengurus = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pengurus: prev.pengurus.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('pengurus', id).catch((err) =>
        handlePersistError('penghapusan pengurus', err)
      );
      addToast('Data pengurus dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Pembina CRUD (Terpisah dari Pengurus dan Anggota)
  const addPembina = useCallback(
    (payload: Omit<Pembina, 'id'>) => {
      const item: Pembina = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        pembina: [...prev.pembina, item],
      }));
      void upsertFirestoreDoc('pembina', item).catch((err) =>
        handlePersistError('data pembina', err)
      );
      addToast('Data pembina disimpan ke Cloud Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updatePembina = useCallback(
    (id: number, updates: Partial<Pembina>) => {
      setData((prev) => ({
        ...prev,
        pembina: prev.pembina.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      void patchFirestoreDoc('pembina', id, updates as Record<string, unknown>).catch((err) =>
        handlePersistError('pembaruan pembina', err)
      );
      addToast('Data pembina diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deletePembina = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pembina: prev.pembina.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('pembina', id).catch((err) =>
        handlePersistError('penghapusan pembina', err)
      );
      addToast('Data pembina dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Organisasi CRUD
  const addOrganisasi = useCallback(
    (payload: Omit<Organisasi, 'id'>) => {
      const item: Organisasi = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        organisasi: [...prev.organisasi, item],
      }));
      void upsertFirestoreDoc('organisasi', item).catch((err) =>
        handlePersistError('data organisasi', err)
      );
      addToast('Satuan organisasi disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updateOrganisasi = useCallback(
    (id: number, updates: Partial<Organisasi>) => {
      setData((prev) => ({
        ...prev,
        organisasi: prev.organisasi.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      void patchFirestoreDoc('organisasi', id, updates as Record<string, unknown>).catch((err) =>
        handlePersistError('pembaruan organisasi', err)
      );
      addToast('Satuan organisasi diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteOrganisasi = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        organisasi: prev.organisasi.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('organisasi', id).catch((err) =>
        handlePersistError('penghapusan organisasi', err)
      );
      addToast('Satuan organisasi dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Pasbara 14 Angkatan & Anggota CRUD
  const addPasbaraAngkatan = useCallback(
    (payload: Omit<PasbaraAngkatan, 'id'>) => {
      const item: PasbaraAngkatan = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        pasbaraAngkatan: [...prev.pasbaraAngkatan, item],
      }));
      void upsertFirestoreDoc('pasbaraAngkatan', item).catch((err) =>
        handlePersistError('data angkatan Pasbara 14', err)
      );
      addToast('Data angkatan Pasbara 14 disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updatePasbaraAngkatan = useCallback(
    (id: number, updates: Partial<PasbaraAngkatan>) => {
      setData((prev) => ({
        ...prev,
        pasbaraAngkatan: prev.pasbaraAngkatan.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        ),
      }));
      void patchFirestoreDoc('pasbaraAngkatan', id, updates as Record<string, unknown>).catch(
        (err) => handlePersistError('pembaruan angkatan Pasbara 14', err)
      );
      addToast('Data angkatan Pasbara 14 diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deletePasbaraAngkatan = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pasbaraAngkatan: prev.pasbaraAngkatan.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('pasbaraAngkatan', id).catch((err) =>
        handlePersistError('penghapusan angkatan Pasbara 14', err)
      );
      addToast('Data angkatan Pasbara 14 dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Anggota CRUD (Tersinkronisasi dengan Pengurus)
  const addAnggota = useCallback(
    (payload: Omit<Anggota, 'id'>) => {
      const item: Anggota = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        anggota: [...prev.anggota, item],
      }));
      void upsertFirestoreDoc('anggota', item).catch((err) =>
        handlePersistError('data anggota', err)
      );
      addToast('Anggota baru disimpan ke Cloud Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updateAnggota = useCallback(
    (id: number, updates: Partial<Anggota>) => {
      const current = dataRef.current;
      const target = current.anggota.find((item) => item.id === id);
      const oldKey = normalizeNtaKey(target?.nta);
      const newKey = normalizeNtaKey(updates.nta ?? target?.nta);

      setData((prev) => {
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

      const tasks: Array<Promise<void>> = [
        patchFirestoreDoc('anggota', id, updates as Record<string, unknown>),
      ];
      for (const pg of current.pengurus) {
        const pgKey = normalizeNtaKey(pg.nta);
        if (pgKey && (pgKey === oldKey || pgKey === newKey)) {
          tasks.push(
            patchFirestoreDoc('pengurus', pg.id, {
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
            })
          );
        }
      }
      void Promise.all(tasks).catch((err) => handlePersistError('pembaruan anggota', err));

      addToast('Data anggota diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteAnggota = useCallback(
    (id: number) => {
      const current = dataRef.current;
      const target = current.anggota.find((item) => item.id === id);
      const key = normalizeNtaKey(target?.nta);
      const matchedPengurusIds = key
        ? current.pengurus
            .filter((pg) => normalizeNtaKey(pg.nta) === key)
            .map((pg) => pg.id)
        : [];

      setData((prev) => ({
        ...prev,
        anggota: prev.anggota.filter((item) => item.id !== id),
        pengurus: key
          ? prev.pengurus.filter((pg) => normalizeNtaKey(pg.nta) !== key)
          : prev.pengurus,
      }));

      void Promise.all([
        removeFirestoreDoc('anggota', id),
        ...matchedPengurusIds.map((pgId) => removeFirestoreDoc('pengurus', pgId)),
      ]).catch((err) => handlePersistError('penghapusan anggota', err));

      addToast('Data anggota dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Karier CRUD
  const addPartisipanKarier = useCallback(
    (payload: Omit<PartisipanKarier, 'id'>) => {
      const item: PartisipanKarier = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        partisipanKarier: [...prev.partisipanKarier, item],
      }));
      void upsertFirestoreDoc('partisipanKarier', item).catch((err) =>
        handlePersistError('partisipan karier', err)
      );
      addToast('Partisipan karier disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updatePartisipanKarier = useCallback(
    (id: number, updates: Partial<PartisipanKarier>) => {
      setData((prev) => ({
        ...prev,
        partisipanKarier: prev.partisipanKarier.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        ),
      }));
      void patchFirestoreDoc('partisipanKarier', id, updates as Record<string, unknown>).catch(
        (err) => handlePersistError('progres karier', err)
      );
      addToast('Progres karier diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deletePartisipanKarier = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        partisipanKarier: prev.partisipanKarier.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('partisipanKarier', id).catch((err) =>
        handlePersistError('penghapusan karier', err)
      );
      addToast('Partisipan karier dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Diklat CRUD
  const addDiklat = useCallback(
    (payload: Omit<RiwayatDiklat, 'id'>) => {
      const item: RiwayatDiklat = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        diklat: [...prev.diklat, item],
      }));
      void upsertFirestoreDoc('diklat', item).catch((err) =>
        handlePersistError('riwayat diklat', err)
      );
      addToast('Riwayat diklat disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updateDiklat = useCallback(
    (id: number, updates: Partial<RiwayatDiklat>) => {
      setData((prev) => ({
        ...prev,
        diklat: prev.diklat.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      void patchFirestoreDoc('diklat', id, updates as Record<string, unknown>).catch((err) =>
        handlePersistError('pembaruan diklat', err)
      );
      addToast('Riwayat diklat diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteDiklat = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        diklat: prev.diklat.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('diklat', id).catch((err) =>
        handlePersistError('penghapusan diklat', err)
      );
      addToast('Riwayat diklat dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Surat Masuk & Keluar CRUD
  const addSurat = useCallback(
    (payload: Omit<SuratMenyurat, 'id'>) => {
      const item: SuratMenyurat = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        suratMenyurat: [...prev.suratMenyurat, item],
      }));
      void upsertFirestoreDoc('suratMenyurat', item).catch((err) =>
        handlePersistError('arsip surat', err)
      );
      addToast('Arsip surat disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updateSurat = useCallback(
    (id: number, updates: Partial<SuratMenyurat>) => {
      setData((prev) => ({
        ...prev,
        suratMenyurat: prev.suratMenyurat.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        ),
      }));
      void patchFirestoreDoc('suratMenyurat', id, updates as Record<string, unknown>).catch((err) =>
        handlePersistError('pembaruan surat', err)
      );
      addToast('Arsip surat diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteSurat = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        suratMenyurat: prev.suratMenyurat.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('suratMenyurat', id).catch((err) =>
        handlePersistError('penghapusan surat', err)
      );
      addToast('Arsip surat dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // E-Proposal & LPJ CRUD
  const addDokumenKegiatan = useCallback(
    (payload: Omit<DokumenKegiatan, 'id'>) => {
      const current = dataRef.current;
      const prefix = payload.jenis === 'LPJ' ? 'LPJ' : 'PROP';
      const autoKode =
        payload.kodeDokumen?.trim() ||
        `${prefix}-${new Date().getFullYear()}-${String(current.dokumenKegiatan.length + 1).padStart(2, '0')}`;
      const item: DokumenKegiatan = { ...payload, kodeDokumen: autoKode, id: Date.now() };
      setData((prev) => ({
        ...prev,
        dokumenKegiatan: [...prev.dokumenKegiatan, item],
      }));
      void upsertFirestoreDoc('dokumenKegiatan', item).catch((err) =>
        handlePersistError('e-proposal & LPJ', err)
      );
      addToast(`${payload.jenis} berhasil diajukan & disimpan ke Firestore.`, 'success');
    },
    [addToast, handlePersistError]
  );

  const updateDokumenKegiatan = useCallback(
    (id: number, updates: Partial<DokumenKegiatan>) => {
      setData((prev) => ({
        ...prev,
        dokumenKegiatan: prev.dokumenKegiatan.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        ),
      }));
      void patchFirestoreDoc('dokumenKegiatan', id, updates as Record<string, unknown>).catch(
        (err) => handlePersistError('pembaruan e-proposal & LPJ', err)
      );
      addToast('Dokumen kegiatan diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteDokumenKegiatan = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        dokumenKegiatan: prev.dokumenKegiatan.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('dokumenKegiatan', id).catch((err) =>
        handlePersistError('penghapusan dokumen kegiatan', err)
      );
      addToast('Dokumen kegiatan dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Notulensi Rapat CRUD
  const addNotulensi = useCallback(
    (payload: Omit<NotulensiRapat, 'id'>) => {
      const item: NotulensiRapat = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        notulensiRapat: [...prev.notulensiRapat, item],
      }));
      void upsertFirestoreDoc('notulensiRapat', item).catch((err) =>
        handlePersistError('notulensi rapat', err)
      );
      addToast('Notulensi rapat disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updateNotulensi = useCallback(
    (id: number, updates: Partial<NotulensiRapat>) => {
      setData((prev) => ({
        ...prev,
        notulensiRapat: prev.notulensiRapat.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        ),
      }));
      void patchFirestoreDoc('notulensiRapat', id, updates as Record<string, unknown>).catch(
        (err) => handlePersistError('pembaruan notulensi', err)
      );
      addToast('Notulensi rapat diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteNotulensi = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        notulensiRapat: prev.notulensiRapat.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('notulensiRapat', id).catch((err) =>
        handlePersistError('penghapusan notulensi', err)
      );
      addToast('Notulensi rapat dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Inventaris CRUD
  const addInventaris = useCallback(
    (payload: Omit<Inventaris, 'id'>) => {
      const item: Inventaris = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        inventaris: [...prev.inventaris, item],
      }));
      void upsertFirestoreDoc('inventaris', item).catch((err) =>
        handlePersistError('data inventaris', err)
      );
      addToast('Barang inventaris disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updateInventaris = useCallback(
    (id: number, updates: Partial<Inventaris>) => {
      setData((prev) => ({
        ...prev,
        inventaris: prev.inventaris.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      void patchFirestoreDoc('inventaris', id, updates as Record<string, unknown>).catch((err) =>
        handlePersistError('pembaruan inventaris', err)
      );
      addToast('Data inventaris diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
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
      void patchFirestoreDoc('inventaris', id, { kondisi, terakhirInspeksi: today }).catch((err) =>
        handlePersistError('inspeksi aset', err)
      );
      addToast(`Inspeksi tercatat: ${kondisi} (${today})`, 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteInventaris = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        inventaris: prev.inventaris.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('inventaris', id).catch((err) =>
        handlePersistError('penghapusan inventaris', err)
      );
      addToast('Barang inventaris dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Kategori Inventaris CRUD
  const addKategori = useCallback(
    (payload: Omit<KategoriInventaris, 'id'>) => {
      const item: KategoriInventaris = { ...payload, id: Date.now() };
      setData((prev) => ({
        ...prev,
        kategoriInventaris: [...prev.kategoriInventaris, item],
      }));
      void upsertFirestoreDoc('kategoriInventaris', item).catch((err) =>
        handlePersistError('kategori inventaris', err)
      );
      addToast('Kategori inventaris disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteKategori = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        kategoriInventaris: prev.kategoriInventaris.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('kategoriInventaris', id).catch((err) =>
        handlePersistError('penghapusan kategori', err)
      );
      addToast('Kategori inventaris dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Agenda CRUD
  const addAgenda = useCallback(
    (payload: Omit<Agenda, 'id'>) => {
      const current = dataRef.current;
      const autoKode =
        payload.kode?.trim() ||
        `EVT-${new Date().getFullYear()}-${String(current.agenda.length + 1).padStart(2, '0')}`;
      const item: Agenda = { ...payload, kode: autoKode, id: Date.now() };
      setData((prev) => ({
        ...prev,
        agenda: [...prev.agenda, item],
      }));
      void upsertFirestoreDoc('agenda', item).catch((err) =>
        handlePersistError('agenda kegiatan', err)
      );
      addToast('Agenda kegiatan disimpan ke Cloud Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const updateAgenda = useCallback(
    (id: number, updates: Partial<Agenda>) => {
      setData((prev) => ({
        ...prev,
        agenda: prev.agenda.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
      void patchFirestoreDoc('agenda', id, updates as Record<string, unknown>).catch((err) =>
        handlePersistError('pembaruan agenda', err)
      );
      addToast('Agenda kegiatan diperbarui di Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deleteAgenda = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        agenda: prev.agenda.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('agenda', id).catch((err) =>
        handlePersistError('penghapusan agenda', err)
      );
      addToast('Agenda kegiatan dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Peserta Agenda & Check-In QR
  const addPesertaAgenda = useCallback(
    (
      payload: Omit<PesertaAgenda, 'id' | 'kodeTiket' | 'checkin' | 'waktuCheckin'> & {
        kodeTiket?: string;
      }
    ) => {
      const current = dataRef.current;
      const ticket =
        payload.kodeTiket?.trim() ||
        generateTicketCode(current.pesertaAgenda.map((p) => p.kodeTiket));
      const item: PesertaAgenda = {
        id: Date.now(),
        kodeTiket: ticket.toUpperCase(),
        nama: payload.nama,
        nta: payload.nta,
        acara: payload.acara,
        sangga: payload.sangga,
        checkin: false,
        waktuCheckin: '-',
      };
      setData((prev) => ({
        ...prev,
        pesertaAgenda: [...prev.pesertaAgenda, item],
      }));
      void upsertFirestoreDoc('pesertaAgenda', item).catch((err) =>
        handlePersistError('peserta agenda', err)
      );
      addToast('Peserta kegiatan disimpan ke Firestore.', 'success');
    },
    [addToast, handlePersistError]
  );

  const deletePesertaAgenda = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pesertaAgenda: prev.pesertaAgenda.filter((item) => item.id !== id),
      }));
      void removeFirestoreDoc('pesertaAgenda', id).catch((err) =>
        handlePersistError('penghapusan peserta', err)
      );
      addToast('Peserta dihapus dari Firestore.', 'info');
    },
    [addToast, handlePersistError]
  );

  const checkInByTicketCode = useCallback(
    (kodeOrNta: string): CheckInResult => {
      const parsed = parseQrCodePayload(kodeOrNta);
      const normalized = parsed.code.trim().toUpperCase();
      if (!normalized) {
        addToast('Masukkan No. NTA, kode tiket, atau URL hasil scan terlebih dahulu.', 'error');
        return { success: false };
      }

      const current = dataRef.current;
      const waktu = formatJakartaTimeNow();
      const target = current.pesertaAgenda.find(
        (p) => p.kodeTiket.toUpperCase() === normalized || p.nta.toUpperCase() === normalized
      );

      if (target) {
        const matchedPengurus = current.pengurus.find(
          (pg) => pg.nta.toUpperCase() === target.nta.toUpperCase()
        );
        const matchedPembina = current.pembina.find(
          (pb) => pb.nta.toUpperCase() === target.nta.toUpperCase()
        );
        const matchedAnggota = current.anggota.find(
          (ag) => ag.nta.toUpperCase() === target.nta.toUpperCase()
        );

        setData((prev) => ({
          ...prev,
          pesertaAgenda: prev.pesertaAgenda.map((p) =>
            p.id === target.id ? { ...p, checkin: true, waktuCheckin: waktu } : p
          ),
        }));

        void patchFirestoreDoc('pesertaAgenda', target.id, {
          checkin: true,
          waktuCheckin: waktu,
        }).catch((err) => handlePersistError('check-in QR', err));

        addToast(`Cek-In Berhasil: ${target.nama} (${waktu})`, 'success');
        return {
          success: true,
          pesertaId: target.id,
          testedCode: normalized,
          nama: target.nama,
          waktu,
          nta: target.nta,
          organisasi: target.sangga,
          jabatan:
            matchedPengurus?.jabatan ||
            (matchedPembina ? matchedPembina.jabatan || 'Pembina' : undefined),
          acara: target.acara,
          foto: matchedPengurus?.foto || matchedPembina?.foto || matchedAnggota?.foto,
          ktaFotoAdjust:
            matchedPengurus?.ktaFotoAdjust ||
            matchedPembina?.ktaFotoAdjust ||
            matchedAnggota?.ktaFotoAdjust,
          kodeTiket: target.kodeTiket,
        };
      }

      const matchedPengurus = current.pengurus.find((pg) => pg.nta.toUpperCase() === normalized);
      const matchedPembina = current.pembina.find((pb) => pb.nta.toUpperCase() === normalized);
      const matchedAnggota = current.anggota.find((ag) => ag.nta.toUpperCase() === normalized);
      const matchedPerson = matchedPengurus ?? matchedPembina ?? matchedAnggota;

      if (matchedPerson) {
        const acaraName = current.agenda[0]?.nama ?? 'Kegiatan Gugus Depan';
        const orgName = matchedPengurus
          ? matchedPengurus.unit
          : matchedPembina
            ? matchedPembina.unit || current.pengaturanAgenda.namaGugusDepan
            : matchedAnggota!.ambalan;
        const ticket = generateTicketCode(current.pesertaAgenda.map((p) => p.kodeTiket));
        const newPesertaId = Date.now();
        const newPeserta: PesertaAgenda = {
          id: newPesertaId,
          kodeTiket: ticket,
          nama: matchedPerson.nama,
          nta: matchedPerson.nta,
          acara: acaraName,
          sangga: orgName,
          checkin: true,
          waktuCheckin: waktu,
        };

        setData((prev) => ({
          ...prev,
          pesertaAgenda: [...prev.pesertaAgenda, newPeserta],
        }));

        void upsertFirestoreDoc('pesertaAgenda', newPeserta).catch((err) =>
          handlePersistError('check-in KTA', err)
        );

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
    [addToast, handlePersistError]
  );

  const undoCheckIn = useCallback(
    (id: number) => {
      setData((prev) => ({
        ...prev,
        pesertaAgenda: prev.pesertaAgenda.map((p) =>
          p.id === id ? { ...p, checkin: false, waktuCheckin: '-' } : p
        ),
      }));
      void patchFirestoreDoc('pesertaAgenda', id, { checkin: false, waktuCheckin: '-' }).catch(
        (err) => handlePersistError('batal cek-in', err)
      );
      addToast('Status cek-in dibatalkan.', 'info');
    },
    [addToast, handlePersistError]
  );

  // Settings & Sync
  const updatePengaturan = useCallback(
    (updates: Partial<PengaturanAgenda>) => {
      setData((prev) => ({
        ...prev,
        pengaturanAgenda: { ...prev.pengaturanAgenda, ...updates },
      }));

      pendingSettingsRef.current = { ...pendingSettingsRef.current, ...updates };
      if (settingsDebounceRef.current !== null) {
        window.clearTimeout(settingsDebounceRef.current);
      }

      const isImmediateChange =
        updates.themeMode !== undefined ||
        updates.autoGenerateQR !== undefined ||
        updates.wajibVerifikasiNTA !== undefined ||
        updates.templateKartu !== undefined;

      settingsDebounceRef.current = window.setTimeout(
        () => {
          const payload = { ...pendingSettingsRef.current };
          pendingSettingsRef.current = {};
          void savePengaturanToFirestore(payload).catch((err) =>
            handlePersistError('pengaturan', err)
          );
        },
        isImmediateChange ? 50 : 450
      );

      addToast('Pengaturan disimpan & disinkronkan.', 'success');
    },
    [addToast, handlePersistError]
  );

  const importFullBackup = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<SipramukaData>;
        if (!Array.isArray(parsed.anggota) || !Array.isArray(parsed.pengurus)) {
          addToast('Format file backup JSON tidak valid.', 'error');
          return false;
        }

        const importedPembina = Array.isArray(parsed.pembina)
          ? parsed.pembina
          : parsed.pengurus.filter((p) => isPembinaJabatan(p.jabatan));
        const importedPengurus = parsed.pengurus.filter((p) => !isPembinaJabatan(p.jabatan));

        const current = dataRef.current;
        const mergedData: SipramukaData = {
          pengurus: importedPengurus,
          pembina: importedPembina,
          organisasi: Array.isArray(parsed.organisasi) ? parsed.organisasi : current.organisasi,
          pasbaraAngkatan: Array.isArray(parsed.pasbaraAngkatan)
            ? parsed.pasbaraAngkatan
            : current.pasbaraAngkatan,
          anggota: parsed.anggota,
          partisipanKarier: Array.isArray(parsed.partisipanKarier)
            ? parsed.partisipanKarier
            : current.partisipanKarier,
          diklat: Array.isArray(parsed.diklat) ? parsed.diklat : current.diklat,
          inventaris: Array.isArray(parsed.inventaris) ? parsed.inventaris : current.inventaris,
          kategoriInventaris: Array.isArray(parsed.kategoriInventaris)
            ? parsed.kategoriInventaris
            : current.kategoriInventaris,
          agenda: Array.isArray(parsed.agenda) ? parsed.agenda : current.agenda,
          pesertaAgenda: Array.isArray(parsed.pesertaAgenda)
            ? parsed.pesertaAgenda
            : current.pesertaAgenda,
          suratMenyurat: Array.isArray(parsed.suratMenyurat)
            ? parsed.suratMenyurat
            : current.suratMenyurat,
          dokumenKegiatan: Array.isArray(parsed.dokumenKegiatan)
            ? parsed.dokumenKegiatan
            : current.dokumenKegiatan,
          notulensiRapat: Array.isArray(parsed.notulensiRapat)
            ? parsed.notulensiRapat
            : current.notulensiRapat,
          pengaturanAgenda: {
            ...current.pengaturanAgenda,
            ...(parsed.pengaturanAgenda ?? {}),
          },
          lastSyncedAt: new Date().toISOString(),
        };

        setIsSyncing(true);
        setData(mergedData);

        void writeFullDatasetToFirestore(mergedData)
          .then(() => {
            addToast('Backup JSON berhasil dipulihkan & disinkronkan ke Cloud Firestore.', 'success');
          })
          .catch((err) => {
            handlePersistError('pemulihan backup JSON', err);
          })
          .finally(() => {
            setIsSyncing(false);
          });

        return true;
      } catch {
        addToast('Gagal membaca file JSON.', 'error');
        return false;
      }
    },
    [addToast, handlePersistError]
  );

  const resetToSeedData = useCallback(() => {
    const seedSnapshot: SipramukaData = {
      ...INITIAL_SEED_DATA,
      pengaturanAgenda: {
        ...INITIAL_SEED_DATA.pengaturanAgenda,
        themeMode: dataRef.current.pengaturanAgenda.themeMode ?? 'dark',
      },
      lastSyncedAt: new Date().toISOString(),
    };

    setIsSyncing(true);
    setData(seedSnapshot);

    void writeFullDatasetToFirestore(seedSnapshot)
      .then(() => {
        addToast('Data template awal berhasil dimuat ke Cloud Firestore.', 'success');
      })
      .catch((err) => {
        handlePersistError('reset data template', err);
      })
      .finally(() => {
        setIsSyncing(false);
      });
  }, [addToast, handlePersistError]);

  const syncWithGasEndpoint = useCallback(
    async (customUrl?: string) => {
      const targetUrl = (customUrl ?? dataRef.current.pengaturanAgenda.gasWebAppUrl).trim();
      setIsSyncing(true);
      try {
        if (!targetUrl) {
          const fresh = await fetchAllFromFirestoreOnce(dataRef.current.pengaturanAgenda);
          setData(fresh);
          setFirestoreError(null);
          addToast('Data berhasil disinkronkan dengan Cloud Firestore.', 'success');
          return;
        }

        const separator = targetUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${targetUrl}${separator}action=getAllAppData`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as Partial<SipramukaData>;
        const current = dataRef.current;

        const nextData: SipramukaData = {
          ...current,
          pengurus: Array.isArray(json.pengurus)
            ? json.pengurus.filter((p) => !isPembinaJabatan(p.jabatan))
            : current.pengurus,
          pembina: Array.isArray(json.pembina) ? json.pembina : current.pembina,
          organisasi: Array.isArray(json.organisasi) ? json.organisasi : current.organisasi,
          pasbaraAngkatan: Array.isArray(json.pasbaraAngkatan)
            ? json.pasbaraAngkatan
            : current.pasbaraAngkatan,
          anggota: Array.isArray(json.anggota) ? json.anggota : current.anggota,
          partisipanKarier: Array.isArray(json.partisipanKarier)
            ? json.partisipanKarier
            : current.partisipanKarier,
          diklat: Array.isArray(json.diklat) ? json.diklat : current.diklat,
          inventaris: Array.isArray(json.inventaris) ? json.inventaris : current.inventaris,
          agenda: Array.isArray(json.agenda) ? json.agenda : current.agenda,
          pesertaAgenda: Array.isArray(json.pesertaAgenda)
            ? json.pesertaAgenda
            : current.pesertaAgenda,
          suratMenyurat: Array.isArray(json.suratMenyurat)
            ? json.suratMenyurat
            : current.suratMenyurat,
          dokumenKegiatan: Array.isArray(json.dokumenKegiatan)
            ? json.dokumenKegiatan
            : current.dokumenKegiatan,
          notulensiRapat: Array.isArray(json.notulensiRapat)
            ? json.notulensiRapat
            : current.notulensiRapat,
          lastSyncedAt: new Date().toISOString(),
        };

        setData(nextData);
        await writeFullDatasetToFirestore(nextData);
        addToast('Berhasil menarik data dari Google Apps Script & menyimpan ke Firestore.', 'success');
      } catch (err) {
        addToast(
          `Sinkronisasi gagal (${err instanceof Error ? err.message : 'Network error'}).`,
          'error'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [addToast]
  );

  return {
    data,
    toasts,
    isSyncing,
    isInitialLoading,
    firestoreError,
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
    addPasbaraAngkatan,
    updatePasbaraAngkatan,
    deletePasbaraAngkatan,
    addAnggota,
    updateAnggota,
    deleteAnggota,
    addPartisipanKarier,
    updatePartisipanKarier,
    deletePartisipanKarier,
    addDiklat,
    updateDiklat,
    deleteDiklat,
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
    addSurat,
    updateSurat,
    deleteSurat,
    addDokumenKegiatan,
    updateDokumenKegiatan,
    deleteDokumenKegiatan,
    addNotulensi,
    updateNotulensi,
    deleteNotulensi,
    checkInByTicketCode,
    undoCheckIn,
    updatePengaturan,
    importFullBackup,
    resetToSeedData,
    syncWithGasEndpoint,
  };
}
