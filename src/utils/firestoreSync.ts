import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DATA_COLLECTION_KEYS,
  DataCollectionKey,
  db,
  FIRESTORE_COLLECTIONS,
} from '../lib/firebase';
import { DokumenKegiatan, PengaturanAgenda, SipramukaData, SuratMenyurat } from '../types/sipramuka';

const MAX_FIRESTORE_STRING_BYTES = 850_000;
const SURAT_CHUNKS_COLLECTION = 'suratLampiranChunks';
const DOKUMEN_CHUNKS_COLLECTION = 'dokumenLampiranChunks';
const PDF_CHUNK_CHAR_LIMIT = 650_000;
const CHUNKS_PER_BATCH = 5; // Maks ~3.25 MB per writeBatch agar aman di bawah limit 10 MiB Firestore

/**
 * Strip undefined values recursively so Firestore setDoc/updateDoc never throws
 * on undefined optional properties, and guard oversized string payloads.
 */
export function sanitizeFirestoreValue<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeFirestoreValue(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val === undefined) continue;
      if (typeof val === 'string' && val.length > MAX_FIRESTORE_STRING_BYTES) {
        // Guard against > 1MB Firestore document limit
        continue;
      }
      out[key] = sanitizeFirestoreValue(val);
    }
    return out as T;
  }
  return value;
}

/**
 * Compress large base64 data URLs (except SVG) so photo/logo uploads fit safely
 * inside a Firestore 1MB document alongside member fields.
 */
export async function compressImageDataUrlForFirestore(dataUrl: string): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.startsWith('data:image/svg')) {
    return dataUrl;
  }
  if (dataUrl.length <= 450_000) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const hasAlphaFormat =
          dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/webp');
        if (hasAlphaFormat) {
          const pngAttempt = canvas.toDataURL('image/png');
          if (pngAttempt.length <= 450_000) {
            resolve(pngAttempt);
            return;
          }
          const webpAttempt = canvas.toDataURL('image/webp', 0.9);
          if (webpAttempt.startsWith('data:image/webp') && webpAttempt.length <= 650_000) {
            resolve(webpAttempt);
            return;
          }
          // Scale down slightly while keeping alpha intact
          const smallCanvas = document.createElement('canvas');
          const ratio = Math.min(1, 600 / Math.max(width, height));
          smallCanvas.width = Math.max(120, Math.round(width * ratio));
          smallCanvas.height = Math.max(120, Math.round(height * ratio));
          const sCtx = smallCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            const smallWebp = smallCanvas.toDataURL('image/webp', 0.85);
            resolve(smallWebp.startsWith('data:image/webp') ? smallWebp : smallCanvas.toDataURL('image/png'));
            return;
          }
          resolve(pngAttempt);
          return;
        }

        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        if (compressed.length > 650_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(compressed);
        }
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Returns true ONLY if EVERY Firestore collection and pengaturan/default document
 * are completely empty. Prevents overwriting existing Firestore data with templates.
 */
export async function checkIfFirestoreCompletelyEmpty(): Promise<boolean> {
  const settingsSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.pengaturan, 'default'));
  if (settingsSnap.exists()) {
    return false;
  }

  const snaps = await Promise.all(
    DATA_COLLECTION_KEYS.map((colKey) =>
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS[colKey]), limit(1)))
    )
  );

  return snaps.every((snap) => snap.empty);
}

interface BatchWriteOp {
  type: 'set' | 'delete';
  col: string;
  id: string;
  data?: Record<string, unknown>;
}

async function commitOperationsInChunks(ops: BatchWriteOp[]): Promise<void> {
  const CHUNK_SIZE = 380;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const slice = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of slice) {
      const ref = doc(db, op.col, op.id);
      if (op.type === 'delete') {
        batch.delete(ref);
      } else if (op.data) {
        batch.set(ref, sanitizeFirestoreValue(op.data));
      }
    }
    await batch.commit();
  }
}

/**
 * Writes an entire SipramukaData dataset to Firestore collections, clearing stale
 * documents that are no longer present in the incoming dataset.
 * Used ONLY for:
 *  - Initial seeding when Firestore is 100% empty
 *  - Explicit "Pulihkan JSON" backup import
 *  - Explicit "Reset Data Awal / Isi Template" button action
 */
export async function writeFullDatasetToFirestore(dataset: SipramukaData): Promise<void> {
  const ops: BatchWriteOp[] = [];

  for (const colKey of DATA_COLLECTION_KEYS) {
    const colName = FIRESTORE_COLLECTIONS[colKey];
    const items = (dataset[colKey] ?? []) as Array<{ id: number }>;
    const incomingIds = new Set(items.map((item) => String(item.id)));

    const existingSnap = await getDocs(collection(db, colName));
    existingSnap.forEach((docSnap) => {
      if (!incomingIds.has(docSnap.id)) {
        ops.push({ type: 'delete', col: colName, id: docSnap.id });
      }
    });

    for (const item of items) {
      ops.push({
        type: 'set',
        col: colName,
        id: String(item.id),
        data: item as unknown as Record<string, unknown>,
      });
    }
  }

  ops.push({
    type: 'set',
    col: FIRESTORE_COLLECTIONS.pengaturan,
    id: 'default',
    data: dataset.pengaturanAgenda as unknown as Record<string, unknown>,
  });

  await commitOperationsInChunks(ops);
}

/**
 * Seeds template data ONLY when Firestore is completely empty.
 * Returns true if template data was seeded, false if existing data was preserved.
 */
export async function seedFirestoreIfEmpty(templateData: SipramukaData): Promise<boolean> {
  const isEmpty = await checkIfFirestoreCompletelyEmpty();
  if (!isEmpty) {
    return false;
  }
  await writeFullDatasetToFirestore(templateData);
  return true;
}

export async function upsertFirestoreDoc<T extends { id: number }>(
  colKey: DataCollectionKey,
  item: T
): Promise<void> {
  const colName = FIRESTORE_COLLECTIONS[colKey];
  const prepared = { ...item } as Record<string, unknown>;
  if (typeof prepared.foto === 'string' && prepared.foto.length > 450_000) {
    prepared.foto = await compressImageDataUrlForFirestore(prepared.foto);
  }
  if (typeof prepared.logo === 'string' && prepared.logo.length > 450_000) {
    prepared.logo = await compressImageDataUrlForFirestore(prepared.logo);
  }
  if (
    typeof prepared.lampiranDataUrl === 'string' &&
    prepared.lampiranDataUrl.startsWith('data:image/') &&
    prepared.lampiranDataUrl.length > 450_000
  ) {
    prepared.lampiranDataUrl = await compressImageDataUrlForFirestore(prepared.lampiranDataUrl);
  }
  if (
    typeof prepared.sertifikatDataUrl === 'string' &&
    prepared.sertifikatDataUrl.startsWith('data:image/') &&
    prepared.sertifikatDataUrl.length > 450_000
  ) {
    prepared.sertifikatDataUrl = await compressImageDataUrlForFirestore(prepared.sertifikatDataUrl);
  }
  await setDoc(doc(db, colName, String(item.id)), sanitizeFirestoreValue(prepared), {
    merge: true,
  });
}

export async function patchFirestoreDoc(
  colKey: DataCollectionKey,
  id: number,
  updates: Record<string, unknown>
): Promise<void> {
  const colName = FIRESTORE_COLLECTIONS[colKey];
  const prepared = { ...updates };
  if (typeof prepared.foto === 'string' && prepared.foto.length > 450_000) {
    prepared.foto = await compressImageDataUrlForFirestore(prepared.foto);
  }
  if (typeof prepared.logo === 'string' && prepared.logo.length > 450_000) {
    prepared.logo = await compressImageDataUrlForFirestore(prepared.logo);
  }
  if (
    typeof prepared.lampiranDataUrl === 'string' &&
    prepared.lampiranDataUrl.startsWith('data:image/') &&
    prepared.lampiranDataUrl.length > 450_000
  ) {
    prepared.lampiranDataUrl = await compressImageDataUrlForFirestore(prepared.lampiranDataUrl);
  }
  if (
    typeof prepared.sertifikatDataUrl === 'string' &&
    prepared.sertifikatDataUrl.startsWith('data:image/') &&
    prepared.sertifikatDataUrl.length > 450_000
  ) {
    prepared.sertifikatDataUrl = await compressImageDataUrlForFirestore(prepared.sertifikatDataUrl);
  }
  await setDoc(doc(db, colName, String(id)), sanitizeFirestoreValue(prepared), { merge: true });
}

export async function removeFirestoreDoc(colKey: DataCollectionKey, id: number): Promise<void> {
  const colName = FIRESTORE_COLLECTIONS[colKey];
  await deleteDoc(doc(db, colName, String(id)));
}

export async function savePengaturanToFirestore(
  settings: Partial<PengaturanAgenda>
): Promise<void> {
  await setDoc(
    doc(db, FIRESTORE_COLLECTIONS.pengaturan, 'default'),
    sanitizeFirestoreValue(settings as Record<string, unknown>),
    { merge: true }
  );
}

/**
 * Fetches all collections once from Firestore (used for manual Sync / refresh).
 */
export async function fetchAllFromFirestoreOnce(
  fallbackSettings: PengaturanAgenda
): Promise<SipramukaData> {
  const results = await Promise.all(
    DATA_COLLECTION_KEYS.map(async (colKey) => {
      const snap = await getDocs(collection(db, FIRESTORE_COLLECTIONS[colKey]));
      const list = snap.docs.map((d) => d.data());
      list.sort((a, b) => Number(a.id ?? 0) - Number(b.id ?? 0));
      return [colKey, list] as const;
    })
  );

  const settingsSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.pengaturan, 'default'));
  const pengaturanAgenda = settingsSnap.exists()
    ? { ...fallbackSettings, ...(settingsSnap.data() as Partial<PengaturanAgenda>) }
    : fallbackSettings;

  const dataRecord: Record<string, unknown> = {};
  for (const [key, list] of results) {
    dataRecord[key] = list;
  }

  return {
    ...(dataRecord as Omit<SipramukaData, 'pengaturanAgenda' | 'lastSyncedAt'>),
    pengaturanAgenda,
    lastSyncedAt: new Date().toISOString(),
  };
}

async function deleteAttachmentChunksFromFirestore(
  chunksCollection: string,
  parentField: string,
  parentId: number
): Promise<void> {
  const chunkSnap = await getDocs(
    query(collection(db, chunksCollection), where(parentField, '==', parentId))
  );
  if (chunkSnap.empty) return;
  const docs = chunkSnap.docs;
  const DELETE_BATCH_LIMIT = 400;
  for (let i = 0; i < docs.length; i += DELETE_BATCH_LIMIT) {
    const batch = writeBatch(db);
    docs.slice(i, i + DELETE_BATCH_LIMIT).forEach((d) => {
      batch.delete(d.ref);
    });
    await batch.commit();
  }
}

async function saveItemWithPdfChunksToFirestore<
  T extends { id: number; lampiranDataUrl?: string; lampiranChunkCount?: number },
>(
  colKey: DataCollectionKey,
  chunksCollection: string,
  parentField: string,
  item: T
): Promise<void> {
  const dataUrl = item.lampiranDataUrl;
  await deleteAttachmentChunksFromFirestore(chunksCollection, parentField, item.id);

  if (dataUrl && dataUrl.length > PDF_CHUNK_CHAR_LIMIT) {
    const chunks: string[] = [];
    for (let i = 0; i < dataUrl.length; i += PDF_CHUNK_CHAR_LIMIT) {
      chunks.push(dataUrl.slice(i, i + PDF_CHUNK_CHAR_LIMIT));
    }

    for (let start = 0; start < chunks.length; start += CHUNKS_PER_BATCH) {
      const batch = writeBatch(db);
      const slice = chunks.slice(start, start + CHUNKS_PER_BATCH);
      slice.forEach((chunk, offset) => {
        const index = start + offset;
        const chunkRef = doc(db, chunksCollection, `${item.id}_${index}`);
        batch.set(chunkRef, {
          [parentField]: item.id,
          index,
          chunk,
        });
      });
      await batch.commit();
    }

    const docData: Record<string, unknown> = {
      ...item,
      lampiranChunkCount: chunks.length,
    };
    delete docData.lampiranDataUrl;

    await setDoc(
      doc(db, FIRESTORE_COLLECTIONS[colKey], String(item.id)),
      sanitizeFirestoreValue(docData)
    );
    return;
  }

  const docData: Record<string, unknown> = { ...item };
  delete docData.lampiranChunkCount;
  await setDoc(
    doc(db, FIRESTORE_COLLECTIONS[colKey], String(item.id)),
    sanitizeFirestoreValue(docData)
  );
}

async function loadAttachmentChunksFromFirestore(
  chunksCollection: string,
  parentField: string,
  parentId: number,
  chunkCount?: number
): Promise<string | null> {
  if (chunkCount && chunkCount > 0) {
    const refs = Array.from({ length: chunkCount }, (_, idx) =>
      doc(db, chunksCollection, `${parentId}_${idx}`)
    );
    const snaps = await Promise.all(refs.map((r) => getDoc(r)));
    const parts: string[] = [];
    for (const snap of snaps) {
      if (!snap.exists()) return null;
      const chunk = snap.data()?.chunk;
      if (typeof chunk !== 'string') return null;
      parts.push(chunk);
    }
    return parts.join('');
  }

  const snap = await getDocs(
    query(collection(db, chunksCollection), where(parentField, '==', parentId))
  );
  if (snap.empty) return null;
  const rows = snap.docs
    .map((d) => d.data() as { index?: number; chunk?: string })
    .sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));
  return rows.map((r) => r.chunk || '').join('') || null;
}

export async function deleteSuratChunksFromFirestore(suratId: number): Promise<void> {
  await deleteAttachmentChunksFromFirestore(SURAT_CHUNKS_COLLECTION, 'suratId', suratId);
}

export async function saveSuratWithChunksToFirestore(item: SuratMenyurat): Promise<void> {
  await saveItemWithPdfChunksToFirestore('suratMenyurat', SURAT_CHUNKS_COLLECTION, 'suratId', item);
}

export async function loadSuratLampiranChunksFromFirestore(
  suratId: number,
  chunkCount?: number
): Promise<string | null> {
  return loadAttachmentChunksFromFirestore(
    SURAT_CHUNKS_COLLECTION,
    'suratId',
    suratId,
    chunkCount
  );
}

export async function deleteDokumenChunksFromFirestore(dokumenId: number): Promise<void> {
  await deleteAttachmentChunksFromFirestore(DOKUMEN_CHUNKS_COLLECTION, 'dokumenId', dokumenId);
}

export async function saveDokumenWithChunksToFirestore(item: DokumenKegiatan): Promise<void> {
  await saveItemWithPdfChunksToFirestore(
    'dokumenKegiatan',
    DOKUMEN_CHUNKS_COLLECTION,
    'dokumenId',
    item
  );
}

export async function loadDokumenLampiranChunksFromFirestore(
  dokumenId: number,
  chunkCount?: number
): Promise<string | null> {
  return loadAttachmentChunksFromFirestore(
    DOKUMEN_CHUNKS_COLLECTION,
    'dokumenId',
    dokumenId,
    chunkCount
  );
}
