import { AbilityId, EnemyId } from '../game/types';

export function EnemyGlyph({ id, className = 'w-6 h-6', color }: { id: EnemyId; className?: string; color?: string }) {
  const c = color ?? 'currentColor';
  switch (id) {
    case 'dasher':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M21 12L5 4l3.5 8L5 20l16-8z" fill={c} />
        </svg>
      );
    case 'stop':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="9" stroke={c} strokeWidth="2.5" />
          <rect x="8.5" y="8.5" width="7" height="7" fill={c} />
        </svg>
      );
    case 'eye':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" stroke={c} strokeWidth="2.2" />
          <circle cx="12" cy="12" r="3.2" fill={c} />
        </svg>
      );
    case 'ghost':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M12 3l8 9-8 9-8-9 8-9z" fill={c} fillOpacity="0.88" />
          <circle cx="9.8" cy="11.5" r="1.4" fill="#0F172A" />
          <circle cx="14.2" cy="11.5" r="1.4" fill="#0F172A" />
        </svg>
      );
    case 'qte':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke={c} strokeWidth="2.2" />
          <path d="M9.5 15.5V8.5h5M9.5 12h4" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'laser':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="2" y="10" width="20" height="4" fill={c} />
          <path d="M6 5v3M12 3v4M18 5v3M6 19v-3M12 21v-4M18 19v-3" stroke={c} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'mine':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="7.5" stroke={c} strokeWidth="2" strokeDasharray="3 2.5" />
          <circle cx="12" cy="12" r="4" fill={c} />
        </svg>
      );
    case 'spike':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M3 19L7 8l4 11M10 19l2-13 2 13M13 19l4-11 4 11" stroke={c} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M2 19.5h20" stroke={c} strokeWidth="2.2" />
        </svg>
      );
    case 'jumpcheck':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M12 19V6M7 11l5-5 5 5" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5 19.5h14" stroke={c} strokeWidth="2" strokeLinecap="round" strokeOpacity="0.6" />
        </svg>
      );
    case 'decoy':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="4" y="8" width="16" height="12" stroke={c} strokeWidth="2" />
          <path d="M12 8v12M4 13h16" stroke={c} strokeWidth="2" />
          <path d="M12 8c-2-3.5-5.5-2.5-4.5 0M12 8c2-3.5 5.5-2.5 4.5 0" stroke={c} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'clock':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="8.5" stroke={c} strokeWidth="2.3" />
          <path d="M12 7v5l3.8 2.2" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 2.5h6" stroke={c} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'echo':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="10.5" y="4" width="8.5" height="15" rx="1.5" fill={c} fillOpacity="0.9" />
          <rect x="5" y="6" width="7.5" height="13" rx="1.5" stroke={c} strokeWidth="1.8" strokeOpacity="0.65" />
          <circle cx="14.7" cy="9.2" r="1.4" fill="#0F172A" />
        </svg>
      );
    case 'blot':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M12 4c2.8 0 3.5 2.4 5.8 2.8 2.4.4 3.4 2.7 2.2 4.8-1 1.7-.2 3.3.3 4.8.6 2-1.2 4.1-3.4 3.6-2-.5-3.1 1-4.9 1s-3-1.4-5.2-1.1c-2.2.3-3.6-1.9-2.8-4 .6-1.7-.4-2.8-.6-4.4C3 9 5 6.8 7.5 6.6 9.5 6.5 9.8 4 12 4z" fill={c} />
        </svg>
      );
  }
}

export function AbilityGlyph({ id, className = 'w-5 h-5', color }: { id: AbilityId; className?: string; color?: string }) {
  const c = color ?? 'currentColor';
  switch (id) {
    case 'parry':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M12 3l8 3.5v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9v-6L12 3z" stroke={c} strokeWidth="2.2" fill={c} fillOpacity="0.18" />
          <path d="M8.5 12l2.5 2.5 4.5-5" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'dash':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M4 12h14M13 6l6 6-6 6" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 8h4M3 16h6" stroke={c} strokeWidth="2" strokeLinecap="round" strokeOpacity="0.6" />
        </svg>
      );
    case 'flash':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="4.5" fill={c} />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" stroke={c} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'timeslow':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="8.5" stroke={c} strokeWidth="2.2" />
          <path d="M12 7v5l3.5 2" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'multijump':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M7 11l5-5 5 5M7 17l5-5 5 5" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'vitality':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M12 20s-7.5-4.7-7.5-10.2C4.5 7 6.8 5 9.3 5c1.3 0 2.3.7 2.7 1.6.4-.9 1.4-1.6 2.7-1.6 2.5 0 4.8 2 4.8 4.8C19.5 15.3 12 20 12 20z" fill={c} />
        </svg>
      );
    case 'magnet':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M6 4v7a6 6 0 0012 0V4" stroke={c} strokeWidth="3" strokeLinecap="round" />
          <path d="M4.5 6.5h3M16.5 6.5h3" stroke="#F8FAFC" strokeWidth="2" />
        </svg>
      );
  }
}
