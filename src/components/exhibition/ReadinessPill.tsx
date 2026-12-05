import React from 'react';
import type { ConnectionStatus } from '@/stores/multiplayerStore';

export interface ReadinessPillProps {
  webgl2: boolean | null;
  gyro: boolean | null;
  connection: ConnectionStatus;
  assets: 'loading' | 'ready' | 'error';
}

type Tone = 'success' | 'info' | 'warning' | 'danger';

const DOT: Record<Tone, string> = {
  success: 'bg-success',
  info: 'bg-info',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

function resolveState(props: ReadinessPillProps): { tone: Tone; label: string } {
  if (props.webgl2 === false) {
    return { tone: 'danger', label: 'Perangkat tidak didukung' };
  }
  if (props.assets === 'error') {
    return { tone: 'danger', label: 'Aset gagal dimuat' };
  }
  if (
    props.webgl2 === null ||
    props.gyro === null ||
    props.assets === 'loading' ||
    props.connection === 'connecting' ||
    props.connection === 'reconnecting'
  ) {
    return { tone: 'info', label: 'Menyiapkan…' };
  }
  if (props.gyro === false) {
    return { tone: 'warning', label: 'VR tidak tersedia' };
  }
  return { tone: 'success', label: 'Sistem Siap' };
}

function describe(value: boolean | null, ok: string, bad: string): string {
  return value === null ? 'memeriksa…' : value ? ok : bad;
}

export function ReadinessPill(props: ReadinessPillProps): React.JSX.Element {
  const { tone, label } = resolveState(props);
  const breakdown = [
    `WebGL 2: ${describe(props.webgl2, 'didukung', 'tidak didukung')}`,
    `Sensor gerak (VR): ${describe(props.gyro, 'tersedia', 'tidak tersedia')}`,
    `Koneksi: ${props.connection}`,
    `Aset: ${props.assets}`,
  ];

  return (
    <span
      data-testid="readiness-pill"
      title={breakdown.join(' · ')}
      className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-ink"
    >
      <span
        data-testid="readiness-dot"
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${DOT[tone]}`}
      />
      {label}
      <span className="sr-only">{breakdown.join('. ')}</span>
    </span>
  );
}
