import React, { useState } from 'react';
import { MenuItem } from '../types/restaurant';

export const VegMark: React.FC<{ isVeg: boolean; className?: string }> = ({ isVeg, className = '' }) => (
  <span
    title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
    aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${
      isVeg ? 'border-emerald-700' : 'border-rose-700'
    } ${className}`}
  >
    <span
      className={`h-2 w-2 rounded-full ${isVeg ? 'bg-emerald-700' : 'bg-rose-700'}`}
    />
  </span>
);

const TONE_MAP: Record<MenuItem['accentTone'], { bg: string; stroke: string; label: string }> = {
  amber: { bg: 'bg-amber-50/80', stroke: 'text-amber-800/75', label: 'bg-amber-100/70' },
  emerald: { bg: 'bg-emerald-50/70', stroke: 'text-emerald-800/75', label: 'bg-emerald-100/70' },
  rose: { bg: 'bg-rose-50/70', stroke: 'text-rose-800/75', label: 'bg-rose-100/70' },
  stone: { bg: 'bg-slate-100', stroke: 'text-slate-700/80', label: 'bg-slate-200/70' },
  sky: { bg: 'bg-sky-50/70', stroke: 'text-sky-800/75', label: 'bg-sky-100/70' },
};

const CulinaryIllustration: React.FC<{ item: MenuItem }> = ({ item }) => {
  const tone = TONE_MAP[item.accentTone];

  // Deterministic geometric culinary motif per cuisine
  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center ${tone.bg} p-2 select-none`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`h-10 w-10 ${tone.stroke}`}
        aria-hidden="true"
      >
        {item.cuisine === 'North Indian' && (
          <>
            <path d="M14 34C14 43.9411 22.0589 52 32 52C41.9411 52 50 43.9411 50 34H14Z" stroke="currentColor" strokeWidth="2.2" />
            <path d="M11 34H53" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M24 23C24 20 26 18 26 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M32 21C32 18 34 16 34 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M40 23C40 20 42 18 42 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {item.cuisine === 'South Indian' && (
          <>
            <ellipse cx="32" cy="40" rx="20" ry="9" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="24" cy="36" r="5" stroke="currentColor" strokeWidth="2" />
            <circle cx="38" cy="36" r="5" stroke="currentColor" strokeWidth="2" />
            <path d="M22 21H42" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {item.cuisine === 'Café & Fast Food' && (
          <>
            <circle cx="32" cy="32" r="18" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="32" cy="32" r="12" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
            <path d="M32 14V50M14 32H50" stroke="currentColor" strokeWidth="1.5" />
          </>
        )}
        {item.cuisine === 'Pan-Asian' && (
          <>
            <path d="M16 33C16 42.9411 23.1634 51 32 51C40.8366 51 48 42.9411 48 33H16Z" stroke="currentColor" strokeWidth="2.2" />
            <path d="M18 22L48 28" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M20 17L48 25" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {item.cuisine === 'Desserts & Coolers' && (
          <>
            <path d="M22 22H42L39 50H25L22 22Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M35 22L41 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="31" cy="35" r="3" stroke="currentColor" strokeWidth="1.8" />
          </>
        )}
      </svg>
      <span className="mt-1 max-w-full truncate px-1 text-[10px] font-medium tracking-tight text-slate-600">
        {item.cuisine}
      </span>
    </div>
  );
};

interface DishVisualProps {
  item: MenuItem;
  className?: string;
}

export const DishVisual: React.FC<DishVisualProps> = ({ item, className = 'h-24 w-24' }) => {
  const [imgError, setImgError] = useState(false);

  if (item.imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shrink-0 ${className}`}>
        <img
          src={item.imageUrl}
          alt={item.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-xl border border-slate-200 shrink-0 ${className}`}>
      <CulinaryIllustration item={item} />
    </div>
  );
};
