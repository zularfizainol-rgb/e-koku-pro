import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckSquare, Printer, Square, Users, X } from 'lucide-react';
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
import { getImageCandidates } from '../utils/driveImageUrl';

type LogoMode = 'both' | 'school' | 'none';
type CertType = 'pelantikan' | 'penghargaan';

interface CertificatePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  ahli: AhliJawatan[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  initialMainUnit?: 'Semua' | KategoriUnit;
  initialSubUnit?: string;
}

interface CertRecord {
  key: string;
  studentId: string;
  noIc: string;
  name: string;
  tahun: string;
  kelas: string;
  kategori: KategoriUnit;
  unit: string;
  jawatan: string;
  skorJawatan: number;
}

const MALAY_MONTHS = [
  'Januari',
  'Februari',
  'Mac',
  'April',
  'Mei',
  'Jun',
  'Julai',
  'Ogos',
  'September',
  'Oktober',
  'November',
  'Disember',
];

function formatMalayDate(isoDate: string): string {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return isoDate || '';
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) return isoDate;
  return `${day} ${MALAY_MONTHS[monthIdx]} ${year}`;
}

function formatIcDisplay(raw?: string): string {
  const digits = normalizeStudentIc(raw);
  if (digits.length === 12) {
    return `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`;
  }
  const trimmed = String(raw || '').trim();
  return trimmed || '-';
}

function isNonRoleMember(jawatanRaw?: string | null, includeActive = false): boolean {
  const norm = String(jawatanRaw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!norm || norm === '-' || norm === 'ahli biasa' || norm === 'tiada') {
    return true;
  }
  if (!includeActive && norm === 'ahli aktif') {
    return true;
  }
  return false;
}

const ROLE_ORDER_RANK = (jawatanRaw: string): number => {
  const n = jawatanRaw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (n === 'pengerusi' || (n.includes('pengerusi') && !n.includes('naib') && !n.includes('timbalan'))) return 1;
  if (n.includes('naib pengerusi') || n.includes('timbalan pengerusi')) return 2;
  if (n === 'setiausaha') return 3;
  if (n === 'bendahari') return 4;
  if (n.includes('penolong setiausaha') || n.includes('pen. setiausaha')) return 5;
  if (n.includes('penolong bendahari') || n.includes('pen. bendahari')) return 6;
  if (n.includes('ajk') || n.includes('ahli jawatankuasa')) return 7;
  if (n === 'ahli aktif') return 9;
  return 8;
};

const BorderlessCertLogo: React.FC<{
  src?: string;
  alt: string;
  variant: 'school' | 'ts25';
}> = ({ src, alt, variant }) => {
  const candidates = useMemo(() => getImageCandidates(src), [src]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [src]);

  const activeSrc = candidates[idx];

  if (activeSrc) {
    return (
      <img
        src={activeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setIdx((prev) => prev + 1)}
        className="w-full h-full object-contain"
      />
    );
  }

  if (variant === 'school') {
    return (
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label={alt}
      >
        <path
          d="M32 6L54 14V31C54 45.2 44.6 55.2 32 59C19.4 55.2 10 45.2 10 31V14L32 6Z"
          fill="#0F3D5E"
          stroke="#B48A2C"
          strokeWidth="3"
        />
        <path
          d="M32 12L48 18V30.5C48 41.3 41.2 49.1 32 52.4C22.8 49.1 16 41.3 16 30.5V18L32 12Z"
          fill="#1E4E75"
        />
        <path
          d="M21 27C25 25 29 25.5 32 28C35 25.5 39 25 43 27V39C39 37.3 35 37.8 32 40C29 37.8 25 37.3 21 39V27Z"
          fill="#FFFFFF"
        />
        <path
          d="M32 16L34.2 20.5L39.2 21.2L35.6 24.7L36.5 29.7L32 27.3L27.5 29.7L28.4 24.7L24.8 21.2L29.8 20.5L32 16Z"
          fill="#FBBF24"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      className="w-full h-full"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={alt}
    >
      <circle cx="32" cy="32" r="28" fill="#F8FAFC" stroke="#0F3D5E" strokeWidth="2.5" />
      <path d="M14 22C20 14 30 12 40 15" stroke="#4F46E5" strokeWidth="3" strokeLinecap="round" />
      <path d="M50 42C44 50 34 52 24 49" stroke="#0EA5E9" strokeWidth="3" strokeLinecap="round" />
      <text
        x="32"
        y="36"
        textAnchor="middle"
        fill="#1E1B4B"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontWeight="800"
        fontSize="16"
        letterSpacing="-0.5"
      >
        TS25
      </text>
      <text
        x="32"
        y="46"
        textAnchor="middle"
        fill="#4F46E5"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontWeight="700"
        fontSize="6.5"
      >
        KPM
      </text>
    </svg>
  );
};

const CornerOrnament: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 45V3H45" stroke="#0F3D5E" strokeWidth="2.2" />
    <path d="M9 39V9H39" stroke="#B48A2C" strokeWidth="1.2" />
    <path d="M9 19L19 9" stroke="#B48A2C" strokeWidth="1" />
    <rect x="6" y="6" width="6" height="6" fill="#0F3D5E" />
    <circle cx="15" cy="15" r="1.8" fill="#B48A2C" />
  </svg>
);

const CertificateSheet: React.FC<{
  record: CertRecord;
  certType: CertType;
  logoMode: LogoMode;
  schoolName: string;
  schoolCode: string;
  schoolLogo?: string;
  ts25Logo?: string;
  headmasterName: string;
  sessionYear: string;
  displayDate: string;
}> = ({
  record,
  certType,
  logoMode,
  schoolName,
  schoolCode,
  schoolLogo,
  ts25Logo,
  headmasterName,
  sessionYear,
  displayDate,
}) => {
  const isLongName = record.name.length > 38;
  const isVeryLongName = record.name.length > 50;
  const titleText =
    certType === 'pelantikan' ? 'SIJIL PELANTIKAN' : 'SIJIL PENGHARGAAN';
  const leadAction =
    certType === 'pelantikan'
      ? 'Dengan penuh kepercayaan telah dilantik secara rasmi sebagai'
      : 'Dengan setinggi-tinggi penghargaan atas khidmat bakti dan sumbangan cemerlang sebagai';
  const closingPhrase =
    certType === 'pelantikan'
      ? `bagi sesi persekolahan ${sessionYear || '2026'}.`
      : `sepanjang sesi persekolahan ${sessionYear || '2026'}.`;

  const displayHeadmaster = headmasterName.trim().toUpperCase();
  const classLine = [record.tahun, record.kelas]
    .filter((v) => v && v !== '-')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  return (
    <div
      className="cert-print-page relative bg-[#FFFEFB] text-slate-900 overflow-hidden select-text"
      style={{
        width: '100%',
        aspectRatio: '297 / 210',
        fontFamily: "Georgia, 'Palatino Linotype', 'Book Antiqua', serif",
        containerType: 'inline-size',
      }}
    >
      {/* Outer framing lines */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          padding: '3.2cqi',
        }}
      >
        <div
          className="relative w-full h-full"
          style={{
            border: '2.5px solid #0F3D5E',
            padding: '0.9cqi',
          }}
        >
          <div
            className="relative w-full h-full"
            style={{
              border: '1px solid #B48A2C',
            }}
          >
            {/* Four symmetrical geometric corner flourishes */}
            <div
              className="absolute pointer-events-none"
              style={{ top: '-1px', left: '-1px', width: '5cqi', height: '5cqi' }}
            >
              <CornerOrnament className="w-full h-full" />
            </div>
            <div
              className="absolute pointer-events-none"
              style={{
                top: '-1px',
                right: '-1px',
                width: '5cqi',
                height: '5cqi',
                transform: 'scaleX(-1)',
              }}
            >
              <CornerOrnament className="w-full h-full" />
            </div>
            <div
              className="absolute pointer-events-none"
              style={{
                bottom: '-1px',
                left: '-1px',
                width: '5cqi',
                height: '5cqi',
                transform: 'scaleY(-1)',
              }}
            >
              <CornerOrnament className="w-full h-full" />
            </div>
            <div
              className="absolute pointer-events-none"
              style={{
                bottom: '-1px',
                right: '-1px',
                width: '5cqi',
                height: '5cqi',
                transform: 'scale(-1)',
              }}
            >
              <CornerOrnament className="w-full h-full" />
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div
        className="relative z-10 flex flex-col justify-between w-full h-full text-center"
        style={{
          padding: '6.8cqi 8.5cqi 6.2cqi 8.5cqi',
        }}
      >
        {/* Top School Logo & Identity Zone */}
        <div className="flex flex-col items-center">
          {logoMode === 'both' && (
            <div
              className="w-full flex items-center justify-between"
              style={{ marginBottom: '0.6cqi' }}
            >
              <div style={{ width: '6.8cqi', height: '6.8cqi' }} className="shrink-0">
                <BorderlessCertLogo
                  src={schoolLogo}
                  alt="Logo Sekolah"
                  variant="school"
                />
              </div>

              <div className="flex-1 px-4 text-center">
                <p
                  className="font-bold uppercase text-[#0F3D5E]"
                  style={{ fontSize: '2cqi', letterSpacing: '0.07em', lineHeight: 1.25 }}
                >
                  {schoolName}
                </p>
                {schoolCode && (
                  <p
                    className="uppercase text-slate-600"
                    style={{
                      fontFamily: "'DM Sans', system-ui, sans-serif",
                      fontSize: '1.15cqi',
                      letterSpacing: '0.16em',
                      marginTop: '0.3cqi',
                    }}
                  >
                    Kod Sekolah: {schoolCode}
                  </p>
                )}
              </div>

              <div style={{ width: '6.8cqi', height: '6.8cqi' }} className="shrink-0">
                <BorderlessCertLogo src={ts25Logo} alt="Logo TS25" variant="ts25" />
              </div>
            </div>
          )}

          {logoMode === 'school' && (
            <div className="flex flex-col items-center" style={{ marginBottom: '0.6cqi' }}>
              <div
                style={{ width: '6.4cqi', height: '6.4cqi', marginBottom: '0.6cqi' }}
                className="shrink-0"
              >
                <BorderlessCertLogo
                  src={schoolLogo}
                  alt="Logo Sekolah"
                  variant="school"
                />
              </div>
              <p
                className="font-bold uppercase text-[#0F3D5E]"
                style={{ fontSize: '1.9cqi', letterSpacing: '0.07em', lineHeight: 1.2 }}
              >
                {schoolName}
              </p>
              {schoolCode && (
                <p
                  className="uppercase text-slate-600"
                  style={{
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                    fontSize: '1.1cqi',
                    letterSpacing: '0.16em',
                    marginTop: '0.25cqi',
                  }}
                >
                  Kod Sekolah: {schoolCode}
                </p>
              )}
            </div>
          )}

          {logoMode === 'none' && (
            <div
              className="flex flex-col items-center"
              style={{ marginTop: '1.4cqi', marginBottom: '0.8cqi' }}
            >
              <p
                className="font-bold uppercase text-[#0F3D5E]"
                style={{ fontSize: '2.05cqi', letterSpacing: '0.07em', lineHeight: 1.25 }}
              >
                {schoolName}
              </p>
              {schoolCode && (
                <p
                  className="uppercase text-slate-600"
                  style={{
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                    fontSize: '1.15cqi',
                    letterSpacing: '0.16em',
                    marginTop: '0.3cqi',
                  }}
                >
                  Kod Sekolah: {schoolCode}
                </p>
              )}
            </div>
          )}

          {/* Certificate Title */}
          <div style={{ marginTop: '1.6cqi' }}>
            <h2
              className="font-bold text-[#0F3D5E]"
              style={{
                fontSize: '4cqi',
                letterSpacing: '0.18em',
                lineHeight: 1.1,
              }}
            >
              {titleText}
            </h2>
            <div
              className="mx-auto flex items-center justify-center"
              style={{ gap: '1cqi', marginTop: '0.7cqi' }}
            >
              <span
                style={{
                  width: '10cqi',
                  height: '1.5px',
                  backgroundColor: '#B48A2C',
                  display: 'inline-block',
                }}
              />
              <span
                style={{
                  width: '0.7cqi',
                  height: '0.7cqi',
                  backgroundColor: '#0F3D5E',
                  transform: 'rotate(45deg)',
                  display: 'inline-block',
                }}
              />
              <span
                style={{
                  width: '10cqi',
                  height: '1.5px',
                  backgroundColor: '#B48A2C',
                  display: 'inline-block',
                }}
              />
            </div>
            <p
              className="uppercase text-[#8B6B1E] font-semibold"
              style={{
                fontFamily: "'DM Sans', system-ui, sans-serif",
                fontSize: '1.15cqi',
                letterSpacing: '0.22em',
                marginTop: '0.7cqi',
              }}
            >
              Unit Kokurikulum · {record.kategori}
            </p>
          </div>
        </div>

        {/* Center Recipient Body */}
        <div
          className="flex flex-col items-center justify-center flex-1"
          style={{ padding: '1.2cqi 2cqi' }}
        >
          <p
            className="italic text-slate-600"
            style={{ fontSize: '1.6cqi', marginBottom: '0.9cqi' }}
          >
            Dengan ini diperakui bahawa
          </p>

          <p
            className="font-bold uppercase text-slate-900 text-balance"
            style={{
              fontSize: isVeryLongName ? '2.4cqi' : isLongName ? '2.85cqi' : '3.3cqi',
              letterSpacing: '0.04em',
              lineHeight: 1.18,
              borderBottom: '1px solid #CBD5E1',
              paddingBottom: '0.55cqi',
              paddingLeft: '2.5cqi',
              paddingRight: '2.5cqi',
              maxWidth: '94%',
            }}
          >
            {record.name}
          </p>

          <p
            className="text-slate-700"
            style={{
              fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
              fontSize: '1.3cqi',
              marginTop: '0.75cqi',
              letterSpacing: '0.04em',
            }}
          >
            NO. KP: {formatIcDisplay(record.noIc)}
            {classLine ? `   ·   KELAS: ${classLine.toUpperCase()}` : ''}
          </p>

          <p
            className="text-slate-700"
            style={{
              fontSize: '1.55cqi',
              lineHeight: 1.55,
              marginTop: '1.6cqi',
              maxWidth: '84%',
            }}
          >
            {leadAction}
          </p>

          <p
            className="font-bold uppercase text-[#0F3D5E]"
            style={{
              fontSize: '2.45cqi',
              letterSpacing: '0.08em',
              lineHeight: 1.2,
              marginTop: '0.6cqi',
            }}
          >
            {record.jawatan}
          </p>

          <p
            className="text-slate-800"
            style={{
              fontSize: '1.6cqi',
              lineHeight: 1.5,
              marginTop: '0.5cqi',
              maxWidth: '86%',
            }}
          >
            <strong className="font-bold text-slate-900">{record.unit}</strong>{' '}
            {closingPhrase}
          </p>
        </div>

        {/* Bottom Footer — Date on left, Guru Besar signature ONLY on right */}
        <div
          className="flex items-end justify-between"
          style={{ paddingLeft: '2cqi', paddingRight: '2cqi', paddingTop: '0.8cqi' }}
        >
          <div className="text-left" style={{ width: '34%' }}>
            <div
              style={{
                borderBottom: '1px solid #64748B',
                paddingBottom: '0.35cqi',
                marginBottom: '0.4cqi',
                minHeight: '2.2cqi',
              }}
            >
              <span
                className="font-semibold text-slate-800"
                style={{ fontSize: '1.35cqi' }}
              >
                {displayDate || '-'}
              </span>
            </div>
            <p
              className="uppercase text-slate-600 font-semibold"
              style={{
                fontFamily: "'DM Sans', system-ui, sans-serif",
                fontSize: '1.05cqi',
                letterSpacing: '0.14em',
              }}
            >
              Tarikh
            </p>
          </div>

          <div className="text-center" style={{ width: '40%' }}>
            {/* Deliberate signature space */}
            <div style={{ height: '4.6cqi' }} />
            <div
              style={{
                borderTop: '1.2px solid #0F3D5E',
                paddingTop: '0.55cqi',
              }}
            >
              <p
                className={`font-bold ${
                  displayHeadmaster ? 'text-slate-900 uppercase' : 'text-slate-400 italic'
                }`}
                style={{
                  fontSize: '1.35cqi',
                  letterSpacing: '0.03em',
                  lineHeight: 1.25,
                }}
              >
                {displayHeadmaster || '(Sila tetapkan nama Guru Besar)'}
              </p>
              <p
                className="font-bold text-[#0F3D5E]"
                style={{
                  fontFamily: "'DM Sans', system-ui, sans-serif",
                  fontSize: '1.2cqi',
                  marginTop: '0.2cqi',
                }}
              >
                Guru Besar
              </p>
              <p
                className="text-slate-600 uppercase"
                style={{
                  fontFamily: "'DM Sans', system-ui, sans-serif",
                  fontSize: '0.98cqi',
                  letterSpacing: '0.04em',
                  marginTop: '0.1cqi',
                }}
              >
                {schoolName}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CertificatePrintModal: React.FC<CertificatePrintModalProps> = ({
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
  const [selectedSubUnit, setSelectedSubUnit] = useState<string>(initialSubUnit || 'Semua');
  const [selectedRole, setSelectedRole] = useState<string>('Semua');
  const [selectedTahun, setSelectedTahun] = useState<string>('Semua');
  const [includeActive, setIncludeActive] = useState<boolean>(false);

  const [logoMode, setLogoMode] = useState<LogoMode>('both');
  const [certType, setCertType] = useState<CertType>('pelantikan');
  const [sessionYear, setSessionYear] = useState<string>('2026');
  const [certDate, setCertDate] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [headmasterOverride, setHeadmasterOverride] = useState<string>(
    schoolProfile?.headmasterName || ''
  );

  const [deselectedKeys, setDeselectedKeys] = useState<Set<string>>(new Set());
  const [showChecklist, setShowChecklist] = useState<boolean>(false);
  const [singlePrintKey, setSinglePrintKey] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedMainUnit(initialMainUnit);
      setSelectedSubUnit(initialSubUnit || 'Semua');
      setHeadmasterOverride(schoolProfile?.headmasterName || '');
      setSinglePrintKey(null);
      setDeselectedKeys(new Set());
    }
  }, [isOpen, initialMainUnit, initialSubUnit, schoolProfile?.headmasterName]);

  const filteredSubUnits = useMemo(() => {
    if (selectedMainUnit === 'Semua') return units;
    return units.filter((u) => u.type === selectedMainUnit);
  }, [units, selectedMainUnit]);

  const handleMainUnitChange = (next: 'Semua' | KategoriUnit) => {
    setSelectedMainUnit(next);
    setSelectedSubUnit('Semua');
  };

  // Deduplicated pool of students holding committee roles
  const allRoleRecords = useMemo<CertRecord[]>(() => {
    const seen = new Set<string>();
    const out: CertRecord[] = [];
    for (const a of ahli) {
      const unitName = String(a.unit || '').trim();
      if (!unitName || unitName.toLowerCase() === 'belum didaftar') continue;
      if (isNonRoleMember(a.jawatan, includeActive)) continue;

      const ic = normalizeStudentIc(a.noIc || a.studentId);
      const unitKey = normalizeUnitKey(unitName);
      const dedupeKey = `${unitKey}__${ic || String(a.name || '').trim().toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const kategori =
        findUnitKategori(unitName, units, a.kategori) || 'Kelab & Persatuan';
      out.push({
        key: dedupeKey,
        studentId: String(a.studentId || ''),
        noIc: String(a.noIc || ''),
        name: String(a.name || '').trim(),
        tahun: normalizeTahunLabel(a.tahun) || String(a.tahun || '').trim(),
        kelas: String(a.kelas || '').trim(),
        kategori,
        unit: unitName,
        jawatan: String(a.jawatan || '').trim(),
        skorJawatan: Number(a.skorJawatan || 0),
      });
    }
    return out.sort((a, b) => {
      const uCmp = a.unit.localeCompare(b.unit, 'ms', { sensitivity: 'base' });
      if (uCmp !== 0) return uCmp;
      const rCmp = ROLE_ORDER_RANK(a.jawatan) - ROLE_ORDER_RANK(b.jawatan);
      if (rCmp !== 0) return rCmp;
      return a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
    });
  }, [ahli, units, includeActive]);

  const availableRoles = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRoleRecords) {
      if (r.jawatan) set.add(r.jawatan);
    }
    return Array.from(set).sort(
      (a, b) => ROLE_ORDER_RANK(a) - ROLE_ORDER_RANK(b) || a.localeCompare(b, 'ms')
    );
  }, [allRoleRecords]);

  const availableTahun = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRoleRecords) {
      if (r.tahun && r.tahun !== '-') set.add(r.tahun);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ms', { numeric: true }));
  }, [allRoleRecords]);

  const matchingRecords = useMemo(() => {
    return allRoleRecords.filter((r) => {
      if (selectedMainUnit !== 'Semua' && r.kategori !== selectedMainUnit) return false;
      if (
        selectedSubUnit !== 'Semua' &&
        normalizeUnitKey(r.unit) !== normalizeUnitKey(selectedSubUnit)
      ) {
        return false;
      }
      if (selectedRole !== 'Semua' && r.jawatan !== selectedRole) return false;
      if (selectedTahun !== 'Semua' && r.tahun !== selectedTahun) return false;
      return true;
    });
  }, [allRoleRecords, selectedMainUnit, selectedSubUnit, selectedRole, selectedTahun]);

  const selectedRecords = useMemo(
    () => matchingRecords.filter((r) => !deselectedKeys.has(r.key)),
    [matchingRecords, deselectedKeys]
  );

  const recordsToPrint = useMemo(() => {
    if (singlePrintKey) {
      const one = matchingRecords.find((r) => r.key === singlePrintKey);
      return one ? [one] : selectedRecords;
    }
    return selectedRecords;
  }, [singlePrintKey, matchingRecords, selectedRecords]);

  if (!isOpen) return null;

  const schoolName =
    schoolProfile?.schoolName || 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)';
  const schoolCode = schoolProfile?.schoolCode || '';
  const displayDate = formatMalayDate(certDate);

  const toggleRecord = (key: string) => {
    setDeselectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllMatching = () => {
    setDeselectedKeys((prev) => {
      const next = new Set(prev);
      for (const r of matchingRecords) next.delete(r.key);
      return next;
    });
  };

  const clearAllMatching = () => {
    setDeselectedKeys((prev) => {
      const next = new Set(prev);
      for (const r of matchingRecords) next.add(r.key);
      return next;
    });
  };

  const handlePrintAll = () => {
    setSinglePrintKey(null);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handlePrintSingle = (key: string) => {
    setSinglePrintKey(key);
    setTimeout(() => {
      window.print();
      setTimeout(() => setSinglePrintKey(null), 200);
    }, 80);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 overflow-y-auto print:static print:inset-auto print:z-auto print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Cetak Sijil Jawatan Murid"
    >
      {/* Print-specific A4 Landscape rules active only while modal is mounted */}
      <style media="print">{`
        @page {
          size: A4 landscape;
          margin: 0;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .cert-print-page {
          width: 297mm !important;
          height: 209.5mm !important;
          margin: 0 !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          break-after: page;
          page-break-after: always;
          overflow: hidden !important;
        }
        .cert-print-page:last-child {
          break-after: auto;
          page-break-after: auto;
        }
        .cert-hide-on-single-print {
          display: none !important;
        }
      `}</style>

      <div className="max-w-6xl mx-auto p-3 sm:p-6 space-y-4 print:max-w-none print:m-0 print:p-0 print:space-y-0">
        {/* Control Bar (Hidden on Print) */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 shadow-lg no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#0F3D5E]/10 text-[#0F3D5E] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Cetak Sijil Murid Berjawatan
                </h2>
                <p className="text-xs text-slate-500">
                  Format rasmi A4 Landskap · Dijana terus di pelayar (ringan &amp; pantas) · Tandatangan Guru Besar sahaja
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrintAll}
                disabled={selectedRecords.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / Simpan PDF ({selectedRecords.length})</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Tutup paparan sijil"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Row 1: Unit & Role Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Unit Utama
              </label>
              <select
                value={selectedMainUnit}
                onChange={(e) =>
                  handleMainUnitChange(e.target.value as 'Semua' | KategoriUnit)
                }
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
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Sub Unit
              </label>
              <select
                value={selectedSubUnit}
                onChange={(e) => setSelectedSubUnit(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semua">Semua Sub Unit ({filteredSubUnits.length})</option>
                {filteredSubUnits.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Jawatan
              </label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semua">Semua Jawatan</option>
                {availableRoles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Tahun
              </label>
              <select
                value={selectedTahun}
                onChange={(e) => setSelectedTahun(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semua">Semua Tahun</option>
                {availableTahun.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Logo Mode, Certificate Type, Date, Session & Guru Besar */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 pt-1">
            <div className="lg:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Paparan Logo Sijil
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'both', label: 'Sekolah & TS25' },
                    { id: 'school', label: 'Sekolah Sahaja' },
                    { id: 'none', label: 'Kosong' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLogoMode(opt.id)}
                    className={`px-2 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                      logoMode === opt.id
                        ? 'bg-white text-[#0F3D5E] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Jenis Sijil
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'pelantikan', label: 'Pelantikan' },
                    { id: 'penghargaan', label: 'Penghargaan' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCertType(opt.id)}
                    className={`px-2 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      certType === opt.id
                        ? 'bg-white text-[#0F3D5E] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Tarikh Sijil
              </label>
              <input
                type="date"
                value={certDate}
                onChange={(e) => setCertDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div className="lg:col-span-1">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Sesi
              </label>
              <input
                type="text"
                value={sessionYear}
                onChange={(e) => setSessionYear(e.target.value)}
                placeholder="2026"
                className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nama Guru Besar
              </label>
              <input
                type="text"
                value={headmasterOverride}
                onChange={(e) => setHeadmasterOverride(e.target.value)}
                placeholder="Tetapkan di Tetapan"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>

          {!headmasterOverride.trim() && (
            <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
              Nama Guru Besar belum ditetapkan. Anda boleh taip sementara di ruangan <strong>Nama Guru Besar</strong> di atas, atau simpan kekal di menu <strong>Tetapan &amp; GAS → Identiti Sekolah</strong>.
            </div>
          )}

          {/* Row 3: Selection Summary & Toggle Checklist */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium font-mono-tabular">
                <Users className="w-3.5 h-3.5 text-[#0F3D5E]" />
                {selectedRecords.length} / {matchingRecords.length} sijil dipilih
              </span>

              <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeActive}
                  onChange={(e) => setIncludeActive(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F3D5E]"
                />
                <span>Termasuk Ahli Aktif</span>
              </label>
            </div>

            {matchingRecords.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllMatching}
                  className="text-[11px] font-medium text-[#0F3D5E] hover:underline cursor-pointer"
                >
                  Pilih Semua
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={clearAllMatching}
                  className="text-[11px] font-medium text-slate-500 hover:underline cursor-pointer"
                >
                  Kosongkan
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => setShowChecklist((v) => !v)}
                  className="text-[11px] font-semibold text-[#0F3D5E] hover:underline cursor-pointer"
                >
                  {showChecklist ? 'Sembunyi Senarai Murid' : 'Pilih Murid Tertentu'}
                </button>
              </div>
            )}
          </div>

          {showChecklist && matchingRecords.length > 0 && (
            <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50">
              {matchingRecords.map((r) => {
                const checked = !deselectedKeys.has(r.key);
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => toggleRecord(r.key)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#0F3D5E] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-300 shrink-0" />
                      )}
                      <span className="text-xs font-medium text-slate-900 truncate">
                        {r.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 shrink-0 whitespace-nowrap">
                      {r.jawatan} · {r.unit}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Certificate Sheets */}
        {matchingRecords.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 no-print">
            <p className="text-sm font-semibold text-slate-800">
              Tiada murid berjawatan ditemui bagi penapis ini.
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Pastikan jawatan murid (selain Ahli Biasa) telah ditetapkan dalam menu{' '}
              <strong>Data Murid</strong> atau <strong>Kehadiran Kokurikulum</strong>.
            </p>
          </div>
        ) : recordsToPrint.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 no-print">
            <p className="text-sm font-semibold text-slate-800">
              Tiada sijil ditandakan untuk dicetak.
            </p>
            <p className="text-xs text-slate-500">
              Klik <strong>Pilih Semua</strong> atau tandakan murid pada senarai di atas.
            </p>
          </div>
        ) : (
          <div className="space-y-6 print:space-y-0">
            {recordsToPrint.map((record, idx) => (
              <div
                key={record.key}
                className={`${
                  singlePrintKey && singlePrintKey !== record.key
                    ? 'cert-hide-on-single-print'
                    : ''
                } print:m-0 print:p-0`}
              >
                {/* Small per-certificate header bar on screen only */}
                <div className="flex items-center justify-between gap-3 mb-2 px-1 no-print">
                  <span className="text-xs font-medium text-white/90 truncate">
                    {idx + 1}. {record.name} · {record.jawatan} ({record.unit})
                  </span>
                  <button
                    type="button"
                    onClick={() => handlePrintSingle(record.key)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#0F3D5E] bg-white hover:bg-slate-50 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Printer className="w-3 h-3" />
                    <span>Cetak Sijil Ini</span>
                  </button>
                </div>

                <div className="shadow-xl rounded-lg overflow-hidden bg-white print:shadow-none print:rounded-none">
                  <CertificateSheet
                    record={record}
                    certType={certType}
                    logoMode={logoMode}
                    schoolName={schoolName}
                    schoolCode={schoolCode}
                    schoolLogo={schoolProfile?.schoolLogo}
                    ts25Logo={schoolProfile?.ts25Logo}
                    headmasterName={headmasterOverride}
                    sessionYear={sessionYear}
                    displayDate={displayDate}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
