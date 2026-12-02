import React, { useState } from 'react';
import { CalendarPlus, ExternalLink, Search, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  TakwimItem,
  TAKWIM_CATEGORIES,
  TAKWIM_STATUS_OPTIONS,
  LaporanOPR,
} from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';

interface TakwimViewProps {
  takwim: TakwimItem[];
  reports: LaporanOPR[];
  onRefresh: () => Promise<void>;
  onOpenReportById: (id: number) => void;
}

export const TakwimView: React.FC<TakwimViewProps> = ({
  takwim,
  reports,
  onRefresh,
  onOpenReportById,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('Semua');
  const [showModal, setShowModal] = useState(false);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState(TAKWIM_CATEGORIES[0]);
  const [status, setStatus] = useState('Dirancang');
  const [linkedId, setLinkedId] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const filtered = takwim.filter((item) => {
    const matchCat = catFilter === 'Semua' || item.cat === catFilter;
    const matchText =
      !search.trim() ||
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.date.includes(search);
    return matchCat && matchText;
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) {
      setErrorMsg('Sila lengkapkan tarikh dan tajuk aktiviti.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await postEkokuAction('ADD_TAKWIM', {
        date,
        title: title.trim(),
        cat,
        status,
        linkedId: linkedId ? Number(linkedId) : null,
      });
      await onRefresh();
      setShowModal(false);
      setTitle('');
      setLinkedId('');
      setStatusFeedback({
        type: 'success',
        text: 'Aktiviti takwim baharu berjaya ditambah.',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan takwim.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(item: TakwimItem, nextStatus: string, rowKey: string) {
    setUpdatingKey(rowKey);
    setStatusFeedback(null);
    try {
      await postEkokuAction('UPDATE_TAKWIM_STATUS', {
        id: item.id,
        date: item.date,
        title: item.title,
        status: nextStatus,
      });
      await onRefresh();
      setStatusFeedback({
        type: 'success',
        text: `Status "${item.title}" dikemas kini kepada ${nextStatus}.`,
      });
    } catch (err) {
      setStatusFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengemas kini status takwim.',
      });
    } finally {
      setUpdatingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Takwim Kokurikulum Sekolah
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Jadual perjumpaan mingguan, perhimpunan bulanan, karnival sukan, perkhemahan dan pautan laporan OPR.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4" />
          <span>Tambah Aktiviti Takwim</span>
        </button>
      </div>

      {statusFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            statusFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {statusFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{statusFeedback.text}</span>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari aktiviti atau tarikh..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {['Semua', ...TAKWIM_CATEGORIES].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCatFilter(c)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === c
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c === 'Mesyuarat Agung / Penyelarasan' ? 'Mesyuarat' : c}
            </button>
          ))}
        </div>
      </div>

      {/* Takwim Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5 whitespace-nowrap">Tarikh</th>
                <th className="py-3 px-5">Program / Aktiviti</th>
                <th className="py-3 px-5 whitespace-nowrap">Kategori</th>
                <th className="py-3 px-5 whitespace-nowrap">Status (Boleh Edit)</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Pautan OPR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Tiada aktiviti takwim ditemui untuk tapisan semasa.
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => {
                  const rowKey = `${item.id ?? item.date}-${idx}`;
                  const isUpdating = updatingKey === rowKey;
                  const statusTone =
                    item.status === 'Selesai'
                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50/60'
                      : item.status === 'Ditangguh'
                        ? 'text-rose-700 border-rose-200 bg-rose-50/60'
                        : 'text-amber-700 border-amber-200 bg-amber-50/60';
                  return (
                    <tr key={rowKey} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-5 font-mono-tabular text-xs font-medium text-slate-700 whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="py-3.5 px-5 font-medium text-slate-900">
                        {item.title}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-600 whitespace-nowrap">
                        {item.cat}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <select
                          aria-label={`Ubah status ${item.title}`}
                          value={item.status}
                          disabled={isUpdating}
                          onChange={(e) =>
                            handleStatusChange(item, e.target.value, rowKey)
                          }
                          className={`px-2.5 py-1 text-xs font-semibold border rounded-lg cursor-pointer disabled:opacity-50 ${statusTone}`}
                        >
                          {TAKWIM_STATUS_OPTIONS.map((opt) => (
                            <option
                              key={opt}
                              value={opt}
                              className="text-slate-900 bg-white"
                            >
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {item.linkedId ? (
                          <button
                            type="button"
                            onClick={() => onOpenReportById(Number(item.linkedId))}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D5E] hover:underline cursor-pointer"
                          >
                            <span>Buka OPR</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Tiada pautan</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah Takwim */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Tambah Aktiviti Takwim Baharu
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-sm text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {errorMsg}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tarikh Aktiviti
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status Pelaksanaan
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Dirancang">Dirancang</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Ditangguh">Ditangguh</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tajuk Program / Perjumpaan
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="cth: Perjumpaan Mingguan 6 — Unit Beruniform"
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kategori Takwim
                </label>
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {TAKWIM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pautkan Laporan OPR (Pilihan)
                </label>
                <select
                  value={linkedId}
                  onChange={(e) => setLinkedId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Tiada Pautan --</option>
                  {reports.map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      {r.unit} ({r.week}) — {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Takwim'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
