import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Printer, X } from 'lucide-react';
import { SchoolProfile } from '../types/ekoku';
import { isDefaultSchoolName } from '../services/ekokuApi';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

interface PerlembagaanPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  unitName: string;
  unitCategory?: string;
  schoolProfile?: SchoolProfile;
}

const DEFAULT_PERLEMBAGAAN_PDF = '/assets/aistudio/Perlembagaan_Unit_Koko_4d82cf2e.pdf';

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

function categoryHeadingLabel(cat?: string): string {
  const lower = String(cat || '').toLowerCase();
  if (lower.includes('beruniform')) return 'BADAN BERUNIFORM';
  if (lower.includes('kelab') || lower.includes('persatuan')) return 'KELAB DAN PERSATUAN';
  if (lower.includes('sukan') || lower.includes('permainan')) return 'SUKAN DAN PERMAINAN';
  if (lower.includes('rumah')) return 'RUMAH SUKAN';
  return String(cat || 'UNIT KOKURIKULUM').toUpperCase();
}

export const PerlembagaanPrintModal: React.FC<PerlembagaanPrintModalProps> = ({
  isOpen,
  onClose,
  unitName,
  unitCategory,
  schoolProfile,
}) => {
  const defaultSchoolName = useMemo(() => {
    const raw = String(schoolProfile?.schoolName || '').trim();
    if (!raw || isDefaultSchoolName(raw)) return 'SEKOLAH KEBANGSAAN AU KERAMAT';
    return raw.toUpperCase();
  }, [schoolProfile?.schoolName]);

  const defaultHeadmaster = useMemo(() => {
    const raw = String(schoolProfile?.headmasterName || '').trim();
    return raw ? raw.toUpperCase() : 'ZULKAIMI BIN MUHAMMAD';
  }, [schoolProfile?.headmasterName]);

  const [schoolText, setSchoolText] = useState(defaultSchoolName);
  const [kategoriText, setKategoriText] = useState(categoryHeadingLabel(unitCategory));
  const [namaUnit, setNamaUnit] = useState(unitName || '');
  const [namaGuruBesar, setNamaGuruBesar] = useState(defaultHeadmaster);
  const [tarikhSah, setTarikhSah] = useState('');
  const [matlamatText, setMatlamatText] = useState(
    'Untuk melahirkan murid-murid yang bertanggungjawab, berdikari, berdisiplin dan berkemahiran melalui aktiviti kokurikulum di sekolah.'
  );
  const [objektif1, setObjektif1] = useState(
    'Melahirkan murid-murid yang mempunyai pengetahuan dalam kepanduan.'
  );
  const [objektif2, setObjektif2] = useState(
    'Menerapkan sifat-sifat kepemimpinan yang tulen melalui program kepanduan.'
  );
  const [objektif3, setObjektif3] = useState(
    'Menampilkan murid-murid yang mempunyai nilai murni, sihat dan berguna sebagai penduduk global.'
  );

  useEffect(() => {
    if (!isOpen) return;
    setSchoolText(defaultSchoolName);
    setKategoriText(categoryHeadingLabel(unitCategory));
    setNamaUnit(unitName || '');
    setNamaGuruBesar(defaultHeadmaster);
  }, [isOpen, unitName, unitCategory, defaultSchoolName, defaultHeadmaster]);

  if (!isOpen) return null;

  const hasSchoolLogo = Boolean(schoolProfile?.schoolLogo?.trim());
  const hasTs25Logo = Boolean(schoolProfile?.ts25Logo?.trim());
  const rightUsesSchoolLogo = !hasTs25Logo && hasSchoolLogo;

  const displayUnitTitle = [kategoriText.trim(), namaUnit.trim()]
    .filter(Boolean)
    .join(' ')
    .toUpperCase();

  const displaySchoolTitleCase =
    schoolText.trim() === 'SEKOLAH KEBANGSAAN AU KERAMAT'
      ? 'Sekolah Kebangsaan AU Keramat'
      : schoolText.trim();

  const displayTarikh = formatDateMalay(tarikhSah);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/70 backdrop-blur-[1px] flex flex-col overflow-y-auto print:static print:bg-white print:overflow-visible print:block">
      {/* Toolbar (hidden on print) */}
      <div className="sticky top-0 z-10 bg-white border-b border-slate-200 shadow-sm px-4 py-3 no-print">
        <div className="max-w-5xl mx-auto space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Perlembagaan Unit Kokurikulum (3 Muka Surat)
              </h2>
              <p className="text-[11px] text-slate-500">
                Templat rasmi 12 perkara mengikut lampiran. Sunting jika perlu, kemudian tekan <strong>Cetak Perlembagaan (A4)</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={DEFAULT_PERLEMBAGAAN_PDF}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>PDF Asal</span>
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Perlembagaan (A4)</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Kategori Unit
              </label>
              <input
                type="text"
                value={kategoriText}
                onChange={(e) => setKategoriText(e.target.value)}
                placeholder="SUKAN DAN PERMAINAN"
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">Nama Unit</label>
              <input
                type="text"
                value={namaUnit}
                onChange={(e) => setNamaUnit(e.target.value)}
                placeholder="BADMINTON / PENGAKAP"
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Nama Guru Besar
              </label>
              <input
                type="text"
                value={namaGuruBesar}
                onChange={(e) => setNamaGuruBesar(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Tarikh Kelulusan
              </label>
              <input
                type="date"
                value={tarikhSah}
                onChange={(e) => setTarikhSah(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white font-mono-tabular"
              />
            </div>
          </div>

          <details className="text-xs">
            <summary className="cursor-pointer font-semibold text-[#0F3D5E] hover:underline select-none">
              Sunting Matlamat, Objektif &amp; Nama Sekolah (Pilihan)
            </summary>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-0.5">
                  Nama Sekolah (Kepala Surat)
                </label>
                <input
                  type="text"
                  value={schoolText}
                  onChange={(e) => setSchoolText(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-0.5">
                  1. Matlamat
                </label>
                <textarea
                  rows={2}
                  value={matlamatText}
                  onChange={(e) => setMatlamatText(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-0.5">
                  2.1 Objektif 1
                </label>
                <input
                  type="text"
                  value={objektif1}
                  onChange={(e) => setObjektif1(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-0.5">
                  2.2 Objektif 2
                </label>
                <input
                  type="text"
                  value={objektif2}
                  onChange={(e) => setObjektif2(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-0.5">
                  2.3 Objektif 3
                </label>
                <input
                  type="text"
                  value={objektif3}
                  onChange={(e) => setObjektif3(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                />
              </div>
            </div>
          </details>
        </div>
      </div>

      {/* Printable 3-Page Perlembagaan */}
      <div className="flex-1 p-4 sm:p-8 space-y-6 print:p-0 print:space-y-0 print-only-sheet print-dokumen-portrait">
        {/* Muka Surat 1 */}
        <article className="mx-auto bg-white text-black w-full max-w-[210mm] min-h-[297mm] p-[16mm] shadow-lg rounded-sm font-sans text-[11pt] leading-[1.45] print:shadow-none print:rounded-none print:p-0 print:min-h-0">
          {/* Header with Logos */}
          <div className="flex items-center justify-between gap-4 pb-3">
            <div className="w-[70px] h-[70px] flex items-center justify-center shrink-0">
              <SchoolCrestLogo
                src={schoolProfile?.schoolLogo}
                alt="Logo Sekolah"
                className="w-[66px] h-[66px]"
              />
            </div>
            <div className="flex-1 text-center leading-tight">
              <p className="text-[15.5px] font-bold uppercase tracking-wide text-black">
                {schoolText}
              </p>
              <p className="text-[12px] font-semibold uppercase text-black mt-0.5">
                JALAN 5/56, AU3
              </p>
              <p className="text-[12px] font-semibold uppercase text-black">
                54200 KUALA LUMPUR
              </p>
            </div>
            <div className="w-[70px] h-[70px] flex items-center justify-center shrink-0">
              {rightUsesSchoolLogo ? (
                <SchoolCrestLogo
                  src={schoolProfile?.schoolLogo}
                  alt="Logo Sekolah"
                  className="w-[66px] h-[66px]"
                />
              ) : (
                <Ts25BadgeLogo
                  src={schoolProfile?.ts25Logo}
                  alt="Logo TS25"
                  className="w-[66px] h-[66px]"
                />
              )}
            </div>
          </div>

          {/* Document Title */}
          <div className="text-center mt-1 mb-6 space-y-1">
            <h1 className="text-[13pt] font-bold uppercase tracking-wide">
              PERLEMBAGAAN
            </h1>
            <p className="text-[10.5pt] uppercase tracking-tight">
              BADAN BERUNIFORM / KELAB DAN PERSATUAN / SUKAN DAN PERMAINAN
            </p>
            <p className="text-[13pt] font-bold uppercase underline underline-offset-4 pt-1">
              {displayUnitTitle || 'UNIT KOKURIKULUM'}
            </p>
          </div>

          {/* Clauses 1-5 */}
          <div className="space-y-4">
            <section>
              <h2 className="font-bold uppercase">1. MATLAMAT</h2>
              <p className="mt-0.5 text-justify">{matlamatText}</p>
            </section>

            <section>
              <h2 className="font-bold uppercase">2. OBJEKTIF</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>{objektif1}</li>
                <li>{objektif2}</li>
                <li>{objektif3}</li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">3. KEAHLIAN</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>Dibuka kepada semua murid di sekolah ini.</li>
                <li>
                  Permohonan menjadi ahli adalah dengan pengisian borang permohonan yang disediakan oleh pihak sekolah.
                </li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">4. GURU PENASIHAT</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>Terdiri daripada guru-guru sekolah ini.</li>
                <li>
                  Mempunyai kuasa mutlak dalam merancang, melaksana atau membatalkan sesuatu aktiviti yang difikirkan perlu dan sesuai untuk murid-murid.
                </li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">5. AHLI JAWATANKUASA</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>Dilantik semasa Mesyuarat Agung Tahunan.</li>
                <li>
                  Ahli yang hadir dan ahli yang tidak hadir bersebab layak dicalonkan sebagai ahli jawatankuasa.
                </li>
                <li>Pemilihan ahli jawatankuasa adalah melalui undian.</li>
                <li>
                  Ahli jawatankuasa kecil boleh dilantik oleh guru penasihat tanpa mengadakan mesyuarat.
                </li>
                <li>
                  Ahli jawatankuasa yang hendak meletakkan jawatan hendaklah menghantar surat perletakan jawatan kepada guru penasihat.
                </li>
                <li>
                  Guru penasihat boleh menambah ahli jawatankuasa jika difikirkan perlu.
                </li>
                <li>
                  Ahli jawatankuasa wajib terdiri daripada PENGERUSI, NAIB PENGERUSI, SETIAUSAHA, PENOLONG SETIAUSAHA, BENDAHARI, PENOLONG BENDAHARI dan AJK ALIRAN.
                </li>
              </ol>
            </section>
          </div>
        </article>

        {/* Muka Surat 2 */}
        <article className="mx-auto bg-white text-black w-full max-w-[210mm] min-h-[297mm] p-[16mm] shadow-lg rounded-sm font-sans text-[11pt] leading-[1.45] break-before-page print:shadow-none print:rounded-none print:p-0 print:min-h-0">
          <div className="space-y-4 pt-2">
            <section>
              <h2 className="font-bold uppercase">6. DERMA DAN YURAN KEAHLIAN</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>
                  Sumber utama kewangan persatuan/kelab adalah melalui kutipan derma yang ditetapkan dan diminitkan dalam Mesyuarat Agung Tahunan.
                </li>
                <li>
                  Ahli yang menyertai aktiviti yang memerlukan perbelanjaan besar boleh memohon derma khas bagi membiayai projek tersebut.
                </li>
                <li>
                  Yuran keahlian tahunan hanya boleh dikutip selepas menerima surat rasmi dari persatuan badan beruniform melalui sekolah.
                </li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">7. KEHADIRAN/PENYERTAAN</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>
                  Ahli persatuan/kelab dikehendaki menghadiri semua aktiviti yang dirancang dan dijalankan sepanjang tahun.
                </li>
                <li>
                  Jika ahli tidak menghadiri tiga perjumpaan secara berterusan, surat akan dikeluarkan oleh pihak sekolah untuk dijawab oleh ibubapa atau penjaga.
                </li>
                <li>
                  Kegagalan berbuat demikian boleh dikenakan tindakan disiplin dan kehilangan hak-hak keahlian persatuan/kelab.
                </li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">8. AKTIVITI</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>Dijalankan seperti yang dirancang dalam Mesyuarat Agung Tahunan.</li>
                <li>
                  Sebarang pindaan aktiviti akan dibuat oleh guru penasihat dan diumumkan kepada pengetahuan ahli.
                </li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">9. PERATURAN-PERATURAN</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>Peraturan sekolah adalah menjadi peraturan asas.</li>
                <li>Peraturan khas yang ditetapkan hendaklah dipatuhi oleh semua ahli.</li>
                <li>Ahli-ahli yang melanggar peraturan akan dikenakan tindakan tatatertib.</li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">10. TINDAKAN DISIPLIN</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>
                  Diambil terhadap ahli-ahli yang melanggar perlembagaan persatuan/kelab dan tidak mematuhi peraturan yang ditetapkan.
                </li>
                <li>
                  Tindakan disiplin adalah mengikut cara berikut :
                  <ol className="list-decimal pl-6 mt-0.5 space-y-0.5">
                    <li>Amaran lisan</li>
                    <li>Amaran bertulis</li>
                    <li>Gantung keahlian</li>
                    <li>Pecat keahlian</li>
                  </ol>
                </li>
                <li>
                  Ahli yang dikenakan tindakan disiplin akan hilang semua hak keahlian.
                </li>
                <li>
                  Ahli yang tidak berpuas hati dengan tindakan yang diambil boleh membuat rayuan kepada guru penasihat secara bertulis dan keputusan guru penasihat adalah muktamad.
                </li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">11. PINDAAN PERLEMBAGAAN</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>Mana-mana bahagian dalam perlembagaan ini sah sehingga ia dipinda.</li>
                <li>
                  Cadangan pindaan perlembagaan boleh dibuat oleh ahli, ahli jawatankuasa, guru penasihat atau pentadbir sekolah secara bertulis.
                </li>
              </ol>
            </section>
          </div>
        </article>

        {/* Muka Surat 3 */}
        <article className="mx-auto bg-white text-black w-full max-w-[210mm] min-h-[297mm] p-[16mm] shadow-lg rounded-sm font-sans text-[11pt] leading-[1.45] break-before-page print:shadow-none print:rounded-none print:p-0 print:min-h-0">
          <div className="space-y-5 pt-2">
            <section>
              <ol className="list-decimal pl-8 space-y-0.5 text-justify" start={3}>
                <li>
                  Satu mesyuarat khas yang dihadiri oleh guru penasihat dan ahli jawatankuasa akan membincangkan cadangan tersebut dan meluluskannya jika perlu.
                </li>
                <li>
                  Setiap pindaan yang telah diluluskan hendaklah dipamirkan dan disahkan oleh guru besar.
                </li>
              </ol>
            </section>

            <section>
              <h2 className="font-bold uppercase">12. HAL-HAL LAIN</h2>
              <ol className="list-decimal pl-8 mt-0.5 space-y-0.5 text-justify">
                <li>
                  Setiap ahli perlu mengetahui tanggungjawab sendiri terhadap aktiviti yang dijalankan.
                </li>
                <li>
                  Ahli-ahli hendaklah sentiasa peka dan mengikuti aktiviti dengan penuh minat.
                </li>
              </ol>
            </section>

            <p className="pt-4">Kelulusan Penolong Pendaftar Persatuan / Kelab Sekolah</p>

            <div className="grid grid-cols-2 gap-8 pt-12 items-start">
              <div className="leading-[1.4]">
                <div className="border-b border-dotted border-black w-64 mb-1.5" />
                <p className="font-bold uppercase">
                  EN {namaGuruBesar || 'ZULKAIMI BIN MUHAMMAD'}
                </p>
                <p className="font-bold">Guru Besar</p>
                <p className="font-bold">{displaySchoolTitleCase}</p>
                <p className="font-bold">Kuala Lumpur</p>
              </div>
              <div className="pt-1">
                <span>Tarikh : </span>
                <span className="inline-block border-b border-dotted border-black min-w-[160px] text-center px-2">
                  {displayTarikh}
                </span>
              </div>
            </div>

            <p className="pt-6">Cap sekolah:</p>
          </div>
        </article>
      </div>
    </div>
  );
};
