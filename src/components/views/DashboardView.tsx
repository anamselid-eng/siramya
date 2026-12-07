import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Agenda, MenuId, SipramukaData, SubmenuId } from '../../types/sipramuka';

interface DashboardViewProps {
  activeSubmenu: SubmenuId;
  data: SipramukaData;
  onNavigate: (menuId: MenuId, submenuId: SubmenuId) => void;
  onSync: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

function formatIndonesianDate(): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return 'Kamis, 3 Desember 2026';
  }
}

function getShortAdminName(fullName: string): string {
  return fullName.replace(/,.*$/, '').trim() || 'Admin';
}

function getInitials(name: string): string {
  const cleaned = name.replace(/^(Kak|Dr\.|H\.|Hj\.)\s+/gi, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const MONTH_LOOKUP: Record<string, number> = {
  januari: 0,
  jan: 0,
  februari: 1,
  feb: 1,
  pebruari: 1,
  maret: 2,
  mar: 2,
  april: 3,
  apr: 3,
  mei: 4,
  juni: 5,
  jun: 5,
  juli: 6,
  jul: 6,
  agustus: 7,
  agu: 7,
  ags: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  oktober: 9,
  okt: 9,
  oct: 9,
  november: 10,
  nov: 10,
  desember: 11,
  des: 11,
  dec: 11,
};

function toDateKey(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function formatDateKeyIndonesian(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return `${d} ${INDONESIAN_MONTHS[m - 1] ?? ''} ${y}`.trim();
}

function parseAgendaDateKeys(tanggal: string): string[] {
  const text = tanggal.trim();
  if (!text) return [];

  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return [toDateKey(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))];
  }

  const numericMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (numericMatch) {
    return [toDateKey(Number(numericMatch[3]), Number(numericMatch[2]) - 1, Number(numericMatch[1]))];
  }

  const sameMonthRange = text.match(/(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/);
  if (sameMonthRange) {
    const startDay = Number(sameMonthRange[1]);
    const endDay = Number(sameMonthRange[2]);
    const monthIdx = MONTH_LOOKUP[sameMonthRange[3].toLowerCase()];
    const year = Number(sameMonthRange[4]);
    if (monthIdx !== undefined && year > 1900 && endDay >= startDay) {
      const keys: string[] = [];
      for (let d = startDay; d <= Math.min(endDay, 31); d += 1) {
        keys.push(toDateKey(year, monthIdx, d));
      }
      return keys;
    }
  }

  const crossMonthRange = text.match(
    /(\d{1,2})\s+([a-zA-Z]+)(?:\s+(\d{4}))?\s*[-–]\s*(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/
  );
  if (crossMonthRange) {
    const startDay = Number(crossMonthRange[1]);
    const startMonth = MONTH_LOOKUP[crossMonthRange[2].toLowerCase()];
    const endYear = Number(crossMonthRange[6]);
    const startYear = crossMonthRange[3] ? Number(crossMonthRange[3]) : endYear;
    const endDay = Number(crossMonthRange[4]);
    const endMonth = MONTH_LOOKUP[crossMonthRange[5].toLowerCase()];
    if (startMonth !== undefined && endMonth !== undefined) {
      const startDate = new Date(startYear, startMonth, startDay);
      const endDate = new Date(endYear, endMonth, endDay);
      const keys: string[] = [];
      const cursor = new Date(startDate);
      let guard = 0;
      while (cursor <= endDate && guard < 31) {
        keys.push(toDateKey(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()));
        cursor.setDate(cursor.getDate() + 1);
        guard += 1;
      }
      return keys;
    }
  }

  const singleDate = text.match(/(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/);
  if (singleDate) {
    const day = Number(singleDate[1]);
    const monthIdx = MONTH_LOOKUP[singleDate[2].toLowerCase()];
    const year = Number(singleDate[3]);
    if (monthIdx !== undefined && year > 1900) {
      return [toDateKey(year, monthIdx, day)];
    }
  }

  return [];
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutSector(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const outerStart = polarToCartesian(cx, cy, outerR, endAngle);
  const outerEnd = polarToCartesian(cx, cy, outerR, startAngle);
  const innerStart = polarToCartesian(cx, cy, innerR, endAngle);
  const innerEnd = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    outerStart.x.toFixed(2),
    outerStart.y.toFixed(2),
    'A',
    outerR,
    outerR,
    0,
    largeArcFlag,
    0,
    outerEnd.x.toFixed(2),
    outerEnd.y.toFixed(2),
    'L',
    innerEnd.x.toFixed(2),
    innerEnd.y.toFixed(2),
    'A',
    innerR,
    innerR,
    0,
    largeArcFlag,
    1,
    innerStart.x.toFixed(2),
    innerStart.y.toFixed(2),
    'Z',
  ].join(' ');
}

const PieChartBrandLogo: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="pieLogoCrimson" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FB7185" />
        <stop offset="100%" stopColor="#BE123C" />
      </linearGradient>
      <linearGradient id="pieLogoRose" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFE4E6" />
        <stop offset="100%" stopColor="#FDA4AF" />
      </linearGradient>
    </defs>
    <circle cx="12" cy="12" r="9.5" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <path
      d="M12 2.5A9.5 9.5 0 1 1 3.77 16.75L7.88 14.38A4.75 4.75 0 1 0 12 7.25V2.5Z"
      fill="url(#pieLogoCrimson)"
    />
    <path
      d="M11 2.55V7.3A4.75 4.75 0 0 0 7.12 13.7L3.02 16.05A9.5 9.5 0 0 1 11 2.55Z"
      fill="url(#pieLogoRose)"
    />
    <circle cx="12" cy="12" r="3.4" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.35)" strokeWidth="0.9" />
  </svg>
);

interface GenderPieChartProps {
  persenPa: number;
  persenPi: number;
  totalPa: number;
  totalPi: number;
  size?: number;
}

const GenderPieChart: React.FC<GenderPieChartProps> = ({
  persenPa,
  persenPi,
  totalPa,
  totalPi,
  size = 76,
}) => {
  const [hovered, setHovered] = useState<'Pa' | 'Pi' | null>(null);
  const total = totalPa + totalPi;
  const cx = 50;
  const cy = 50;
  const outerR = 45;
  const innerR = 27;
  const paAngle = total > 0 ? (totalPa / total) * 360 : 0;

  const centerMain =
    hovered === 'Pa'
      ? `${persenPa}%`
      : hovered === 'Pi'
        ? `${persenPi}%`
        : size >= 110
          ? `${total}`
          : `${persenPa}%`;

  const centerSub =
    hovered === 'Pa'
      ? 'Putra'
      : hovered === 'Pi'
        ? 'Putri'
        : size >= 110
          ? 'Anggota'
          : 'Pa';

  const uid = React.useId().replace(/:/g, '');
  const gradPaId = `donut-pa-${uid}`;
  const gradPiId = `donut-pi-${uid}`;

  return (
    <div className="relative shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        className="overflow-visible drop-shadow-[0_6px_14px_rgba(128,0,32,0.35)]"
        role="img"
        aria-label={`Diagram donat Putra ${persenPa}% dan Putri ${persenPi}%`}
      >
        <defs>
          <linearGradient id={gradPaId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
          <linearGradient id={gradPiId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF1F2" />
            <stop offset="100%" stopColor="#FB7185" />
          </linearGradient>
        </defs>

        {/* Outer subtle glass halo ring */}
        <circle
          cx={cx}
          cy={cy}
          r={outerR + 2}
          fill="none"
          stroke="rgba(255, 228, 236, 0.16)"
          strokeWidth="1.2"
        />

        {total === 0 ? (
          <circle
            cx={cx}
            cy={cy}
            r={(outerR + innerR) / 2}
            fill="none"
            stroke="#3D1A26"
            strokeWidth={outerR - innerR}
          />
        ) : totalPa === total ? (
          <path
            d={`${describeDonutSector(cx, cy, outerR, innerR, 0, 180)} ${describeDonutSector(cx, cy, outerR, innerR, 180, 359.99)}`}
            fill={`url(#${gradPaId})`}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1"
            onMouseEnter={() => setHovered('Pa')}
            onMouseLeave={() => setHovered(null)}
          >
            <title>{`Putra (Pa): ${persenPa}% (${totalPa} anggota)`}</title>
          </path>
        ) : totalPi === total ? (
          <path
            d={`${describeDonutSector(cx, cy, outerR, innerR, 0, 180)} ${describeDonutSector(cx, cy, outerR, innerR, 180, 359.99)}`}
            fill={`url(#${gradPiId})`}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1"
            onMouseEnter={() => setHovered('Pi')}
            onMouseLeave={() => setHovered(null)}
          >
            <title>{`Putri (Pi): ${persenPi}% (${totalPi} anggota)`}</title>
          </path>
        ) : (
          <>
            <path
              d={describeDonutSector(cx, cy, hovered === 'Pa' ? outerR + 2 : outerR, innerR, 0, paAngle)}
              fill={`url(#${gradPaId})`}
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1.4"
              className="transition-all duration-150 cursor-pointer"
              onMouseEnter={() => setHovered('Pa')}
              onMouseLeave={() => setHovered(null)}
            >
              <title>{`Putra (Pa): ${persenPa}% (${totalPa} anggota)`}</title>
            </path>
            <path
              d={describeDonutSector(cx, cy, hovered === 'Pi' ? outerR + 2 : outerR, innerR, paAngle, 360)}
              fill={`url(#${gradPiId})`}
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1.4"
              className="transition-all duration-150 cursor-pointer"
              onMouseEnter={() => setHovered('Pi')}
              onMouseLeave={() => setHovered(null)}
            >
              <title>{`Putri (Pi): ${persenPi}% (${totalPi} anggota)`}</title>
            </path>
          </>
        )}

        {/* Inner glass ring */}
        <circle
          cx={cx}
          cy={cy}
          r={innerR - 2}
          fill="rgba(255, 255, 255, 0.04)"
          stroke="rgba(255, 228, 236, 0.16)"
          strokeWidth="1"
        />
      </svg>

      {/* Center Tabular Readout */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span
          className={`font-bold text-white tabular-nums ${
            size >= 110 ? 'text-xl' : 'text-[11px]'
          }`}
        >
          {centerMain}
        </span>
        <span
          className={`text-[#B894A1] font-medium mt-0.5 ${
            size >= 110 ? 'text-[11px]' : 'text-[8px]'
          }`}
        >
          {centerSub}
        </span>
      </div>
    </div>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  activeSubmenu,
  data,
  onNavigate,
  onSync,
}) => {
  const pengurusAktif = data.pengurus.filter((p) => p.status === 'Aktif');
  const anggotaAktif = data.anggota.filter((a) => a.status === 'Aktif');
  const ambalanList = data.organisasi.filter((o) => o.jenis.includes('Ambalan'));
  const ambalanPaCount = ambalanList.filter((o) => o.jenis === 'Ambalan (Pa)').length;
  const ambalanPiCount = ambalanList.filter((o) => o.jenis === 'Ambalan (Pi)').length;
  const ambalanAnggotaTotal = ambalanList.reduce((sum, o) => sum + Number(o.jumlahAnggota || 0), 0);

  const sakaSakoList = data.organisasi.filter(
    (o) => o.jenis === 'Satuan Karya (Saka)' || o.jenis === 'Satuan Komunitas (Sako)'
  );
  const sakaCount = sakaSakoList.filter((o) => o.jenis === 'Satuan Karya (Saka)').length;
  const sakoCount = sakaSakoList.filter((o) => o.jenis === 'Satuan Komunitas (Sako)').length;
  const dewanKerjaCount = data.organisasi.filter((o) => o.jenis === 'Dewan Kerja Ranting').length;

  const totalPa = data.anggota.filter((a) => a.gender === 'Pa').length;
  const totalPi = data.anggota.filter((a) => a.gender === 'Pi').length;
  const totalAnggota = totalPa + totalPi;
  const persenPa = totalAnggota > 0 ? Math.round((totalPa / totalAnggota) * 100) : 0;
  const persenPi = totalAnggota > 0 ? 100 - persenPa : 0;

  const pengurusPa = data.pengurus.filter((p) => p.gender === 'Pa').length;
  const pengurusPi = data.pengurus.filter((p) => p.gender === 'Pi').length;

  const today = new Date();
  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());
  const [calendarMonth, setCalendarMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const agendaDateMap = useMemo(() => {
    const map = new Map<string, Agenda[]>();
    for (const ev of data.agenda) {
      const keys = parseAgendaDateKeys(ev.tanggal);
      for (const key of keys) {
        const list = map.get(key) ?? [];
        if (!list.some((item) => item.id === ev.id)) {
          list.push(ev);
        }
        map.set(key, list);
      }
    }
    return map;
  }, [data.agenda]);

  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

    const cells: {
      dateKey: string;
      day: number;
      inCurrentMonth: boolean;
      events: Agenda[];
    }[] = [];

    for (let i = 0; i < totalCells; i += 1) {
      let cellYear = year;
      let cellMonth = month;
      let dayNum = 1;
      let inCurrentMonth = true;

      if (i < firstWeekday) {
        inCurrentMonth = false;
        dayNum = daysInPrevMonth - (firstWeekday - 1 - i);
        cellMonth = month - 1;
        if (cellMonth < 0) {
          cellMonth = 11;
          cellYear -= 1;
        }
      } else if (i >= firstWeekday + daysInMonth) {
        inCurrentMonth = false;
        dayNum = i - (firstWeekday + daysInMonth) + 1;
        cellMonth = month + 1;
        if (cellMonth > 11) {
          cellMonth = 0;
          cellYear += 1;
        }
      } else {
        dayNum = i - firstWeekday + 1;
      }

      const dateKey = toDateKey(cellYear, cellMonth, dayNum);
      cells.push({
        dateKey,
        day: dayNum,
        inCurrentMonth,
        events: agendaDateMap.get(dateKey) ?? [],
      });
    }

    return cells;
  }, [calendarMonth, agendaDateMap]);

  const activeMonthPrefix = `${calendarMonth.getFullYear()}-${String(
    calendarMonth.getMonth() + 1
  ).padStart(2, '0')}-`;

  const agendaCountInMonth = useMemo(
    () =>
      data.agenda.filter((ev) =>
        parseAgendaDateKeys(ev.tanggal).some((k) => k.startsWith(activeMonthPrefix))
      ).length,
    [data.agenda, activeMonthPrefix]
  );

  const displayedAgendas = useMemo(() => {
    if (!selectedDateKey) return data.agenda;
    return agendaDateMap.get(selectedDateKey) ?? [];
  }, [data.agenda, agendaDateMap, selectedDateKey]);

  const checkedInCount = data.pesertaAgenda.filter((p) => p.checkin).length;

  const handleJumpToAgenda = (ev: Agenda) => {
    const keys = parseAgendaDateKeys(ev.tanggal);
    if (keys.length === 0) return;
    const [y, m] = keys[0].split('-').map(Number);
    if (y && m) {
      setCalendarMonth(new Date(y, m - 1, 1));
      setSelectedDateKey(keys[0]);
    }
  };

  if (activeSubmenu === 'pengurus') {
    return (
      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#3D1A26] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Daftar Pengurus Aktif</h2>
            <p className="text-xs text-[#B894A1] mt-0.5 tabular-nums">
              {data.pengurus.length} pengurus · {pengurusPa} Putra · {pengurusPi} Putri
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('organisasi', 'ambacana')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-all"
          >
            <span>Kelola Organisasi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[#331520]">
          {data.pengurus.map((p) => (
            <div
              key={p.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#2A1019] transition-colors"
            >
              <div>
                <div className="font-semibold text-[#FAF2F5]">{p.nama}</div>
                <div className="text-xs text-[#B894A1] mt-0.5">
                  {p.jabatan} · {p.unit}
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#B894A1] tabular-nums">
                <span className="font-mono text-[#E5CDD5]">{p.nta}</span>
                <span>{p.gender}</span>
                <span>Bakti {p.masaBakti}</span>
                <span
                  className={`font-semibold ${
                    p.status === 'Aktif' ? 'text-emerald-400' : 'text-[#9C7683]'
                  }`}
                >
                  {p.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeSubmenu === 'ambalan' || activeSubmenu === 'saka-sako') {
    const list = activeSubmenu === 'ambalan' ? ambalanList : sakaSakoList;
    const title =
      activeSubmenu === 'ambalan'
        ? 'Unit Ambalan (Penegak Putra & Putri)'
        : 'Satuan Karya (Saka) & Satuan Komunitas (Sako)';

    return (
      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#3D1A26] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">{title}</h2>
            <p className="text-xs text-[#B894A1] mt-0.5 tabular-nums">
              {list.length} satuan organisasi aktif
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onNavigate('organisasi', activeSubmenu === 'ambalan' ? 'ambalan-racana' : 'ambacana')
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-all"
          >
            <span>Buka Organisasi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[#331520]">
          {list.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#B894A1]">
              Belum ada satuan terdaftar pada kategori ini.
            </div>
          ) : (
            list.map((org) => (
              <div
                key={org.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#2A1019] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {org.logo ? (
                    <img
                      src={org.logo}
                      alt={`Logo ${org.nama}`}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover border border-[#4E2231] shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-[#2D101B] border border-[#4E2231] flex items-center justify-center text-xs font-bold text-rose-200 shrink-0">
                      {getInitials(org.nama)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-amber-400">
                      {org.kode} · {org.jenis}
                    </div>
                    <div className="font-semibold text-white mt-0.5 truncate">{org.nama}</div>
                    <div className="text-xs text-[#B894A1] mt-0.5 truncate">
                      Pangkalan: {org.pangkalan} · Pembina: {org.pembina}
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="text-lg font-bold text-white">{org.jumlahAnggota}</div>
                  <div className="text-xs text-[#B894A1]">Anggota</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (activeSubmenu === 'presentase-papi') {
    const tingkatanList = ['Calon', 'Bantara', 'Laksana', 'Garuda'] as const;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#A61C3C]/45 to-[#4C0519]/45 border border-rose-300/30 flex items-center justify-center shrink-0">
              <PieChartBrandLogo className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-white">Komposisi Anggota Putra (Pa) & Putri (Pi)</h2>
              <p className="text-xs text-[#B894A1] mt-0.5 tabular-nums">
                Dihitung dari {totalAnggota} anggota terdaftar di Keanggotaan
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
            <GenderPieChart
              persenPa={persenPa}
              persenPi={persenPi}
              totalPa={totalPa}
              totalPi={totalPi}
              size={140}
            />

            <div className="flex-1 w-full space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-2 font-medium text-[#F8EEF1]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#9F1239]" aria-hidden="true" />
                    <span>Putra (Pa)</span>
                  </span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {totalPa} anggota ({persenPa}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-[#331520] rounded-sm overflow-hidden">
                  <div style={{ width: `${persenPa}%` }} className="h-full bg-[#9F1239]" />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-2 font-medium text-[#F8EEF1]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#FDA4AF]" aria-hidden="true" />
                    <span>Putri (Pi)</span>
                  </span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {totalPi} anggota ({persenPi}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-[#331520] rounded-sm overflow-hidden">
                  <div style={{ width: `${persenPi}%` }} className="h-full bg-[#FDA4AF]" />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#3D1A26] flex items-center justify-between text-xs text-[#B894A1]">
            <span>
              Rasio Pengurus: {pengurusPa} Pa · {pengurusPi} Pi
            </span>
            <button
              type="button"
              onClick={() => onNavigate('organisasi', 'kelola-anggota')}
              className="text-rose-300 hover:text-rose-200 font-medium"
            >
              Kelola Anggota →
            </button>
          </div>
        </div>

        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 space-y-4">
          <div>
            <h2 className="font-semibold text-white">Sebaran Tingkatan SKU Anggota</h2>
            <p className="text-xs text-[#B894A1] mt-0.5">
              Perbandingan Putra dan Putri per tingkat kecakapan umum
            </p>
          </div>

          <div className="divide-y divide-[#331520]">
            {tingkatanList.map((t) => {
              const pa = data.anggota.filter((a) => a.tingkatan === t && a.gender === 'Pa').length;
              const pi = data.anggota.filter((a) => a.tingkatan === t && a.gender === 'Pi').length;
              return (
                <div key={t} className="py-3 flex items-center justify-between text-sm">
                  <span className="font-medium text-[#F8EEF1]">{t}</span>
                  <div className="flex items-center gap-4 text-xs tabular-nums">
                    <span className="text-[#B894A1]">Pa: {pa}</span>
                    <span className="text-[#B894A1]">Pi: {pi}</span>
                    <span className="font-semibold text-white">Total: {pa + pi}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Hero Banner */}
      <section
        className="relative overflow-hidden rounded-xl border border-white/20 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_14px_34px_-12px_rgba(88,9,31,0.55)] px-6 py-6 sm:px-7 sm:py-7 flex items-center justify-between gap-6"
        style={{
          background:
            'linear-gradient(110deg, rgba(128, 0, 32, 0.82) 0%, rgba(88, 9, 31, 0.76) 55%, rgba(45, 4, 16, 0.80) 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute -right-12 -top-16 w-64 h-64 rounded-full bg-white/[0.05]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute right-10 -bottom-24 w-56 h-56 rounded-full bg-white/[0.04]"
          aria-hidden="true"
        />

        <div className="relative z-10 space-y-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {getGreeting()}, {getShortAdminName(data.pengaturanAgenda.namaAdmin)}!
            </h2>
            <p className="text-xs sm:text-sm text-rose-100/80 mt-1">{formatIndonesianDate()}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <span className="px-3 py-1 rounded-md bg-white/12 border border-white/15 text-xs font-medium text-white">
              {data.pengaturanAgenda.jabatanAdmin}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('agenda', 'pengaturan')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-medium text-white transition-colors"
            >
              <span>Lihat Profil</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative z-10 hidden sm:flex items-center justify-center w-14 h-14 rounded-full bg-black/25 border-2 border-white/25 text-white font-bold text-base shrink-0">
          {getInitials(data.pengaturanAgenda.namaAdmin)}
        </div>
      </section>

      {/* 4-Column KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Kalkulasi Data Anggota */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#800020]/30 border border-[#B91C4A]/35 flex items-center justify-center text-rose-300 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <span className="text-xs font-medium text-[#E5CDD5]">Data Anggota</span>
            </div>
            <div className="mt-4 text-3xl font-bold text-white tabular-nums tracking-tight">
              {totalAnggota}
            </div>
            <div className="mt-1 text-xs text-[#B894A1] tabular-nums">
              {anggotaAktif.length} aktif · {totalPa} Pa · {totalPi} Pi
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#331520]">
            <button
              type="button"
              onClick={() => onNavigate('organisasi', 'kelola-anggota')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 transition-colors"
            >
              <span>Lihat detail</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 2. Kalkulasi Data Pengurus */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-300 shrink-0">
                <Briefcase className="w-4 h-4" />
              </div>
              <span className="text-xs font-medium text-[#E5CDD5]">Data Pengurus</span>
            </div>
            <div className="mt-4 text-3xl font-bold text-white tabular-nums tracking-tight">
              {data.pengurus.length}
            </div>
            <div className="mt-1 text-xs text-[#B894A1] tabular-nums">
              {pengurusAktif.length} aktif · {pengurusPa} Pa · {pengurusPi} Pi
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#331520]">
            <button
              type="button"
              onClick={() => onNavigate('dashboard', 'pengurus')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 transition-colors"
            >
              <span>Lihat detail</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 3. Kalkulasi Data Organisasi */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-300 shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <span className="text-xs font-medium text-[#E5CDD5]">Data Organisasi</span>
            </div>
            <div className="mt-4 text-3xl font-bold text-white tabular-nums tracking-tight">
              {data.organisasi.length}
            </div>
            <div className="mt-1 text-xs text-[#B894A1] tabular-nums">
              {ambalanList.length} Ambalan · {sakaSakoList.length} Saka/Sako
              {dewanKerjaCount > 0 ? ` · ${dewanKerjaCount} DKR` : ''}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#331520]">
            <button
              type="button"
              onClick={() => onNavigate('organisasi', 'ambalan-racana')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 transition-colors"
            >
              <span>Lihat detail</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4. Chart Pie Persentase Putra / Putri */}
        <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#A61C3C]/45 to-[#4C0519]/45 border border-rose-300/30 flex items-center justify-center shrink-0">
                <PieChartBrandLogo className="w-4 h-4" />
              </div>
              <span className="text-xs font-medium text-[#E5CDD5]">Persentase Putra / Putri</span>
            </div>

            <div className="mt-3.5 flex items-center gap-4">
              <GenderPieChart
                persenPa={persenPa}
                persenPi={persenPi}
                totalPa={totalPa}
                totalPi={totalPi}
                size={76}
              />

              <div className="min-w-0 flex-1 space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#DFC7CF]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#9F1239] shrink-0" aria-hidden="true" />
                    <span>Putra</span>
                  </span>
                  <span className="font-semibold text-white">
                    {persenPa}% <span className="text-[#B894A1] font-normal">({totalPa})</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#DFC7CF]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#FDA4AF] shrink-0" aria-hidden="true" />
                    <span>Putri</span>
                  </span>
                  <span className="font-semibold text-white">
                    {persenPi}% <span className="text-[#B894A1] font-normal">({totalPi})</span>
                  </span>
                </div>

                <div className="text-[11px] text-[#B894A1] pt-0.5">
                  Total {totalAnggota} anggota
                </div>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#331520]">
            <button
              type="button"
              onClick={() => onNavigate('dashboard', 'presentase-papi')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 transition-colors"
            >
              <span>Lihat detail</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Kalender Kegiatan & Rincian Agenda */}
      <section className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Kolom Kiri: Kalender Bulanan */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#16070C] rounded-xl border border-[#331520] p-4 sm:p-5 space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#800020]/45 to-[#4C0519]/55 border border-rose-500/35 flex items-center justify-center text-rose-200 shrink-0">
                    <CalendarDays className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {INDONESIAN_MONTHS[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
                    </h3>
                    <p className="text-xs text-[#B894A1] tabular-nums">
                      {agendaCountInMonth} kegiatan di bulan ini
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                      )
                    }
                    className="p-1.5 rounded-lg bg-[#230C15] border border-[#3D1A26] text-[#DFC7CF] hover:bg-[#2F111C] hover:text-white transition-colors"
                    aria-label="Bulan sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                      setSelectedDateKey(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#230C15] border border-[#3D1A26] text-[11px] font-medium text-[#E5CDD5] hover:bg-[#2F111C] hover:text-white transition-colors whitespace-nowrap"
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                      )
                    }
                    className="p-1.5 rounded-lg bg-[#230C15] border border-[#3D1A26] text-[#DFC7CF] hover:bg-[#2F111C] hover:text-white transition-colors"
                    aria-label="Bulan berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Header Hari */}
              <div className="grid grid-cols-7 gap-1 pt-1">
                {WEEKDAY_SHORT.map((dayName) => (
                  <div
                    key={dayName}
                    className="text-center text-[11px] font-semibold text-[#9C7683] uppercase tracking-wider py-1"
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* Grid Tanggal */}
              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell) => {
                  const isToday = cell.dateKey === todayKey;
                  const isSelected = cell.dateKey === selectedDateKey;
                  const hasEvents = cell.events.length > 0;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => {
                        if (!cell.inCurrentMonth) {
                          const [y, m] = cell.dateKey.split('-').map(Number);
                          if (y && m) {
                            setCalendarMonth(new Date(y, m - 1, 1));
                          }
                        }
                        setSelectedDateKey((prev) =>
                          prev === cell.dateKey ? null : cell.dateKey
                        );
                      }}
                      title={
                        hasEvents
                          ? `${formatDateKeyIndonesian(cell.dateKey)}: ${cell.events
                              .map((e) => e.nama)
                              .join(', ')}`
                          : formatDateKeyIndonesian(cell.dateKey)
                      }
                      className={`relative h-9 w-9 sm:h-10 sm:w-10 mx-auto rounded-full border text-xs font-medium tabular-nums flex flex-col items-center justify-center transition-all ${
                        isSelected
                          ? 'bg-gradient-to-br from-[#800020] to-[#4C0519] border-rose-400/70 text-white font-semibold shadow-[0_4px_16px_rgba(128,0,32,0.45)] scale-105'
                          : hasEvents && cell.inCurrentMonth
                          ? 'bg-[#2D101B]/80 border-[#7A233E]/60 text-rose-100 hover:bg-[#3A1523] backdrop-blur-md'
                          : hasEvents
                          ? 'bg-[#220B13]/60 border-[#4E2231]/50 text-[#C89AA9] hover:bg-[#2D101B]'
                          : isToday
                          ? 'bg-[#230C15]/80 border-amber-400/70 text-amber-300 font-semibold shadow-sm hover:bg-[#2D101B]'
                          : cell.inCurrentMonth
                          ? 'bg-transparent border-transparent text-[#E5CDD5] hover:bg-[#250D16]/80 hover:border-[#3D1A26]/50'
                          : 'bg-transparent border-transparent text-[#5E3A47] hover:bg-[#1E0A11]'
                      }`}
                    >
                      <span>{cell.day}</span>
                      {hasEvents && (
                        <span
                          className={`absolute bottom-1 w-1 h-1 rounded-full ${
                            isSelected ? 'bg-amber-300' : 'bg-rose-400'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Legenda Kalender */}
            <div className="pt-3 border-t border-[#331520] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#B894A1]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-400" aria-hidden="true" />
                  <span>Ada agenda</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm border border-amber-400/70"
                    aria-hidden="true"
                  />
                  <span>Hari ini</span>
                </span>
              </div>
              {selectedDateKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(null)}
                  className="text-rose-300 hover:text-rose-200 font-medium"
                >
                  Reset pilihan
                </button>
              )}
            </div>
          </div>

          {/* Kolom Kanan: Rincian Agenda */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Rincian Agenda Kegiatan</h3>
                  <p className="text-xs text-[#B894A1] mt-0.5 tabular-nums">
                    {selectedDateKey
                      ? `Filter tanggal: ${formatDateKeyIndonesian(selectedDateKey)} (${displayedAgendas.length} kegiatan)`
                      : `${data.agenda.length} agenda terdaftar · Klik tanggal di kalender untuk menyaring`}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {selectedDateKey && (
                    <button
                      type="button"
                      onClick={() => setSelectedDateKey(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2A1019] border border-[#4E2231] text-xs font-medium text-[#FAF2F5] hover:bg-[#361320] transition-colors whitespace-nowrap"
                    >
                      Semua Agenda
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSync}
                    className="p-2 rounded-lg text-[#C8A6B1] hover:bg-[#2C101A] hover:text-white transition-colors"
                    aria-label="Muat ulang agenda"
                    title="Muat ulang data"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('agenda', 'daftar-acara')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-all whitespace-nowrap"
                  >
                    <span>Kelola Agenda</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {displayedAgendas.length === 0 ? (
                <div className="bg-[#16070C] rounded-xl border border-[#331520] p-6 text-center space-y-3">
                  <div className="text-sm font-medium text-[#FAF2F5]">
                    {selectedDateKey
                      ? `Tidak ada agenda pada ${formatDateKeyIndonesian(selectedDateKey)}`
                      : 'Belum ada agenda kegiatan terdaftar'}
                  </div>
                  <p className="text-xs text-[#B894A1]">
                    Pilih tanggal bertanda titik merah muda di kalender atau kelola jadwal baru pada menu Agenda.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    {selectedDateKey && (
                      <button
                        type="button"
                        onClick={() => setSelectedDateKey(null)}
                        className="px-3 py-1.5 rounded-lg bg-[#2A1019] border border-[#4E2231] text-xs font-medium text-[#FAF2F5] hover:bg-[#361320] transition-colors"
                      >
                        Tampilkan Semua Agenda
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('agenda', 'daftar-acara')}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-all"
                    >
                      Tambah Agenda Baru
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedAgendas.map((ev) => {
                    const pct = ev.kuota > 0 ? Math.min(100, Math.round((ev.terdaftar / ev.kuota) * 100)) : 0;
                    const evKeys = parseAgendaDateKeys(ev.tanggal);
                    const isHighlightedInMonth = evKeys.some((k) =>
                      k.startsWith(activeMonthPrefix)
                    );
                    const statusTone =
                      ev.status === 'Pendaftaran Dibuka'
                        ? 'text-emerald-400'
                        : ev.status === 'Selesai'
                        ? 'text-[#9C7683]'
                        : 'text-amber-300';

                    return (
                      <div
                        key={ev.id}
                        className={`bg-[#16070C] rounded-xl border p-4 space-y-3 transition-colors ${
                          isHighlightedInMonth || selectedDateKey
                            ? 'border-[#6E223A]'
                            : 'border-[#331520] hover:border-[#4E2231]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className={`font-semibold ${statusTone}`}>{ev.status}</span>
                              {ev.waktu && (
                                <>
                                  <span className="text-[#5E3A47]">·</span>
                                  <span className="font-mono text-amber-400">{ev.waktu}</span>
                                </>
                              )}
                            </div>
                            <h4 className="text-sm font-semibold text-white leading-snug">
                              {ev.nama}
                            </h4>
                          </div>

                          <div className="text-right tabular-nums shrink-0">
                            <div className="text-sm font-bold text-white">{pct}%</div>
                            <div className="text-[11px] text-[#B894A1]">Terisi</div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#DFC7CF]">
                          <button
                            type="button"
                            onClick={() => handleJumpToAgenda(ev)}
                            className="inline-flex items-center gap-1.5 text-rose-300 hover:text-rose-200 transition-colors"
                            title="Fokus tanggal ini di kalender"
                          >
                            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                            <span>{ev.tanggal}</span>
                          </button>
                          <span className="inline-flex items-center gap-1.5 text-[#B894A1]">
                            <MapPin className="w-3.5 h-3.5 shrink-0 text-[#9C7683]" />
                            <span>{ev.lokasi}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[#B894A1] tabular-nums">
                            <Users className="w-3.5 h-3.5 shrink-0 text-[#9C7683]" />
                            <span>
                              {ev.terdaftar}/{ev.kuota} peserta
                            </span>
                          </span>
                        </div>

                        {ev.catatan && (
                          <p className="text-xs text-[#B894A1] leading-relaxed">{ev.catatan}</p>
                        )}

                        <div className="w-full h-1.5 bg-[#331520] rounded-sm overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full bg-gradient-to-r from-[#C81E4B] to-[#6B0F2B]"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => handleJumpToAgenda(ev)}
                            className="text-[#B894A1] hover:text-white transition-colors"
                          >
                            Sorot di kalender
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate('agenda', 'peserta-kegiatan')}
                            className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 font-medium transition-colors"
                          >
                            <span>Peserta & QR</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#331520] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#B894A1] tabular-nums">
                {checkedInCount} dari {data.pesertaAgenda.length} peserta sudah cek-in QR
              </span>
              <button
                type="button"
                onClick={() => onNavigate('agenda', 'daftar-acara')}
                className="inline-flex items-center gap-1.5 font-medium text-rose-300 hover:text-rose-200 transition-colors"
              >
                <span>Lihat semua jadwal & QR</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Aktivitas Terbaru */}
      <section className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#331520] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-[#B894A1]" />
            <h3 className="text-sm font-semibold text-white">Aktivitas Terbaru</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('agenda', 'peserta-kegiatan')}
            className="text-xs font-medium text-rose-300 hover:text-rose-200"
          >
            Semua aktivitas →
          </button>
        </div>

        <div className="divide-y divide-[#331520] text-xs sm:text-sm">
          {data.pesertaAgenda
            .filter((p) => p.checkin)
            .slice(0, 3)
            .map((p) => (
              <div key={`act-${p.id}`} className="px-6 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <span className="font-medium text-[#FAF2F5]">{p.nama}</span>
                  <span className="text-[#B894A1]"> melakukan cek-in QR pada {p.acara}</span>
                </div>
                <span className="font-mono text-xs text-emerald-400 tabular-nums shrink-0">
                  {p.waktuCheckin}
                </span>
              </div>
            ))}

          {data.agenda.slice(0, 2).map((ev) => (
            <div key={`ev-${ev.id}`} className="px-6 py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="font-medium text-[#FAF2F5]">{ev.nama}</span>
                <span className="text-[#B894A1]"> · {ev.lokasi}</span>
              </div>
              <span className="font-mono text-xs text-[#B894A1] tabular-nums shrink-0">
                {ev.terdaftar}/{ev.kuota} peserta
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
