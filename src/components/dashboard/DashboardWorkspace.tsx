'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { UserPlusIcon } from '@/components/ui/icons';
import {
  computeDashboardCounters,
  filterDashboardBooths,
  type DashboardFilter,
} from '@/lib/dashboard/workspace';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { AdminAccountField, AdminAccountInput } from '@/lib/validation/adminAccount';
import type { BoothStatus, BoothWithCategory, Category } from '@/types/database';
import { AddAdminModal, type AddAdminResult } from './AddAdminModal';
import { CounterStrip } from './CounterStrip';
import { WorkDetailDrawer } from './WorkDetailDrawer';
import { WorkFilters } from './WorkFilters';
import { WorksTable } from './WorksTable';

export interface DashboardWorkspaceProps {
  initialBooths: BoothWithCategory[];
  categories: Category[];
  adminName: string;
  /** Only the superadmin sees the "Tambah Admin" menu. */
  isSuperadmin?: boolean;
}

export function DashboardWorkspace({
  initialBooths,
  categories,
  adminName,
  isSuperadmin = false,
}: DashboardWorkspaceProps): React.JSX.Element {
  const router = useRouter();
  const [booths, setBooths] = useState<BoothWithCategory[]>(initialBooths);
  const [filter, setFilter] = useState<DashboardFilter>({
    status: 'all',
    categoryId: 'all',
    query: '',
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [banner, setBanner] = useState<{
    tone: 'danger' | 'success' | 'info';
    text: string;
  } | null>(null);

  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const counters = useMemo(() => computeDashboardCounters(booths), [booths]);
  const filteredBooths = useMemo(
    () => filterDashboardBooths(booths, filter),
    [booths, filter]
  );
  const selectedBooth = useMemo(
    () => booths.find((b) => b.id === selectedId) ?? null,
    [booths, selectedId]
  );

  function handleSelectRow(id: string, triggerEl: HTMLButtonElement) {
    lastTriggerRef.current = triggerEl;
    setSelectedId(id);
  }

  function handleCloseDrawer() {
    setSelectedId(null);
    if (lastTriggerRef.current) {
      lastTriggerRef.current.focus();
    }
  }

  async function handleStatusChange(nextStatus: BoothStatus) {
    if (!selectedBooth) return;
    const targetId = selectedBooth.id;
    const prevBooths = booths;

    setBanner(null);
    setIsMutating(true);
    setBooths((curr) =>
      curr.map((b) => (b.id === targetId ? { ...b, status: nextStatus } : b))
    );

    try {
      const response = await fetch(`/api/booths/${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        booth?: BoothWithCategory;
        error?: string;
      };

      if (!response.ok) {
        setBooths(prevBooths);
        setBanner({
          tone: 'danger',
          text: payload.error || 'Gagal menyimpan perubahan.',
        });
        return;
      }

      if (payload.booth) {
        setBooths((curr) =>
          curr.map((b) => (b.id === targetId ? payload.booth! : b))
        );
      }
      router.refresh();
    } catch {
      setBooths(prevBooths);
      setBanner({ tone: 'danger', text: 'Gagal menyimpan perubahan.' });
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDelete() {
    if (!selectedBooth) return;
    const targetId = selectedBooth.id;
    const title = selectedBooth.title;

    setBanner(null);
    setIsMutating(true);

    try {
      const response = await fetch(`/api/booths/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setBanner({
          tone: 'danger',
          text: payload.error || 'Gagal menghapus karya.',
        });
        return;
      }

      setBooths((curr) => curr.filter((b) => b.id !== targetId));
      setSelectedId(null);
      setBanner({ tone: 'success', text: `Karya "${title}" berhasil dihapus.` });
      router.refresh();
    } catch {
      setBanner({ tone: 'danger', text: 'Gagal menghapus karya.' });
    } finally {
      setIsMutating(false);
    }
  }

  async function handleAddAdmin(input: AdminAccountInput): Promise<AddAdminResult> {
    try {
      const response = await fetch('/api/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        fields?: Partial<Record<AdminAccountField, string>>;
      };
      if (!response.ok) {
        return {
          ok: false,
          error: payload.error || 'Gagal membuat akun admin.',
          fields: payload.fields,
        };
      }
      setAddAdminOpen(false);
      setBanner({
        tone: 'success',
        text: `Akun admin ${input.displayName} (${input.email}) berhasil dibuat.`,
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Gagal membuat akun admin. Periksa koneksi Anda.' };
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col justify-between gap-4 border-b border-line pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
            Dashboard Admin · {adminName}
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold uppercase tracking-tight text-ink">
            Manajemen Karya Pameran
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/upload"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-canvas transition hover:bg-ink-soft"
          >
            Unggah Karya
          </Link>
          <Link
            href="/exhibition"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink"
          >
            Lihat Galeri 3D
          </Link>
          {isSuperadmin && (
            <Button variant="secondary" onClick={() => setAddAdminOpen(true)}>
              <UserPlusIcon />
              Tambah Admin
            </Button>
          )}
          <Button variant="ghost" onClick={handleSignOut}>
            Keluar
          </Button>
        </div>
      </header>

      {banner && (
        <Banner tone={banner.tone} onDismiss={() => setBanner(null)}>
          {banner.text}
        </Banner>
      )}

      <CounterStrip counters={counters} />

      <WorkFilters
        filter={filter}
        categories={categories}
        onChange={setFilter}
      />

      <WorksTable
        booths={filteredBooths}
        totalBoothsCount={booths.length}
        selectedId={selectedId}
        onSelect={handleSelectRow}
      />

      {addAdminOpen && (
        <AddAdminModal
          onConfirm={handleAddAdmin}
          onClose={() => setAddAdminOpen(false)}
        />
      )}

      {selectedBooth && (
        <WorkDetailDrawer
          booth={selectedBooth}
          categories={categories}
          isMutating={isMutating}
          onClose={handleCloseDrawer}
          onStatusChange={handleStatusChange}
          onDelete={handleDelete}
        />
      )}
    </div>
  );
}
