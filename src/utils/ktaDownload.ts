import { KtaFotoAdjust } from '../types/sipramuka';
import { getProcessedKtaPortrait } from './removePhotoBackground';

export interface DownloadKtaOptions {
  cardElement: HTMLElement | null;
  nama: string;
  nta: string;
  jabatan?: string;
  organisasi?: string;
  gugusDepan?: string;
  foto?: string;
  fotoAdjust?: KtaFotoAdjust;
  orgLogo?: string;
  subLabel?: string;
  isValidBadge?: boolean;
}

function getInitials(name: string): string {
  const cleaned = name.replace(/^(Kak|Dr\.|H\.|Hj\.)\s+/gi, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function loadImage(src: string, useCrossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCrossOrigin && !src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function serializeSvgToDataUrl(svg: SVGElement | null): string | null {
  if (!svg) return null;
  const clone = svg.cloneNode(true) as SVGElement;
  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  const serialized = new XMLSerializer().serializeToString(clone);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['ANGGOTA PRAMUKA'];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word);
        current = '';
      }
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    let last = trimmed[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    trimmed[maxLines - 1] = `${last}…`;
    return trimmed;
  }
  return lines;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function canvasToBlobAsync(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Gagal menghasilkan gambar PNG.'));
        }
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}

async function renderKtaCanvas(
  options: DownloadKtaOptions,
  allowExternalImages: boolean
): Promise<HTMLCanvasElement> {
  const W = 1000;
  const H = 1600;
  const S = W / 330; // Skala desain 330x528 -> 1000x1600

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak didukung browser.');

  // Clip rounded card shape
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, W, H, 16 * S);
  ctx.clip();

  // Base white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  const trimmedJabatan = (options.jabatan || '').trim();

  // Layer 2 (Behind Portrait): Left translucent layered curves matching reference
  ctx.save();
  ctx.beginPath();
  ctx.arc((-96 + 120) * S, H - (74 + 120) * S, 120 * S, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(181, 192, 222, 0.45)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc((-80 + 136) * S, H - (-64 + 136) * S, 136 * S, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(75, 4, 24, 0.55)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc((-56 + 56) * S, H - (40 + 56) * S, 56 * S, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(158, 11, 51, 0.40)';
  ctx.fill();
  ctx.restore();

  // Layer 3 (In Front of Curves): Portrait Cutout (auto-remove background for JPG/JPEG)
  const photoTop = 88 * S;
  const photoBottom = H - 34 * S;
  const photoHeight = photoBottom - photoTop;
  const photoLeft = 12 * S;
  const photoRight = 12 * S;
  const photoAreaW = W - photoLeft - photoRight;

  let drewPhoto = false;
  if (allowExternalImages && options.foto) {
    try {
      const processedFoto = (await getProcessedKtaPortrait(options.foto)) ?? options.foto;
      const photoImg = await loadImage(processedFoto, true);
      const imgRatio = photoImg.naturalWidth / Math.max(1, photoImg.naturalHeight);
      const boxRatio = photoAreaW / photoHeight;
      let drawW = photoAreaW;
      let drawH = photoHeight;

      // object-contain + object-bottom framing with center-bottom transform + offset
      if (imgRatio > boxRatio) {
        drawW = photoAreaW;
        drawH = drawW / imgRatio;
      } else {
        drawH = photoHeight;
        drawW = drawH * imgRatio;
      }
      const adj = options.fotoAdjust ?? { x: 0, y: 0, scale: 1 };
      const scaledW = drawW * adj.scale;
      const scaledH = drawH * adj.scale;
      const drawX = photoLeft + (photoAreaW - scaledW) / 2 + adj.x * S;
      const drawY = photoBottom - scaledH + adj.y * S;

      ctx.save();
      ctx.beginPath();
      ctx.rect(photoLeft, photoTop, photoAreaW, photoHeight);
      ctx.clip();
      ctx.drawImage(photoImg, drawX, drawY, scaledW, scaledH);
      ctx.restore();
      drewPhoto = true;
    } catch {
      drewPhoto = false;
    }
  }

  if (!drewPhoto) {
    const centerX = photoLeft + photoAreaW / 2;
    const centerY = photoTop + photoHeight * 0.34;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 48 * S, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(115, 6, 31, 0.10)';
    ctx.fill();
    ctx.lineWidth = 2 * S;
    ctx.strokeStyle = 'rgba(115, 6, 31, 0.25)';
    ctx.stroke();

    ctx.fillStyle = '#73061F';
    ctx.font = `800 ${Math.round(24 * S)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(options.nama), centerX, centerY);

    ctx.fillStyle = 'rgba(115, 6, 31, 0.85)';
    ctx.font = `600 ${Math.round(10.5 * S)}px "DM Sans", system-ui, sans-serif`;
    const fallbackLines = wrapTextLines(
      ctx,
      options.gugusDepan || 'Gerakan Pramuka',
      210 * S,
      2
    );
    fallbackLines.forEach((line, idx) => {
      ctx.fillText(line, centerX, centerY + (64 + idx * 14) * S);
    });
  }

  // Bottom crimson-burgundy gradient overlay
  const gradTop = H * 0.42;
  const bottomGrad = ctx.createLinearGradient(0, gradTop, 0, H);
  bottomGrad.addColorStop(0, 'rgba(136, 19, 55, 0)');
  bottomGrad.addColorStop(0.3, 'rgba(128, 10, 42, 0.55)');
  bottomGrad.addColorStop(0.58, 'rgba(108, 4, 30, 0.94)');
  bottomGrad.addColorStop(1, '#68031B');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, gradTop, W, H - gradTop);

  // Top Header Row
  const padX = 14 * S;
  const padTop = 14 * S;
  const bottomOrgText = options.organisasi || options.gugusDepan || 'Gerakan Pramuka';
  const topOrgCaption = bottomOrgText.toUpperCase();
  const KTA_DEFAULT_LEFT_LOGO =
    '/assets/aistudio/1000128264_5cde1fc09840105519ee673702877afc-17_5_2025__00.48.56_20261204_204123_0000_8660ed1a.png';
  const KTA_RIGHT_LOGO =
    '/assets/aistudio/1000142168_ea8c03874b2e29c70f3aedf3c87ab5a7-10_6_2025__06.30.19_20261204_204107_0000_51c265ec.png';

  // Top-Left: Uploaded Org Logo or Default Second Shared Logo
  const leftLogoSrc =
    allowExternalImages && options.orgLogo ? options.orgLogo : KTA_DEFAULT_LEFT_LOGO;
  let drewOrgLogo = false;
  try {
    const logoImg = await loadImage(leftLogoSrc, Boolean(options.orgLogo && allowExternalImages));
    const maxLogoH = 40 * S;
    const maxLogoW = 108 * S;
    const ratio = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
    let drawW = maxLogoH * ratio;
    let drawH = maxLogoH;
    if (drawW > maxLogoW) {
      drawW = maxLogoW;
      drawH = drawW / ratio;
    }
    ctx.drawImage(logoImg, padX, padTop, drawW, drawH);

    ctx.fillStyle = '#1E293B';
    ctx.font = `700 ${Math.round(7.5 * S)}px "DM Sans", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const topLines = wrapTextLines(ctx, topOrgCaption, 168 * S, 2);
    topLines.forEach((line, idx) => {
      ctx.fillText(line, padX, padTop + drawH + (4 + idx * 10) * S);
    });
    drewOrgLogo = true;
  } catch {
    drewOrgLogo = false;
  }

  if (!drewOrgLogo) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#991B1B';
    ctx.font = `800 italic ${Math.round(11 * S)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText('SIPRAMYA', padX, padTop + 3 * S);

    ctx.fillStyle = '#1E293B';
    ctx.font = `700 ${Math.round(7.5 * S)}px "DM Sans", system-ui, sans-serif`;
    const topLines = wrapTextLines(ctx, topOrgCaption, 168 * S, 2);
    topLines.forEach((line, idx) => {
      ctx.fillText(line, padX, padTop + (18 + idx * 10) * S);
    });
  }

  // Top-Right: First Shared PRAMUKA Indonesia Scout Movement Logo
  try {
    const rightLogoImg = await loadImage(KTA_RIGHT_LOGO, false);
    const maxRightH = 30 * S;
    const maxRightW = 112 * S;
    const rightRatio = rightLogoImg.naturalWidth / Math.max(1, rightLogoImg.naturalHeight);
    let drawRightW = maxRightH * rightRatio;
    let drawRightH = maxRightH;
    if (drawRightW > maxRightW) {
      drawRightW = maxRightW;
      drawRightH = drawRightW / rightRatio;
    }
    ctx.drawImage(rightLogoImg, W - padX - drawRightW, padTop + 2 * S, drawRightW, drawRightH);
  } catch {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0F172A';
    ctx.font = `900 ${Math.round(14 * S)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText('PRAMUKA', W - padX, padTop + 8 * S);
  }

  if (options.isValidBadge) {
    const badgeW = 44 * S;
    const badgeH = 16 * S;
    const badgeX = W - padX - badgeW;
    const badgeY = padTop + 38 * S;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 4 * S);
    ctx.fillStyle = '#059669';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(9 * S)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VALID', badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5 * S);
  }

  // Bottom Right Pure White QR Code (no obstructing center badge)
  const footerPadX = 16 * S;
  const padBottom = 16 * S;
  const qrSize = 74 * S;
  const qrX = W - footerPadX - qrSize;
  const qrY = H - padBottom - qrSize;

  const qrSvg = options.cardElement?.querySelector('svg[data-kta-qr="true"]') as SVGElement | null;
  const qrUrl = serializeSvgToDataUrl(qrSvg);
  if (qrUrl) {
    try {
      const qrImg = await loadImage(qrUrl, false);
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
    } catch {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2 * S;
      ctx.strokeRect(qrX, qrY, qrSize, qrSize);
    }
  }

  // Bottom Left White Identity Stack (built upward from bottom corner, no truncation)
  const textMaxW = qrX - footerPadX - 10 * S;
  let cursorY = H - padBottom;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
  ctx.font = `500 ${Math.round(10.5 * S)}px "DM Sans", system-ui, sans-serif`;
  const orgLines = wrapTextLines(ctx, bottomOrgText, textMaxW, 2);
  const orgLineHeight = 14 * S;
  for (let i = orgLines.length - 1; i >= 0; i -= 1) {
    ctx.fillText(orgLines[i], footerPadX, cursorY);
    cursorY -= orgLineHeight;
  }

  // Jabatan (di atas nama organisasi, khusus KTA Pengurus)
  if (trimmedJabatan) {
    cursorY -= 3 * S;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 ${Math.round(12 * S)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const jabatanLines = wrapTextLines(ctx, trimmedJabatan, textMaxW, 2);
    const jabatanLineHeight = 15.5 * S;
    for (let i = jabatanLines.length - 1; i >= 0; i -= 1) {
      ctx.fillText(jabatanLines[i], footerPadX, cursorY);
      cursorY -= jabatanLineHeight;
    }
  }
  cursorY -= 5 * S;

  // NTA
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.font = `500 ${Math.round(11.5 * S)}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillText(truncateText(ctx, options.nta || '-', textMaxW), footerPadX, cursorY);
  cursorY -= 19 * S;

  // Name (Uppercase Bold, 1-3 lines)
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(15.5 * S)}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const nameLines = wrapTextLines(ctx, options.nama.toUpperCase(), textMaxW, 3);
  const nameLineHeight = 18 * S;
  for (let i = nameLines.length - 1; i >= 0; i -= 1) {
    ctx.fillText(nameLines[i], footerPadX, cursorY);
    cursorY -= nameLineHeight;
  }

  // Outer card hairline border
  drawRoundedRectPath(ctx, 0.5 * S, 0.5 * S, W - 1 * S, H - 1 * S, 16 * S);
  ctx.lineWidth = 1 * S;
  ctx.strokeStyle = 'rgba(76, 5, 25, 0.16)';
  ctx.stroke();

  ctx.restore();
  return canvas;
}

export async function downloadKartuAnggotaPng(options: DownloadKtaOptions): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  let blob: Blob;
  try {
    const canvas = await renderKtaCanvas(options, true);
    blob = await canvasToBlobAsync(canvas);
  } catch {
    const fallbackCanvas = await renderKtaCanvas(options, false);
    blob = await canvasToBlobAsync(fallbackCanvas);
  }

  const safeNta = sanitizeFileSegment(options.nta || 'anggota');
  const safeName = sanitizeFileSegment(options.nama || 'kta');
  const filename = `KTA-${safeNta}-${safeName}.png`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
