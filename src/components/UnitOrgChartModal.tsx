import React, { useMemo, useState } from 'react';
import { Award, Printer, Users, X } from 'lucide-react';
import {
  AhliJawatan,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import {
  findUnitKategori,
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';
import { PrintReportHeader } from './PrintReportHeader';

interface UnitOrgChartModalProps {
  isOpen: boolean;
  onClose: () => void;
  ahli: AhliJawatan[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  initialMainUnit?: 'Semua' | KategoriUnit;
  initialSubUnit?: string;
}

type RoleBucketKey =
  | 'pengerusi'
  | 'naibPengerusi'
  | 'setiausaha'
  | 'bendahari'
  | 'penSetiausaha'
  | 'penBendahari'
  | 'ajk';

interface RoleNode {
  studentId: string;
  noIc: string;
  name: string;
  tahun: string;
  kelas: string;
  jawatan: string;
  unit: string;
  skorJawatan: number;
}

interface UnitChartData {
  unitName: string;
  kategori: KategoriUnit;
  totalMembers: number;
  totalAjk: number;
  buckets: Record<RoleBucketKey, RoleNode[]>;
}

function classifyAjkBucket(jawatanRaw?: string | null): RoleBucketKey | null {
  const norm = String(jawatanRaw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!norm || norm === '-' || norm === 'ahli aktif' || norm === 'ahli biasa') {
    return null;
  }
  if (norm === 'pengerusi') return 'pengerusi';
  if (norm === 'naib pengerusi' || norm === 'timbalan pengerusi') return 'naibPengerusi';
  if (norm === 'penolong setiausaha' || norm === 'pen. setiausaha') return 'penSetiausaha';
  if (norm === 'setiausaha') return 'setiausaha';
  if (norm === 'penolong bendahari' || norm === 'pen. bendahari') return 'penBendahari';
  if (norm === 'bendahari') return 'bendahari';
  if (norm === 'ajk' || norm === 'ahli jawatankuasa') return 'ajk';
  if (norm.includes('naib pengerusi') || norm.includes('timbalan pengerusi')) {
    return 'naibPengerusi';
  }
  if (norm.includes('pengerusi')) return 'pengerusi';
  if (norm.includes('penolong setiausaha') || norm.includes('pen. setiausaha')) {
    return 'penSetiausaha';
  }
  if (norm.includes('setiausaha')) return 'setiausaha';
  if (norm.includes('penolong bendahari') || norm.includes('pen. bendahari')) {
    return 'penBendahari';
  }
  if (norm.includes('bendahari')) return 'bendahari';
  if (norm.includes('ajk') || norm.includes('ahli jawatankuasa')) return 'ajk';
  return null;
}

const ROLE_CARD_STYLES: Record<
  RoleBucketKey,
  { title: string; headerClass: string; borderClass: string; bodyClass: string; labelClass: string }
> = {
  pengerusi: {
    title: 'PENGERUSI',
    headerClass: 'bg-[#0F3D5E] text-white',
    borderClass: 'border-2 border-[#0F3D5E] ring-2 ring-amber-400/70 print:ring-1',
    bodyClass: 'bg-gradient-to-b from-slate-50 to-white',
    labelClass: 'text-amber-300',
  },
  naibPengerusi: {
    title: 'NAIB PENGERUSI',
    headerClass: 'bg-[#1B537B] text-white',
    borderClass: 'border border-[#1B537B]',
    bodyClass: 'bg-white',
    labelClass: 'text-sky-200',
  },
  setiausaha: {
    title: 'SETIAUSAHA',
    headerClass: 'bg-slate-800 text-white',
    borderClass: 'border border-slate-700',
    bodyClass: 'bg-white',
    labelClass: 'text-slate-300',
  },
  bendahari: {
    title: 'BENDAHARI',
    headerClass: 'bg-slate-800 text-white',
    borderClass: 'border border-slate-700',
    bodyClass: 'bg-white',
    labelClass: 'text-slate-300',
  },
  penSetiausaha: {
    title: 'PENOLONG SETIAUSAHA',
    headerClass: 'bg-slate-100 text-slate-800 border-b border-slate-300',
    borderClass: 'border border-slate-300',
    bodyClass: 'bg-white',
    labelClass: 'text-slate-500',
  },
  penBendahari: {
    title: 'PENOLONG BENDAHARI',
    headerClass: 'bg-slate-100 text-slate-800 border-b border-slate-300',
    borderClass: 'border border-slate-300',
    bodyClass: 'bg-white',
    labelClass: 'text-slate-500',
  },
  ajk: {
    title: 'AJK',
    headerClass: 'bg-amber-50 text-amber-950 border-b border-amber-200 print:bg-amber-50',
    borderClass: 'border border-amber-300/90',
    bodyClass: 'bg-white',
    labelClass: 'text-amber-700',
  },
};

function OrgStudentCard({
  node,
  bucket,
  compact = false,
}: {
  node: RoleNode;
  bucket: RoleBucketKey;
  compact?: boolean;
}) {
  const style = ROLE_CARD_STYLES[bucket];
  const kelasDisplay = [node.tahun, node.kelas].filter((x) => x && x !== '-').join(' · ');
  const displayIc = node.noIc || node.studentId || '-';

  return (
    <div
      className={`rounded-lg overflow-hidden shadow-sm print:shadow-none break-inside-avoid ${style.borderClass} ${style.bodyClass} ${
        compact ? 'w-full' : 'w-full max-w-[270px] min-w-[205px]'
      }`}
    >
      <div
        className={`px-3 py-1.5 text-center text-[10px] font-bold tracking-[0.09em] uppercase ${style.headerClass}`}
      >
        {style.title}
      </div>
      <div className={`${compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5'} text-center space-y-1`}>
        <p
          className={`font-bold text-slate-900 leading-snug break-words ${
            bucket === 'pengerusi'
              ? 'text-xs sm:text-[13px] print:text-[11px]'
              : compact
                ? 'text-[11px] print:text-[9.5px]'
                : 'text-xs print:text-[10.5px]'
          }`}
        >
          {node.name}
        </p>
        <div className="pt-1 border-t border-slate-100 space-y-0.5">
          <p className="font-mono-tabular text-[10.5px] font-semibold text-slate-700 print:text-[9px]">
            No. IC: {displayIc}
          </p>
          <p className="text-[10.5px] text-slate-600 print:text-[9px]">
            {kelasDisplay || '—'}
          </p>
        </div>
      </div>
    </div>
  );
}

function EmptyRoleSlot({ bucket }: { bucket: RoleBucketKey }) {
  const style = ROLE_CARD_STYLES[bucket];
  return (
    <div className="w-full max-w-[270px] min-w-[205px] rounded-lg border border-dashed border-slate-300 bg-slate-50/70 overflow-hidden break-inside-avoid">
      <div className="px-3 py-1.5 text-center text-[10px] font-semibold tracking-[0.09em] uppercase bg-slate-100 text-slate-500 border-b border-dashed border-slate-300">
        {style.title}
      </div>
      <div className="px-3 py-3 text-center">
        <p className="text-[10.5px] italic text-slate-400">Belum dilantik</p>
      </div>
    </div>
  );
}

function UnitOrgChartTree({ data }: { data: UnitChartData }) {
  const { buckets } = data;
  const hasTier1 = buckets.pengerusi.length > 0;
  const hasTier2 = buckets.naibPengerusi.length > 0;
  const hasTier3 = buckets.setiausaha.length > 0 || buckets.bendahari.length > 0;
  const hasTier4 = buckets.penSetiausaha.length > 0 || buckets.penBendahari.length > 0;
  const hasTier5 = buckets.ajk.length > 0;

  return (
    <div className="flex flex-col items-center w-full py-2 print:py-1">
      {/* Tier 1: Pengerusi */}
      <div className="flex flex-wrap justify-center gap-3 w-full">
        {hasTier1 ? (
          buckets.pengerusi.map((n) => (
            <OrgStudentCard key={`${n.studentId}-${n.jawatan}`} node={n} bucket="pengerusi" />
          ))
        ) : (
          <EmptyRoleSlot bucket="pengerusi" />
        )}
      </div>

      {/* Vertical connector */}
      <div className="w-px h-5 bg-slate-400 print:h-4" />

      {/* Tier 2: Naib Pengerusi */}
      <div className="flex flex-wrap justify-center gap-3 w-full">
        {hasTier2 ? (
          buckets.naibPengerusi.map((n) => (
            <OrgStudentCard
              key={`${n.studentId}-${n.jawatan}`}
              node={n}
              bucket="naibPengerusi"
            />
          ))
        ) : (
          <EmptyRoleSlot bucket="naibPengerusi" />
        )}
      </div>

      {/* Tier 3: Setiausaha & Bendahari */}
      {(hasTier3 || hasTier4 || hasTier5) && (
        <>
          <div className="w-px h-5 bg-slate-400 print:h-4" />

          <div className="relative w-full max-w-2xl">
            {/* Horizontal branch bar */}
            <div className="hidden sm:block print:block absolute top-0 left-1/4 right-1/4 h-px bg-slate-400" />
            <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 sm:gap-6 print:gap-4 w-full">
              {/* Left: Setiausaha */}
              <div className="flex flex-col items-center">
                <div className="hidden sm:block print:block w-px h-4 bg-slate-400" />
                <div className="flex flex-col items-center gap-2 w-full">
                  {buckets.setiausaha.length > 0 ? (
                    buckets.setiausaha.map((n) => (
                      <OrgStudentCard
                        key={`${n.studentId}-${n.jawatan}`}
                        node={n}
                        bucket="setiausaha"
                      />
                    ))
                  ) : (
                    <EmptyRoleSlot bucket="setiausaha" />
                  )}
                </div>
                {/* Penolong Setiausaha directly below Setiausaha */}
                {buckets.penSetiausaha.length > 0 && (
                  <>
                    <div className="w-px h-4 bg-slate-300" />
                    <div className="flex flex-col items-center gap-2 w-full">
                      {buckets.penSetiausaha.map((n) => (
                        <OrgStudentCard
                          key={`${n.studentId}-${n.jawatan}`}
                          node={n}
                          bucket="penSetiausaha"
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Right: Bendahari */}
              <div className="flex flex-col items-center">
                <div className="hidden sm:block print:block w-px h-4 bg-slate-400" />
                <div className="flex flex-col items-center gap-2 w-full">
                  {buckets.bendahari.length > 0 ? (
                    buckets.bendahari.map((n) => (
                      <OrgStudentCard
                        key={`${n.studentId}-${n.jawatan}`}
                        node={n}
                        bucket="bendahari"
                      />
                    ))
                  ) : (
                    <EmptyRoleSlot bucket="bendahari" />
                  )}
                </div>
                {/* Penolong Bendahari directly below Bendahari */}
                {buckets.penBendahari.length > 0 && (
                  <>
                    <div className="w-px h-4 bg-slate-300" />
                    <div className="flex flex-col items-center gap-2 w-full">
                      {buckets.penBendahari.map((n) => (
                        <OrgStudentCard
                          key={`${n.studentId}-${n.jawatan}`}
                          node={n}
                          bucket="penBendahari"
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Tier 5: Ahli Jawatankuasa (AJK) */}
      {hasTier5 && (
        <>
          <div className="w-px h-5 bg-slate-400 print:h-4" />
          <div className="w-full pt-3 border-t-2 border-amber-400/80 rounded-t-sm">
            <div className="text-center mb-3 print:mb-2">
              <span className="inline-block px-3.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase text-amber-950 bg-amber-50 border border-amber-300 rounded-md">
                AHLI JAWATANKUASA ({buckets.ajk.length} MURID)
              </span>
            </div>
            <div
              className={`grid gap-3 print:gap-2 w-full ${
                buckets.ajk.length <= 2
                  ? 'grid-cols-1 sm:grid-cols-2 max-w-xl mx-auto print:grid-cols-2'
                  : buckets.ajk.length === 3
                    ? 'grid-cols-1 sm:grid-cols-3 max-w-3xl mx-auto print:grid-cols-3'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 print:grid-cols-3'
              }`}
            >
              {buckets.ajk.map((n) => (
                <OrgStudentCard
                  key={`${n.studentId}-${n.unit}-${n.jawatan}`}
                  node={n}
                  bucket="ajk"
                  compact
                />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export const UnitOrgChartModal: React.FC<UnitOrgChartModalProps> = ({
  isOpen,
  onClose,
  ahli,
  units,
  schoolProfile,
  initialMainUnit = 'Semua',
  initialSubUnit = 'Semua',
}) => {
  const [selectedMainUnit, setSelectedMainUnit] = useState<'Semua' | KategoriUnit>(
    initialMainUnit
  );
  const [selectedSubUnit, setSelectedSubUnit] = useState<string>(initialSubUnit);

  React.useEffect(() => {
    if (isOpen) {
      setSelectedMainUnit(initialMainUnit);
      setSelectedSubUnit(initialSubUnit || 'Semua');
    }
  }, [isOpen, initialMainUnit, initialSubUnit]);

  const filteredSubUnits = useMemo(() => {
    if (selectedMainUnit === 'Semua') return units;
    return units.filter((u) => u.type === selectedMainUnit);
  }, [units, selectedMainUnit]);

  const dedupedAhli = useMemo(() => {
    const zeroPrefixedTwelve = new Set<string>();
    for (const row of ahli) {
      const cand = normalizeStudentIc(row.noIc || row.studentId);
      if (/^0\d{11}$/.test(cand)) zeroPrefixedTwelve.add(cand);
    }
    const map = new Map<string, AhliJawatan>();
    for (const row of ahli) {
      const cleanNoIc = normalizeStudentIc(row.noIc);
      const cleanSid = normalizeStudentIc(row.studentId);
      let sid = cleanNoIc || cleanSid;
      if (/^\d{11}$/.test(sid) && zeroPrefixedTwelve.has(`0${sid}`)) {
        sid = `0${sid}`;
      }
      const normTahun = normalizeTahunLabel(row.tahun, row.kelas);
      const unitClean = String(row.unit || '').trim().replace(/\s+/g, ' ');
      if (!sid && row.name) {
        sid = `nonic_${row.name.trim().toLowerCase()}_${normTahun.toLowerCase()}_${(row.kelas || '').trim().toLowerCase()}`;
      }
      if (!sid || !unitClean) continue;
      const key = `${sid.toLowerCase()}||${normalizeUnitKey(unitClean)}`;
      const existing = map.get(key);
      if (!existing || Number(row.skorJawatan || 0) > Number(existing.skorJawatan || 0)) {
        map.set(key, {
          ...row,
          studentId: sid,
          noIc: cleanNoIc || cleanSid ? sid : row.noIc,
          tahun: normTahun,
          unit: unitClean,
        });
      }
    }
    return Array.from(map.values());
  }, [ahli]);

  const { charts, emptyUnits } = useMemo(() => {
    const categoryOrder = new Map<KategoriUnit, number>(
      KATEGORI_UNIT_LIST.map((cat, idx) => [cat, idx])
    );

    const targetUnits = filteredSubUnits.filter((u) => {
      if (selectedSubUnit !== 'Semua') {
        return normalizeUnitKey(u.name) === normalizeUnitKey(selectedSubUnit);
      }
      return true;
    });

    const sortedUnits = [...targetUnits].sort((a, b) => {
      const diff = (categoryOrder.get(a.type) ?? 99) - (categoryOrder.get(b.type) ?? 99);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
    });

    const chartList: UnitChartData[] = [];
    const noAjkList: string[] = [];

    for (const u of sortedUnits) {
      const uKey = normalizeUnitKey(u.name);
      const members = dedupedAhli.filter((a) => normalizeUnitKey(a.unit) === uKey);
      const buckets: Record<RoleBucketKey, RoleNode[]> = {
        pengerusi: [],
        naibPengerusi: [],
        setiausaha: [],
        bendahari: [],
        penSetiausaha: [],
        penBendahari: [],
        ajk: [],
      };
      let totalAjk = 0;

      for (const m of members) {
        const bucket = classifyAjkBucket(m.jawatan);
        if (!bucket) continue;
        buckets[bucket].push({
          studentId: m.studentId,
          noIc: m.noIc || m.studentId,
          name: m.name,
          tahun: m.tahun,
          kelas: m.kelas,
          jawatan: m.jawatan,
          unit: m.unit,
          skorJawatan: Number(m.skorJawatan || 0),
        });
        totalAjk++;
      }

      // Sort each bucket alphabetically by student name
      (Object.keys(buckets) as RoleBucketKey[]).forEach((k) => {
        buckets[k].sort((a, b) => a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' }));
      });

      if (totalAjk > 0 || selectedSubUnit !== 'Semua') {
        chartList.push({
          unitName: u.name,
          kategori: findUnitKategori(u.name, units, u.type),
          totalMembers: members.length,
          totalAjk,
          buckets,
        });
      } else {
        noAjkList.push(u.name);
      }
    }

    return { charts: chartList, emptyUnits: noAjkList };
  }, [filteredSubUnits, selectedSubUnit, dedupedAhli, units]);

  if (!isOpen) return null;

  const printDate = new Date().toLocaleDateString('ms-MY', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const handleMainChange = (nextMain: 'Semua' | KategoriUnit) => {
    setSelectedMainUnit(nextMain);
    setSelectedSubUnit('Semua');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex items-start justify-center p-3 sm:p-5 overflow-y-auto print:static print:p-0 print:bg-white print:overflow-visible">
      <div className="w-full max-w-5xl my-2 sm:my-4 space-y-4 print-only-sheet print:max-w-none print:my-0 print:space-y-0">
        {/* Toolbar (hidden when printing) */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-4 space-y-3 no-print sticky top-2 z-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#0F3D5E]/10 text-[#0F3D5E] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Carta Organisasi Murid Automatik
                </h2>
                <p className="text-xs text-slate-500">
                  Dijana terus daripada data jawatan murid (Pengerusi hingga AJK) lengkap dengan No. IC dan kelas.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                disabled={charts.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Simpan PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Tutup</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label
                htmlFor="org-chart-main-unit"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Pilih Unit Utama
              </label>
              <select
                id="org-chart-main-unit"
                value={selectedMainUnit}
                onChange={(e) => handleMainChange(e.target.value as 'Semua' | KategoriUnit)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semua">Semua Unit Utama</option>
                {KATEGORI_UNIT_LIST.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="org-chart-sub-unit"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Pilih Sub Unit
              </label>
              <select
                id="org-chart-sub-unit"
                value={selectedSubUnit}
                onChange={(e) => setSelectedSubUnit(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semua">
                  Semua Sub Unit ({filteredSubUnits.length})
                </option>
                {filteredSubUnits.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <div className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2 text-slate-700 font-mono-tabular">
                <Users className="w-3.5 h-3.5 text-[#0F3D5E] shrink-0" />
                <span>
                  {charts.length} Carta Unit ·{' '}
                  {charts.reduce((sum, c) => sum + c.totalAjk, 0)} AJK Murid
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Chart Sheets */}
        {charts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 no-print">
            <p className="text-sm font-semibold text-slate-800">
              Tiada data AJK Tertinggi bagi pilihan unit ini.
            </p>
            <p className="text-xs text-slate-500">
              Pastikan murid telah ditetapkan jawatan (Pengerusi hingga AJK) dalam bahagian Ahli &amp; Jawatan Unit.
            </p>
          </div>
        ) : (
          <div className="space-y-6 print:space-y-0">
            {charts.map((chart, idx) => (
              <section
                key={chart.unitName}
                className={`bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm print:shadow-none print:border-0 print:rounded-none print:break-inside-avoid ${
                  idx < charts.length - 1 ? 'print:break-after-page' : ''
                }`}
              >
                {/* Institutional top accent bar */}
                <div className="h-2 bg-[#0F3D5E]" />
                <div className="h-1 bg-amber-400" />

                <div className="p-5 sm:p-7 print:p-4 space-y-5 print:space-y-3">
                  {/* Symmetrical official school header with left & right logos */}
                  <PrintReportHeader
                    visibleOnScreen
                    schoolProfile={schoolProfile}
                    title={`CARTA ORGANISASI MURID — ${chart.unitName.toUpperCase()}`}
                    meta={`${chart.kategori} · Jumlah AJK Tertinggi: ${chart.totalAjk} Murid · Jumlah Ahli Unit: ${chart.totalMembers} Murid`}
                  />

                  {/* Subtle org chart container frame */}
                  <div className="border border-slate-200 rounded-xl bg-slate-50/40 p-4 sm:p-6 print:p-3 print:border-slate-300 print:bg-white">
                    {chart.totalAjk === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        Tiada murid berjawatan (Pengerusi hingga AJK) didaftarkan lagi bagi unit{' '}
                        <strong className="text-slate-800">{chart.unitName}</strong>.
                      </div>
                    ) : (
                      <UnitOrgChartTree data={chart} />
                    )}
                  </div>

                  {/* Minimal official auto-generated footer (no teacher signature boxes) */}
                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 print:text-[9px]">
                    <span className="font-medium text-slate-600">
                      Sistem e-Koku Pro 2026 · Carta Organisasi Jawatankuasa Murid
                    </span>
                    <span className="font-mono-tabular">
                      Tarikh Cetakan: {printDate}
                    </span>
                  </div>
                </div>
              </section>
            ))}
          </div>
        )}

        {/* Notice listing units with no AJK yet (screen only) */}
        {emptyUnits.length > 0 && selectedSubUnit === 'Semua' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 no-print">
            <span className="font-semibold">
              Unit belum mempunyai rekod AJK ({emptyUnits.length}):
            </span>{' '}
            {emptyUnits.join(' · ')}
          </div>
        )}
      </div>
    </div>
  );
};
