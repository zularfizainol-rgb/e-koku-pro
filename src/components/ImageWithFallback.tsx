import React, { useEffect, useMemo, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getImageCandidates } from '../utils/driveImageUrl';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel = 'Tiada Gambar',
}) => {
  const candidates = useMemo(() => getImageCandidates(src), [src]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [src]);

  const activeSrc = candidates[idx];

  if (!activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-5 h-5 mb-1.5 text-slate-400" strokeWidth={1.75} />
        <span className="text-xs font-medium text-slate-500 px-2 text-center truncate max-w-full">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setIdx((prev) => prev + 1)}
      className={className}
    />
  );
};
