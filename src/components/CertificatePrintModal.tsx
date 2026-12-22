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

type LogoMode = 'both' | 'school' | 'name-only' | 'none';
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

const STORAGE_CERT_META_KEY = 'ekoku_cert_meta_v1';

const MALAY_MONTHS_UPPER = [
  'JANUARI',
  'FEBRUARI',
  'MAC',
  'APRIL',
  'MEI',
  'JUN',
  'JULAI',
  'OGOS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DISEMBER',
];

function formatMalayDateUpper(isoDate: string): string {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return String(isoDate || '').toUpperCase();
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) {
    return String(isoDate || '').toUpperCase();
  }
  return `${day} ${MALAY_MONTHS_UPPER[monthIdx]} ${year}`;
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

function readSavedCertMeta(): { topLocation: string; footerAddress: string } {
  try {
    const raw = localStorage.getItem(STORAGE_CERT_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { topLocation?: string; footerAddress?: string };
      return {
        topLocation: String(parsed.topLocation || ''),
        footerAddress: String(parsed.footerAddress || ''),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { topLocation: '', footerAddress: '' };
}

function saveCertMeta(meta: { topLocation: string; footerAddress: string }) {
  try {
    localStorage.setItem(STORAGE_CERT_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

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

const CertificateSheet: React.FC<{
  record: CertRecord;
  certType: CertType;
  logoMode: LogoMode;
  schoolName: string;
  schoolLogo?: string;
  ts25Logo?: string;
  topLocation: string;
  footerAddress: string;
  headmasterName: string;
  sessionYear: string;
  displayDateUpper: string;
}> = ({
  record,
  certType,
  logoMode,
  schoolName,
  schoolLogo,
  ts25Logo,
  topLocation,
  footerAddress,
  headmasterName,
  sessionYear,
  displayDateUpper,
}) => {
  const nameLen = record.name.trim().length;
  const shouldWrapName = nameLen > 42;
  const nameFontSize =
    nameLen > 42
      ? '2.25cqi'
      : nameLen > 34
        ? '2.28cqi'
        : nameLen > 26
          ? '2.65cqi'
          : '3.05cqi';

  const schoolLen = schoolName.trim().length;
  const schoolHeaderFontSize =
    schoolLen > 36 ? '2.05cqi' : schoolLen > 28 ? '2.35cqi' : '2.55cqi';
  const schoolBodyFontSize =
    schoolLen > 36 ? '2.05cqi' : schoolLen > 28 ? '2.35cqi' : '2.55cqi';
  const schoolFooterFontSize =
    schoolLen > 34 ? '1.58cqi' : schoolLen > 26 ? '1.74cqi' : '1.88cqi';

  const titleText =
    certType === 'pelantikan' ? 'Sijil Pelantikan' : 'Sijil Penghargaan';
  const servicePhrase =
    certType === 'pelantikan'
      ? 'Telah dilantik secara rasmi memegang jawatan sebagai'
      : 'Telah memberi khidmat bakti yang cemerlang sebagai';
  const closingLines =
    certType === 'pelantikan'
      ? [
          'Semoga pelantikan ini menjadi inspirasi bagi membina jati diri dan kepimpinan',
          'agar terus cemerlang pada masa hadapan.',
        ]
      : [
          'Semoga penghargaan ini menjadi inspirasi bagi membina jati diri agar terus',
          'cemerlang pada masa hadapan.',
        ];

  const displayHeadmaster = headmasterName.trim().toUpperCase();
  const rawKelas = String(record.kelas || '').trim();
  const rawTahun = String(record.tahun || '').trim();
  const classOnly = (
    rawKelas && rawKelas !== '-'
      ? rawKelas
      : rawTahun && rawTahun !== '-'
        ? rawTahun
        : ''
  )
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

  const icFormatted = formatIcDisplay(record.noIc);
  const icAndClassLine = classOnly
    ? `${icFormatted}   |   KELAS : ${classOnly}`
    : icFormatted;

  return (
    <div
      className="cert-print-page relative bg-white text-black overflow-hidden select-text"
      style={{
        width: '100%',
        aspectRatio: '210 / 297',
        fontFamily: "'Montserrat', Arial, sans-serif",
        containerType: 'inline-size',
      }}
    >
      <div
        className="flex flex-col justify-between w-full h-full text-center"
        style={{
          padding:
            logoMode === 'none'
              ? '24cqi 6.5cqi 6.5cqi 6.5cqi'
              : logoMode === 'name-only'
                ? '9cqi 6.5cqi 6.5cqi 6.5cqi'
                : '5.5cqi 6.5cqi 6.5cqi 6.5cqi',
        }}
      >
        {/* Top Block: Logos (optional), School Name (hidden when Kosong), Calligraphic Title, Lead-in */}
        <div className="flex flex-col items-center">
          {/* Logo options: both / school / name-only / none */}
          {logoMode === 'both' && (
            <div
              className="w-full flex items-center justify-between"
              style={{ marginBottom: '1.6cqi' }}
            >
              <div style={{ width: '10.8cqi', height: '10.8cqi' }} className="shrink-0">
                <BorderlessCertLogo
                  src={schoolLogo}
                  alt="Logo Sekolah"
                  variant="school"
                />
              </div>
              <div style={{ width: '10.8cqi', height: '10.8cqi' }} className="shrink-0">
                <BorderlessCertLogo
                  src={ts25Logo}
                  alt="Logo TS25"
                  variant="ts25"
                />
              </div>
            </div>
          )}

          {logoMode === 'school' && (
            <div
              style={{ width: '10.8cqi', height: '10.8cqi', marginBottom: '1.6cqi' }}
              className="shrink-0"
            >
              <BorderlessCertLogo
                src={schoolLogo}
                alt="Logo Sekolah"
                variant="school"
              />
            </div>
          )}

          {/* School name + optional city/location line (hidden when logoMode === 'none') */}
          {logoMode !== 'none' && (
            <div className="text-center w-full" style={{ marginBottom: '2.4cqi' }}>
              <p
                className="uppercase text-black font-semibold"
                style={{
                  fontSize: schoolHeaderFontSize,
                  lineHeight: 1.32,
                  letterSpacing: '0.025em',
                  whiteSpace: schoolLen > 44 ? 'normal' : 'nowrap',
                }}
              >
                {schoolName}
              </p>
              {topLocation.trim() && (
                <p
                  className="uppercase text-black font-medium"
                  style={{
                    fontSize: '2.25cqi',
                    lineHeight: 1.32,
                    letterSpacing: '0.04em',
                    marginTop: '0.2cqi',
                  }}
                >
                  {topLocation.trim()}
                </p>
              )}
            </div>
          )}

          {/* Script Cursive Certificate Title */}
          <h2
            className="text-black font-normal"
            style={{
              fontFamily: "'Great Vibes', 'Brush Script MT', 'Apple Chancery', Georgia, serif",
              fontSize: '10.8cqi',
              lineHeight: 1.12,
              marginTop: logoMode === 'none' ? '0.6cqi' : '0.3cqi',
              marginBottom: '2.8cqi',
            }}
          >
            {titleText}
          </h2>
        </div>

        {/* Center Recipient & Role Details */}
        <div
          className="flex flex-col items-center justify-center flex-1 w-full"
          style={{
            paddingTop: '1.8cqi',
            paddingBottom: '1.5cqi',
          }}
        >
          {/* Italic bold lead-in kept snugly above student name */}
          <p
            className="text-black font-semibold italic"
            style={{
              fontSize: '2.45cqi',
              letterSpacing: '0.015em',
              marginBottom: '2.6cqi',
            }}
          >
            Dengan ini diperakui bahawa
          </p>

          {/* Student NAMA (1 line unless very long) + IC | KELAS (1 line) */}
          <div className="flex flex-col items-center w-full" style={{ marginBottom: '4cqi' }}>
            <p
              className={`font-bold uppercase text-black ${shouldWrapName ? 'text-balance' : ''}`}
              style={{
                fontSize: nameFontSize,
                lineHeight: 1.3,
                letterSpacing: '0.018em',
                whiteSpace: shouldWrapName ? 'normal' : 'nowrap',
                maxWidth: '100%',
              }}
            >
              {record.name}
            </p>
            <p
              className="font-semibold uppercase text-black"
              style={{
                fontSize: '2.25cqi',
                lineHeight: 1.4,
                letterSpacing: '0.025em',
                fontVariantNumeric: 'tabular-nums',
                marginTop: '0.55cqi',
                whiteSpace: 'nowrap',
              }}
            >
              {icAndClassLine}
            </p>
          </div>

          {/* Service / appointment line */}
          <p
            className="text-black font-normal"
            style={{
              fontSize: '2.15cqi',
              lineHeight: 1.4,
              marginBottom: '3.6cqi',
              whiteSpace: 'nowrap',
            }}
          >
            {servicePhrase}
          </p>

          {/* JAWATAN / NAMA UNIT / SEKOLAH (1 line) / TAHUN */}
          <div
            className="flex flex-col items-center font-bold uppercase text-black w-full"
            style={{
              fontSize: '2.6cqi',
              lineHeight: 1.44,
              letterSpacing: '0.02em',
              marginBottom: '4.2cqi',
            }}
          >
            <p>{record.jawatan}</p>
            <p>{record.unit}</p>
            <p
              style={{
                fontSize: schoolBodyFontSize,
                whiteSpace: schoolLen > 44 ? 'normal' : 'nowrap',
                maxWidth: '100%',
              }}
            >
              {schoolName}
            </p>
            <p>TAHUN {sessionYear || '2026'}</p>
          </div>

          {/* Closing inspirational message — exact 2-line centered layout */}
          <div
            className="text-black font-normal w-full"
            style={{
              fontSize: '1.88cqi',
              lineHeight: 1.55,
            }}
          >
            <p style={{ whiteSpace: 'nowrap' }}>{closingLines[0]}</p>
            <p style={{ whiteSpace: 'nowrap' }}>{closingLines[1]}</p>
          </div>
        </div>

        {/* Bottom Right Signature Block (Guru Besar ONLY) + Date */}
        <div
          className="flex justify-end w-full"
          style={{ paddingRight: '1cqi', paddingTop: '1.5cqi' }}
        >
          <div
            className="text-center"
            style={{
              width: '54%',
            }}
          >
            {/* Wet signature blank space */}
            <div style={{ height: '7cqi' }} />

            {/* Dotted line matching reference layout */}
            <div
              style={{
                borderBottom: '2px dotted #000000',
                width: '90%',
                margin: '0 auto 1.1cqi auto',
              }}
            />

            <p
              className={`font-bold ${
                displayHeadmaster ? 'text-black uppercase' : 'text-slate-400 italic'
              }`}
              style={{
                fontSize: '1.98cqi',
                lineHeight: 1.32,
                letterSpacing: '0.015em',
              }}
            >
              {displayHeadmaster || '(Nama Guru Besar)'}
            </p>
            <p
              className="text-black font-medium"
              style={{
                fontSize: '1.95cqi',
                lineHeight: 1.34,
              }}
            >
              Guru Besar
            </p>
            <p
              className="text-black font-normal"
              style={{
                fontSize: schoolFooterFontSize,
                lineHeight: 1.34,
                whiteSpace: schoolLen > 42 ? 'normal' : 'nowrap',
              }}
            >
              {schoolName}
            </p>
            {footerAddress.trim() && (
              <p
                className="text-black font-normal"
                style={{
                  fontSize: '1.85cqi',
                  lineHeight: 1.34,
                }}
              >
                {footerAddress.trim()}
              </p>
            )}

            <p
              className="font-bold text-black"
              style={{
                fontSize: '2cqi',
                lineHeight: 1.32,
                marginTop: '2.8cqi',
                letterSpacing: '0.02em',
              }}
            >
              Tarikh : {displayDateUpper || '-'}
            </p>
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

  const [logoMode, setLogoMode] = useState<LogoMode>('none');
  const [certType, setCertType] = useState<CertType>('penghargaan');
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

  const [topLocation, setTopLocation] = useState<string>(() => readSavedCertMeta().topLocation);
  const [footerAddress, setFooterAddress] = useState<string>(
    () => readSavedCertMeta().footerAddress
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

  useEffect(() => {
    saveCertMeta({ topLocation, footerAddress });
  }, [topLocation, footerAddress]);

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
  const displayDateUpper = formatMalayDateUpper(certDate);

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
      {/* Print-specific A4 Portrait rules active only while modal is mounted */}
      <style media="print">{`
        @page {
          size: A4 portrait;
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
          width: 210mm !important;
          height: 296.5mm !important;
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

      <div className="max-w-5xl mx-auto p-3 sm:p-6 space-y-4 print:max-w-none print:m-0 print:p-0 print:space-y-0">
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
                  Format rasmi A4 Potret · Tandatangan Guru Besar sahaja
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

          {/* Row 2: Header / Logo Mode (4 options) */}
          <div className="space-y-3 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Paparan Kepala Sijil (Logo &amp; Nama Sekolah)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'both', label: 'Sekolah & TS25' },
                    { id: 'school', label: 'Logo Sekolah' },
                    { id: 'name-only', label: 'Nama Sekolah Sahaja' },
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
              {logoMode === 'none' && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Mod <strong>Kosong</strong> menyembunyikan logo dan nama sekolah di bahagian atas serta menganjak tajuk sijil ke bawah untuk kertas sijil sedia bercetak.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Jenis Sijil
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'penghargaan', label: 'Penghargaan' },
                      { id: 'pelantikan', label: 'Pelantikan' },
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

              <div>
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

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tahun Sijil
                </label>
                <input
                  type="text"
                  value={sessionYear}
                  onChange={(e) => setSessionYear(e.target.value)}
                  placeholder="2026"
                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>

          {/* Row 3: Nama Guru Besar + Optional Location / Address lines */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nama Guru Besar
              </label>
              <input
                type="text"
                value={headmasterOverride}
                onChange={(e) => setHeadmasterOverride(e.target.value)}
                placeholder="Tetapkan di Tetapan & GAS"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Negeri / Bandar Atas (Pilihan)
              </label>
              <input
                type="text"
                value={topLocation}
                onChange={(e) => setTopLocation(e.target.value)}
                placeholder="cth: KUALA LUMPUR"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Poskod &amp; Bandar Tandatangan (Pilihan)
              </label>
              <input
                type="text"
                value={footerAddress}
                onChange={(e) => setFooterAddress(e.target.value)}
                placeholder="cth: 54200 Kuala Lumpur"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>

          {!headmasterOverride.trim() && (
            <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
              Nama Guru Besar belum ditetapkan. Anda boleh taip sementara di ruangan <strong>Nama Guru Besar</strong> di atas, atau simpan kekal di menu <strong>Tetapan &amp; GAS → Identiti Sekolah</strong>.
            </div>
          )}

          {/* Row 4: Selection Summary & Toggle Checklist */}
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

        {/* Certificate Sheets (A4 Portrait Centered Preview) */}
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
          <div className="space-y-6 flex flex-col items-center print:block print:space-y-0">
            {recordsToPrint.map((record, idx) => (
              <div
                key={record.key}
                className={`w-full max-w-[740px] ${
                  singlePrintKey && singlePrintKey !== record.key
                    ? 'cert-hide-on-single-print'
                    : ''
                } print:max-w-none print:w-full print:m-0 print:p-0`}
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

                <div className="shadow-xl border border-slate-200 bg-white print:border-0 print:shadow-none">
                  <CertificateSheet
                    record={record}
                    certType={certType}
                    logoMode={logoMode}
                    schoolName={schoolName}
                    schoolLogo={schoolProfile?.schoolLogo}
                    ts25Logo={schoolProfile?.ts25Logo}
                    topLocation={topLocation}
                    footerAddress={footerAddress}
                    headmasterName={headmasterOverride}
                    sessionYear={sessionYear}
                    displayDateUpper={displayDateUpper}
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
