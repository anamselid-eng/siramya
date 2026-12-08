import { removeBackground } from '@imgly/background-removal';

export interface PortraitRemovalResult {
  dataUrl: string;
  backgroundRemoved: boolean;
  alreadyTransparent: boolean;
  fallbackUsed: boolean;
}

const portraitCutoutCache = new Map<string, string>();
const portraitPendingCache = new Map<string, Promise<string>>();

const MAX_INFERENCE_DIM = 960;
const MAX_FIRESTORE_SAFE_DATAURL_CHARS = 420_000;

export function isJpegImageSource(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim().toLowerCase();
  if (trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/jpg')) {
    return true;
  }
  return /\.(jpe?g)(\?.*)?$/i.test(trimmed);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar foto.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

async function decodeToNormalizedCanvas(
  source: File | string,
  maxDim: number = MAX_INFERENCE_DIM
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; fallbackDataUrl: string }> {
  if (typeof source !== 'string' && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(source);
      const srcW = bitmap.width;
      const srcH = bitmap.height;
      const scale = Math.min(1, maxDim / Math.max(1, srcW, srcH));
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        bitmap.close();
        throw new Error('Canvas 2D tidak tersedia.');
      }
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close();
      const fallbackDataUrl = await readFileAsDataUrl(source);
      return { canvas, ctx, fallbackDataUrl };
    } catch {
      // Fallback to Image element decoding below
    }
  }

  const dataUrl = typeof source === 'string' ? source : await readFileAsDataUrl(source);
  const img = await loadImageElement(dataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('Dimensi gambar tidak valid.');
  }

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D tidak tersedia.');
  }
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, fallbackDataUrl: dataUrl };
}

function hasTransparentBorder(data: Uint8ClampedArray, w: number, h: number): boolean {
  let transparentSamples = 0;
  let totalSamples = 0;

  const samplePixel = (x: number, y: number) => {
    const ix = Math.max(0, Math.min(w - 1, x));
    const iy = Math.max(0, Math.min(h - 1, y));
    const alpha = data[(iy * w + ix) * 4 + 3];
    totalSamples += 1;
    if (alpha < 30) {
      transparentSamples += 1;
    }
  };

  const stepX = Math.max(1, Math.floor(w / 32));
  for (let x = 0; x < w; x += stepX) {
    samplePixel(x, 0);
    samplePixel(x, Math.min(h - 1, 2));
  }

  const stepY = Math.max(1, Math.floor(h / 24));
  for (let y = 0; y < h; y += stepY) {
    samplePixel(0, y);
    samplePixel(w - 1, y);
  }

  // Also explicitly check top corners
  samplePixel(0, 0);
  samplePixel(w - 1, 0);
  samplePixel(1, 1);
  samplePixel(w - 2, 1);

  return totalSamples > 0 && transparentSamples / totalSamples >= 0.12;
}

/**
 * Flood-fills background reachable from top/left/right borders and bottom corners.
 * Any interior pocket completely surrounded by the person's silhouette is restored
 * to full opacity so badges, white collars, glasses, or skin highlights are never erased.
 */
function fillEnclosedAlphaHoles(alpha: Uint8ClampedArray, w: number, h: number): void {
  const total = w * h;
  const reachableBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const seed = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (reachableBg[idx]) return;
    if (alpha[idx] < 120) {
      reachableBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x += 1) {
    seed(x, 0);
  }
  for (let y = 0; y < h; y += 1) {
    seed(0, y);
    seed(w - 1, y);
  }
  // Seed only bottom-left and bottom-right corners (never middle torso edge)
  for (let x = 0; x < Math.min(w, Math.round(w * 0.12)); x += 1) {
    seed(x, h - 1);
    seed(w - 1 - x, h - 1);
  }

  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (let d = 0; d < 4; d += 1) {
      const nx = cx + dx[d];
      const ny = cy + dy[d];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (reachableBg[nIdx]) continue;
      if (alpha[nIdx] < 120) {
        reachableBg[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  for (let i = 0; i < total; i += 1) {
    if (!reachableBg[i] && alpha[i] < 255) {
      alpha[i] = 255;
    } else if (reachableBg[i] && alpha[i] <= 10) {
      // Remove invisible faint background veil for cleaner edge & smaller file
      alpha[i] = 0;
    }
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal mengonversi gambar canvas.'));
      },
      type,
      quality
    );
  });
}

function parseRgbaDimensions(mimeType: string, fallbackW: number, fallbackH: number): { w: number; h: number } {
  const widthMatch = /width=(\d+)/i.exec(mimeType);
  const heightMatch = /height=(\d+)/i.exec(mimeType);
  const w = widthMatch ? parseInt(widthMatch[1], 10) : fallbackW;
  const h = heightMatch ? parseInt(heightMatch[1], 10) : fallbackH;
  return {
    w: Number.isFinite(w) && w > 0 ? w : fallbackW,
    h: Number.isFinite(h) && h > 0 ? h : fallbackH,
  };
}

/**
 * Encodes a transparent canvas cleanly so it always preserves its alpha channel
 * while staying within Firestore's safe per-document string budget.
 */
export function encodeTransparentCanvas(
  sourceCanvas: HTMLCanvasElement,
  maxChars: number = MAX_FIRESTORE_SAFE_DATAURL_CHARS
): string {
  const pngFull = sourceCanvas.toDataURL('image/png');
  if (pngFull.length <= maxChars) {
    return pngFull;
  }

  // Try transparent WebP (full 8-bit alpha channel, ~4-6x smaller than PNG)
  for (const quality of [0.92, 0.85, 0.78]) {
    const webp = sourceCanvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp') && webp.length <= maxChars) {
      return webp;
    }
  }

  // Step down dimensions proportionally preserving aspect & alpha
  const scales = [0.78, 0.64, 0.52, 0.42];
  for (const scale of scales) {
    const w = Math.max(120, Math.round(sourceCanvas.width * scale));
    const h = Math.max(120, Math.round(sourceCanvas.height * scale));
    const scaledCanvas = document.createElement('canvas');
    scaledCanvas.width = w;
    scaledCanvas.height = h;
    const ctx = scaledCanvas.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, w, h);

    const webp = scaledCanvas.toDataURL('image/webp', 0.86);
    if (webp.startsWith('data:image/webp') && webp.length <= maxChars) {
      return webp;
    }
    const png = scaledCanvas.toDataURL('image/png');
    if (png.length <= maxChars) {
      return png;
    }
  }

  const fallbackWebp = sourceCanvas.toDataURL('image/webp', 0.75);
  return fallbackWebp.startsWith('data:image/webp') ? fallbackWebp : pngFull;
}

export async function processUploadedPortraitPhoto(
  source: File | string,
  onProgressLabel?: (label: string) => void
): Promise<PortraitRemovalResult> {
  onProgressLabel?.('Membaca foto...');
  const { canvas: origCanvas, ctx: origCtx, fallbackDataUrl } = await decodeToNormalizedCanvas(
    source,
    MAX_INFERENCE_DIM
  );

  const w = origCanvas.width;
  const h = origCanvas.height;
  const origImageData = origCtx.getImageData(0, 0, w, h);
  const origPixels = origImageData.data;

  // If the uploaded PNG/WEBP already has a transparent background, keep it intact!
  if (hasTransparentBorder(origPixels, w, h)) {
    const encoded = encodeTransparentCanvas(origCanvas);
    return {
      dataUrl: encoded,
      backgroundRemoved: false,
      alreadyTransparent: true,
      fallbackUsed: false,
    };
  }

  try {
    onProgressLabel?.('Memproses penghapusan background otomatis...');
    const inputBlob = await canvasToBlob(origCanvas, 'image/png');

    const rgbaBlob = await removeBackground(inputBlob, {
      model: 'isnet_quint8',
      device: 'cpu',
      proxyToWorker: false,
      output: {
        format: 'image/x-rgba8',
      },
      progress: (key: string) => {
        if (key.startsWith('fetch:')) {
          onProgressLabel?.('Menyiapkan pemroses foto...');
        } else if (key.startsWith('compute:')) {
          onProgressLabel?.('Menghapus background foto...');
        }
      },
    });

    const maskDims = parseRgbaDimensions(rgbaBlob.type, w, h);
    const maskBytes = new Uint8ClampedArray(await rgbaBlob.arrayBuffer());
    const total = w * h;

    // Extract alpha channel at exact origCanvas dimensions
    const alphaChannel = new Uint8ClampedArray(total);
    if (maskDims.w === w && maskDims.h === h && maskBytes.length >= total * 4) {
      for (let i = 0; i < total; i += 1) {
        alphaChannel[i] = maskBytes[i * 4 + 3];
      }
    } else {
      // Safe bilinear resize if dimensions differ
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = maskDims.w;
      maskCanvas.height = maskDims.h;
      const maskCtx = maskCanvas.getContext('2d');
      if (maskCtx && maskBytes.length >= maskDims.w * maskDims.h * 4) {
        const maskImgData = new ImageData(maskBytes, maskDims.w, maskDims.h);
        maskCtx.putImageData(maskImgData, 0, 0);
        const scaledMaskCanvas = document.createElement('canvas');
        scaledMaskCanvas.width = w;
        scaledMaskCanvas.height = h;
        const scaledCtx = scaledMaskCanvas.getContext('2d');
        if (scaledCtx) {
          scaledCtx.drawImage(maskCanvas, 0, 0, w, h);
          const scaledData = scaledCtx.getImageData(0, 0, w, h).data;
          for (let i = 0; i < total; i += 1) {
            alphaChannel[i] = scaledData[i * 4 + 3];
          }
        }
      }
    }

    fillEnclosedAlphaHoles(alphaChannel, w, h);

    // Safety check: ensure subject is genuinely preserved (at least 3% opaque area)
    let foregroundPixels = 0;
    for (let i = 0; i < total; i += 1) {
      if (alphaChannel[i] >= 128) foregroundPixels += 1;
    }
    if (foregroundPixels / Math.max(1, total) < 0.03) {
      return {
        dataUrl: encodeTransparentCanvas(origCanvas),
        backgroundRemoved: false,
        alreadyTransparent: false,
        fallbackUsed: true,
      };
    }

    // Apply ONLY alpha mask onto exact original RGB pixels (zero color alteration, zero crop)
    for (let i = 0; i < total; i += 1) {
      const p = i * 4;
      const a = alphaChannel[i];
      origPixels[p + 3] = a;
      if (a === 0) {
        origPixels[p] = 0;
        origPixels[p + 1] = 0;
        origPixels[p + 2] = 0;
      }
    }

    origCtx.putImageData(origImageData, 0, 0);
    onProgressLabel?.('Menyimpan hasil foto transparan...');
    const outputDataUrl = encodeTransparentCanvas(origCanvas);

    return {
      dataUrl: outputDataUrl,
      backgroundRemoved: true,
      alreadyTransparent: false,
      fallbackUsed: false,
    };
  } catch {
    // Graceful fallback: never corrupt or block the user's photo if WASM/CDN fails
    return {
      dataUrl: fallbackDataUrl,
      backgroundRemoved: false,
      alreadyTransparent: false,
      fallbackUsed: true,
    };
  }
}

export async function removePortraitBackground(src: string): Promise<string> {
  const result = await processUploadedPortraitPhoto(src);
  return result.dataUrl;
}

export async function getProcessedKtaPortrait(foto?: string): Promise<string | undefined> {
  if (!foto) return undefined;

  const cached = portraitCutoutCache.get(foto);
  if (cached) return cached;

  let pending = portraitPendingCache.get(foto);
  if (!pending) {
    pending = (async () => {
      try {
        const { canvas, ctx } = await decodeToNormalizedCanvas(foto, 640);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        if (hasTransparentBorder(imgData.data, canvas.width, canvas.height)) {
          // Photo already has clean transparent background — use original unmodified!
          portraitCutoutCache.set(foto, foto);
          portraitPendingCache.delete(foto);
          return foto;
        }
        const processed = await removePortraitBackground(foto);
        portraitCutoutCache.set(foto, processed);
        portraitPendingCache.delete(foto);
        return processed;
      } catch {
        portraitPendingCache.delete(foto);
        return foto;
      }
    })();
    portraitPendingCache.set(foto, pending);
  }

  return pending;
}
