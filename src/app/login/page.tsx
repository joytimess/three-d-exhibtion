'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EyeIcon, EyeOffIcon } from '@/components/ui/icons';
import { getAdminSession } from '@/lib/auth/admin';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { getSafeRedirectPath } from '@/lib/supabase/redirect';

function mapSignInError(rawMessage: string): string {
  if (/invalid login credentials/i.test(rawMessage)) {
    return 'Email atau kata sandi salah.';
  }
  return 'Gagal masuk. Periksa koneksi Anda lalu coba lagi.';
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeRedirectPath(searchParams.get('next'), '/dashboard');
  const reasonParam = searchParams.get('reason');
  const errorParam = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const contextBanner =
    errorMessage !== null
      ? { tone: 'danger' as const, text: errorMessage }
      : errorParam === 'auth_callback_failed'
        ? {
            tone: 'danger' as const,
            text: 'Tautan verifikasi tidak valid atau sudah kedaluwarsa. Silakan masuk kembali.',
          }
        : reasonParam === 'auth_required'
          ? {
              tone: 'info' as const,
              text: 'Masuk sebagai Admin untuk membuka Dashboard.',
            }
          : null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(mapSignInError(error.message));
        return;
      }

      const session = await getAdminSession(supabase);
      if (session.status !== 'admin') {
        await supabase.auth.signOut();
        setErrorMessage('Akun ini tidak memiliki akses Admin.');
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMessage('Gagal masuk. Periksa koneksi Anda lalu coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-canvas px-6 py-12 text-ink">
      <div className="rounded-2xl border border-line bg-surface p-8 shadow-sm">
        <h1 className="font-display text-3xl font-bold uppercase tracking-tight text-ink">
          Masuk Admin Pameran
        </h1>
        <p className="mt-1.5 text-sm text-ink-soft">
          Khusus kurator dan pengelola pameran.
        </p>

        {contextBanner && (
          <div className="mt-5">
            <Banner tone={contextBanner.tone}>{contextBanner.text}</Banner>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@museum.id"
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/50 focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
            >
              Kata Sandi
            </label>
            <div className="relative mt-1.5">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full rounded-lg border border-line bg-canvas py-2.5 pl-3.5 pr-12 text-sm text-ink placeholder:text-ink-soft/50 focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
              />
              <button
                type="button"
                aria-label={
                  showPassword
                    ? 'Sembunyikan kata sandi'
                    : 'Tampilkan kata sandi'
                }
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md border border-line bg-surface text-ink-soft transition hover:border-ink hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting ? 'Memproses...' : 'Masuk'}
          </Button>
        </form>

        <div className="mt-6 border-t border-line pt-4 text-center">
          <Link
            href="/"
            className="font-mono text-xs font-bold text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
