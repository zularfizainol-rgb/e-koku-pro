import React, { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { fetchAdminAuthStatus, loginAdminPin, setupAdminPin } from '../services/ekokuApi';
import { AdminAuthStatus } from '../types/ekoku';

interface AdminPinModalProps {
  open: boolean;
  mode: 'setup' | 'login';
  onClose: () => void;
  onSuccess: (status: AdminAuthStatus) => void;
}

export const AdminPinModal: React.FC<AdminPinModalProps> = ({
  open,
  mode,
  onClose,
  onSuccess,
}) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPin('');
      setConfirmPin('');
      setShowPin(false);
      setError('');
      setSubmitting(false);
    }
  }, [open, mode]);

  if (!open) return null;

  const isSetup = mode === 'setup';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const trimmed = pin.trim();
    if (trimmed.length < 4) {
      setError('PIN / kata laluan mestilah sekurang-kurangnya 4 aksara.');
      return;
    }
    if (isSetup && trimmed !== confirmPin.trim()) {
      setError('Sahkan PIN / kata laluan tidak sepadan. Semak menggunakan ikon mata.');
      return;
    }

    setSubmitting(true);
    try {
      const res = isSetup
        ? await setupAdminPin(trimmed)
        : await loginAdminPin(trimmed);
      onSuccess(res.adminAuthStatus);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isSetup
            ? 'Gagal menetapkan PIN GPK / SU Koku.'
            : 'PIN / kata laluan tidak sah.';
      setError(msg);
      if (isSetup && /telah pun ditetapkan/i.test(msg)) {
        void fetchAdminAuthStatus();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-pin-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#0F3D5E]/10 text-[#0F3D5E] flex items-center justify-center shrink-0">
              {isSetup ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2
                id="admin-pin-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                {isSetup
                  ? 'Tetapkan PIN Mod GPK / SU Koku'
                  : 'Buka Mod GPK / SU Koku'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSetup
                  ? 'Kunci tetapan, GAS & suntingan data murid'
                  : 'Masukkan PIN / kata laluan pentadbir'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup tetingkap PIN"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            {isSetup
              ? 'Tetapkan PIN atau kata laluan untuk melindungi menu Tetapan & GAS serta fungsi tambah, edit, import dan padam Data Murid. Selepas ini, pelawat baharu akan dibuka dalam mod Guru Penasihat (baca sahaja untuk data murid).'
              : 'Mod Guru Penasihat menyembunyikan Tetapan & GAS dan mengehadkan Data Murid kepada baca sahaja. Masukkan PIN GPK / SU Koku untuk membuka akses penuh.'}
          </p>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="gpk-pin-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {isSetup ? 'PIN / Kata Laluan Baharu' : 'PIN / Kata Laluan GPK'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="gpk-pin-input"
                type={showPin ? 'text' : 'password'}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoFocus
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder="Minimum 4 aksara"
                className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                aria-label={showPin ? 'Sembunyikan PIN' : 'Tunjukkan PIN'}
                className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label
                htmlFor="gpk-pin-confirm"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Sahkan PIN / Kata Laluan
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="gpk-pin-confirm"
                  type={showPin ? 'text' : 'password'}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Taip semula PIN / kata laluan"
                  className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Contoh: 4–6 digit nombor atau kata laluan pilihan anda (tiada ruang kosong di depan/belakang).
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] cursor-pointer disabled:opacity-50"
            >
              {isSetup ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>
                {submitting
                  ? 'Mengesahkan...'
                  : isSetup
                    ? 'Simpan PIN & Aktifkan'
                    : 'Buka Mod GPK'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
