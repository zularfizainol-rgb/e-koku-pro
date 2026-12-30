import React from 'react';
import { Calendar, CheckCircle2, Clock, MapPin, ShieldCheck, Award, Users } from 'lucide-react';
import { LaporanOPR, SchoolProfile } from '../types/ekoku';
import { ImageWithFallback } from './ImageWithFallback';
import { PrintReportHeader } from './PrintReportHeader';

interface OprDocumentSheetProps {
  report: LaporanOPR;
  schoolProfile?: SchoolProfile;
  isPreview?: boolean;
  verifierSlot?: React.ReactNode;
}

function normalizeCategory(cat?: string): string {
  return cat === 'Laporan Perhimpunan Kokurikulum Bulanan'
    ? 'Laporan Perhimpunan Bulanan Kokurikulum'
    : cat || 'Laporan Perjumpaan Mingguan';
}

function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const [, y, m, d] = match;
  const months = [
    'Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun',
    'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis',
  ];
  const monthIdx = Number(m) - 1;
  return `${Number(d)} ${months[monthIdx] || m} ${y}`;
}

export const OprDocumentSheet: React.FC<OprDocumentSheetProps> = ({
  report,
  schoolProfile,
  isPreview = false,
  verifierSlot,
}) => {
  const category = normalizeCategory(report.reportCategory);
  const isWeekly = category === 'Laporan Perjumpaan Mingguan';
  const isComp = category === 'Laporan Pertandingan / Program';
  const isAssembly = category === 'Laporan Perhimpunan Bulanan Kokurikulum';
  const isVerified = report.status === 'Disahkan';

  const docBadgeLabel = isWeekly
    ? 'OPR PERJUMPAAN MINGGUAN'
    : isComp
      ? 'OPR PERTANDINGAN / PROGRAM'
      : 'OPR PERHIMPUNAN BULANAN';

  const preparerLabel = isComp
    ? 'Disediakan oleh Guru Pengiring'
    : isAssembly
      ? 'Disediakan oleh Guru Bertugas'
      : 'Disediakan oleh Guru Penasihat';

  const formattedDate = formatDisplayDate(report.date);
  const photoSlots = Array.from({ length: 4 }, (_, i) => report.customImages?.[i] || '');
  const uploadedCount = photoSlots.filter(Boolean).length;

  return (
    <article className="bg-white text-slate-900 rounded-xl border border-slate-200 overflow-hidden shadow-sm print:shadow-none print:border-0 print:rounded-none">
      {/* Top Institutional Accent Bar */}
      <div className="h-2 bg-[#0F3D5E]" />
      <div className="h-1 bg-amber-500/90" />

      <div className={`p-6 sm:p-8 print:p-3 ${isAssembly ? 'space-y-4 print:space-y-2.5' : 'space-y-5 print:space-y-3'}`}>
        {isPreview && (
          <div className="px-3.5 py-2 bg-sky-50 border border-sky-200 rounded-lg text-xs font-medium text-[#0F3D5E] flex items-center justify-between gap-2 no-print">
            <span>
              Mod Pratonton Laporan — Sila semak ejaan, unit, tarikh, kandungan dan gambar sebelum menekan butang hantar.
            </span>
          </div>
        )}

        {/* Symmetrical School Letterhead (Left & Right Logos) */}
        <PrintReportHeader
          schoolProfile={schoolProfile}
          title="UNIT KOKURIKULUM · ONE PAGE REPORT (OPR)"
          subtitle="PELAPORAN AKTIVITI & DOKUMENTASI EVIDENS 2026"
          visibleOnScreen
          className="mb-0 pb-3.5 border-b-2 border-[#0F3D5E] print:pb-2.5"
        />

        {/* Formal Title Banner & Reference Strip */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg overflow-hidden print:rounded">
          <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 print:px-3 print:py-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white bg-[#0F3D5E] rounded">
                  {docBadgeLabel}
                </span>
                {isVerified ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Disahkan</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                    <Clock className="w-3 h-3" />
                    <span>{isPreview ? 'Draf Pratonton' : 'Menunggu Pengesahan'}</span>
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug print:text-[15px]">
                {isWeekly || isComp ? report.title || '(Tiada Tajuk)' : category}
              </h2>
            </div>

            <div className="sm:text-right shrink-0 space-y-0.5 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Rujukan Laporan
              </div>
              <div className="text-xs font-bold font-mono-tabular text-[#0F3D5E]">
                {isPreview ? 'DRAF' : `#OPR-${report.id}`}
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 font-mono-tabular">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span>{formattedDate}</span>
              </div>
            </div>
          </div>

          {/* Structured Metadata Matrix */}
          {isWeekly ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs bg-white print:text-[10.5px]">
              <div className="p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Unit Besar
                </span>
                <span className="font-semibold text-slate-900">{report.type || '-'}</span>
              </div>
              <div className="p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Unit Kecil / Pasukan
                </span>
                <span className="font-semibold text-[#0F3D5E]">{report.unit || '-'}</span>
              </div>
              <div className="p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Minggu Perjumpaan
                </span>
                <span className="font-semibold text-slate-900">{report.week || '-'}</span>
              </div>
              <div className="p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Tarikh Pelaksanaan
                </span>
                <span className="font-semibold text-slate-900 font-mono-tabular">{formattedDate}</span>
              </div>
            </div>
          ) : isComp ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs bg-white print:text-[10.5px]">
              <div className="p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Peringkat
                </span>
                <span className="font-semibold text-[#0F3D5E]">{report.week || '-'}</span>
              </div>
              <div className="p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Tarikh Program
                </span>
                <span className="font-semibold text-slate-900 font-mono-tabular">{formattedDate}</span>
              </div>
              <div className="p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Bilangan Murid
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900 font-mono-tabular">
                  <Users className="w-3 h-3 text-slate-400" />
                  <span>{report.participantCount || '-'} Murid</span>
                </span>
              </div>
              <div className="p-3 print:p-2 bg-emerald-50/50">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700 mb-0.5">
                  Pencapaian
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                  <Award className="w-3 h-3 text-emerald-600" />
                  <span>{report.achievement || '-'}</span>
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs bg-white print:text-[10.5px]">
                <div className="p-3 print:p-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                    Unit Besar
                  </span>
                  <span className="font-semibold text-slate-900">{report.type || '-'}</span>
                </div>
                <div className="p-3 print:p-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                    Subunit / Pasukan Bertugas
                  </span>
                  <span className="font-semibold text-[#0F3D5E]">{report.unit || '-'}</span>
                </div>
                <div className="p-3 print:p-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                    Bulan Perhimpunan
                  </span>
                  <span className="font-semibold text-slate-900">{report.week || '-'}</span>
                </div>
                <div className="p-3 print:p-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                    Tarikh Pelaksanaan
                  </span>
                  <span className="font-semibold text-slate-900 font-mono-tabular">{formattedDate}</span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 border-t border-slate-200 divide-y sm:divide-y-0 sm:divide-x print:divide-x divide-slate-200 text-xs bg-slate-50/70 print:text-[10px]">
                <div className="p-3 print:p-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                    Nama Pentadbir
                  </span>
                  <span className="font-semibold text-slate-900">
                    {report.administrator || '-'}
                  </span>
                </div>
                <div className="p-3 print:p-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                    Guru Bertugas
                  </span>
                  <span className="font-semibold text-slate-900">
                    {report.teacher || '-'}
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Secondary Weekly Strip: Kehadiran, Tempat Perjumpaan, PIKeBM, KBAT */}
          {isWeekly && (
            <div className="grid grid-cols-1 sm:grid-cols-12 border-t border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs bg-slate-50/70 print:grid-cols-12 print:text-[10px]">
              <div className="sm:col-span-4 print:col-span-4 p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Kehadiran Murid (Aliran 4 / 5 / 6)
                </span>
                <span className="font-semibold text-slate-900 font-mono-tabular">
                  {report.attendance || 'Direkodkan'}
                </span>
              </div>
              <div className="sm:col-span-3 print:col-span-3 p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Tempat Perjumpaan
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                  <MapPin className="w-3 h-3 text-[#0F3D5E] shrink-0" />
                  <span>{report.location || '-'}</span>
                </span>
              </div>
              <div className="sm:col-span-3 print:col-span-3 p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Sisipan PIKeBM
                </span>
                <span className="font-semibold text-slate-900">{report.pikebm || '-'}</span>
              </div>
              <div className="sm:col-span-2 print:col-span-2 p-3 print:p-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                  Elemen KBAT
                </span>
                <span className="font-semibold text-slate-900">{report.kbat || '-'}</span>
              </div>
            </div>
          )}
        </div>

        {isAssembly ? (
          <div className="space-y-4 print:space-y-2.5">
            {/* OBJEKTIF */}
            <section className="border border-[#0F3D5E]/35 rounded-xl overflow-hidden bg-white print:rounded-lg break-inside-avoid">
              <div className="px-4 py-1.5 bg-[#0F3D5E] text-white print:px-3 print:py-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wide print:text-[9.5px]">
                  OBJEKTIF
                </h3>
              </div>
              <div className="p-4 text-[13px] text-slate-800 leading-relaxed whitespace-pre-line min-h-[72px] print:p-2.5 print:text-[10.5px] print:leading-snug print:min-h-[46px]">
                {report.objective || '-'}
              </div>
            </section>

            {/* PROGRAM / AKTIVITI */}
            <section className="border border-[#0F3D5E]/35 rounded-xl overflow-hidden bg-white print:rounded-lg break-inside-avoid">
              <div className="px-4 py-1.5 bg-[#0F3D5E] text-white print:px-3 print:py-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wide print:text-[9.5px]">
                  PROGRAM / AKTIVITI
                </h3>
              </div>
              <div className="p-4 text-[13px] text-slate-800 leading-relaxed whitespace-pre-line min-h-[120px] print:p-2.5 print:text-[10.5px] print:leading-snug print:min-h-[82px]">
                {report.summary || '-'}
              </div>
            </section>

            {/* KEKANGAN & PENILAIAN / REFLEKSI / IMPAK */}
            <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-4 print:gap-2.5 break-inside-avoid">
              <section className="border border-[#0F3D5E]/35 rounded-xl overflow-hidden bg-white print:rounded-lg">
                <div className="px-4 py-1.5 bg-[#0F3D5E] text-white print:px-3 print:py-1">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide print:text-[9.5px]">
                    KEKANGAN
                  </h3>
                </div>
                <div className="p-4 text-[13px] text-slate-800 leading-relaxed whitespace-pre-line min-h-[96px] print:p-2.5 print:text-[10.5px] print:leading-snug print:min-h-[60px]">
                  {report.constraints || '-'}
                </div>
              </section>

              <section className="border border-[#0F3D5E]/35 rounded-xl overflow-hidden bg-white print:rounded-lg">
                <div className="px-4 py-1.5 bg-[#0F3D5E] text-white print:px-3 print:py-1">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide print:text-[9.5px]">
                    PENILAIAN / REFLEKSI / IMPAK
                  </h3>
                </div>
                <div className="p-4 text-[13px] text-slate-800 leading-relaxed whitespace-pre-line min-h-[96px] print:p-2.5 print:text-[10.5px] print:leading-snug print:min-h-[60px]">
                  {report.impact || '-'}
                </div>
              </section>
            </div>

            {/* GAMBAR AKTIVITI (4 Columns Side by Side) */}
            <section className="break-inside-avoid">
              <div className="px-4 py-1.5 bg-[#0F3D5E] text-white rounded-t-xl flex items-center justify-between gap-2 print:px-3 print:py-1 print:rounded-t-lg">
                <h3 className="text-[11px] font-bold uppercase tracking-wide print:text-[9.5px]">
                  GAMBAR AKTIVITI
                </h3>
                <span className="text-[10px] font-medium text-sky-100 font-mono-tabular print:text-[9px]">
                  {uploadedCount} / 4 Gambar
                </span>
              </div>
              <div className="pt-2.5 print:pt-2 grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-2.5 print:gap-2">
                {photoSlots.map((img, i) => (
                  <figure
                    key={i}
                    className="rounded-xl overflow-hidden border border-[#0F3D5E]/25 bg-slate-100 print:rounded-lg"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                      <ImageWithFallback
                        src={img}
                        alt={`Gambar Aktiviti ${i + 1} - ${report.unit}`}
                        fallbackLabel={`Gambar ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </figure>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <>
            {/* Section 01 & 02: Content Blocks */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 print:grid-cols-12 print:gap-3">
              <section className="md:col-span-7 print:col-span-7 border border-slate-200 rounded-lg overflow-hidden bg-white print:rounded">
                <div className="px-4 py-2 bg-[#0F3D5E]/5 border-b border-slate-200 flex items-center gap-2 print:px-3 print:py-1.5">
                  <span className="text-[10px] font-bold font-mono-tabular text-white bg-[#0F3D5E] px-1.5 py-0.5 rounded">
                    01
                  </span>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F3D5E] print:text-[10.5px]">
                    {isComp
                      ? 'Laporan Pertandingan / Program'
                      : 'Ringkasan Pelaksanaan Aktiviti'}
                  </h3>
                </div>
                <div className="p-4 text-[13px] text-slate-800 leading-relaxed whitespace-pre-line min-h-[120px] print:p-2.5 print:text-[10.5px] print:leading-snug print:min-h-[85px]">
                  {report.summary || '-'}
                </div>
              </section>

              <section className="md:col-span-5 print:col-span-5 border border-slate-200 rounded-lg overflow-hidden bg-white print:rounded">
                <div className="px-4 py-2 bg-emerald-50/70 border-b border-slate-200 flex items-center gap-2 print:px-3 print:py-1.5">
                  <span className="text-[10px] font-bold font-mono-tabular text-white bg-emerald-700 px-1.5 py-0.5 rounded">
                    02
                  </span>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-900 print:text-[10.5px]">
                    {isComp
                      ? 'Impak & Refleksi Pencapaian'
                      : 'Impak & Pencapaian Murid'}
                  </h3>
                </div>
                <div className="p-4 text-[13px] text-slate-800 leading-relaxed whitespace-pre-line min-h-[120px] print:p-2.5 print:text-[10.5px] print:leading-snug print:min-h-[85px]">
                  {report.impact || 'Objektif pelaksanaan aktiviti tercapai dengan jayanya.'}
                </div>
              </section>
            </div>

            {/* Section 03: 4-Photo Documentation Grid (2x2 Balanced) */}
            <section className="border border-slate-200 rounded-lg overflow-hidden bg-white print:rounded">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 print:px-3 print:py-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold font-mono-tabular text-white bg-[#0F3D5E] px-1.5 py-0.5 rounded">
                    03
                  </span>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900 print:text-[10.5px]">
                    Dokumentasi Bergambar (Evidens Aktiviti)
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-slate-500 font-mono-tabular print:text-[10px]">
                  {uploadedCount} / 4 Gambar
                </span>
              </div>

              <div className="p-4 print:p-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3.5 print:gap-2.5">
                  {photoSlots.map((img, i) => (
                    <figure
                      key={i}
                      className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 flex flex-col print:rounded"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 print:aspect-[16/9]">
                        <ImageWithFallback
                          src={img}
                          alt={`Evidens ${i + 1} - ${report.title}`}
                          fallbackLabel={`Slot Gambar ${i + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <figcaption className="px-3 py-1.5 bg-white border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600 print:px-2 print:py-1 print:text-[9.5px]">
                        <span className="font-semibold text-slate-700">Gambar {i + 1}</span>
                        <span className="truncate max-w-[72%] text-slate-500">
                          {isComp ? report.week : report.unit}
                        </span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* Section 04: Formal Verification & Signature Block */}
        <section className="pt-3 border-t-2 border-slate-200 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-5 print:gap-6 print:pt-2.5 break-inside-avoid">
          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 flex flex-col justify-between print:p-2.5 print:bg-white">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {preparerLabel}
              </p>
              <div className="h-9 border-b border-dashed border-slate-300 mt-1.5 mb-2 print:h-8" />
              <p className="text-sm font-bold text-slate-900 print:text-[11.5px]">
                {report.teacher || '-'}
              </p>
            </div>
            <p className="text-[11px] text-slate-600 font-mono-tabular mt-1 print:text-[10px]">
              Tarikh Laporan: {formattedDate}
            </p>
          </div>

          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 flex flex-col justify-between print:p-2.5 print:bg-white">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Disemak &amp; Disahkan oleh (GPK / SU Koku / Pemantau)
            </p>

            {isVerified ? (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-md print:p-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Disahkan Secara Digital</span>
                </div>
                <p className="text-sm font-bold text-slate-900 mt-1 print:text-[11px]">
                  {report.verifiedBy}
                </p>
                <p className="text-[11px] text-slate-600 font-mono-tabular mt-0.5 print:text-[9.5px]">
                  Tarikh Sah: {formatDisplayDate(report.verifiedDate)}
                </p>
              </div>
            ) : verifierSlot ? (
              <div className="space-y-2">{verifierSlot}</div>
            ) : (
              <div>
                <div className="h-9 border-b border-dashed border-slate-300 mt-0.5 mb-2 print:h-8" />
                <p className="text-xs font-semibold text-slate-700 print:text-[10.5px]">
                  {isPreview
                    ? 'Akan disahkan selepas dihantar'
                    : 'Status: Menunggu Pengesahan'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 print:text-[9.5px]">
                  Tarikh Semakan: ..............................
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Subtle Official Footer */}
        <footer className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400 font-mono-tabular print:text-[8.5px]">
          <span>Sistem e-Koku Pro 2026 · {schoolProfile?.schoolCode || ''}</span>
          <span>Cetakan Rasmi One Page Report (A4)</span>
        </footer>
      </div>
    </article>
  );
};
