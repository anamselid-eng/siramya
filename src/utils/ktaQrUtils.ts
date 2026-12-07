import { Anggota, Organisasi, Pembina, Pengurus, SipramukaData } from '../types/sipramuka';

export type KtaProfileKind = 'pengurus' | 'pembina' | 'anggota';

export interface ResolvedKtaProfile {
  kind: KtaProfileKind;
  nta: string;
  nama: string;
  gender: 'Pa' | 'Pi';
  status: string;
  jabatan?: string;
  organisasi: string;
  gugusDepan: string;
  masaBakti?: string;
  golongan?: string;
  tingkatan?: string;
  kotaKelahiran?: string;
  tanggalLahir?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  kelurahan?: string;
  alamatLengkap?: string;
  noTelepon?: string;
  email?: string;
  rujukanNta?: string;
  foto?: string;
  ktaFotoAdjust?: { x: number; y: number; scale: number };
  orgLogo?: string;
  subLabel?: string;
  programKarierCount: number;
  agendaCount: number;
  pengurusRecord?: Pengurus;
  pembinaRecord?: Pembina;
  anggotaRecord?: Anggota;
}

/**
 * Generates the URL embedded inside a KTA's QR code so scanning it opens
 * the WebApp and displays the member's Pop-up View Informasi KTA.
 */
export function buildKtaQrUrl(ntaOrCode: string): string {
  const clean = ntaOrCode.trim();
  if (!clean || clean === '-') return '-';
  if (typeof window === 'undefined') {
    return `/?kta=${encodeURIComponent(clean)}`;
  }
  return `${window.location.origin}/?kta=${encodeURIComponent(clean)}`;
}

/**
 * Extracts the QR payload type ('kta' or 'checkin') and normalized code
 * from raw text, NTA, ticket code, or full URL (?kta=... / ?checkin=...).
 */
export function parseQrCodePayload(raw: string): {
  kind: 'kta' | 'checkin';
  code: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { kind: 'checkin', code: '' };
  }

  try {
    if (
      /^https?:\/\//i.test(trimmed) ||
      trimmed.includes('?') ||
      trimmed.includes('kta=') ||
      trimmed.includes('checkin=')
    ) {
      const url = new URL(
        trimmed.startsWith('http')
          ? trimmed
          : `https://sipramuka.local/${trimmed.replace(/^\/+/, '')}`
      );
      const ktaParam = url.searchParams.get('kta');
      if (ktaParam && ktaParam.trim()) {
        return { kind: 'kta', code: ktaParam.trim() };
      }
      const checkinParam =
        url.searchParams.get('checkin') ||
        url.searchParams.get('nta') ||
        url.searchParams.get('code') ||
        url.searchParams.get('token');
      if (checkinParam && checkinParam.trim()) {
        return { kind: 'checkin', code: checkinParam.trim() };
      }
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length > 0) {
        return { kind: 'checkin', code: segments[segments.length - 1].trim() };
      }
    }
  } catch {
    // Fall back to raw code
  }

  return { kind: 'checkin', code: trimmed };
}

function normalizeNta(value: string | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

function matchOrganisasi(list: Organisasi[], unitOrAmbalan: string | undefined): Organisasi | undefined {
  const key = (unitOrAmbalan ?? '').trim().toLowerCase();
  if (!key || key === '-') return undefined;
  return list.find(
    (o) =>
      o.nama.toLowerCase() === key ||
      o.kode.toLowerCase() === key ||
      o.pangkalan.toLowerCase() === key
  );
}

/**
 * Looks up a complete KTA profile by NTA (or ticket code) across Pengurus, Pembina, and Anggota.
 */
export function findKtaProfileByCode(
  data: SipramukaData,
  rawCode: string
): ResolvedKtaProfile | null {
  const parsed = parseQrCodePayload(rawCode);
  const code = normalizeNta(parsed.code || rawCode);
  if (!code) return null;

  // Allow lookup by ticket code (PRK-xxxx) if scanned from a participant ticket
  const pesertaMatch = data.pesertaAgenda.find((p) => normalizeNta(p.kodeTiket) === code);
  const targetNta = pesertaMatch ? normalizeNta(pesertaMatch.nta) : code;

  const pengurus = data.pengurus.find((p) => normalizeNta(p.nta) === targetNta);
  const pembina = data.pembina.find((pb) => normalizeNta(pb.nta) === targetNta);
  const anggota = data.anggota.find((a) => normalizeNta(a.nta) === targetNta);

  const gugusDepan = data.pengaturanAgenda.namaGugusDepan || 'Gerakan Pramuka';

  if (pengurus) {
    const matchedOrg = matchOrganisasi(data.organisasi, pengurus.unit);
    const resolvedOrg =
      pengurus.unit && pengurus.unit !== '-' ? pengurus.unit : matchedOrg?.nama || gugusDepan;
    return {
      kind: 'pengurus',
      nta: pengurus.nta,
      nama: pengurus.nama,
      gender: pengurus.gender,
      status: pengurus.status,
      jabatan: pengurus.jabatan,
      organisasi: resolvedOrg,
      gugusDepan,
      masaBakti: pengurus.masaBakti,
      golongan: anggota?.golongan,
      tingkatan: anggota?.tingkatan,
      kotaKelahiran: pengurus.kotaKelahiran || anggota?.kotaKelahiran,
      tanggalLahir: pengurus.tanggalLahir || anggota?.tanggalLahir,
      provinsi: pengurus.provinsi || anggota?.provinsi,
      kabupaten: pengurus.kabupaten || anggota?.kabupaten,
      kecamatan: pengurus.kecamatan || anggota?.kecamatan,
      kelurahan: pengurus.kelurahan || anggota?.kelurahan,
      alamatLengkap: pengurus.alamatLengkap || anggota?.alamatLengkap,
      noTelepon: pengurus.noTelepon || anggota?.noTelepon,
      email: pengurus.email || anggota?.email,
      rujukanNta: pengurus.rujukanNta || anggota?.rujukanNta,
      foto: pengurus.foto || anggota?.foto,
      ktaFotoAdjust: pengurus.ktaFotoAdjust || anggota?.ktaFotoAdjust,
      orgLogo: matchedOrg?.logo,
      subLabel: `Pengurus · ${pengurus.jabatan}`,
      programKarierCount: data.partisipanKarier.filter((k) => normalizeNta(k.nta) === targetNta)
        .length,
      agendaCount: data.pesertaAgenda.filter((pa) => normalizeNta(pa.nta) === targetNta).length,
      pengurusRecord: pengurus,
      anggotaRecord: anggota,
    };
  }

  if (pembina) {
    const targetNameLower = pembina.nama.trim().toLowerCase();
    const managedOrgs = data.organisasi.filter((org) =>
      (org.pembina || '')
        .split(/[;•]/)
        .some((entry) => entry.trim().toLowerCase() === targetNameLower)
    );
    const primaryOrg = managedOrgs[0] ?? matchOrganisasi(data.organisasi, pembina.unit);
    const resolvedOrg =
      (pembina.unit && pembina.unit !== '-' ? pembina.unit : primaryOrg?.nama) || gugusDepan;
    return {
      kind: 'pembina',
      nta: pembina.nta,
      nama: pembina.nama,
      gender: pembina.gender,
      status: pembina.status,
      jabatan: pembina.jabatan || 'Pembina Gugus Depan',
      organisasi: resolvedOrg,
      gugusDepan,
      masaBakti: pembina.masaBakti,
      kotaKelahiran: pembina.kotaKelahiran,
      tanggalLahir: pembina.tanggalLahir,
      provinsi: pembina.provinsi,
      kabupaten: pembina.kabupaten,
      kecamatan: pembina.kecamatan,
      kelurahan: pembina.kelurahan,
      alamatLengkap: pembina.alamatLengkap,
      noTelepon: pembina.noTelepon,
      email: pembina.email,
      foto: pembina.foto,
      ktaFotoAdjust: pembina.ktaFotoAdjust,
      orgLogo: primaryOrg?.logo,
      subLabel: 'Pembina Gugus Depan',
      programKarierCount: 0,
      agendaCount: data.pesertaAgenda.filter((pa) => normalizeNta(pa.nta) === targetNta).length,
      pembinaRecord: pembina,
    };
  }

  if (anggota) {
    const matchedOrg = matchOrganisasi(data.organisasi, anggota.ambalan);
    const resolvedOrg =
      anggota.ambalan && anggota.ambalan !== '-' ? anggota.ambalan : matchedOrg?.nama || gugusDepan;
    return {
      kind: 'anggota',
      nta: anggota.nta,
      nama: anggota.nama,
      gender: anggota.gender,
      status: anggota.status,
      organisasi: resolvedOrg,
      gugusDepan,
      golongan: anggota.golongan,
      tingkatan: anggota.tingkatan,
      kotaKelahiran: anggota.kotaKelahiran,
      tanggalLahir: anggota.tanggalLahir,
      provinsi: anggota.provinsi,
      kabupaten: anggota.kabupaten,
      kecamatan: anggota.kecamatan,
      kelurahan: anggota.kelurahan,
      alamatLengkap: anggota.alamatLengkap,
      noTelepon: anggota.noTelepon,
      email: anggota.email,
      rujukanNta: anggota.rujukanNta,
      foto: anggota.foto,
      ktaFotoAdjust: anggota.ktaFotoAdjust,
      orgLogo: matchedOrg?.logo,
      subLabel: `${anggota.golongan} · ${anggota.tingkatan}`,
      programKarierCount: data.partisipanKarier.filter((k) => normalizeNta(k.nta) === targetNta)
        .length,
      agendaCount: data.pesertaAgenda.filter((pa) => normalizeNta(pa.nta) === targetNta).length,
      anggotaRecord: anggota,
    };
  }

  return null;
}
