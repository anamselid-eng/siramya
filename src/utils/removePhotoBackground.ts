const portraitCutoutCache = new Map<string, string>();
const portraitPendingCache = new Map<string, Promise<string>>();

export function isJpegImageSource(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim().toLowerCase();
  if (trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/jpg')) {
    return true;
  }
  return /\.(jpe?g)(\?.*)?$/i.test(trimmed);
}

function loadImageForMatting(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk penghapusan latar.'));
    img.src = src;
  });
}

interface ColorCluster {
  r: number;
  g: number;
  b: number;
  count: number;
}

function colorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Weighted perceptual RGB distance (Redmean approximation)
  return (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
}

function isLikelySkin(r: number, g: number, b: number): boolean {
  if (r <= 65 || g <= 40 || b <= 20) return false;
  if (!(r > g && r > b)) return false;
  if (Math.abs(r - g) < 12) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 16) return false;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return cb >= 76 && cb <= 132 && cr >= 133 && cr <= 176;
}

function buildBorderClusters(
  data: Uint8ClampedArray,
  w: number,
  h: number
): ColorCluster[] {
  const samples: Array<[number, number, number]> = [];
  const addSample = (x: number, y: number) => {
    const ix = Math.max(0, Math.min(w - 1, Math.round(x)));
    const iy = Math.max(0, Math.min(h - 1, Math.round(y)));
    const idx = (iy * w + ix) * 4;
    if (data[idx + 3] < 200) return;
    samples.push([data[idx], data[idx + 1], data[idx + 2]]);
  };

  const stepX = Math.max(2, Math.floor(w / 48));
  for (let x = 0; x < w; x += stepX) {
    addSample(x, 1);
    addSample(x, 3);
  }

  const maxSideY = Math.floor(h * 0.78);
  const stepY = Math.max(2, Math.floor(maxSideY / 36));
  for (let y = 0; y < maxSideY; y += stepY) {
    addSample(1, y);
    addSample(w - 2, y);
  }

  const clusters: ColorCluster[] = [];
  const mergeDistSq = 28 * 28 * 9;

  for (const [r, g, b] of samples) {
    let matched: ColorCluster | null = null;
    let bestDist = Infinity;
    for (const c of clusters) {
      const d = colorDistSq(r, g, b, c.r, c.g, c.b);
      if (d < mergeDistSq && d < bestDist) {
        bestDist = d;
        matched = c;
      }
    }
    if (matched) {
      const nextCount = matched.count + 1;
      matched.r = (matched.r * matched.count + r) / nextCount;
      matched.g = (matched.g * matched.count + g) / nextCount;
      matched.b = (matched.b * matched.count + b) / nextCount;
      matched.count = nextCount;
    } else if (clusters.length < 10) {
      clusters.push({ r, g, b, count: 1 });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  return clusters;
}

function minClusterDistance(
  r: number,
  g: number,
  b: number,
  clusters: ColorCluster[]
): { dist: number; cluster: ColorCluster | null } {
  let bestSq = Infinity;
  let best: ColorCluster | null = null;
  for (const c of clusters) {
    const d = colorDistSq(r, g, b, c.r, c.g, c.b);
    if (d < bestSq) {
      bestSq = d;
      best = c;
    }
  }
  // Normalize back to ~0..255 perceptual scale
  return { dist: Math.sqrt(bestSq / 9), cluster: best };
}

export async function removePortraitBackground(src: string): Promise<string> {
  const img = await loadImageForMatting(src);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return src;

  const maxDim = 760;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(24, Math.round(srcW * scale));
  const h = Math.max(24, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const { data } = imageData;
  const total = w * h;

  // Luminance buffer & Sobel edge map
  const lum = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const p = i * 4;
    lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  const edge = new Float32Array(total);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      const gx =
        -lum[idx - w - 1] +
        lum[idx - w + 1] -
        2 * lum[idx - 1] +
        2 * lum[idx + 1] -
        lum[idx + w - 1] +
        lum[idx + w + 1];
      const gy =
        -lum[idx - w - 1] -
        2 * lum[idx - w] -
        lum[idx - w + 1] +
        lum[idx + w - 1] +
        2 * lum[idx + w] +
        lum[idx + w + 1];
      edge[idx] = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 0.28);
    }
  }

  const clusters = buildBorderClusters(data, w, h);
  if (clusters.length === 0) return src;

  const dominantCluster = clusters[0];
  const dominantIsSkinLike = isLikelySkin(
    dominantCluster.r,
    dominantCluster.g,
    dominantCluster.b
  );

  // Measure background spread on border to tune tolerance for studio vs softly shaded wall
  let borderSpreadSum = 0;
  let borderSamples = 0;
  for (let x = 0; x < w; x += Math.max(2, Math.floor(w / 40))) {
    const p = x * 4;
    borderSpreadSum += minClusterDistance(data[p], data[p + 1], data[p + 2], clusters).dist;
    borderSamples += 1;
  }
  const avgBorderSpread = borderSamples > 0 ? borderSpreadSum / borderSamples : 6;
  const baseThreshold = Math.min(42, Math.max(24, 22 + avgBorderSpread * 1.1));
  const maxDriftThreshold = baseThreshold + 12;

  // Mask: 0 = foreground, 1 = background
  const bgMask = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const { dist } = minClusterDistance(r, g, b, clusters);
    if (dist <= baseThreshold) {
      visited[idx] = 1;
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x += 1) {
    trySeed(x, 0);
  }
  const sideBottomLimit = Math.floor(h * 0.85);
  for (let y = 0; y < sideBottomLimit; y += 1) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const cp = cur * 4;
    const cr = data[cp];
    const cg = data[cp + 1];
    const cb = data[cp + 2];

    for (let dir = 0; dir < 4; dir += 1) {
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;

      const np = nIdx * 4;
      const nr = data[np];
      const ng = data[np + 1];
      const nb = data[np + 2];

      // Guard: Never erase skin, dark hair/clothes inside the portrait subject
      if (isLikelySkin(nr, ng, nb) && ny > h * 0.18 && nx > w * 0.22 && nx < w * 0.78) {
        continue;
      }

      visited[nIdx] = 1;
      const { dist: clusterDist } = minClusterDistance(nr, ng, nb, clusters);
      const stepDist = Math.sqrt(colorDistSq(cr, cg, cb, nr, ng, nb) / 9);
      const edgeVal = edge[nIdx];
      const skinGuard = !dominantIsSkinLike && isLikelySkin(nr, ng, nb);

      const allowedPalette = skinGuard
        ? baseThreshold * 0.35
        : edgeVal > 30
          ? baseThreshold * 0.55
          : baseThreshold * 0.9;

      const matchesPalette = clusterDist <= allowedPalette;
      const smoothGradientStep =
        !skinGuard &&
        stepDist <= 8 &&
        edgeVal < 15 &&
        clusterDist <= maxDriftThreshold;

      if (matchesPalette || smoothGradientStep) {
        bgMask[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // Pass 3: 3x3 morphological cleanup to remove 1px noise
  const smoothBg = new Uint8Array(bgMask);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      let bgNeighbors = 0;
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          if (ox === 0 && oy === 0) continue;
          if (bgMask[(y + oy) * w + (x + ox)]) bgNeighbors += 1;
        }
      }
      if (bgMask[idx] && bgNeighbors <= 2) {
        smoothBg[idx] = 0;
      } else if (!bgMask[idx] && bgNeighbors >= 6) {
        smoothBg[idx] = 1;
      }
    }
  }

  // Pass 4: Compute distance to background (0, 1, 2, 3) for smooth feathered alpha + spill removal
  const fgDist = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    fgDist[i] = smoothBg[i] ? 0 : 3;
  }
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      if (smoothBg[idx]) continue;
      if (
        smoothBg[idx - 1] ||
        smoothBg[idx + 1] ||
        smoothBg[idx - w] ||
        smoothBg[idx + w]
      ) {
        fgDist[idx] = 1;
      } else if (
        smoothBg[idx - w - 1] ||
        smoothBg[idx - w + 1] ||
        smoothBg[idx + w - 1] ||
        smoothBg[idx + w + 1]
      ) {
        fgDist[idx] = 2;
      }
    }
  }
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      if (fgDist[idx] === 3) {
        if (
          fgDist[idx - 1] === 1 ||
          fgDist[idx + 1] === 1 ||
          fgDist[idx - w] === 1 ||
          fgDist[idx + w] === 1
        ) {
          fgDist[idx] = 2;
        }
      }
    }
  }

  // Apply alpha & color decontamination on border pixels
  for (let i = 0; i < total; i += 1) {
    const p = i * 4;
    const d = fgDist[i];
    if (d === 0) {
      data[p + 3] = 0;
    } else if (d === 1) {
      const alphaNorm = 0.42;
      data[p] = Math.max(
        0,
        Math.min(255, Math.round((data[p] - (1 - alphaNorm) * dominantCluster.r) / alphaNorm))
      );
      data[p + 1] = Math.max(
        0,
        Math.min(255, Math.round((data[p + 1] - (1 - alphaNorm) * dominantCluster.g) / alphaNorm))
      );
      data[p + 2] = Math.max(
        0,
        Math.min(255, Math.round((data[p + 2] - (1 - alphaNorm) * dominantCluster.b) / alphaNorm))
      );
      data[p + 3] = 128;
    } else if (d === 2) {
      const alphaNorm = 0.85;
      data[p] = Math.max(
        0,
        Math.min(255, Math.round((data[p] - (1 - alphaNorm) * dominantCluster.r) / alphaNorm))
      );
      data[p + 1] = Math.max(
        0,
        Math.min(255, Math.round((data[p + 1] - (1 - alphaNorm) * dominantCluster.g) / alphaNorm))
      );
      data[p + 2] = Math.max(
        0,
        Math.min(255, Math.round((data[p + 2] - (1 - alphaNorm) * dominantCluster.b) / alphaNorm))
      );
      data[p + 3] = 228;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Pass 5: Smart trim of empty background margins around subject
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return src;
  }

  const padX = Math.round((maxX - minX) * 0.04);
  const padTop = Math.round((maxY - minY) * 0.02);
  const cropX = Math.max(0, minX - padX);
  const cropY = Math.max(0, minY - padTop);
  const cropW = Math.min(w - cropX, maxX - cropX + 1 + padX);
  const cropH = Math.min(h - cropY, maxY - cropY + 1);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return canvas.toDataURL('image/png');

  outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return outCanvas.toDataURL('image/png');
}

export async function getProcessedKtaPortrait(foto?: string): Promise<string | undefined> {
  if (!foto) return undefined;
  if (!isJpegImageSource(foto)) {
    return foto;
  }

  const cached = portraitCutoutCache.get(foto);
  if (cached) return cached;

  let pending = portraitPendingCache.get(foto);
  if (!pending) {
    pending = removePortraitBackground(foto)
      .then((result) => {
        portraitCutoutCache.set(foto, result);
        portraitPendingCache.delete(foto);
        return result;
      })
      .catch(() => {
        portraitPendingCache.delete(foto);
        return foto;
      });
    portraitPendingCache.set(foto, pending);
  }

  return pending;
}
