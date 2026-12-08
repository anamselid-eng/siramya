import { getApp, getApps, initializeApp } from 'firebase/app';
import { Firestore, getFirestore, initializeFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyBucvwkch5yR3chT9Guj1DwwBgEIZq80Ts',
  authDomain: 'siramya.firebaseapp.com',
  projectId: 'siramya',
  storageBucket: 'siramya.firebasestorage.app',
  messagingSenderId: '535507508012',
  appId: '1:535507508012:web:888209f0ce1f99af83ea89',
  measurementId: 'G-QKKWGX2KD4',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
  });
} catch {
  firestoreInstance = getFirestore(app);
}

export const db = firestoreInstance;

export const FIRESTORE_COLLECTIONS = {
  pengurus: 'pengurus',
  pembina: 'pembina',
  organisasi: 'organisasi',
  pasbaraAngkatan: 'pasbaraAngkatan',
  anggota: 'anggota',
  partisipanKarier: 'partisipanKarier',
  diklat: 'diklat',
  inventaris: 'inventaris',
  kategoriInventaris: 'kategoriInventaris',
  peminjamanInventaris: 'peminjamanInventaris',
  agenda: 'agenda',
  pesertaAgenda: 'pesertaAgenda',
  suratMenyurat: 'suratMenyurat',
  dokumenKegiatan: 'dokumenKegiatan',
  notulensiRapat: 'notulensiRapat',
  iuranAnggota: 'iuranAnggota',
  anggaranKegiatan: 'anggaranKegiatan',
  transaksiKeuangan: 'transaksiKeuangan',
  pengaturan: 'pengaturan',
} as const;

export const DATA_COLLECTION_KEYS = [
  'pengurus',
  'pembina',
  'organisasi',
  'pasbaraAngkatan',
  'anggota',
  'partisipanKarier',
  'diklat',
  'inventaris',
  'kategoriInventaris',
  'peminjamanInventaris',
  'agenda',
  'pesertaAgenda',
  'suratMenyurat',
  'dokumenKegiatan',
  'notulensiRapat',
  'iuranAnggota',
  'anggaranKegiatan',
  'transaksiKeuangan',
] as const;

export type DataCollectionKey = (typeof DATA_COLLECTION_KEYS)[number];
