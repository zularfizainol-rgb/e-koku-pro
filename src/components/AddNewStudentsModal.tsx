import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  ShieldCheck,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { AhliJawatan, resolveJantina, UnitCatalogItem } from '../types/ekoku';
import { saveMembersBatch } from '../services/ekokuApi';
import {
  normalizeKelasDisplay,
  normalizeStudentIc,
  normalizeTahunLabel,
  PENDING_UNIT_LABEL,
} from '../utils/unitCatalog';

interface AddNewStudentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingAhli: AhliJawatan[];
  units: UnitCatalogItem[];
  onRefresh: () => Promise<void>;
  onSuccess: (message: string) => void;
}

interface ParsedNewStudent {
  studentId: string;
  noIc: string;
  name: string;
  jantina: 'L' | 'P';
  tahun: string;
  kelas: string;
  rumahSukan: string;
  status: 'new' | 'exists' | 'wrong_stream' | 'invalid';
  reason?: string;
}

function normHeader(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickCol(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    if (row[k]) return row[k].trim();
  }
  return '';
}

function cleanVal(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(Math.round(val)) : '';
  }
  return String(val).trim();
}

export const AddNewStudentsModal: React.FC<AddNewStudentsModalProps> = ({
  isOpen,
  onClose,
  existingAhli,
  units,
  onRefresh,
  onSuccess,
}) => {
  const [inputMode, setInputMode] = useState<'excel' | 'paste'>('excel');
  const [streamFilter, setStreamFilter] = useState<'Tahun 4' | 'Tahun 5' | 'Tahun 6' | 'Semua'>(
    'Tahun 4'
  );
  const [pasteText, setPasteText] = useState('');
  const [fileName, setFileName] = useState('');
  const [rawCandidates, setRawCandidates] = useState<
    Array<{
      ic: string;
      name: string;
      jantina: string;
      tahun: string;
      kelas: string;
      rumahSukan: string;
    }>
  >([]);
  const [parseError, setParseError] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState('');

  const rumahSukanUnits = useMemo(
    () => units.filter((u) => u.type === 'Rumah Sukan'),
    [units]
  );

  // Build canonical set of all existing student ICs (handling dropped leading zero)
  const existingIcSet = useMemo(() => {
    const set = new Set<string>();
    for (const a of existingAhli) {
      const id = normalizeStudentIc(a.studentId).toLowerCase();
      const ic = normalizeStudentIc(a.noIc).toLowerCase();
      for (const cand of [id, ic]) {
        if (!cand) continue;
        set.add(cand);
        if (cand.length === 12 && cand.startsWith('0')) set.add(cand.slice(1));
        if (cand.length === 11) set.add(`0${cand}`);
      }
    }
    return set;
  }, [existingAhli]);

  const evaluatedRows = useMemo<ParsedNewStudent[]>(() => {
    const seenBatch = new Set<string>();
    return rawCandidates.map((c) => {
      const cleanIc = normalizeStudentIc(c.ic);
      const cleanName = c.name.trim().replace(/\s+/g, ' ');
      const cleanKelas = normalizeKelasDisplay(c.kelas) || '-';
      const normTahun = normalizeTahunLabel(c.tahun, cleanKelas);
      const jantina = resolveJantina(cleanName, c.jantina);
      const rumah = c.rumahSukan.trim().replace(/\s+/g, ' ');

      if (!cleanIc || !cleanName) {
        return {
          studentId: cleanIc,
          noIc: cleanIc,
          name: cleanName || '(Tiada nama)',
          jantina,
          tahun: normTahun,
          kelas: cleanKelas,
          rumahSukan: rumah,
          status: 'invalid',
          reason: !cleanIc ? 'No. IC kosong' : 'Nama kosong',
        };
      }

      const key = cleanIc.toLowerCase();
      if (
        existingIcSet.has(key) ||
        (key.length === 12 && key.startsWith('0') && existingIcSet.has(key.slice(1))) ||
        (key.length === 11 && existingIcSet.has(`0${key}`))
      ) {
        return {
          studentId: cleanIc,
          noIc: cleanIc,
          name: cleanName,
          jantina,
          tahun: normTahun,
          kelas: cleanKelas,
          rumahSukan: rumah,
          status: 'exists',
          reason: 'Sudah ada dalam sistem (dikekalkan)',
        };
      }

      if (streamFilter !== 'Semua' && normTahun.toLowerCase() !== streamFilter.toLowerCase()) {
        return {
          studentId: cleanIc,
          noIc: cleanIc,
          name: cleanName,
          jantina,
          tahun: normTahun,
          kelas: cleanKelas,
          rumahSukan: rumah,
          status: 'wrong_stream',
          reason: `Bukan ${streamFilter}`,
        };
      }

      if (seenBatch.has(key)) {
        return {
          studentId: cleanIc,
          noIc: cleanIc,
          name: cleanName,
          jantina,
          tahun: normTahun,
          kelas: cleanKelas,
          rumahSukan: rumah,
          status: 'exists',
          reason: 'Pendua dalam fail ini',
        };
      }
      seenBatch.add(key);

      return {
        studentId: cleanIc,
        noIc: cleanIc,
        name: cleanName,
        jantina,
        tahun: normTahun,
        kelas: cleanKelas,
        rumahSukan: rumah,
        status: 'new',
      };
    });
  }, [rawCandidates, existingIcSet, streamFilter]);

  const counts = useMemo(() => {
    let n = 0;
    let ex = 0;
    let ws = 0;
    let inv = 0;
    for (const r of evaluatedRows) {
      if (r.status === 'new') n++;
      else if (r.status === 'exists') ex++;
      else if (r.status === 'wrong_stream') ws++;
      else inv++;
    }
    return { newCount: n, existsCount: ex, wrongStreamCount: ws, invalidCount: inv };
  }, [evaluatedRows]);

  if (!isOpen) return null;

  async function handleFileSelect(file?: File) {
    if (!file) return;
    setParseError('');
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setParseError('Fail Excel tidak mempunyai helaian data.');
        return;
      }
      const ws = wb.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
        defval: '',
        raw: true,
      });
      if (rows.length === 0) {
        setParseError('Fail Excel ini kosong.');
        return;
      }
      const parsed = rows.map((raw) => {
        const n: Record<string, string> = {};
        for (const [k, v] of Object.entries(raw)) {
          n[normHeader(k)] = cleanVal(v);
        }
        return {
          ic: pickCol(n, [
            'noic',
            'nokp',
            'nokadpengenalan',
            'kadpengenalan',
            'ic',
            'idmurid',
            'noapdm',
            'apdm',
            'id',
          ]),
          name: pickCol(n, ['namamurid', 'namapenuh', 'nama', 'name']),
          jantina: pickCol(n, ['jantina', 'gender', 'lp']),
          tahun: pickCol(n, ['tahun', 'aliran', 'darjah', 'tingkatan']),
          kelas: pickCol(n, ['kelas', 'namakelas', 'class']),
          rumahSukan: pickCol(n, ['rumahsukan', 'rumah', 'rs']),
        };
      });
      setRawCandidates(parsed);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal membaca fail Excel / CSV.'
      );
    }
  }

  function handleParsePaste() {
    setParseError('');
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setParseError('Sila tampal sekurang-kurangnya satu baris data murid.');
      return;
    }
    const parsed = lines.map((line) => {
      const parts = line.includes('\t')
        ? line.split('\t')
        : line.includes(';')
          ? line.split(';')
          : line.split(',');
      const cols = parts.map((p) => p.trim());
      return {
        ic: cols[0] || '',
        name: cols[1] || '',
        jantina: cols[2] || '',
        tahun: cols[3] || (streamFilter === 'Semua' ? 'Tahun 4' : streamFilter),
        kelas: cols[4] || '',
        rumahSukan: cols[5] || '',
      };
    });
    setRawCandidates(parsed);
    setFileName('Tampalan Manual');
  }

  async function handleConfirmAdd() {
    const toAdd = evaluatedRows.filter((r) => r.status === 'new');
    if (toAdd.length === 0) return;
    setSaving(true);
    setProgress(`Menambah 0/${toAdd.length}...`);
    setParseError('');
    try {
      const records = toAdd.map((r) => {
        if (r.rumahSukan) {
          const matchedRumah = rumahSukanUnits.find(
            (u) => u.name.toLowerCase() === r.rumahSukan.toLowerCase()
          );
          return {
            studentId: r.studentId,
            noIc: r.noIc,
            name: r.name,
            tahun: r.tahun,
            kelas: r.kelas,
            jantina: r.jantina,
            kategori: 'Rumah Sukan',
            unit: matchedRumah ? matchedRumah.name : r.rumahSukan,
            jawatan: 'Ahli Aktif',
            skorJawatan: 4,
          };
        }
        return {
          studentId: r.studentId,
          noIc: r.noIc,
          name: r.name,
          tahun: r.tahun,
          kelas: r.kelas,
          jantina: r.jantina,
          kategori: undefined,
          unit: PENDING_UNIT_LABEL,
          jawatan: 'Ahli Aktif',
          skorJawatan: 4,
        };
      });

      await saveMembersBatch(records, (done, total) => {
        setProgress(`Menyimpan ${done}/${total} murid baharu...`);
      });
      await onRefresh();
      onSuccess(
        `${toAdd.length} murid baharu berjaya ditambah tanpa mengganggu data Tahun 5 & 6 sedia ada (${counts.existsCount} rekod sedia ada dilangkau).`
      );
      setRawCandidates([]);
      setPasteText('');
      setFileName('');
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal menyimpan senarai murid baharu.'
      );
    } finally {
      setSaving(false);
      setProgress('');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tambah Murid Baharu (Selamat — Tidak Usik Tahun 5 &amp; 6)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sistem hanya <strong>menambah</strong> No. IC yang belum wujud. Semua data Tahun 5, Tahun 6, unit dan jawatan sedia ada dikekalkan sepenuhnya.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {/* Safety banner & stream filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
            <div className="flex items-center gap-2 text-xs text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Mod perlindungan aktif: <strong>Rekod sedia ada akan dilangkau secara automatik.</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor="new-student-stream-filter"
                className="text-xs font-semibold text-emerald-900 whitespace-nowrap"
              >
                Import Aliran:
              </label>
              <select
                id="new-student-stream-filter"
                value={streamFilter}
                onChange={(e) =>
                  setStreamFilter(
                    e.target.value as 'Tahun 4' | 'Tahun 5' | 'Tahun 6' | 'Semua'
                  )
                }
                className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-emerald-300 rounded-lg text-slate-800"
              >
                <option value="Tahun 4">Tahun 4 sahaja</option>
                <option value="Tahun 5">Tahun 5 sahaja</option>
                <option value="Tahun 6">Tahun 6 sahaja</option>
                <option value="Semua">Semua aliran (IC baharu sahaja)</option>
              </select>
            </div>
          </div>

          {/* Mode tabs */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setInputMode('excel');
                setParseError('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                inputMode === 'excel'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Muat Naik Excel / CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('paste');
                setParseError('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                inputMode === 'paste'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Tampal dari Excel / APDM</span>
            </button>
          </div>

          {inputMode === 'excel' ? (
            <div className="border border-dashed border-slate-300 rounded-xl p-5 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs space-y-1">
                <p className="font-semibold text-slate-800">
                  Pilih fail Excel / CSV murid baharu (unit kokurikulum tidak wajib)
                </p>
                <p className="text-slate-500">
                  Lajur disokong: <strong>No. IC</strong>, <strong>Nama Murid</strong>,{' '}
                  <strong>Jantina</strong>, <strong>Tahun</strong>, <strong>Kelas</strong>, dan{' '}
                  <strong>Rumah Sukan</strong> (pilihan).
                </p>
                {fileName && (
                  <p className="text-emerald-700 font-semibold">Fail dipilih: {fileName}</p>
                )}
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-4 h-4" />
                <span>Pilih Fail</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    handleFileSelect(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-600">
                Salin &amp; tampal baris daripada Excel / APDM mengikut turutan:{' '}
                <strong className="font-mono-tabular">
                  No. IC [Tab/Koma] Nama Murid [Tab/Koma] Jantina [Tab/Koma] Tahun [Tab/Koma] Kelas [Tab/Koma] Rumah Sukan (pilihan)
                </strong>
              </p>
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'160214105121\tAhmad bin Ali\tL\tTahun 4\t4 Bestari\n160521108842\tSiti Nur binti Hassan\tP\tTahun 4\t4 Cerdik'}
                className="w-full p-3 text-xs font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
              />
              <button
                type="button"
                onClick={handleParsePaste}
                className="px-3.5 py-1.5 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Semak &amp; Pratonton Data Tampalan
              </button>
            </div>
          )}

          {parseError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Evaluation Preview */}
          {evaluatedRows.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono-tabular">
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                  <span className="block text-[10px] font-sans uppercase text-emerald-700">
                    Akan Ditambah
                  </span>
                  <strong className="text-base">{counts.newCount}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-900">
                  <span className="block text-[10px] font-sans uppercase text-sky-700">
                    Dilangkau (Wujud)
                  </span>
                  <strong className="text-base">{counts.existsCount}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                  <span className="block text-[10px] font-sans uppercase text-slate-500">
                    Lain Aliran
                  </span>
                  <strong className="text-base">{counts.wrongStreamCount}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
                  <span className="block text-[10px] font-sans uppercase text-rose-700">
                    Tidak Lengkap
                  </span>
                  <strong className="text-base">{counts.invalidCount}</strong>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2 px-3">No. IC</th>
                      <th className="py-2 px-3">Nama Murid</th>
                      <th className="py-2 px-3">Aliran &amp; Kelas</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {evaluatedRows.slice(0, 150).map((r, i) => (
                      <tr key={`${r.studentId}-${i}`}>
                        <td className="py-2 px-3 font-mono-tabular text-slate-700">
                          {r.noIc || '—'}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">{r.name}</td>
                        <td className="py-2 px-3 text-slate-600">
                          {r.tahun} · {r.kelas} ({r.jantina})
                        </td>
                        <td className="py-2 px-3">
                          {r.status === 'new' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Baharu
                            </span>
                          ) : r.status === 'exists' ? (
                            <span className="text-sky-700">{r.reason}</span>
                          ) : r.status === 'wrong_stream' ? (
                            <span className="text-slate-400">{r.reason}</span>
                          ) : (
                            <span className="text-rose-600">{r.reason}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {evaluatedRows.length > 150 && (
                  <p className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-200">
                    Menunjukkan 150 daripada {evaluatedRows.length} baris. Kesemua {counts.newCount} murid baharu akan dimasukkan semasa disimpan.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 font-mono-tabular">
            {counts.newCount > 0
              ? `${counts.newCount} murid baharu sedia dimasukkan.`
              : 'Belum ada murid baharu untuk dimasukkan.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmAdd}
              disabled={saving || counts.newCount === 0}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {saving ? progress || 'Menyimpan...' : `Tambah ${counts.newCount} Murid Baharu`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
