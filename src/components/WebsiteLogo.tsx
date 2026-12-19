import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

interface WebsiteLogoProps {
  name: string;
  logoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<WebsiteLogoProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-md',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-xl',
};

const ICON_SIZES: Record<NonNullable<WebsiteLogoProps['size']>, string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
};

export function WebsiteLogo({
  name,
  logoUrl,
  size = 'md',
  className = '',
}: WebsiteLogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  const cleanUrl = logoUrl?.trim();
  const initial = name.trim().charAt(0).toUpperCase();

  if (cleanUrl && !failed) {
    return (
      <span
        className={`inline-flex items-center justify-center bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 p-1 overflow-hidden shrink-0 ${SIZE_CLASSES[size]} ${className}`}
      >
        <img
          src={cleanUrl}
          alt={`${name} logo`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center bg-[#2563EB]/10 border border-[#2563EB]/20 text-[#2563EB] font-bold shrink-0 ${SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    >
      {initial ? (
        <span className="text-xs leading-none">{initial}</span>
      ) : (
        <Globe className={ICON_SIZES[size]} />
      )}
    </span>
  );
}
