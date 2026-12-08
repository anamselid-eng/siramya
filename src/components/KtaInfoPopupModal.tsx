import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  IdCard,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { KartuAnggotaVirtual } from './KartuAnggotaVirtual';
import { Modal } from './Modal';
import { downloadKartuAnggotaPng } from '../utils/ktaDownload';
import { buildKtaQrUrl, ResolvedKtaProfile } from '../utils/ktaQrUtils';

interface KtaInfoPopupModalProps {
  isOpen: boolean;
  scannedCode: string | null;
  profile: ResolvedKtaProfile | null;
  scannedAtLabel?: string;
  onClose: () => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
  onCheckIn?: (nta: string) => void;
}

function getInitials(name: string): string {
  const cleaned = name.replace(/^(Kak|Dr\.|H\.|Hj\.)\s+/gi, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatGenderLabel(gender: 'Pa' | 'Pi'): string {
  return gender === 'Pa' ? 'Laki-laki (Pa)' : 'Perempuan (Pi)';
}

function formatIndonesianDate(isoDate?: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export const KtaInfoPopupModal: React.FC<KtaInfoPopupModalProps> = ({
  isOpen,
  scannedCode,
  profile,
  scannedAtLabel,
  onClose,
  onNotify,
  onCheckIn,
}) => {
  const [copiedNta, setCopiedNta] = useState(false);
  const [downloadingKta, setDownloadingKta] = useState(false);
  const ktaCardRef = useRef<HTMLDivElement | null>(null);

  if (!isOpen) return null;

  const handleCopyNta = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.nta);
      setCopiedNta(true);
      onNotify(`No. NTA ${profile.nta} disalin.`, 'success');
      window.setTimeout(() => setCopiedNta(false), 1800);
    } catch {
      onNotify('Gagal menyalin No. NTA.', 'error');
    }
  };

  const fullAddressDisplay = profile
    ? [
        profile.alamatLengkap,
        profile.kelurahan ? `Kel. ${profile.kelurahan}` : undefined,
        profile.kecamatan ? `Kec. ${profile.kecamatan}` : undefined,
        profile.kabupaten,
        profile.provinsi,
      ]
        .filter(Boolean)
        .join(', ') || '-'
    : '-';

  const isStatusActive = profile?.status === 'Aktif';
  const kindLabel =
    profile?.kind === 'pengurus'
      ? 'Pengurus'
      : profile?.kind === 'pembina'
        ? 'Pembina'
        : 'Anggota';

  return (
    <Modal
      isOpen={isOpen}
      title={profile ? `View Informasi KTA · ${kindLabel}` : 'Hasil Pemindaian QR KTA'}
      subtitle={
        profile
          ? `Terverifikasi melalui pemindaian QR · ${profile.nta}${scannedAtLabel ? ` · ${scannedAtLabel}` : ''}`
          : 'Verifikasi Kartu Tanda Anggota Digital SIPRAMYA'
      }
      onClose={() => {
        setCopiedNta(false);
        onClose();
      }}
      maxWidthClass="max-w-4xl"
      noBodyPadding
    >
      {!profile ? (
        <div className="p-6 sm:p-8 space-y-5">
          <div className="rounded-xl border border-rose-800/60 bg-[#14050A] p-5 flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-rose-950/60 border border-rose-500/40 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5 text-rose-400" />
            </div>
            <div className="space-y-1.5 min-w-0">
              <h3 className="text-base font-bold text-white">Data KTA Tidak Ditemukan</h3>
              <p className="text-xs sm:text-sm text-[#DFC7CF] leading-relaxed">
                Kode atau No. NTA{' '}
                <span className="font-mono px-1.5 py-0.5 rounded bg-[#2A1019] text-white">
                  {scannedCode || '-'}
                </span>{' '}
                tidak terdaftar pada database Pengurus, Pembina, maupun Anggota di Cloud Firestore.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col max-h-[82vh]">
          {/* Banner Hasil Scan QR */}
          <div className="px-5 sm:px-6 py-2.5 bg-[#14050A] border-b border-[#3D1A26] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-2 font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>QR KTA Terverifikasi Valid · Data Sinkron Cloud Firestore</span>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#B894A1]">
              <QrCode className="w-3.5 h-3.5" />
              <span>{profile.nta}</span>
            </div>
          </div>

          {/* Body 2 Kolom Scrollable */}
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
            {/* Kolom Kiri: Profil & KTA Virtual */}
            <div className="lg:col-span-5 p-5 sm:p-6 bg-[#18080D] border-b lg:border-b-0 lg:border-r border-[#3D1A26] space-y-5">
              <div className="flex items-start gap-3.5">
                {profile.foto ? (
                  <img
                    src={profile.foto}
                    alt={profile.nama}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-full object-cover object-top bg-[#2D101B] border border-[#4E2231] shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-base font-bold text-rose-200 shrink-0">
                    {getInitials(profile.nama)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold uppercase tracking-tight text-white leading-snug break-words">
                    {profile.nama}
                  </h3>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#B894A1] min-w-0">
                    <span className="truncate">
                      {profile.email || profile.noTelepon || profile.organisasi}
                    </span>
                    {isStatusActive && (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                        aria-label="Status Aktif Terverifikasi"
                      />
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        isStatusActive
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                          : 'bg-[#2A1019] border-[#4E2231] text-[#DFC7CF]'
                      }`}
                    >
                      {profile.status}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-rose-950/60 border border-rose-500/40 text-rose-300 font-mono text-[11px] font-medium tabular-nums">
                      {profile.nta}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#3D1A26] pt-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9C7683]">
                    <IdCard className="w-3.5 h-3.5 text-rose-300" />
                    <span>KARTU ANGGOTA</span>
                  </span>
                  <span className="text-[11px] text-[#9C7683]">KTA Digital Valid</span>
                </div>

                <div className="rounded-xl border border-[#3D1A26] bg-[#14050A] p-2.5">
                  <KartuAnggotaVirtual
                    cardRef={ktaCardRef}
                    nama={profile.nama}
                    nta={profile.nta}
                    jabatan={profile.kind === 'pembina' ? undefined : profile.jabatan}
                    organisasi={profile.organisasi}
                    gugusDepan={profile.gugusDepan}
                    foto={profile.foto}
                    fotoAdjust={profile.ktaFotoAdjust}
                    orgLogo={profile.orgLogo}
                    qrValue={buildKtaQrUrl(profile.nta)}
                    subLabel={profile.subLabel}
                    isValidBadge={isStatusActive}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 no-print">
                  <button
                    type="button"
                    disabled={downloadingKta}
                    onClick={async () => {
                      setDownloadingKta(true);
                      try {
                        await downloadKartuAnggotaPng({
                          cardElement: ktaCardRef.current,
                          nama: profile.nama,
                          nta: profile.nta,
                          jabatan: profile.kind === 'pembina' ? undefined : profile.jabatan,
                          organisasi: profile.organisasi,
                          gugusDepan: profile.gugusDepan,
                          foto: profile.foto,
                          fotoAdjust: profile.ktaFotoAdjust,
                          orgLogo: profile.orgLogo,
                          subLabel: profile.subLabel,
                          isValidBadge: isStatusActive,
                        });
                        onNotify(`KTA ${profile.nama} berhasil diunduh.`, 'success');
                      } catch {
                        onNotify('Gagal mengunduh gambar KTA.', 'error');
                      } finally {
                        setDownloadingKta(false);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#2A1019] hover:bg-[#361320] text-white text-xs font-medium disabled:opacity-60 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{downloadingKta ? 'Proses...' : 'Unduh PNG'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-white text-xs font-medium transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>Cetak KTA</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Identitas, Data Pribadi, Alamat & Keaktifan */}
            <div className="lg:col-span-7 p-5 sm:p-6 space-y-5">
              {/* IDENTITAS */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                  IDENTITAS
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#9C7683]">No. NTA</div>
                      <div className="text-sm font-mono font-medium text-white mt-0.5 truncate tabular-nums">
                        {profile.nta}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyNta}
                      title="Salin No. NTA"
                      aria-label="Salin No. NTA"
                      className="p-1.5 rounded-md border border-[#4E2231] bg-[#2A1019] hover:bg-[#361320] text-[#DFC7CF] hover:text-white transition-colors shrink-0 no-print"
                    >
                      {copiedNta ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {profile.kind === 'anggota' ? (
                    <>
                      <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                        <div className="text-[11px] text-[#9C7683]">Golongan</div>
                        <div className="text-sm font-medium text-white mt-0.5">
                          {profile.golongan || '-'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                        <div className="text-[11px] text-[#9C7683]">Tingkatan SKU</div>
                        <div className="text-sm font-medium text-amber-400 mt-0.5">
                          {profile.tingkatan || '-'}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                        <div className="text-[11px] text-[#9C7683]">
                          {profile.kind === 'pembina' ? 'Peran' : 'Jabatan'}
                        </div>
                        <div className="text-sm font-medium text-amber-400 mt-0.5 truncate">
                          {profile.jabatan || kindLabel}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                        <div className="text-[11px] text-[#9C7683]">
                          {profile.kind === 'pembina' ? 'Status Pembina' : 'Masa Bakti'}
                        </div>
                        <div className="text-sm font-mono font-medium text-white mt-0.5 tabular-nums">
                          {profile.kind === 'pembina' ? profile.status : profile.masaBakti || '-'}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* DATA PRIBADI */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                  DATA PRIBADI
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                    <div className="text-[11px] text-[#9C7683]">Telepon</div>
                    <div className="text-sm font-mono font-medium text-white mt-0.5 tabular-nums">
                      {profile.noTelepon || '-'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                    <div className="text-[11px] text-[#9C7683]">Jenis Kelamin</div>
                    <div className="text-sm font-medium text-white mt-0.5">
                      {formatGenderLabel(profile.gender)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                    <div className="text-[11px] text-[#9C7683]">Tanggal Lahir</div>
                    <div className="text-sm font-medium text-white mt-0.5">
                      {formatIndonesianDate(profile.tanggalLahir)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                    <div className="text-[11px] text-[#9C7683]">Tempat Lahir</div>
                    <div className="text-sm font-medium text-white mt-0.5">
                      {profile.kotaKelahiran || '-'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                    <div className="text-[11px] text-[#9C7683]">Organisasi / Satuan</div>
                    <div className="text-sm font-medium text-white mt-0.5 truncate">
                      {profile.organisasi || '-'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                    <div className="text-[11px] text-[#9C7683]">Status Keaktifan</div>
                    <div className="text-sm font-medium text-white mt-0.5">{profile.status}</div>
                  </div>
                </div>
              </div>

              {/* ALAMAT */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                  ALAMAT
                </h4>
                <div className="space-y-2.5">
                  <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                    <div className="text-[11px] text-[#9C7683]">Alamat Lengkap</div>
                    <div className="text-sm font-medium text-white mt-0.5 leading-relaxed">
                      {fullAddressDisplay}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                      <div className="text-[11px] text-[#9C7683]">Provinsi</div>
                      <div className="text-sm font-medium text-white mt-0.5">
                        {profile.provinsi || '-'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                      <div className="text-[11px] text-[#9C7683]">Kab/Kota</div>
                      <div className="text-sm font-medium text-white mt-0.5">
                        {profile.kabupaten || '-'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                      <div className="text-[11px] text-[#9C7683]">Kecamatan</div>
                      <div className="text-sm font-medium text-white mt-0.5">
                        {profile.kecamatan || '-'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3D1A26] bg-[#14050A] px-3.5 py-2.5">
                      <div className="text-[11px] text-[#9C7683]">Kelurahan</div>
                      <div className="text-sm font-medium text-white mt-0.5">
                        {profile.kelurahan || '-'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* KEAKTIFAN & KEPENGURUSAN */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#9C7683] mb-2.5">
                  KEAKTIFAN & KEPENGURUSAN
                </h4>
                <div className="glass-modal-subcard rounded-xl border border-[#3D1A26] bg-[#14050A] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#2A1019] border border-[#4E2231] flex items-center justify-center text-rose-300 shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border bg-emerald-500/15 border-emerald-500/35 text-emerald-400">
                          {profile.subLabel || kindLabel}
                        </span>
                        {profile.rujukanNta && (
                          <span className="text-[11px] font-mono text-[#9C7683]">
                            Rujukan: {profile.rujukanNta}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#B894A1] truncate">
                        {[
                          profile.organisasi,
                          `${profile.programKarierCount} program SKU/TKK`,
                          `${profile.agendaCount} agenda kegiatan`,
                        ].join(' · ')}
                      </p>
                    </div>
                  </div>

                  {onCheckIn && (
                    <button
                      type="button"
                      onClick={() => onCheckIn(profile.nta)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-xs font-semibold text-white transition-colors shrink-0 no-print"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Catat Cek-In</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="glass-modal-header shrink-0 px-6 py-3.5 bg-[#18080D] border-t border-[#3D1A26] flex items-center justify-end gap-2 no-print">
            <button
              type="button"
              onClick={() => {
                setCopiedNta(false);
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};
