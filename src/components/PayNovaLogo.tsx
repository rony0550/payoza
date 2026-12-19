import { useState } from 'react';

interface PayNovaLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<PayNovaLogoProps['size']>, string> = {
  sm: 'h-8 w-auto',
  md: 'h-10 sm:h-11 w-auto',
  lg: 'h-12 sm:h-14 w-auto',
};

export function PayNovaLogo({
  className = '',
  size = 'md',
}: PayNovaLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      className={`inline-flex items-center select-none shrink-0 dark:bg-white/95 dark:px-2 dark:py-0.5 dark:rounded-lg ${className}`}
    >
      {imgFailed ? (
        <span className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
          Payoza
        </span>
      ) : (
        <img
          src="/assets/aistudio/payoza_logo_transparent_f670f2c2.png"
          alt="Payoza"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} object-contain shrink-0`}
        />
      )}
    </span>
  );
}
