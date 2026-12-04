import React, { useEffect, useRef, useState } from 'react';
import { Move } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { KtaFotoAdjust } from '../types/sipramuka';
import { getProcessedKtaPortrait, isJpegImageSource } from '../utils/removePhotoBackground';

interface KartuAnggotaVirtualProps {
  nama: string;
  nta: string;
  jabatan?: string;
  organisasi?: string;
  gugusDepan?: string;
  foto?: string;
  fotoAdjust?: KtaFotoAdjust;
  isEditingPhoto?: boolean;
  onChangeFotoAdjust?: (next: KtaFotoAdjust) => void;
  orgLogo?: string;
  qrValue?: string;
  subLabel?: string;
  isValidBadge?: boolean;
  cardRef?: React.Ref<HTMLDivElement>;
}

const DEFAULT_ADJUST: KtaFotoAdjust = { x: 0, y: 0, scale: 1 };

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getInitials(name: string): string {
  const cleaned = name.replace(/^(Kak|Dr\.|H\.|Hj\.)\s+/gi, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const KTA_DEFAULT_LEFT_LOGO =
  '/assets/aistudio/1000128264_5cde1fc09840105519ee673702877afc-17_5_2025__00.48.56_20261204_204123_0000_8660ed1a.png';
const KTA_RIGHT_LOGO =
  '/assets/aistudio/1000142168_ea8c03874b2e29c70f3aedf3c87ab5a7-10_6_2025__06.30.19_20261204_204107_0000_51c265ec.png';

export const KartuAnggotaVirtual: React.FC<KartuAnggotaVirtualProps> = ({
  nama,
  nta,
  jabatan,
  organisasi,
  gugusDepan,
  foto,
  fotoAdjust,
  isEditingPhoto = false,
  onChangeFotoAdjust,
  orgLogo,
  qrValue,
  isValidBadge = false,
  cardRef,
}) => {
  const encodedQr = qrValue || nta || '-';
  const trimmedJabatan = (jabatan || '').trim();

  const adjust = fotoAdjust ?? DEFAULT_ADJUST;
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [processedFoto, setProcessedFoto] = useState<string | undefined>(() =>
    foto && !isJpegImageSource(foto) ? foto : undefined
  );
  const [processingBg, setProcessingBg] = useState<boolean>(() =>
    Boolean(foto && isJpegImageSource(foto))
  );

  useEffect(() => {
    let active = true;
    if (!foto) {
      setProcessedFoto(undefined);
      setProcessingBg(false);
      return () => {
        active = false;
      };
    }

    if (!isJpegImageSource(foto)) {
      setProcessedFoto(foto);
      setProcessingBg(false);
      return () => {
        active = false;
      };
    }

    setProcessingBg(true);
    getProcessedKtaPortrait(foto)
      .then((cutout) => {
        if (!active) return;
        setProcessedFoto(cutout || foto);
      })
      .finally(() => {
        if (active) setProcessingBg(false);
      });

    return () => {
      active = false;
    };
  }, [foto]);

  const topOrgCaption = (organisasi || gugusDepan || 'GERAKAN PRAMUKA').toUpperCase();
  const bottomOrgText = organisasi || gugusDepan || 'Gerakan Pramuka';
  const leftLogoSrc = orgLogo || KTA_DEFAULT_LEFT_LOGO;
  const displayFoto = processedFoto ?? (!processingBg ? foto : undefined);
  const canDragPhoto = Boolean(isEditingPhoto && displayFoto && onChangeFotoAdjust);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDragPhoto) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: adjust.x,
      originY: adjust.y,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDragPhoto || !dragStateRef.current || !onChangeFotoAdjust) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    onChangeFotoAdjust({
      ...adjust,
      x: Math.round(clamp(dragStateRef.current.originX + dx, -120, 120)),
      y: Math.round(clamp(dragStateRef.current.originY + dy, -120, 120)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  return (
    <div
      ref={cardRef}
      className="kta-virtual-card relative w-full max-w-[330px] aspect-[5/8] mx-auto rounded-2xl overflow-hidden bg-white shadow-2xl border border-rose-950/15 flex flex-col justify-between select-none"
    >
      {/* Layer 1: Header Atas Putih — Logo Kiri & Logo Kanan */}
      <div className="relative z-20 px-3.5 pt-3.5 flex items-start justify-between gap-2 pointer-events-none">
        <div className="flex flex-col items-start min-w-0 flex-1">
          <img
            src={leftLogoSrc}
            alt={`Logo ${bottomOrgText}`}
            draggable={false}
            referrerPolicy="no-referrer"
            data-kta-org-logo="true"
            className="h-9 sm:h-10 w-auto max-w-[108px] object-contain object-left"
          />
          <span className="mt-1 text-[7.5px] sm:text-[8px] font-bold tracking-[0.03em] text-[#1E293B] leading-[1.25] break-words">
            {topOrgCaption}
          </span>
        </div>

        <div className="flex flex-col items-end shrink-0 pt-0.5">
          <img
            src={KTA_RIGHT_LOGO}
            alt="PRAMUKA Indonesia Scout Movement"
            draggable={false}
            data-kta-pramuka-logo="true"
            className="h-7 sm:h-8 w-auto max-w-[112px] object-contain object-right"
          />

          {isValidBadge && (
            <span className="mt-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold tracking-wider">
              VALID
            </span>
          )}
        </div>
      </div>

      {/* Layer 2 (Belakang Foto): Bentuk Lengkung Transparan Kiri Persis Referensi */}
      <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
        <div className="absolute -left-24 bottom-[74px] w-60 h-60 rounded-full bg-[#B5C0DE]/45" />
        <div className="absolute -left-20 -bottom-16 w-68 h-68 rounded-full bg-[#4B0418]/55" />
        <div className="absolute -left-14 bottom-10 w-28 h-28 rounded-full bg-[#9E0B33]/40" />
      </div>

      {/* Layer 3 (Di Depan Lengkungan Kiri): Foto Cutout Transparan (Bisa Digeser Saat Mode Edit) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={canDragPhoto ? { touchAction: 'none' } : undefined}
        className={`absolute z-10 overflow-hidden top-[88px] bottom-[34px] inset-x-3 flex items-end justify-center ${
          canDragPhoto
            ? isDragging
              ? 'cursor-grabbing pointer-events-auto'
              : 'cursor-grab pointer-events-auto'
            : 'pointer-events-none'
        }`}
      >
        {foto ? (
          processingBg ? (
            <div className="w-full h-full flex items-center justify-center pb-20">
              <div className="px-3 py-1.5 rounded-full bg-rose-950/10 text-[#73061F] text-[10px] font-semibold animate-pulse">
                Menghapus latar foto...
              </div>
            </div>
          ) : (
            displayFoto && (
              <img
                src={displayFoto}
                alt={nama}
                draggable={false}
                referrerPolicy="no-referrer"
                style={{
                  transform: `translate(${adjust.x}px, ${adjust.y}px) scale(${adjust.scale})`,
                  transformOrigin: 'center bottom',
                }}
                className={`w-full h-full object-contain object-bottom ${
                  isDragging ? '' : 'transition-transform duration-75'
                }`}
              />
            )
          )
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center pb-28">
            <div className="w-24 h-24 rounded-full bg-rose-900/10 border-2 border-[#73061F]/25 flex items-center justify-center text-2xl font-extrabold text-[#73061F] tracking-tight">
              {getInitials(nama)}
            </div>
            <span className="mt-2.5 text-[10.5px] font-semibold text-[#73061F]/85 px-4 text-center leading-snug break-words">
              {gugusDepan || 'Gerakan Pramuka'}
            </span>
          </div>
        )}
      </div>

      {/* Indikator mode geser foto (tidak tercetak) */}
      {canDragPhoto && (
        <div className="pointer-events-none no-print absolute inset-0 z-30 border-2 border-dashed border-[#C81E4B]/70 rounded-2xl">
          <div className="absolute top-[64px] left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#4C0519]/85 text-white text-[10px] font-semibold shadow-md whitespace-nowrap">
            <Move className="w-3 h-3" />
            <span>Seret foto untuk menggeser</span>
          </div>
        </div>
      )}

      {/* Layer 4 (Menutup Bagian Bawah Foto): Gradien Crimson-Burgundy Halus */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] z-[15]"
        style={{
          background:
            'linear-gradient(180deg, rgba(136,19,55,0) 0%, rgba(128,10,42,0.55) 30%, rgba(108,4,30,0.94) 58%, #68031B 100%)',
        }}
      />

      {/* Layer 5: Konten Bawah — Identitas Putih Kiri & QR Code Putih Polos Kanan */}
      <div
        className="kta-footer-text pointer-events-none relative z-20 px-4 pb-4 pt-12 flex items-end justify-between gap-2.5 text-white"
        style={{
          background: 'linear-gradient(180deg, rgba(104,3,27,0) 0%, rgba(104,3,27,0.18) 100%)',
        }}
      >
        <div className="min-w-0 flex-1">
          <h4
            className="text-[15px] sm:text-[16px] font-extrabold uppercase text-white leading-[1.15] tracking-tight break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {nama}
          </h4>

          <div className="mt-1 text-[11.5px] font-mono font-medium text-white/95 tabular-nums tracking-normal break-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
            {nta}
          </div>

          <div className="mt-1.5 space-y-0.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
            {trimmedJabatan && (
              <div className="text-[12px] font-semibold leading-[1.25] text-white break-words">
                {trimmedJabatan}
              </div>
            )}
            <div className="text-[10.5px] font-medium leading-[1.3] text-white/90 break-words">
              {bottomOrgText}
            </div>
          </div>
        </div>

        <div className="relative shrink-0 flex items-center justify-center">
          <QRCodeSVG
            value={encodedQr}
            size={74}
            level="M"
            fgColor="#FFFFFF"
            bgColor="transparent"
            data-kta-qr="true"
          />
        </div>
      </div>
    </div>
  );
};
