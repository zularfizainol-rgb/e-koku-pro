import React, { useEffect, useMemo, useState } from 'react';
import { getImageCandidates } from '../utils/driveImageUrl';

interface SchoolLogoItemProps {
  src?: string;
  alt: string;
  className?: string;
}

export const SchoolCrestLogo: React.FC<SchoolLogoItemProps> = ({
  src,
  alt,
  className = 'w-10 h-10',
}) => {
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
        className={`${className} rounded-lg bg-white object-contain p-0.5 border border-slate-200/80 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${className} rounded-lg bg-white border border-slate-200/80 p-1 flex items-center justify-center shrink-0`}
      title="Logo Sekolah (Boleh dimuat naik di Tetapan & GAS)"
    >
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
          stroke="#D97706"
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
    </div>
  );
};

export const Ts25BadgeLogo: React.FC<SchoolLogoItemProps> = ({
  src,
  alt,
  className = 'w-10 h-10',
}) => {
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
        className={`${className} rounded-lg bg-white object-contain p-0.5 border border-slate-200/80 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${className} rounded-lg bg-white border border-slate-200/80 p-1 flex items-center justify-center shrink-0`}
      title="Logo TS25 (Boleh dimuat naik di Tetapan & GAS)"
    >
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label={alt}
      >
        <rect x="4" y="4" width="56" height="56" rx="12" fill="#EEF2FF" />
        <path
          d="M12 18C18 11 29 9 39 12"
          stroke="#4F46E5"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M52 46C46 53 35 55 25 52"
          stroke="#0EA5E9"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <text
          x="32"
          y="36"
          textAnchor="middle"
          fill="#1E1B4B"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="800"
          fontSize="17"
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
    </div>
  );
};
