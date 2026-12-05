import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  IdCard,
  ImagePlus,
  ScanLine,
  VideoOff,
} from 'lucide-react';
import { CheckInResult } from '../../types/sipramuka';
import { KartuAnggotaVirtual } from '../KartuAnggotaVirtual';

interface ScanLogEntry {
  id: number;
  waktu: string;
  code: string;
  result: CheckInResult;
  cancelled?: boolean;
}

interface CheckInQrPanelProps {
  namaGugusDepan: string;
  initialResult?: CheckInResult | null;
  onCheckInByCode: (kodeOrNta: string) => CheckInResult;
  onUndoCheckIn: (pesertaId: number) => void;
  onOpenKtaPopup?: (rawCode: string, scannedAt?: string) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export const CheckInQrPanel: React.FC<CheckInQrPanelProps> = ({
  namaGugusDepan,
  initialResult,
  onCheckInByCode,
  onUndoCheckIn,
  onOpenKtaPopup,
  onNotify,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [lastResult, setLastResult] = useState<CheckInResult | null>(initialResult ?? null);
  const [scanLogs, setScanLogs] = useState<ScanLogEntry[]>(() =>
    initialResult
      ? [
          {
            id: Date.now(),
            waktu: initialResult.waktu || '-',
            code: initialResult.testedCode || initialResult.nta || initialResult.kodeTiket || '-',
            result: initialResult,
          },
        ]
      : []
  );

  // Camera & QR scanner state
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string>('');
  const [mirror, setMirror] = useState<boolean>(true);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ value: string; timestamp: number }>({ value: '', timestamp: 0 });
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const mountedRef = useRef<boolean>(true);

  const checkInLinkTemplate =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?kta={NO_NTA_ATAU_KODE}`
      : 'https://sipramuka.app/?kta={NO_NTA_ATAU_KODE}';

  useEffect(() => {
    if (initialResult) {
      setLastResult(initialResult);
      setScanLogs((prev) => {
        const alreadyLogged = prev.some(
          (entry) =>
            entry.waktu === initialResult.waktu &&
            entry.code === (initialResult.testedCode || initialResult.nta || initialResult.kodeTiket)
        );
        if (alreadyLogged) return prev;
        return [
          {
            id: Date.now(),
            waktu: initialResult.waktu || '-',
            code:
              initialResult.testedCode || initialResult.nta || initialResult.kodeTiket || '-',
            result: initialResult,
          },
          ...prev,
        ];
      });
    }
  }, [initialResult]);

  const recordVerification = useCallback(
    (rawCode: string): CheckInResult => {
      const res = onCheckInByCode(rawCode);
      if (!res.testedCode && !res.success && !rawCode.trim()) {
        return res;
      }

      const nowLabel =
        res.waktu ||
        new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(new Date());

      const enriched: CheckInResult = {
        ...res,
        waktu: nowLabel,
        testedCode: res.testedCode || rawCode.trim().toUpperCase(),
      };

      setLastResult(enriched);
      setScanLogs((prev) => [
        {
          id: Date.now() + Math.floor(Math.random() * 1000),
          waktu: nowLabel,
          code: enriched.testedCode || rawCode.trim(),
          result: enriched,
        },
        ...prev,
      ]);

      if (onOpenKtaPopup) {
        onOpenKtaPopup(enriched.nta || rawCode, nowLabel);
      }

      return enriched;
    },
    [onCheckInByCode, onOpenKtaPopup]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (mountedRef.current) {
      setCameraStatus('idle');
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
      if (mountedRef.current) {
        setDevices(videoInputs);
      }
    } catch {
      // Ignore device enumeration errors if permission not yet granted
    }
  }, []);

  const startCamera = useCallback(
    async (deviceIdOverride?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        const msg =
          'Akses kamera tidak tersedia pada konteks browser ini. Gunakan Pindai Foto QR atau Input Manual.';
        setCameraStatus('error');
        setCameraError(msg);
        onNotify(msg, 'error');
        return;
      }

      stopCamera();
      setCameraStatus('starting');
      setCameraError('');

      const targetDeviceId = deviceIdOverride !== undefined ? deviceIdOverride : selectedDeviceId;

      const requestStream = async (): Promise<MediaStream> => {
        const primaryConstraints: MediaStreamConstraints = {
          audio: false,
          video: targetDeviceId
            ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        };

        try {
          return await navigator.mediaDevices.getUserMedia(primaryConstraints);
        } catch (primaryErr) {
          if (
            primaryErr instanceof Error &&
            (primaryErr.name === 'OverconstrainedError' ||
              primaryErr.name === 'ConstraintNotSatisfiedError')
          ) {
            return await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
          }
          throw primaryErr;
        }
      };

      try {
        const stream = await requestStream();
        if (!mountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setCameraStatus('active');
        await refreshDevices();
      } catch (err) {
        if (!mountedRef.current) return;
        const errName = err instanceof Error ? err.name : '';
        const errMsg = err instanceof Error ? err.message.toLowerCase() : '';

        let message = 'Kamera gagal diaktifkan. Pastikan tidak digunakan aplikasi lain.';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          if (errMsg.includes('policy') || errMsg.includes('disallowed')) {
            message =
              'Izin kamera dibatasi oleh jendela pratinjau/browser. Izinkan akses kamera pada pengaturan browser atau gunakan Pindai Foto QR.';
          } else {
            message =
              'Izin kamera diblokir. Klik ikon kunci/kamera di bilah alamat browser untuk mengizinkan akses kamera, lalu klik Coba Lagi.';
          }
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          message = 'Perangkat kamera tidak ditemukan. Gunakan Pindai Foto QR atau Input Manual.';
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          message = 'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
        }

        setCameraStatus('error');
        setCameraError(message);
        onNotify(message, 'error');
      }
    },
    [selectedDeviceId, stopCamera, refreshDevices, onNotify]
  );

  const handleScanImageFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxDim = 1024;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.floor(img.width * scale));
          canvas.height = Math.max(1, Math.floor(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            onNotify('Gagal memproses gambar QR.', 'error');
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded?.data) {
            recordVerification(decoded.data);
          } else {
            onNotify('Kode QR tidak terbaca pada gambar tersebut. Pastikan gambar jelas.', 'error');
          }
        };
        img.onerror = () => onNotify('File gambar tidak dapat dimuat.', 'error');
        if (typeof reader.result === 'string') {
          img.src = reader.result;
        }
      };
      reader.readAsDataURL(file);
    },
    [onNotify, recordVerification]
  );

  // Initialize BarcodeDetector if supported
  useEffect(() => {
    if (typeof window !== 'undefined' && window.BarcodeDetector) {
      try {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detectorRef.current = null;
      }
    }
    refreshDevices();
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [refreshDevices, stopCamera]);

  // Real-time QR scanning loop while camera is active
  useEffect(() => {
    if (cameraStatus !== 'active') return;

    let cancelled = false;
    let lastDecodeTime = 0;
    let isDecoding = false;

    const scanFrame = async (timestamp: number) => {
      if (cancelled) return;

      const video = videoRef.current;
      if (
        video &&
        video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        !isDecoding &&
        timestamp - lastDecodeTime >= 150
      ) {
        lastDecodeTime = timestamp;
        isDecoding = true;

        try {
          let decodedText = '';

          if (detectorRef.current) {
            try {
              const results = await detectorRef.current.detect(video);
              if (results.length > 0 && results[0].rawValue) {
                decodedText = results[0].rawValue;
              }
            } catch {
              detectorRef.current = null;
            }
          }

          if (!decodedText) {
            let canvas = canvasRef.current;
            if (!canvas) {
              canvas = document.createElement('canvas');
              canvasRef.current = canvas;
            }
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
            const targetWidth = Math.max(1, Math.floor(video.videoWidth * scale));
            const targetHeight = Math.max(1, Math.floor(video.videoHeight * scale));

            if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
              canvas.width = targetWidth;
              canvas.height = targetHeight;
            }

            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
              const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
              const qr = jsQR(imageData.data, targetWidth, targetHeight, {
                inversionAttempts: 'attemptBoth',
              });
              if (qr?.data) {
                decodedText = qr.data;
              }
            }
          }

          if (decodedText && !cancelled) {
            const now = Date.now();
            const isSameRecent =
              lastScanRef.current.value === decodedText &&
              now - lastScanRef.current.timestamp < 2500;

            if (!isSameRecent) {
              lastScanRef.current = { value: decodedText, timestamp: now };
              recordVerification(decodedText);
            }
          }
        } finally {
          isDecoding = false;
        }
      }

      if (!cancelled) {
        rafRef.current = requestAnimationFrame(scanFrame);
      }
    };

    rafRef.current = requestAnimationFrame(scanFrame);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraStatus, recordVerification]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordVerification(manualInput);
    if (res.success) {
      setManualInput('');
    }
  };

  const handleCopyCheckInLink = async () => {
    try {
      await navigator.clipboard.writeText(checkInLinkTemplate);
      setCopiedLink(true);
      onNotify('Tautan check-in QR berhasil disalin.', 'success');
      setTimeout(() => {
        if (mountedRef.current) setCopiedLink(false);
      }, 2000);
    } catch {
      onNotify('Gagal menyalin tautan ke clipboard.', 'error');
    }
  };

  const handleUndoLogEntry = (entry: ScanLogEntry) => {
    if (!entry.result.pesertaId) return;
    onUndoCheckIn(entry.result.pesertaId);
    setScanLogs((prev) =>
      prev.map((item) => (item.id === entry.id ? { ...item, cancelled: true } : item))
    );
  };

  const statusLabel =
    cameraStatus === 'active'
      ? 'Kamera aktif · Memindai QR'
      : cameraStatus === 'starting'
        ? 'Mengaktifkan kamera...'
        : cameraStatus === 'error'
          ? 'Kamera bermasalah'
          : 'Kamera nonaktif';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Kolom Kiri: Scanner Webcam, Input Manual, & Tautan Check-in Google Lens */}
      <div className="lg:col-span-7 space-y-5">
        {/* Card 1: Scanner Kamera Laptop / Webcam */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Scanner Kamera Laptop / Webcam</h2>
            <span
              className={`text-xs font-medium ${
                cameraStatus === 'active'
                  ? 'text-emerald-400'
                  : cameraStatus === 'error'
                    ? 'text-rose-400'
                    : 'text-[#9C7683]'
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="relative w-full aspect-[16/10] min-h-[260px] rounded-xl bg-[#12060A] border border-[#3D1A26] overflow-hidden flex flex-col items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${mirror ? '-scale-x-100' : ''} ${
                cameraStatus === 'active' ? 'block' : 'hidden'
              }`}
            />

            {cameraStatus === 'active' && (
              <>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-xl border-2 border-rose-400/80 shadow-[0_0_0_9999px_rgba(12,4,7,0.38)]" />
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 py-3 text-center">
                  <span className="text-xs font-medium text-white">
                    Arahkan kode QR KTA ke dalam bingkai pemindaian
                  </span>
                </div>
              </>
            )}

            {cameraStatus !== 'active' && (
              <div className="px-6 py-8 flex flex-col items-center justify-center text-center gap-3 max-w-md">
                <Camera className="w-10 h-10 text-[#7A5662]" />
                <div className="text-sm text-[#B894A1] leading-relaxed">
                  {cameraStatus === 'starting'
                    ? 'Menghubungkan ke perangkat kamera...'
                    : cameraStatus === 'error'
                      ? cameraError
                      : 'Kamera belum aktif'}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={cameraStatus === 'starting'}
                    onClick={() => startCamera()}
                    className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap transition-colors"
                  >
                    {cameraStatus === 'starting'
                      ? 'Mengaktifkan...'
                      : cameraStatus === 'error'
                        ? 'Coba Lagi'
                        : 'Aktifkan Kamera'}
                  </button>

                  {cameraStatus === 'error' && (
                    <button
                      type="button"
                      onClick={() => qrImageInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#FAF2F5] text-sm font-medium whitespace-nowrap"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>Pindai Foto QR</span>
                    </button>
                  )}
                </div>
                <input
                  ref={qrImageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleScanImageFile}
                  className="hidden"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Pilih Kamera"
              value={selectedDeviceId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedDeviceId(nextId);
                if (cameraStatus === 'active') {
                  startCamera(nextId);
                }
              }}
              className="flex-1 min-w-[180px] px-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] text-sm focus:outline-none focus:border-[#C81E4B]"
            >
              <option value="">Kamera Default</option>
              {devices.map((device, index) => (
                <option key={device.deviceId || index} value={device.deviceId}>
                  {device.label || `Kamera ${index + 1}`}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={cameraStatus === 'active' || cameraStatus === 'starting'}
              onClick={() => startCamera()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <ScanLine className="w-4 h-4" />
              <span>Aktifkan</span>
            </button>

            <button
              type="button"
              disabled={cameraStatus !== 'active' && cameraStatus !== 'starting'}
              onClick={stopCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] disabled:opacity-50 text-[#DFC7CF] text-sm font-medium whitespace-nowrap shrink-0"
            >
              <VideoOff className="w-4 h-4" />
              <span>Matikan</span>
            </button>

            <label className="inline-flex items-center gap-2 px-2 py-1.5 text-sm text-[#DFC7CF] cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={mirror}
                onChange={(e) => setMirror(e.target.checked)}
                className="w-4 h-4 accent-[#9B1234] rounded border-[#4E2231]"
              />
              <span>Cermin</span>
            </label>
          </div>
        </div>

        {/* Card 2: Input Manual ID Peserta / Token / URL Hasil Scan */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 space-y-3">
          <label
            htmlFor="manual-checkin-input"
            className="block text-sm font-semibold text-white"
          >
            Input Manual ID Peserta / Token / URL Hasil Scan
          </label>
          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="manual-checkin-input"
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Contoh: 09.01.045.202403, PRK-8823, atau URL hasil scan"
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#4E2231] bg-[#16070C] text-[#FAF2F5] placeholder:text-[#9C7683] font-mono text-sm focus:outline-none focus:border-[#C81E4B]"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              Verifikasi Hadir
            </button>
          </form>
        </div>

        {/* Card 3: Tautan QR KTA & Check-in via Kamera HP / Google Lens */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">
            Tautan QR KTA &amp; Check-in via Kamera HP / Google Lens
          </h3>
          <p className="text-xs text-[#B894A1] leading-relaxed">
            Setiap QR pada KTA Virtual mengarah ke tautan profil berikut. Saat dipindai dengan
            kamera HP atau scanner ini, Pop-up View Informasi KTA akan langsung ditampilkan.
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-[#3D1A26] bg-[#16070C] px-3.5 py-2.5">
            <code className="flex-1 text-xs font-mono text-[#E5CDD5] truncate">
              {checkInLinkTemplate}
            </code>
            <button
              type="button"
              onClick={handleCopyCheckInLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#4E2231] bg-[#2C101A] hover:bg-[#3A1523] text-xs font-medium text-[#FAF2F5] whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Tautan</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Kolom Kanan: Hasil Verifikasi Terakhir (KTA) & Log Pemindaian Terbaru */}
      <div className="lg:col-span-5 space-y-5">
        {/* Card 1: Hasil Verifikasi Terakhir */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Hasil Verifikasi Terakhir</h3>
            {lastResult && (
              <span
                className={`text-xs font-mono tabular-nums ${
                  lastResult.success ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {lastResult.success ? `Valid · ${lastResult.waktu}` : `Gagal · ${lastResult.waktu}`}
              </span>
            )}
          </div>

          {!lastResult && (
            <div className="rounded-lg border border-[#3D1A26] bg-[#16070C] px-4 py-4 text-sm text-[#9C7683]">
              Belum ada pemindaian baru pada sesi ini.
            </div>
          )}

          {lastResult && !lastResult.success && (
            <div className="rounded-lg border border-rose-800/60 bg-[#16070C] p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-semibold text-white">Data Tidak Ditemukan</div>
                <p className="text-xs text-[#B894A1]">
                  Kode atau No. NTA{' '}
                  <span className="font-mono text-[#FAF2F5]">{lastResult.testedCode || '-'}</span>{' '}
                  tidak terdaftar pada peserta agenda maupun data anggota.
                </p>
              </div>
            </div>
          )}

          {lastResult && lastResult.success && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Data Terverifikasi Valid · Kartu Tanda Anggota (KTA)</span>
                </div>
                {onOpenKtaPopup && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenKtaPopup(
                        lastResult.nta || lastResult.kodeTiket || '',
                        lastResult.waktu
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold"
                  >
                    <IdCard className="w-3.5 h-3.5" />
                    <span>Buka Pop-up Info KTA</span>
                  </button>
                )}
              </div>

              <KartuAnggotaVirtual
                nama={lastResult.nama || 'Anggota Pramuka'}
                nta={lastResult.nta || lastResult.kodeTiket || '-'}
                jabatan={lastResult.jabatan}
                organisasi={lastResult.organisasi || '-'}
                gugusDepan={namaGugusDepan}
                foto={lastResult.foto}
                fotoAdjust={lastResult.ktaFotoAdjust}
                qrValue={lastResult.nta || lastResult.kodeTiket || '-'}
                subLabel={
                  lastResult.acara
                    ? `${lastResult.acara} · Tiket ${lastResult.kodeTiket || '-'}`
                    : undefined
                }
                isValidBadge
              />
            </div>
          )}
        </div>

        {/* Card 2: Log Pemindaian Terbaru */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#3D1A26] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Log Pemindaian Terbaru</h3>
            <span className="text-xs font-mono text-[#9C7683] tabular-nums">
              {scanLogs.length} entri
            </span>
          </div>

          {scanLogs.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#9C7683]">
              Belum ada log pemindaian pada acara ini.
            </div>
          ) : (
            <div className="divide-y divide-[#331520] max-h-[340px] overflow-y-auto">
              {scanLogs.map((entry) => {
                const isValid = entry.result.success && !entry.cancelled;
                return (
                  <div
                    key={entry.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#270E17] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLastResult(entry.result);
                        if (onOpenKtaPopup && entry.result.success) {
                          onOpenKtaPopup(
                            entry.result.nta || entry.code,
                            entry.waktu
                          );
                        }
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-sm font-semibold text-white truncate">
                        {entry.result.success ? entry.result.nama : entry.code}
                      </div>
                      <div className="text-xs text-[#B894A1] font-mono tabular-nums truncate">
                        {entry.result.success
                          ? `${entry.result.nta || entry.code} · ${entry.result.organisasi || '-'}`
                          : 'Tidak ditemukan'}
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div
                          className={`text-xs font-semibold ${
                            entry.cancelled
                              ? 'text-[#9C7683]'
                              : isValid
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                          }`}
                        >
                          {entry.cancelled ? 'Dibatalkan' : isValid ? 'Valid' : 'Gagal'}
                        </div>
                        <div className="text-[11px] font-mono text-[#9C7683] tabular-nums">
                          {entry.waktu}
                        </div>
                      </div>

                      {isValid && entry.result.pesertaId && (
                        <button
                          type="button"
                          onClick={() => handleUndoLogEntry(entry)}
                          className="text-xs text-[#B894A1] hover:text-white whitespace-nowrap"
                        >
                          Batal
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
