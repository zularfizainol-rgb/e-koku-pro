import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Printer, X } from 'lucide-react';
import {
  AhliJawatan,
  KategoriUnit,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import {
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';
import { isDefaultSchoolName } from '../services/ekokuApi';

interface AjkCommitteePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  ahli: AhliJawatan[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  initialMainUnit?: 'Semua' | KategoriUnit;
  initialSubUnit?: string;
}

interface FilledStudent {
  name: string;
  ic: string;
  kelas: string;
  tahun: string;
}

interface AjkSlotRow {
  label: string;
  student: FilledStudent | null;
}

function cleanDisplayIc(member?: AhliJawatan | null): string {
  if (!member) return '';
  const raw = normalizeStudentIc(member.noIc || member.studentId);
  if (!raw || raw.toLowerCase().startsWith('nonic_')) return '';
  return raw;
}

function toFilledStudent(member?: AhliJawatan | null): FilledStudent | null {
  if (!member || !member.name?.trim()) return null;
  return {
    name: member.name.trim().toUpperCase(),
    ic: cleanDisplayIc(member),
    kelas: String(member.kelas || '').trim().toUpperCase(),
    tahun: normalizeTahunLabel(member.tahun, member.kelas),
  };
}

function classifyRole(jawatanRaw?: string | null):
  | 'pengerusi'
  | 'naibPengerusi'
  | 'setiausaha'
  | 'penSetiausaha'
  | 'bendahari'
  | 'penBendahari'
  | 'ajk'
  | null {
  const norm = String(jawatanRaw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!norm || norm === '-' || norm === 'ahli aktif' || norm === 'ahli biasa') {
    return null;
  }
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

function getTahunNumber(tahunRaw?: string | null, kelasRaw?: string | null): number | null {
  const label = normalizeTahunLabel(tahunRaw || '', kelasRaw || '');
  const m = label.match(/(\d)/);
  return m ? Number(m[1]) : null;
}

function formatDateMalay(isoDate: string): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('ms-MY', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const AjkCommitteePrintModal: React.FC<AjkCommitteePrintModalProps> = ({
  isOpen,
  onClose,
  ahli,
  units,
  schoolProfile,
  initialMainUnit = 'Semua',
  initialSubUnit = 'Semua',
}) => {
  const defaultSchoolLabel = useMemo(() => {
    const raw = String(schoolProfile?.schoolName || '').trim();
    if (!raw || isDefaultSchoolName(raw)) return 'SK AU Keramat';
    return raw;
  }, [schoolProfile?.schoolName]);

  const availableUnits = useMemo(() => {
    const seen = new Set<string>();
    const list: UnitCatalogItem[] = [];
    const scoped =
      initialMainUnit !== 'Semua'
        ? units.filter((u) => u.type === initialMainUnit)
        : units;
    for (const u of scoped) {
      const k = normalizeUnitKey(u.name);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      list.push(u);
    }
    if (list.length === 0) {
      for (const u of units) {
        const k = normalizeUnitKey(u.name);
        if (!k || seen.has(k)) continue;
        seen.add(k);
        list.push(u);
      }
    }
    return list;
  }, [units, initialMainUnit]);

  const [selectedUnit, setSelectedUnit] = useState('');
  const [schoolNameText, setSchoolNameText] = useState(defaultSchoolLabel);
  const [advisorName, setAdvisorName] = useState('');
  const [docDate, setDocDate] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSchoolNameText(defaultSchoolLabel);
    if (initialSubUnit && initialSubUnit !== 'Semua') {
      setSelectedUnit(initialSubUnit);
    } else if (availableUnits.length > 0) {
      setSelectedUnit(availableUnits[0].name);
    } else {
      setSelectedUnit('');
    }
  }, [isOpen, initialSubUnit, availableUnits, defaultSchoolLabel]);

  const committee = useMemo(() => {
    const unitKey = normalizeUnitKey(selectedUnit);
    const members = unitKey
      ? ahli.filter((a) => normalizeUnitKey(a.unit) === unitKey)
      : [];

    const dedup = new Map<string, AhliJawatan>();
    for (const row of members) {
      const ic = normalizeStudentIc(row.noIc || row.studentId);
      const key = ic
        ? ic.toLowerCase()
        : `${String(row.name || '').trim().toLowerCase()}||${String(row.kelas || '').trim().toLowerCase()}`;
      const existing = dedup.get(key);
      if (!existing || Number(row.skorJawatan || 0) > Number(existing.skorJawatan || 0)) {
        dedup.set(key, row);
      }
    }

    const sorted = Array.from(dedup.values()).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'ms', { sensitivity: 'base' })
    );

    const pickOne = (role: ReturnType<typeof classifyRole>): FilledStudent | null => {
      const found = sorted.find((m) => classifyRole(m.jawatan) === role);
      return toFilledStudent(found);
    };

    const pengerusi = pickOne('pengerusi');
    const naibPengerusi = pickOne('naibPengerusi');
    const setiausaha = pickOne('setiausaha');
    const penSetiausaha = pickOne('penSetiausaha');
    const bendahari = pickOne('bendahari');
    const penBendahari = pickOne('penBendahari');

    const usedKeys = new Set<string>();
    const markUsed = (role: ReturnType<typeof classifyRole>) => {
      const found = sorted.find((m) => classifyRole(m.jawatan) === role);
      if (found) usedKeys.add(`${found.studentId}||${found.name}`);
    };
    markUsed('pengerusi');
    markUsed('naibPengerusi');
    markUsed('setiausaha');
    markUsed('penSetiausaha');
    markUsed('bendahari');
    markUsed('penBendahari');

    const ajkPool = sorted.filter(
      (m) => classifyRole(m.jawatan) === 'ajk' && !usedKeys.has(`${m.studentId}||${m.name}`)
    );

    const ajk4 = ajkPool.filter((m) => getTahunNumber(m.tahun, m.kelas) === 4);
    const ajk5 = ajkPool.filter((m) => getTahunNumber(m.tahun, m.kelas) === 5);
    const ajk6 = ajkPool.filter((m) => getTahunNumber(m.tahun, m.kelas) === 6);
    const ajkOther = ajkPool.filter((m) => {
      const t = getTahunNumber(m.tahun, m.kelas);
      return t !== 4 && t !== 5 && t !== 6;
    });

    const slots: AjkSlotRow[] = [
      { label: 'AHLI J/KUASA TAHUN 4', student: toFilledStudent(ajk4[0]) },
      { label: 'AHLI J/KUASA TAHUN 4', student: toFilledStudent(ajk4[1]) },
      { label: 'AHLI J/KUASA TAHUN 5', student: toFilledStudent(ajk5[0]) },
      { label: 'AHLI J/KUASA TAHUN 5', student: toFilledStudent(ajk5[1]) },
      { label: 'AHLI J/KUASA TAHUN 6', student: toFilledStudent(ajk6[0]) },
      { label: 'AHLI J/KUASA TAHUN 6', student: toFilledStudent(ajk6[1]) },
    ];

    const leftovers: AhliJawatan[] = [
      ...ajk4.slice(2),
      ...ajk5.slice(2),
      ...ajk6.slice(2),
      ...ajkOther,
    ];

    // Place extra AJK into any empty slots first, then append extra rows if more than 6 total
    for (const extra of leftovers) {
      const emptyIdx = slots.findIndex((s) => !s.student);
      const yr = getTahunNumber(extra.tahun, extra.kelas);
      const label = yr ? `AHLI J/KUASA TAHUN ${yr}` : 'AHLI J/KUASA';
      if (emptyIdx !== -1) {
        slots[emptyIdx] = {
          label,
          student: toFilledStudent(extra),
        };
      } else {
        slots.push({
          label,
          student: toFilledStudent(extra),
        });
      }
    }

    const coreRows: Array<{ bil: string; label: string; student: FilledStudent | null }> = [
      { bil: '1.', label: 'PENGERUSI', student: pengerusi },
      { bil: '2.', label: 'NAIB PENGERUSI', student: naibPengerusi },
      { bil: '3.', label: 'SETIAUSAHA', student: setiausaha },
      { bil: '4.', label: 'PENOLONG SETIAUSAHA', student: penSetiausaha },
      { bil: '5.', label: 'BENDAHARI', student: bendahari },
      { bil: '6.', label: 'PENOLONG BENDAHARI', student: penBendahari },
    ];

    const totalFilled =
      coreRows.filter((r) => Boolean(r.student)).length +
      slots.filter((s) => Boolean(s.student)).length;

    return { coreRows, ajkSlots: slots, pengerusi, setiausaha, totalFilled };
  }, [ahli, selectedUnit]);

  if (!isOpen) return null;

  const formattedDate = formatDateMalay(docDate);
  const displayUnit = selectedUnit.trim();
  const displaySchool = schoolNameText.trim() || 'SK AU Keramat';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex flex-col p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block print:overflow-visible">
      {/* Control Toolbar (Screen Only) */}
      <div className="w-full max-w-[210mm] mx-auto mb-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-lg space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0F3D5E] text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Cetak Senarai Ahli Jawatankuasa (Format Rasmi)
              </h2>
              <p className="text-xs text-slate-500">
                2 halaman A4 mengikut format lampiran —{' '}
                <strong className="text-slate-700 font-mono-tabular">
                  {committee.totalFilled}
                </strong>{' '}
                jawatan diisi secara automatik.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Senarai (A4)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Tutup paparan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Unit Kokurikulum
            </label>
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0F3D5E]"
            >
              {availableUnits.length === 0 ? (
                <option value="">Tiada Unit</option>
              ) : (
                availableUnits.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Nama Sekolah
            </label>
            <input
              type="text"
              value={schoolNameText}
              onChange={(e) => setSchoolNameText(e.target.value)}
              placeholder="SK AU Keramat"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Nama Guru Penasihat (Pilihan)
            </label>
            <input
              type="text"
              value={advisorName}
              onChange={(e) => setAdvisorName(e.target.value)}
              placeholder="Kosongkan untuk tulis tangan"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tarikh (Pilihan)
            </label>
            <input
              type="date"
              value={docDate}
              onChange={(e) => setDocDate(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-[#0F3D5E]"
            />
          </div>
        </div>
      </div>

      {/* Printable Official 2-Page Document (Exact Attachment Replica) */}
      <div className="w-full max-w-[210mm] mx-auto space-y-5 print:space-y-0 print-only-sheet print-ajk-portrait font-sans text-black">
        {/* ================= PAGE 1 ================= */}
        <section className="bg-white shadow-xl border border-slate-300 px-10 py-10 sm:px-14 sm:py-12 print:shadow-none print:border-0 print:px-0 print:py-0 print:break-after-page">
          <h1 className="text-center font-bold uppercase underline underline-offset-4 text-[15px] tracking-wide mb-5">
            SENARAI AHLI JAWATANKUASA
          </h1>

          <p className="text-[12.5px] leading-[1.55] text-justify mb-5">
            Pada mematuhi Subperaturan 5(1)(b) dalam Peraturan-Peraturan Pendidikan (Persatuan Sekolah) 1998, Akta Pendidikan 1996 seperti dalam Warta Kerajaan Malaysia Jilid 42, No. 11, Tambahan No.41, Perundangan (A):P.U. (A) 196 bertarikh 21hb Mei 1998, maka berikut ini dikemukakan Senarai Ahli Jawatankuasa{' '}
            <span className="inline-block min-w-[210px] border-b border-black text-center font-semibold px-2 uppercase">
              {displayUnit || '\u00A0'}
            </span>{' '}
            <span>{displaySchool}</span> yang selepas ini disebut sebagai &ldquo;persatuan&rdquo; sahaja.
          </p>

          <table className="w-full border-collapse border-[1.5px] border-black text-[11.5px] leading-tight">
            <thead>
              <tr>
                <th className="border border-black py-2 px-2 w-[7%] text-center font-bold uppercase">
                  BIL
                </th>
                <th
                  colSpan={3}
                  className="border border-black py-2 px-2 text-center font-bold uppercase"
                >
                  JAWATANKUASA
                </th>
              </tr>
            </thead>
            <tbody>
              {committee.coreRows.map((row) => (
                <React.Fragment key={row.bil}>
                  <tr>
                    <td
                      rowSpan={2}
                      className="border border-black px-2 py-2 text-center align-top font-normal"
                    >
                      {row.bil}
                    </td>
                    <td className="border border-black px-2.5 py-[8.5px] w-[31%] uppercase font-normal">
                      {row.label}
                    </td>
                    <td
                      colSpan={2}
                      className="border border-black px-2.5 py-[8.5px] font-semibold uppercase"
                    >
                      {row.student?.name || '\u00A0'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2.5 py-[8.5px] uppercase font-normal">
                      NO.KAD PENGENALAN
                    </td>
                    <td className="border border-black px-2.5 py-[8.5px] w-[37%] font-mono-tabular">
                      {row.student?.ic || '\u00A0'}
                    </td>
                    <td className="border border-black px-2.5 py-[8.5px] w-[25%] uppercase whitespace-nowrap">
                      <span>KELAS: </span>
                      <span className="font-semibold">{row.student?.kelas || ''}</span>
                    </td>
                  </tr>
                </React.Fragment>
              ))}

              {/* Row 7: Ahli Jawatankuasa (6 default slots Tahun 4/5/6 + overflow if needed) */}
              {committee.ajkSlots.map((slot, idx) => (
                <React.Fragment key={`${slot.label}-${idx}`}>
                  <tr>
                    {idx === 0 && (
                      <td
                        rowSpan={committee.ajkSlots.length * 2}
                        className="border border-black px-2 py-2 text-center align-top font-normal"
                      >
                        7.
                      </td>
                    )}
                    <td className="border border-black px-2.5 py-[8.5px] uppercase font-normal">
                      {slot.label}
                    </td>
                    <td
                      colSpan={2}
                      className="border border-black px-2.5 py-[8.5px] font-semibold uppercase"
                    >
                      {slot.student?.name || '\u00A0'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2.5 py-[8.5px] uppercase font-normal">
                      NO.KAD PENGENALAN
                    </td>
                    <td className="border border-black px-2.5 py-[8.5px] font-mono-tabular">
                      {slot.student?.ic || '\u00A0'}
                    </td>
                    <td className="border border-black px-2.5 py-[8.5px] uppercase whitespace-nowrap">
                      <span>{idx === 0 ? 'KELAS : ' : 'KELAS: '}</span>
                      <span className="font-semibold">{slot.student?.kelas || ''}</span>
                    </td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </section>

        {/* ================= PAGE 2 ================= */}
        <section className="bg-white shadow-xl border border-slate-300 px-10 py-12 sm:px-14 sm:py-16 min-h-[260mm] print:min-h-0 print:shadow-none print:border-0 print:px-0 print:pt-10 print:pb-0 text-[12.5px] leading-[1.6]">
          {/* Perakuan Block */}
          <div className="flex items-start gap-4">
            <div className="w-[18%] shrink-0 underline underline-offset-2 font-normal">
              Perakuan:
            </div>
            <div className="flex-1 text-justify">
              <p>
                Kami dengan ini mengaku bahawa Senarai Nama Ahli Jawatankuasa tersebut adalah mematuhi Subseksyen 6.1.1 dalam Artikel Enam dan perlantikan mereka mematuhi Subseksyen 6.1.2 dalam artikel yang sama seperti dalam Undang-Undang dan Peraturan-Peraturan Persatuan.
              </p>

              {/* Pengerusi & Setiausaha Signatures */}
              <div className="grid grid-cols-2 gap-10 mt-14">
                <div>
                  <div className="border-b border-dotted border-black h-7" />
                  <p className="mt-1 flex items-center justify-between text-[12px]">
                    <span>(</span>
                    <span className="font-semibold text-center px-1 uppercase truncate">
                      {committee.pengerusi?.name || '\u00A0'}
                    </span>
                    <span>)</span>
                  </p>
                  <p className="uppercase mt-0.5">PENGERUSI</p>
                  <p className="mt-0.5">
                    Tarikh:{' '}
                    <span className="inline-block min-w-[140px] border-b border-dotted border-black px-1 font-mono-tabular">
                      {formattedDate || '\u00A0'}
                    </span>
                  </p>
                </div>

                <div>
                  <div className="border-b border-dotted border-black h-7" />
                  <p className="mt-1 flex items-center justify-between text-[12px]">
                    <span>(</span>
                    <span className="font-semibold text-center px-1 uppercase truncate">
                      {committee.setiausaha?.name || '\u00A0'}
                    </span>
                    <span>)</span>
                  </p>
                  <p className="uppercase mt-0.5">SETIAUSAHA :</p>
                  <p className="mt-0.5">
                    Tarikh:{' '}
                    <span className="inline-block min-w-[140px] border-b border-dotted border-black px-1 font-mono-tabular">
                      {formattedDate || '\u00A0'}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Pengesahan Block */}
          <div className="flex items-start gap-4 mt-14">
            <div className="w-[18%] shrink-0 underline underline-offset-2 font-normal">
              Pengesahan:
            </div>
            <div className="flex-1 text-justify">
              <p>
                Saya dengan ini mengesahkan bahawa Senarai Ahli Jawatankuasa di atas dan perlantikan mereka adalah mengikut Undang-Undang dan Peraturan-Peraturan (Perlembagaan){' '}
                <span className="inline-block min-w-[200px] border-b border-black text-center font-semibold px-2 uppercase">
                  {displayUnit || '\u00A0'}
                </span>
                , <span>{displaySchool}</span>.
              </p>

              {/* Penasihat Signature */}
              <div className="grid grid-cols-2 gap-10 mt-12">
                <div>
                  <div className="border-b border-dotted border-black h-7" />
                  <p className="mt-1 flex items-center justify-between text-[12px]">
                    <span>(</span>
                    <span className="font-semibold text-center px-1 uppercase truncate">
                      {advisorName.trim() || '\u00A0'}
                    </span>
                    <span>)</span>
                  </p>
                  <p className="uppercase mt-0.5">PENASIHAT :</p>
                  <p className="mt-0.5">
                    Tarikh:{' '}
                    <span className="inline-block min-w-[140px] border-b border-dotted border-black px-1 font-mono-tabular">
                      {formattedDate || '\u00A0'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Disemak oleh & Disahkan oleh */}
              <div className="grid grid-cols-2 gap-10 mt-20">
                <div>
                  <p className="mb-12">Disemak oleh:</p>
                  <div className="border-b border-dotted border-black w-full" />
                </div>

                <div>
                  <p className="mb-12">Disahkan oleh:</p>
                  <div className="border-b border-dotted border-black w-full" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
