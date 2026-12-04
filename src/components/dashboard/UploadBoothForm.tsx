'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { submitBooth, uploadBoothAssets } from '@/lib/supabase/booths';
import { disposeObject3D } from '@/lib/three/dispose';
import { createConfiguredGltfLoader } from '@/lib/three/gltfLoader';
import {
  countObjectTriangles,
  readBlobAsArrayBuffer,
  sanitizePlainText,
  validateGlbConstraints,
  validatePosterConstraints,
} from '@/lib/validation/upload';
import type { Booth, InteractionType, SpinAxis } from '@/types/database';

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

export interface UploadBoothFormProps {
  userId: string;
  initialBooths: Booth[];
}

const STATUS_BADGE: Record<Booth['status'], string> = {
  pending_review: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  approved: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  archived: 'border-slate-600 bg-slate-800 text-slate-300',
};

export function UploadBoothForm({
  userId,
  initialBooths,
}: UploadBoothFormProps): React.JSX.Element {
  const [booths, setBooths] = useState<Booth[]>(initialBooths);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [interactionType, setInteractionType] =
    useState<InteractionType>('static');
  const [spinAxis, setSpinAxis] = useState<SpinAxis>('y');
  const [defaultRpm, setDefaultRpm] = useState(30);
  const [maxRpm, setMaxRpm] = useState(120);

  const [modelFile, setModelFile] = useState<File | null>(null);
  const [modelPreviewUrl, setModelPreviewUrl] = useState<string | null>(null);
  const [modelTriangles, setModelTriangles] = useState<number | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);

  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [posterError, setPosterError] = useState<string | null>(null);

  const [isValidatingModel, setIsValidatingModel] = useState(false);
  const [isValidatingPoster, setIsValidatingPoster] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const modelInputRef = useRef<HTMLInputElement>(null);
  const posterInputRef = useRef<HTMLInputElement>(null);
  const modelPreviewUrlRef = useRef<string | null>(null);
  const posterPreviewUrlRef = useRef<string | null>(null);
  const modelSeqRef = useRef(0);
  const posterSeqRef = useRef(0);

  function replaceModelPreviewUrl(nextUrl: string | null) {
    const prev = modelPreviewUrlRef.current;
    if (prev && prev !== nextUrl) {
      URL.revokeObjectURL(prev);
    }
    modelPreviewUrlRef.current = nextUrl;
    setModelPreviewUrl(nextUrl);
  }

  function replacePosterPreviewUrl(nextUrl: string | null) {
    const prev = posterPreviewUrlRef.current;
    if (prev && prev !== nextUrl) {
      URL.revokeObjectURL(prev);
    }
    posterPreviewUrlRef.current = nextUrl;
    setPosterPreviewUrl(nextUrl);
  }

  // Unmount-only cleanup via refs so React.StrictMode effect replay does not
  // prematurely revoke an active blob: preview URL on initial file selection.
  useEffect(() => {
    return () => {
      if (modelPreviewUrlRef.current) {
        URL.revokeObjectURL(modelPreviewUrlRef.current);
        modelPreviewUrlRef.current = null;
      }
      if (posterPreviewUrlRef.current) {
        URL.revokeObjectURL(posterPreviewUrlRef.current);
        posterPreviewUrlRef.current = null;
      }
    };
  }, []);

  async function handleModelChange(event: React.ChangeEvent<HTMLInputElement>) {
    const requestId = ++modelSeqRef.current;
    const file = event.target.files?.[0] ?? null;
    setModelError(null);
    setModelTriangles(null);
    setModelFile(null);
    replaceModelPreviewUrl(null);

    if (!file) {
      setIsValidatingModel(false);
      return;
    }

    setIsValidatingModel(true);
    const { loader, dispose: disposeLoader } = createConfiguredGltfLoader();
    try {
      const headerBuffer = await readBlobAsArrayBuffer(file.slice(0, 12));
      if (modelSeqRef.current !== requestId) {
        return;
      }
      const headerBytes = new Uint8Array(headerBuffer);

      // Quick header & size check before parsing full GLB buffer
      const preliminary = validateGlbConstraints(file.size, 1, headerBytes);
      if (!preliminary.valid) {
        setModelError(preliminary.error ?? 'File .glb tidak valid.');
        return;
      }

      const fullBuffer = await readBlobAsArrayBuffer(file);
      if (modelSeqRef.current !== requestId) {
        return;
      }
      const gltf = await loader.parseAsync(fullBuffer, '');
      const triangles = countObjectTriangles(gltf.scene);
      disposeObject3D(gltf.scene);

      if (modelSeqRef.current !== requestId) {
        return;
      }

      const validation = validateGlbConstraints(
        file.size,
        triangles,
        headerBytes
      );
      if (!validation.valid) {
        setModelError(validation.error ?? 'Model .glb gagal validasi.');
        return;
      }

      setModelTriangles(triangles);
      setModelFile(file);
      replaceModelPreviewUrl(URL.createObjectURL(file));
    } catch {
      if (modelSeqRef.current === requestId) {
        setModelError(
          'Gagal membaca struktur .glb. Pastikan file glTF binary tidak korup.'
        );
      }
    } finally {
      disposeLoader();
      if (modelSeqRef.current === requestId) {
        setIsValidatingModel(false);
      }
    }
  }

  async function handlePosterChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const requestId = ++posterSeqRef.current;
    const file = event.target.files?.[0] ?? null;
    setPosterError(null);
    setPosterFile(null);
    replacePosterPreviewUrl(null);

    if (!file) {
      setIsValidatingPoster(false);
      return;
    }

    setIsValidatingPoster(true);
    try {
      const headerBuffer = await readBlobAsArrayBuffer(file.slice(0, 12));
      if (posterSeqRef.current !== requestId) {
        return;
      }
      const headerBytes = new Uint8Array(headerBuffer);
      const validation = validatePosterConstraints(file.size, headerBytes);
      if (!validation.valid) {
        setPosterError(validation.error ?? 'File poster tidak valid.');
        return;
      }

      setPosterFile(file);
      replacePosterPreviewUrl(URL.createObjectURL(file));
    } finally {
      if (posterSeqRef.current === requestId) {
        setIsValidatingPoster(false);
      }
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setSubmitStatus(null);

    const cleanTitle = sanitizePlainText(title, 120);
    const cleanDescription = sanitizePlainText(description, 1500);
    const cleanCategory = sanitizePlainText(category, 60);

    if (!cleanTitle) {
      setSubmitError('Judul karya wajib diisi.');
      return;
    }
    if (!modelFile || !posterFile) {
      setSubmitError('Pilih file .glb dan poster yang valid terlebih dahulu.');
      return;
    }

    const numericMaxRpm = Number.isFinite(maxRpm) ? maxRpm : 120;
    const numericDefaultRpm = Number.isFinite(defaultRpm) ? defaultRpm : 0;
    const safeMaxRpm = Math.max(0, Math.min(600, Math.round(numericMaxRpm)));
    const safeDefaultRpm =
      interactionType === 'static'
        ? 0
        : Math.max(0, Math.min(safeMaxRpm, Math.round(numericDefaultRpm)));

    setIsSubmitting(true);
    setSubmitStatus('Mengunggah file .glb dan poster ke Supabase Storage...');

    try {
      const { modelUrl, posterUrl } = await uploadBoothAssets(
        userId,
        modelFile,
        posterFile
      );

      setSubmitStatus('Menyimpan metadata karya untuk antrean kurasi...');
      const created = await submitBooth({
        owner_id: userId,
        title: cleanTitle,
        description: cleanDescription || null,
        category: cleanCategory || null,
        model_url: modelUrl,
        poster_url: posterUrl,
        interaction_type: interactionType,
        spin_axis: interactionType === 'axis_spin' ? spinAxis : null,
        default_rpm: safeDefaultRpm,
        max_rpm: safeMaxRpm,
      });

      setBooths((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setCategory('');
      setModelFile(null);
      setPosterFile(null);
      setModelTriangles(null);
      replaceModelPreviewUrl(null);
      replacePosterPreviewUrl(null);
      if (modelInputRef.current) {
        modelInputRef.current.value = '';
      }
      if (posterInputRef.current) {
        posterInputRef.current.value = '';
      }
      setSubmitStatus(
        'Karya berhasil dikirim! Status saat ini: pending_review (menunggu persetujuan Admin).'
      );
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat mengunggah karya.'
      );
      setSubmitStatus(null);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Dashboard Exhibitor
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Upload Karya 3D &amp; Poster Edukatif
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Batas validasi klien: `.glb` maks 8 MB &amp; 80.000 triangles (mendukung Draco/Meshopt), poster WebP/PNG/JPG maks 3 MB.
          </p>
        </div>
        <Link
          href="/exhibition"
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-300"
        >
          Kembali ke Galeri 3D
        </Link>
      </header>

      <div className="grid gap-8 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
        >
          <div>
            <label
              htmlFor="booth-title"
              className="block text-sm font-medium text-slate-200"
            >
              Judul Karya *
            </label>
            <input
              id="booth-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Zoetrope Klasik 1834"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="booth-category"
                className="block text-sm font-medium text-slate-200"
              >
                Kategori
              </label>
              <input
                id="booth-category"
                type="text"
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Optical Toy / Mekanik"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="booth-interaction"
                className="block text-sm font-medium text-slate-200"
              >
                Tipe Interaksi 3D
              </label>
              <select
                id="booth-interaction"
                value={interactionType}
                onChange={(e) =>
                  setInteractionType(e.target.value as InteractionType)
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="static">Statis (Orbit 360° saja)</option>
                <option value="axis_spin">Putar Sumbu X / Y / Z (RPM)</option>
                <option value="animation_clip">Animation Clip (.glb)</option>
              </select>
            </div>
          </div>

          {interactionType !== 'static' && (
            <div className="grid gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-3">
              {interactionType === 'axis_spin' && (
                <div>
                  <label
                    htmlFor="booth-axis"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Sumbu Putar
                  </label>
                  <select
                    id="booth-axis"
                    value={spinAxis}
                    onChange={(e) => setSpinAxis(e.target.value as SpinAxis)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                  >
                    <option value="x">Sumbu X</option>
                    <option value="y">Sumbu Y</option>
                    <option value="z">Sumbu Z</option>
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="booth-default-rpm"
                  className="block text-xs font-medium text-slate-300"
                >
                  Default RPM
                </label>
                <input
                  id="booth-default-rpm"
                  type="number"
                  min={0}
                  max={maxRpm}
                  value={Number.isFinite(defaultRpm) ? defaultRpm : 0}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setDefaultRpm(Number.isFinite(next) ? next : 0);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="booth-max-rpm"
                  className="block text-xs font-medium text-slate-300"
                >
                  Maksimum RPM
                </label>
                <input
                  id="booth-max-rpm"
                  type="number"
                  min={1}
                  max={600}
                  value={Number.isFinite(maxRpm) ? maxRpm : 120}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setMaxRpm(Number.isFinite(next) ? next : 120);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="booth-description"
              className="block text-sm font-medium text-slate-200"
            >
              Deskripsi Edukatif
            </label>
            <textarea
              id="booth-description"
              rows={3}
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan cara kerja produk, sejarah singkat, atau mekanisme animasinya..."
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="booth-model-file"
                className="block text-sm font-medium text-slate-200"
              >
                File Model 3D (.glb, maks 8 MB, maks 80.000 tris) *
              </label>
              <input
                ref={modelInputRef}
                id="booth-model-file"
                type="file"
                accept=".glb,model/gltf-binary"
                onChange={handleModelChange}
                className="mt-1.5 block w-full text-sm text-slate-300 file:mr-4 file:rounded-lg file:border-0 file:bg-cyan-500/15 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-cyan-300 hover:file:bg-cyan-500/25"
              />
              {isValidatingModel && (
                <p className="mt-1 text-xs text-slate-400">
                  Memvalidasi magic bytes &amp; jumlah poligon .glb...
                </p>
              )}
              {modelTriangles !== null && !modelError && (
                <p className="mt-1 text-xs text-emerald-400">
                  Valid • {modelTriangles.toLocaleString('id-ID')} triangles
                </p>
              )}
              {modelError && (
                <p role="alert" className="mt-1 text-xs text-rose-400">
                  {modelError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="booth-poster-file"
                className="block text-sm font-medium text-slate-200"
              >
                File Poster (WebP / PNG / JPG, maks 3 MB) *
              </label>
              <input
                ref={posterInputRef}
                id="booth-poster-file"
                type="file"
                accept="image/webp,image/png,image/jpeg"
                onChange={handlePosterChange}
                className="mt-1.5 block w-full text-sm text-slate-300 file:mr-4 file:rounded-lg file:border-0 file:bg-cyan-500/15 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-cyan-300 hover:file:bg-cyan-500/25"
              />
              {posterError && (
                <p role="alert" className="mt-1 text-xs text-rose-400">
                  {posterError}
                </p>
              )}
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300"
            >
              {submitError}
            </div>
          )}

          {submitStatus && (
            <div
              role="status"
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-3 text-xs text-cyan-200"
            >
              {submitStatus}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isValidatingModel || isValidatingPoster}
            className="w-full rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Mengunggah...' : 'Kirim Karya untuk Kurasi'}
          </button>
        </form>

        {/* Live Local 3D & Poster Preview */}
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Pratinjau Lokal Sebelum Upload
          </h2>
          <div className="h-72 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {modelPreviewUrl ? (
              <DynamicInspect3DCanvas
                modelUrl={modelPreviewUrl}
                title={title || 'Pratinjau 3D'}
                interactionType={interactionType}
                spinAxis={spinAxis}
                rpm={interactionType === 'static' ? 0 : defaultRpm}
                defaultRpm={defaultRpm}
                isPlaying={interactionType !== 'static' && defaultRpm > 0}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-xs text-slate-500">
                Pilih file .glb valid untuk melihat pratinjau normalisasi 0.9m³ secara langsung di browser.
              </div>
            )}
          </div>

          <div className="flex h-44 items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950 p-2">
            {posterPreviewUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={posterPreviewUrl}
                alt="Pratinjau Poster"
                className="max-h-full w-auto rounded object-contain"
              />
            ) : (
              <span className="text-xs text-slate-500">
                Pratinjau poster edukatif akan tampil di sini.
              </span>
            )}
          </div>
        </section>
      </div>

      {/* Exhibitor's Submitted Booths */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-white">
          Status Karya Saya ({booths.length})
        </h2>
        {booths.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 text-sm text-slate-400">
            Anda belum mengunggah karya apa pun.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {booths.map((booth) => (
              <article
                key={booth.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-white">{booth.title}</h3>
                    <p className="text-xs text-slate-400">
                      {booth.category ?? 'Umum'} • {booth.interaction_type}
                      {booth.slot_index !== null
                        ? ` • Slot #${booth.slot_index + 1}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[booth.status]}`}
                  >
                    {booth.status}
                  </span>
                </div>
                {booth.rejection_reason && (
                  <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    Catatan kurator: {booth.rejection_reason}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
