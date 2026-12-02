import React from 'react';
import { SchoolProfile } from '../types/ekoku';
import { DEFAULT_SCHOOL_PROFILE } from '../services/ekokuApi';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

interface PrintReportHeaderProps {
  schoolProfile?: SchoolProfile;
  title: string;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  visibleOnScreen?: boolean;
  className?: string;
}

export const PrintReportHeader: React.FC<PrintReportHeaderProps> = ({
  schoolProfile,
  title,
  subtitle,
  meta,
  visibleOnScreen = false,
  className = '',
}) => {
  const schoolName = schoolProfile?.schoolName || DEFAULT_SCHOOL_PROFILE.schoolName;
  const schoolCode = schoolProfile?.schoolCode || DEFAULT_SCHOOL_PROFILE.schoolCode;
  const hasSchoolLogo = Boolean(schoolProfile?.schoolLogo?.trim());
  const hasTs25Logo = Boolean(schoolProfile?.ts25Logo?.trim());

  // Left side always displays Logo Sekolah; Right side displays Logo TS25 if uploaded,
  // or mirrors Logo Sekolah when only Logo Sekolah is uploaded so both sides of the title are balanced.
  const rightUsesSchoolLogo = !hasTs25Logo && hasSchoolLogo;

  return (
    <div
      className={`${
        visibleOnScreen ? 'flex' : 'hidden print:flex'
      } items-center justify-between gap-4 pb-3.5 mb-4 border-b-2 border-slate-800 ${className}`}
    >
      <div className="w-16 h-16 flex items-center justify-center shrink-0">
        <SchoolCrestLogo
          src={schoolProfile?.schoolLogo}
          alt="Logo Sekolah"
          className="w-14 h-14 sm:w-16 sm:h-16"
        />
      </div>

      <div className="text-center flex-1 min-w-0 px-2">
        <p className="text-sm sm:text-base font-bold uppercase text-slate-900 tracking-wide leading-tight">
          {schoolName}
        </p>
        {schoolCode && (
          <p className="text-[11px] font-semibold text-slate-600 font-mono-tabular mt-0.5">
            KOD SEKOLAH: {schoolCode}
          </p>
        )}
        <p className="text-xs sm:text-sm font-bold text-slate-900 uppercase mt-1 leading-snug">
          {title}
        </p>
        {subtitle && (
          <div className="text-[11px] font-medium text-slate-600 mt-0.5">{subtitle}</div>
        )}
        {meta && (
          <div className="text-[11px] text-slate-600 font-mono-tabular mt-0.5">{meta}</div>
        )}
      </div>

      <div className="w-16 h-16 flex items-center justify-center shrink-0">
        {rightUsesSchoolLogo ? (
          <SchoolCrestLogo
            src={schoolProfile?.schoolLogo}
            alt="Logo Sekolah"
            className="w-14 h-14 sm:w-16 sm:h-16"
          />
        ) : (
          <Ts25BadgeLogo
            src={schoolProfile?.ts25Logo}
            alt="Logo TS25"
            className="w-14 h-14 sm:w-16 sm:h-16"
          />
        )}
      </div>
    </div>
  );
};
