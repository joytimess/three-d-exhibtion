'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { approveBooth, rejectBooth } from '@/lib/supabase/booths';
import { sanitizePlainText } from '@/lib/validation/upload';
import type { Booth } from '@/types/database';

const DynamicInspect3DCanvas = dynamic(
  () => import('@/components/three/Inspect3DCanvas'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center rounded-xl bg-slate-950 text-xs text-slate-400">
        Memuat pratinjau 3D...
      </div>
    ),
  }
);

export interface CurationQueueProps {
  initialBooths: Booth[];
  onApprove?: (id: string, slot?: number) => Promise<number>;
  onReject?: (id: string, reason: string) => Promise<void>;
}

export function CurationQueue({
  initialBooths,
  onApprove,
  onReject,
}: CurationQueueProps): React.JSX.Element {
  const [booths, setBooths] = useState<Booth[]>(initialBooths);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(
    initialBooths[0]?.id ?? null
  );
  const [slotInputs, setSlotInputs] = useState<Record<string, string>>({});
  const [reasonInputs, setReasonInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorByBooth, setErrorByBooth] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const approveAction =
    onApprove ?? ((id: string, slot?: number) => approveBooth(id, slot));
  const rejectAction =
    onReject ?? ((id: string, reason: string) => rejectBooth(id, reason));

  async function handleApprove(booth: Booth) {
    setErrorByBooth((prev) => ({ ...prev, [booth.id]: '' }));
    setNotice(null);

    const rawSlot = (slotInputs[booth.id] ?? '').trim();
    let requestedSlot: number | undefined;
    if (rawSlot !== '') {
      const parsed = Number(rawSlot);
      if (!Number.isInteger(parsed) || parsed < 0) {
        setErrorByBooth((prev) => ({
          ...prev,
          [booth.id]: 'slot_index opsional harus berupa bilangan bulat >= 0.',
        }));
        return;
      }
      requestedSlot = parsed;
    }

    setBusyId(booth.id);
    try {
      const assignedSlot = await approveAction(booth.id, requestedSlot);
      setBooths((prev) => prev.filter((item) => item.id !== booth.id));
      setNotice(
        `Karya "${booth.title}" disetujui dan ditempatkan pada slot_index ${assignedSlot} (Slot #${assignedSlot + 1}).`
      );
    } catch (error) {
      setErrorByBooth((prev) => ({
        ...prev,
        [booth.id]:
          error instanceof Error
            ? error.message
            : 'Gagal menyetujui karya. Silakan coba lagi.',
      }));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(booth: Booth) {
    setErrorByBooth((prev) => ({ ...prev, [booth.id]: '' }));
    setNotice(null);

    const cleanReason = sanitizePlainText(reasonInputs[booth.id] ?? '', 500);
    if (!cleanReason) {
      setErrorByBooth((prev) => ({
        ...prev,
        [booth.id]: 'Alasan penolakan wajib diisi sebelum menolak karya.',
      }));
      return;
    }

    setBusyId(booth.id);
    try {
      await rejectAction(booth.id, cleanReason);
      setBooths((prev) => prev.filter((item) => item.id !== booth.id));
      setNotice(`Karya "${booth.title}" ditolak dengan alasan tercatat.`);
    } catch (error) {
      setErrorByBooth((prev) => ({
        ...prev,
        [booth.id]:
          error instanceof Error
            ? error.message
            : 'Gagal menolak karya. Silakan coba lagi.',
      }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Admin Kurator
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Panel Kurasi Submission ({booths.length} Menunggu)
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Tinjau pratinjau 3D &amp; poster sebelum memberikan slot_index atomik ke ruang galeri publik.
          </p>
        </div>
        <Link
          href="/exhibition"
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-300"
        >
          Lihat Galeri 3D
        </Link>
      </header>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          {notice}
        </div>
      )}

      {booths.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Tidak ada karya berstatus <code className="text-cyan-300">pending_review</code> saat ini.
        </div>
      ) : (
        <div className="space-y-6">
          {booths.map((booth) => {
            const isPreviewOpen = activePreviewId === booth.id;
            const isBusy = busyId === booth.id;
            const errorMsg = errorByBooth[booth.id];

            return (
              <article
                key={booth.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
              >
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Visual Preview */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-white">
                        {booth.title}
                      </h2>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePreviewId(isPreviewOpen ? null : booth.id)
                        }
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:border-cyan-500/50"
                      >
                        {isPreviewOpen
                          ? 'Sembunyikan Pratinjau 3D'
                          : 'Buka Pratinjau 3D'}
                      </button>
                    </div>

                    {isPreviewOpen && (
                      <div className="h-64 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                        <DynamicInspect3DCanvas
                          modelUrl={booth.model_url}
                          title={booth.title}
                          interactionType={booth.interaction_type}
                          spinAxis={booth.spin_axis}
                          rpm={booth.default_rpm}
                          defaultRpm={booth.default_rpm}
                          isPlaying={
                            booth.interaction_type !== 'static' &&
                            booth.default_rpm > 0
                          }
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={booth.poster_url}
                        alt={`Poster ${booth.title}`}
                        className="h-24 w-20 rounded object-cover"
                      />
                      <div className="space-y-1 text-xs text-slate-300">
                        <p>
                          <span className="text-slate-500">Kategori:</span>{' '}
                          {booth.category ?? 'Umum'}
                        </p>
                        <p>
                          <span className="text-slate-500">Interaksi:</span>{' '}
                          {booth.interaction_type}
                          {booth.spin_axis ? ` (${booth.spin_axis.toUpperCase()})` : ''}
                        </p>
                        <p>
                          <span className="text-slate-500">RPM:</span> default{' '}
                          {booth.default_rpm} / max {booth.max_rpm}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Moderation Actions */}
                  <div className="flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-sm text-slate-300">
                        {booth.description ?? 'Tidak ada deskripsi.'}
                      </p>
                    </div>

                    <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                      <div>
                        <label
                          htmlFor={`slot-${booth.id}`}
                          className="block text-xs font-medium text-slate-300"
                        >
                          slot_index Opsional (kosongkan untuk otomatis)
                        </label>
                        <input
                          id={`slot-${booth.id}`}
                          type="number"
                          min={0}
                          step={1}
                          value={slotInputs[booth.id] ?? ''}
                          onChange={(e) =>
                            setSlotInputs((prev) => ({
                              ...prev,
                              [booth.id]: e.target.value,
                            }))
                          }
                          placeholder="Otomatis slot kosong terkecil"
                          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`reason-${booth.id}`}
                          className="block text-xs font-medium text-slate-300"
                        >
                          Alasan Penolakan (wajib jika menolak)
                        </label>
                        <textarea
                          id={`reason-${booth.id}`}
                          rows={2}
                          value={reasonInputs[booth.id] ?? ''}
                          onChange={(e) =>
                            setReasonInputs((prev) => ({
                              ...prev,
                              [booth.id]: e.target.value,
                            }))
                          }
                          placeholder="Contoh: Melebihi budget material atau tekstur buram"
                          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                        />
                      </div>

                      {errorMsg && (
                        <p
                          role="alert"
                          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
                        >
                          {errorMsg}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(booth)}
                          className="flex-1 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {isBusy ? 'Memproses...' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReject(booth)}
                          className="flex-1 rounded-lg border border-rose-500/50 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
