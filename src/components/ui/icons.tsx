import React from 'react';

export interface IconProps {
  className?: string;
}

function strokeProps(className?: string) {
  return {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: className ?? 'h-4 w-4',
  };
}

export function EyeIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...strokeProps(className)}>
      <path d="M2.06 12.35a1 1 0 0 1 0-.7C3.42 7.51 7.36 4.5 12 4.5s8.58 3.01 9.94 7.15a1 1 0 0 1 0 .7C20.58 16.49 16.64 19.5 12 19.5s-8.58-3.01-9.94-7.15Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function EyeOffIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...strokeProps(className)}>
      <path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c4.64 0 8.58 3.01 9.94 7.15a1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.67 3.03" />
      <path d="M6.61 6.61A10.7 10.7 0 0 0 2.06 11.65a1 1 0 0 0 0 .7C3.42 16.49 7.36 19.5 12 19.5a10.4 10.4 0 0 0 5.39-1.61" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

export function UserPlusIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...strokeProps(className)}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6" />
      <path d="M22 11h-6" />
    </svg>
  );
}
