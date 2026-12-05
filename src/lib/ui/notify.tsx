import React from 'react';
import { toast, type ToastOptions } from 'react-toastify';

type Tone = 'success' | 'error' | 'warning' | 'info';

const TITLES: Record<Tone, string> = {
  success: 'Berhasil',
  error: 'Gagal',
  warning: 'Perhatian',
  info: 'Info',
};

function body(tone: Tone, message: React.ReactNode, title?: string) {
  return (
    <div className="app-toast__body">
      <p className="app-toast__title">{title ?? TITLES[tone]}</p>
      <p className="app-toast__message">{message}</p>
    </div>
  );
}

function show(
  tone: Tone,
  message: React.ReactNode,
  title?: string,
  options?: ToastOptions
) {
  return toast(body(tone, message, title), {
    type: tone,
    ...options,
  });
}

/** Design-system toasts: top-right, 5s, slide in from right, pulled up on exit. */
export const notify = {
  success: (message: React.ReactNode, title?: string) =>
    show('success', message, title),
  error: (message: React.ReactNode, title?: string) =>
    show('error', message, title),
  warning: (message: React.ReactNode, title?: string) =>
    show('warning', message, title),
  info: (message: React.ReactNode, title?: string) =>
    show('info', message, title),
};
