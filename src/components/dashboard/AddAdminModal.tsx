'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EyeIcon, EyeOffIcon } from '@/components/ui/icons';
import {
  validateAdminAccount,
  type AdminAccountField,
  type AdminAccountInput,
} from '@/lib/validation/adminAccount';

export type AddAdminResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      fields?: Partial<Record<AdminAccountField, string>>;
    };

export interface AddAdminModalProps {
  /** Called with validated input; resolve `{ ok: true }` to close the modal. */
  onConfirm: (input: AdminAccountInput) => Promise<AddAdminResult>;
  onClose: () => void;
}

const INPUT_CLASS =
  'w-full rounded-lg border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/50 focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent';

const LABEL_CLASS =
  'block font-mono text-xs font-bold uppercase tracking-wider text-ink';

export function AddAdminModal({
  onConfirm,
  onClose,
}: AddAdminModalProps): React.JSX.Element {
  const uid = useId();
  const nameRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<AdminAccountField | 'confirmPassword', string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isSubmitting]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const validation = validateAdminAccount({ displayName, email, password });
    const errors: Partial<Record<AdminAccountField | 'confirmPassword', string>> =
      validation.ok ? {} : { ...validation.errors };
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Konfirmasi kata sandi tidak sama.';
    }
    setFieldErrors(errors);
    if (!validation.ok || errors.confirmPassword) return;

    setIsSubmitting(true);
    try {
      const result = await onConfirm(validation.value);
      if (!result.ok) {
        setFormError(result.error);
        if (result.fields) setFieldErrors(result.fields);
      }
    } catch {
      setFormError('Gagal membuat akun admin. Coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const errorId = (field: string) => `${uid}-${field}-error`;
  const borderFor = (field: string) =>
    fieldErrors[field as keyof typeof fieldErrors] ? 'border-danger' : 'border-line';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-6 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
              Superadmin
            </p>
            <h2
              id={`${uid}-title`}
              className="font-display text-2xl font-bold uppercase tracking-wide text-ink"
            >
              Tambah Admin
            </h2>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={isSubmitting}>
            Tutup
          </Button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col overflow-hidden">
          <div className="space-y-4 overflow-y-auto px-6 py-5">
            {formError && <Banner tone="danger">{formError}</Banner>}

            <div>
              <label htmlFor={`${uid}-name`} className={LABEL_CLASS}>
                Nama Tampilan
              </label>
              <input
                ref={nameRef}
                id={`${uid}-name`}
                type="text"
                autoComplete="off"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Contoh: Kurator Sinema"
                aria-invalid={Boolean(fieldErrors.displayName)}
                aria-describedby={fieldErrors.displayName ? errorId('name') : undefined}
                className={`mt-1.5 ${INPUT_CLASS} ${borderFor('displayName')}`}
              />
              {fieldErrors.displayName && (
                <p id={errorId('name')} className="mt-1 text-xs text-danger">
                  {fieldErrors.displayName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={`${uid}-email`} className={LABEL_CLASS}>
                Email
              </label>
              <input
                id={`${uid}-email`}
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@museum.id"
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? errorId('email') : undefined}
                className={`mt-1.5 ${INPUT_CLASS} ${borderFor('email')}`}
              />
              {fieldErrors.email && (
                <p id={errorId('email')} className="mt-1 text-xs text-danger">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={`${uid}-password`} className={LABEL_CLASS}>
                Kata Sandi
              </label>
              <div className="relative mt-1.5">
                <input
                  id={`${uid}-password`}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? errorId('password') : undefined}
                  className={`${INPUT_CLASS} pr-12 ${borderFor('password')}`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md border border-line bg-surface text-ink-soft transition hover:border-ink hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id={errorId('password')} className="mt-1 text-xs text-danger">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={`${uid}-confirm`} className={LABEL_CLASS}>
                Konfirmasi Kata Sandi
              </label>
              <input
                id={`${uid}-confirm`}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi kata sandi"
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                aria-describedby={fieldErrors.confirmPassword ? errorId('confirm') : undefined}
                className={`mt-1.5 ${INPUT_CLASS} ${borderFor('confirmPassword')}`}
              />
              {fieldErrors.confirmPassword && (
                <p id={errorId('confirm')} className="mt-1 text-xs text-danger">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>
          </div>

          <footer className="flex items-center justify-end gap-2 border-t border-line bg-canvas px-6 py-4">
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Memproses...' : 'Buat Akun Admin'}
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
