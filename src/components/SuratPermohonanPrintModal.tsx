import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Printer, X } from 'lucide-react';
import { SchoolProfile } from '../types/ekoku';
import { isDefaultSchoolName } from '../services/ekokuApi';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

interface SuratPermohonanPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  unitName: string;
  unitCategory?: string;
  schoolProfile?: SchoolProfile;
}

const DEFAULT_SURAT_PDF = '/assets/aistudio/SURAT_PERMOHONAN_KELULUSAN__f0f3d7f6.pdf';

function formatDateMalay(isoDate: string): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('ms-MY', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function LetterHeader({
  schoolProfile,
  schoolName,
}: {
  schoolProfile?: SchoolProfile;
  schoolName: string;
}) {
  const hasSchoolLogo = Boolean(schoolProfile?.schoolLogo?.trim());
  const hasTs25Logo = Boolean(schoolProfile?.ts25Logo?.trim());
  const rightUsesSchoolLogo = !hasTs25Logo && hasSchoolLogo;

  return (
    <div className="flex items-center justify-between gap-4 pb-2.5 border-b-[2.5px] border-black">
      <div className="w-[74px] h-[74px] flex items-center justify-center shrink-0">
        <SchoolCrestLogo
          src={schoolProfile?.schoolLogo}
          alt="Logo Sekolah"
          className="w-[70px] h-[70px]"
        />
      </div>
      <div className="flex-1 text-center leading-tight">
        <p className="text-[16px] font-bold tracking-wide uppercase text-black">
          {schoolName}
        </p>
        <p className="text-[12.5px] font-bold uppercase text-black mt-0.5">
          JALAN 5/56, AU3
        </p>
        <p className="text-[12.5px] font-bold uppercase text-black">
          54200 KUALA LUMPUR
        </p>
      </div>
      <div className="w-[74px] h-[74px] flex items-center justify-center shrink-0">
        {rightUsesSchoolLogo ? (
          <SchoolCrestLogo
            src={schoolProfile?.schoolLogo}
            alt="Logo Sekolah"
            className="w-[70px] h-[70px]"
          />
        ) : (
          <Ts25BadgeLogo
            src={schoolProfile?.ts25Logo}
            alt="Logo TS25"
            className="w-[70px] h-[70px]"
          />
        )}
      </div>
    </div>
  );
}

export const SuratPermohonanPrintModal: React.FC<SuratPermohonanPrintModalProps> = ({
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
  const [namaUnit, setNamaUnit] = useState(unitName || '');
  const [tahun, setTahun] = useState('2026');
  const [rujKami, setRujKami] = useState('SKAUK.600-3/3/1 ( )');
  const [tarikhKelulusan, setTarikhKelulusan] = useState('');
  const [rujPermohonan, setRujPermohonan] = useState('');
  const [tarikhPermohonan, setTarikhPermohonan] = useState('');
  const [tarikhKuatkuasa, setTarikhKuatkuasa] = useState('');
  const [ketuaPenasihat, setKetuaPenasihat] = useState('');
  const [namaGuruBesar, setNamaGuruBesar] = useState(defaultHeadmaster);

  useEffect(() => {
    if (!isOpen) return;
    setSchoolText(defaultSchoolName);
    setNamaGuruBesar(defaultHeadmaster);
    setNamaUnit(unitName || '');
  }, [isOpen, unitName, defaultSchoolName, defaultHeadmaster]);

  if (!isOpen) return null;

  const displayUnit = namaUnit.trim().toUpperCase();
  const displaySchoolTitleCase =
    schoolText.trim() === 'SEKOLAH KEBANGSAAN AU KERAMAT'
      ? 'Sekolah Kebangsaan AU Keramat'
      : schoolText.trim();
  const displayTarikhKelulusan = formatDateMalay(tarikhKelulusan);
  const displayTarikhPermohonan = formatDateMalay(tarikhPermohonan);
  const displayTarikhKuatkuasa = formatDateMalay(tarikhKuatkuasa);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/70 backdrop-blur-[1px] flex flex-col overflow-y-auto print:static print:bg-white print:overflow-visible print:block">
      {/* Toolbar (hidden on print) */}
      <div className="sticky top-0 z-10 bg-white border-b border-slate-200 shadow-sm px-4 py-3 no-print">
        <div className="max-w-5xl mx-auto space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Surat Permohonan &amp; Kelulusan Penubuhan (2 Muka Surat)
              </h2>
              <p className="text-[11px] text-slate-500">
                {unitCategory ? `${unitCategory} · ` : ''}
                Isi maklumat jika perlu, kemudian tekan <strong>Cetak Surat (A4)</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={DEFAULT_SURAT_PDF}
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
                <span>Cetak Surat (A4)</span>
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
                Nama Unit / Persatuan
              </label>
              <input
                type="text"
                value={namaUnit}
                onChange={(e) => setNamaUnit(e.target.value)}
                placeholder="cth: Badminton / Pengakap"
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">Tahun</label>
              <input
                type="text"
                value={tahun}
                onChange={(e) => setTahun(e.target.value)}
                placeholder="2026"
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white font-mono-tabular"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">Ruj. Kami</label>
              <input
                type="text"
                value={rujKami}
                onChange={(e) => setRujKami(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white font-mono-tabular"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Tarikh Surat
              </label>
              <input
                type="date"
                value={tarikhKelulusan}
                onChange={(e) => setTarikhKelulusan(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white font-mono-tabular"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Ruj. Surat Permohonan
              </label>
              <input
                type="text"
                value={rujPermohonan}
                onChange={(e) => setRujPermohonan(e.target.value)}
                placeholder="Biarkan kosong jika isi tangan"
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Tarikh Permohonan
              </label>
              <input
                type="date"
                value={tarikhPermohonan}
                onChange={(e) => setTarikhPermohonan(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white font-mono-tabular"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Tarikh Berkuatkuasa / Mula
              </label>
              <input
                type="date"
                value={tarikhKuatkuasa}
                onChange={(e) => setTarikhKuatkuasa(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white font-mono-tabular"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-0.5">
                Nama Ketua Penasihat
              </label>
              <input
                type="text"
                value={ketuaPenasihat}
                onChange={(e) => setKetuaPenasihat(e.target.value)}
                placeholder="Pilihan (cth: Cikgu Ahmad)"
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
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
                Nama Sekolah (Kepala Surat)
              </label>
              <input
                type="text"
                value={schoolText}
                onChange={(e) => setSchoolText(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Printable 2-Page Formal Letters */}
      <div className="flex-1 p-4 sm:p-8 space-y-6 print:p-0 print:space-y-0 print-only-sheet print-dokumen-portrait">
        {/* Muka Surat 1: Kelulusan Penubuhan */}
        <article className="mx-auto bg-white text-black w-full max-w-[210mm] min-h-[297mm] p-[16mm] shadow-lg rounded-sm font-sans text-[12pt] leading-[1.55] print:shadow-none print:rounded-none print:p-0 print:min-h-0">
          <LetterHeader schoolProfile={schoolProfile} schoolName={schoolText} />

          <div className="flex justify-end mt-4 text-[11pt]">
            <table className="border-collapse">
              <tbody>
                <tr>
                  <td className="pr-2 py-0.5 align-top">Ruj. Kami</td>
                  <td className="pr-1.5 py-0.5 align-top">:</td>
                  <td className="py-0.5 font-normal">{rujKami || 'SKAUK.600-3/3/1 ( )'}</td>
                </tr>
                <tr>
                  <td className="pr-2 py-0.5 align-top">Tarikh</td>
                  <td className="pr-1.5 py-0.5 align-top">:</td>
                  <td className="py-0.5">{displayTarikhKelulusan || ''}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-10 text-[11.5pt] leading-[1.4]">
            <p>Kepada,</p>
            <p>Ketua Guru Penasihat</p>
            <div className="border-b border-black w-64 mt-1 mb-1" />
            <p>{displaySchoolTitleCase}</p>
            <p>Kuala Lumpur</p>
          </div>

          <p className="mt-8 text-[11.5pt]">Tuan/Puan,</p>

          <p className="mt-4 text-[11.5pt] font-bold uppercase tracking-tight">
            KELULUSAN PENUBUHAN{' '}
            <span className="inline-block border-b border-black min-w-[210px] text-center px-2">
              {displayUnit}
            </span>{' '}
            <span className="inline-block border-b border-black min-w-[54px] text-center px-1">
              {tahun}
            </span>
          </p>

          <p className="mt-4 text-[11.5pt] text-justify leading-[1.65]">
            2.&nbsp;&nbsp;&nbsp;&nbsp;Merujuk surat{' '}
            <span className="inline-block border-b border-black min-w-[165px] text-center px-1">
              {rujPermohonan}
            </span>{' '}
            bertarikh{' '}
            <span className="inline-block border-b border-black min-w-[130px] text-center px-1">
              {displayTarikhPermohonan}
            </span>
            , dinyatakan bahawa dengan kuasa yang diberikan kepada saya oleh Seksyen 130, Akta Pendidikan 1996 seperti yang termaktub dalam peraturan (4) Warta Kerajaan bertarikh 21 Mei 1998 P.U (A) 196, sukacita dimaklumkan permohonan tuan/puan untuk menubuhkan{' '}
            <span className="inline-block border-b border-black min-w-[190px] text-center px-2 font-semibold">
              {displayUnit}
            </span>{' '}
            <strong>DILULUSKAN</strong> berkuatkuasa mulai{' '}
            <span className="inline-block border-b border-black min-w-[140px] text-center px-1">
              {displayTarikhKuatkuasa}
            </span>
            .
          </p>

          <p className="mt-5 text-[11.5pt]">
            3.&nbsp;&nbsp;&nbsp;&nbsp;Semoga tuan/puan dapat melaksanakan tugas dengan penuh dedikasi.
          </p>

          <div className="mt-10 text-[11.5pt] space-y-2.5">
            <p>Sekian, terima kasih.</p>
            <p className="font-bold pt-1">&ldquo;MALAYSIA MADANI&rdquo;</p>
            <p className="font-bold">&ldquo;BERKHIDMAT UNTUK NEGARA&rdquo;</p>
          </div>

          <p className="mt-8 text-[11.5pt]">Saya yang menjalankan amanah,</p>

          <div className="mt-16 text-[11.5pt] leading-[1.4]">
            <div className="border-b border-black w-64 mb-2" />
            <p className="font-bold uppercase">{namaGuruBesar || 'ZULKAIMI BIN MUHAMMAD'}</p>
            <p>Guru Besar,</p>
            <p>{displaySchoolTitleCase},</p>
            <p>Kuala Lumpur.</p>
          </div>
        </article>

        {/* Muka Surat 2: Permohonan Menubuhkan */}
        <article className="mx-auto bg-white text-black w-full max-w-[210mm] min-h-[297mm] p-[16mm] shadow-lg rounded-sm font-sans text-[12pt] leading-[1.55] break-before-page print:shadow-none print:rounded-none print:p-0 print:min-h-0">
          <LetterHeader schoolProfile={schoolProfile} schoolName={schoolText} />

          <div className="flex justify-end mt-4 text-[11pt]">
            <table className="border-collapse">
              <tbody>
                <tr>
                  <td className="pr-2 py-0.5 align-top">Ruj. Kami</td>
                  <td className="pr-1.5 py-0.5 align-top">:</td>
                  <td className="py-0.5">{rujKami || 'SKAUK.600-3/3/1 ( )'}</td>
                </tr>
                <tr>
                  <td className="pr-2 py-0.5 align-top">Tarikh</td>
                  <td className="pr-1.5 py-0.5 align-top">:</td>
                  <td className="py-0.5">{displayTarikhPermohonan || displayTarikhKelulusan || ''}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-10 text-[11.5pt] leading-[1.4]">
            <p className="font-bold">Guru Besar,</p>
            <p>{displaySchoolTitleCase},</p>
            <p>Jalan 5/56, AU 3</p>
            <p>54200 Kuala Lumpur.</p>
          </div>

          <p className="mt-7 text-[11.5pt]">Tuan,</p>

          <p className="mt-4 text-[11.5pt] font-bold uppercase tracking-tight">
            PERMOHONAN MENUBUHKAN{' '}
            <span className="inline-block border-b border-black min-w-[210px] text-center px-2">
              {displayUnit}
            </span>{' '}
            <span className="inline-block border-b border-black min-w-[54px] text-center px-1">
              {tahun}
            </span>
          </p>

          <p className="mt-4 text-[11.5pt]">
            Saya dengan segala hormat merujuk perkara di atas.
          </p>

          <p className="mt-4 text-[11.5pt] text-justify leading-[1.65]">
            2.&nbsp;&nbsp;&nbsp;&nbsp;Dengan hormatnya dimaklumkan bahawa saya,{' '}
            <span className="inline-block border-b border-black min-w-[180px] text-center px-2">
              {ketuaPenasihat}
            </span>
            , berdasarkan Peraturan (4) dalam Warta Kerajaan bertarikh 21 Mei 1998 P.U.(A) 196, yang berkait dengan Seksyen 130, Akta Pendidikan 1996 dengan ini memohon untuk menubuhkan{' '}
            <span className="inline-block border-b border-black min-w-[210px] text-center px-2 font-semibold">
              {displayUnit}
            </span>{' '}
            bermula{' '}
            <span className="inline-block border-b border-black min-w-[140px] text-center px-1">
              {displayTarikhKuatkuasa}
            </span>
            .
          </p>

          <div className="mt-5 text-[11.5pt]">
            <p>3.&nbsp;&nbsp;&nbsp;&nbsp;Bersama-sama ini disertakan maklumat-maklumat berikut :</p>
            <div className="pl-10 mt-2 space-y-1">
              <p>2.1&nbsp;&nbsp;&nbsp;Kertas cadangan penubuhan</p>
              <p>2.2&nbsp;&nbsp;&nbsp;Draf perlembagaan</p>
            </div>
          </div>

          <p className="mt-5 text-[11.5pt] text-justify leading-[1.6]">
            4.&nbsp;&nbsp;&nbsp;&nbsp;Kerjasama daripada pihak puan meluluskan permohonan ini amat dihargai dan diucapkan terima kasih.
          </p>

          <div className="mt-10 text-[11.5pt] space-y-2.5">
            <p>Sekian, terima kasih.</p>
            <p className="font-bold pt-1">&ldquo;MALAYSIA MADANI&rdquo;</p>
            <p className="font-bold">&ldquo;BERKHIDMAT UNTUK NEGARA&rdquo;</p>
          </div>

          <p className="mt-8 text-[11.5pt]">Saya yang menjalankan tugas,</p>

          <div className="mt-16 text-[11.5pt] leading-[1.4]">
            <div className="border-b border-black w-64 mb-2" />
            {ketuaPenasihat.trim() && (
              <p className="font-bold uppercase">{ketuaPenasihat.trim()}</p>
            )}
            <p>Ketua Penasihat</p>
            <div className="border-b border-black w-64 mt-1 mb-1" />
            <p>{displaySchoolTitleCase}</p>
            <p>Kuala Lumpur</p>
          </div>
        </article>
      </div>
    </div>
  );
};
