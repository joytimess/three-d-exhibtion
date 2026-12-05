'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as THREE from 'three';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Switch } from '@/components/ui/Switch';
import { SlotPicker } from '@/components/dashboard/SlotPicker';
import { buildSlotOptions } from '@/lib/exhibition/slotMap';
import {
  rollbackClientUploads,
  uploadBoothAssets,
  uploadSingleBoothAsset,
} from '@/lib/supabase/booths';
import { notify } from '@/lib/ui/notify';
import { disposeObject3D } from '@/lib/three/dispose';
import { createConfiguredGltfLoader } from '@/lib/three/gltfLoader';
import {
  validateBoothPayload,
  type BoothField,
} from '@/lib/validation/booth';
import {
  countObjectTriangles,
  readBlobAsArrayBuffer,
  validateGlbConstraints,
  validatePosterConstraints,
} from '@/lib/validation/upload';
import type {
  BoothStatus,
  BoothWithCategory,
  Category,
  InteractionType,
  SpinAxis,
} from '@/types/database';
import { DropZone } from './DropZone';

const DynamicInspect3DCanvas = dynamic(
  () => import('@/components/three/Inspect3DCanvas'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-60 w-full items-center justify-center bg-muted font-mono text-xs text-ink-soft">
        Memuat pratinjau 3D...
      </div>
    ),
  }
);

export interface UploadWorkFormProps {
  adminId: string;
  categories: Category[];
  booths: BoothWithCategory[];
  editBooth?: BoothWithCategory;
}

const FIELD_ORDER: BoothField[] = [
  'title',
  'description',
  'category_id',
  'slot_index',
  'interaction_type',
  'spin_axis',
  'default_rpm',
  'max_rpm',
  'status',
  'model_path',
  'poster_path',
];

const FIELD_DOM_ID: Record<BoothField, string> = {
  title: 'work-title',
  description: 'work-description',
  category_id: 'work-category',
  slot_index: 'work-slot',
  interaction_type: 'work-interaction',
  spin_axis: 'work-spin-axis',
  default_rpm: 'work-default-rpm',
  max_rpm: 'work-max-rpm',
  status: 'work-status-switch',
  model_path: 'work-model-drop',
  poster_path: 'work-poster-drop',
};

export function UploadWorkForm({
  adminId,
  categories,
  booths,
  editBooth,
}: UploadWorkFormProps): React.JSX.Element {
  const router = useRouter();
  const isEditMode = Boolean(editBooth);
  const slotOptions = useMemo(
    () => buildSlotOptions(booths, editBooth?.id),
    [booths, editBooth?.id]
  );
  const firstFreeSlot = slotOptions.find((o) => o.selectable);
  const noSlotsAvailable = firstFreeSlot === undefined;

  const [title, setTitle] = useState(editBooth?.title ?? '');
  const [description, setDescription] = useState(editBooth?.description ?? '');
  const [categoryId, setCategoryId] = useState(editBooth?.category_id ?? '');
  const [slotIndex, setSlotIndex] = useState<string>(
    editBooth
      ? String(editBooth.slot_index)
      : firstFreeSlot
        ? String(firstFreeSlot.index)
        : ''
  );
  const [interactionType, setInteractionType] = useState<InteractionType>(
    editBooth?.interaction_type ?? 'static'
  );
  const [spinAxis, setSpinAxis] = useState<SpinAxis>(
    editBooth?.spin_axis ?? 'y'
  );
  const [defaultRpm, setDefaultRpm] = useState(editBooth?.default_rpm ?? 30);
  const [maxRpm, setMaxRpm] = useState(editBooth?.max_rpm ?? 120);
  const [status, setStatus] = useState<BoothStatus>(
    editBooth?.status ?? 'draft'
  );

  const [modelFile, setModelFile] = useState<File | null>(null);
  const [modelPreviewUrl, setModelPreviewUrl] = useState<string | null>(
    editBooth?.model_url ?? null
  );
  const [modelTriangles, setModelTriangles] = useState<number | null>(null);
  const [isValidatingModel, setIsValidatingModel] = useState(false);

  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(
    editBooth?.poster_url ?? null
  );
  const [isValidatingPoster, setIsValidatingPoster] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<BoothField, string>>
  >({});
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const modelBlobRef = useRef<string | null>(null);
  const posterBlobRef = useRef<string | null>(null);
  const parsedSceneRef = useRef<THREE.Object3D | null>(null);
  const modelSeqRef = useRef(0);
  const posterSeqRef = useRef(0);

  function safeRevokeObjectUrl(url: string) {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }

  function setModelBlob(nextBlob: string | null, fallbackUrl: string | null = null) {
    const prev = modelBlobRef.current;
    if (prev && prev !== nextBlob) {
      safeRevokeObjectUrl(prev);
    }
    modelBlobRef.current = nextBlob;
    setModelPreviewUrl(nextBlob ?? fallbackUrl);
  }

  function setPosterBlob(nextBlob: string | null, fallbackUrl: string | null = null) {
    const prev = posterBlobRef.current;
    if (prev && prev !== nextBlob) {
      safeRevokeObjectUrl(prev);
    }
    posterBlobRef.current = nextBlob;
    setPosterPreviewUrl(nextBlob ?? fallbackUrl);
  }

  function disposeParsedPreview() {
    if (parsedSceneRef.current) {
      disposeObject3D(parsedSceneRef.current);
      parsedSceneRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      if (modelBlobRef.current) {
        safeRevokeObjectUrl(modelBlobRef.current);
        modelBlobRef.current = null;
      }
      if (posterBlobRef.current) {
        safeRevokeObjectUrl(posterBlobRef.current);
        posterBlobRef.current = null;
      }
      disposeParsedPreview();
    };
  }, []);

  function clearError(field: BoothField) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  }

  function focusFirstInvalid(errors: Partial<Record<BoothField, string>>) {
    for (const key of FIELD_ORDER) {
      if (errors[key]) {
        const el = document.getElementById(FIELD_DOM_ID[key]);
        if (el && typeof el.focus === 'function') {
          el.focus();
        }
        break;
      }
    }
  }

  async function handleModelFile(file: File) {
    const seq = ++modelSeqRef.current;
    clearError('model_path');
    setModelTriangles(null);
    setModelFile(null);
    disposeParsedPreview();
    setModelBlob(null, editBooth?.model_url ?? null);
    setIsValidatingModel(true);

    try {
      const buffer = await readBlobAsArrayBuffer(file);
      if (modelSeqRef.current !== seq) return;

      const header = new Uint8Array(buffer.slice(0, 12));
      const basicCheck = validateGlbConstraints(file.size, 1, header);
      if (!basicCheck.valid) {
        setFieldErrors((prev) => ({
          ...prev,
          model_path: basicCheck.error ?? 'File .glb tidak valid.',
        }));
        return;
      }

      const { loader, dispose: disposeLoader } = createConfiguredGltfLoader();
      let gltf: Awaited<ReturnType<typeof loader.parseAsync>>;
      try {
        gltf = await loader.parseAsync(buffer, '');
      } finally {
        disposeLoader();
      }
      if (modelSeqRef.current !== seq) {
        disposeObject3D(gltf.scene);
        return;
      }

      const tris = countObjectTriangles(gltf.scene);
      const fullCheck = validateGlbConstraints(file.size, tris, header);
      if (!fullCheck.valid) {
        disposeObject3D(gltf.scene);
        setFieldErrors((prev) => ({
          ...prev,
          model_path: fullCheck.error ?? 'Model .glb tidak memenuhi batas.',
        }));
        return;
      }

      parsedSceneRef.current = gltf.scene;
      setModelTriangles(tris);
      setModelFile(file);
      setModelBlob(URL.createObjectURL(file));
    } catch {
      if (modelSeqRef.current === seq) {
        setFieldErrors((prev) => ({
          ...prev,
          model_path: 'Gagal membaca geometri .glb. Pastikan berkas tidak korup.',
        }));
      }
    } finally {
      if (modelSeqRef.current === seq) {
        setIsValidatingModel(false);
      }
    }
  }

  async function handlePosterFile(file: File) {
    const seq = ++posterSeqRef.current;
    clearError('poster_path');
    setPosterFile(null);
    setPosterBlob(null, editBooth?.poster_url ?? null);
    setIsValidatingPoster(true);

    try {
      const headerBuffer = await readBlobAsArrayBuffer(file.slice(0, 12));
      if (posterSeqRef.current !== seq) return;
      const header = new Uint8Array(headerBuffer);
      const check = validatePosterConstraints(file.size, header);
      if (!check.valid) {
        setFieldErrors((prev) => ({
          ...prev,
          poster_path: check.error ?? 'File poster tidak valid.',
        }));
        return;
      }

      setPosterFile(file);
      setPosterBlob(URL.createObjectURL(file));
    } finally {
      if (posterSeqRef.current === seq) {
        setIsValidatingPoster(false);
      }
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || noSlotsAvailable) return;

    const categoryIds = new Set(categories.map((c) => c.id));
    const validation = validateBoothPayload(
      {
        title,
        description,
        category_id: categoryId,
        slot_index: slotIndex === '' ? null : Number(slotIndex),
        interaction_type: interactionType,
        spin_axis: interactionType === 'axis_spin' ? spinAxis : null,
        default_rpm: interactionType === 'static' ? 0 : defaultRpm,
        max_rpm: interactionType === 'static' ? 120 : maxRpm,
        status,
        model_path: modelFile
          ? 'models/pending/x.glb'
          : isEditMode
            ? ''
            : '',
        poster_path: posterFile
          ? 'posters/pending/x.webp'
          : isEditMode
            ? ''
            : '',
      },
      { categoryIds, mode: isEditMode ? 'edit' : 'create' }
    );

    if (!validation.ok) {
      setFieldErrors(validation.errors);
      focusFirstInvalid(validation.errors);
      notify.error('Periksa kembali isian yang ditandai pada formulir.', 'Formulir belum lengkap');
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    const uploadedPaths: string[] = [];
    let modelPath = '';
    let posterPath = '';

    try {
      if (!isEditMode) {
        const uploaded = await uploadBoothAssets(adminId, modelFile!, posterFile!);
        modelPath = uploaded.modelPath;
        posterPath = uploaded.posterPath;
        uploadedPaths.push(modelPath, posterPath);
      } else {
        if (modelFile) {
          const uploadedModel = await uploadSingleBoothAsset(
            adminId,
            'model',
            modelFile
          );
          modelPath = uploadedModel.path;
          uploadedPaths.push(modelPath);
        }
        if (posterFile) {
          const uploadedPoster = await uploadSingleBoothAsset(
            adminId,
            'poster',
            posterFile
          );
          posterPath = uploadedPoster.path;
          uploadedPaths.push(posterPath);
        }
      }

      const bodyPayload = {
        ...validation.value,
        model_path: modelPath,
        poster_path: posterPath,
      };

      const endpoint = isEditMode
        ? `/api/booths/${encodeURIComponent(editBooth!.id)}`
        : '/api/booths';
      const method = isEditMode ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = (await response.json().catch(() => ({}))) as {
        booth?: { id: string };
        errors?: Partial<Record<BoothField, string>>;
        error?: string;
      };

      if (!response.ok) {
        if (data.errors && Object.keys(data.errors).length > 0) {
          setFieldErrors(data.errors);
          focusFirstInvalid(data.errors);
          notify.error(
            Object.values(data.errors)[0] ??
              'Periksa kembali isian yang ditandai pada formulir.'
          );
        } else {
          notify.error(data.error || 'Gagal menyimpan karya.');
        }
        return;
      }

      const savedId = data.booth?.id ?? editBooth?.id ?? '';
      notify.success(
        isEditMode
          ? `Karya "${title.trim()}" berhasil diperbarui.`
          : status === 'published'
            ? `Karya "${title.trim()}" berhasil diunggah dan ditayangkan.`
            : `Karya "${title.trim()}" berhasil disimpan sebagai Draft.`
      );
      router.push(
        isEditMode
          ? `/dashboard?updated=${encodeURIComponent(savedId)}`
          : `/dashboard?created=${encodeURIComponent(savedId)}`
      );
      router.refresh();
    } catch (err) {
      if (uploadedPaths.length > 0) {
        await rollbackClientUploads(uploadedPaths);
      }
      notify.error(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke server. Perubahan dibatalkan.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const submitLabel = isSubmitting
    ? 'Menyimpan...'
    : status === 'published'
      ? 'Simpan & Tayangkan'
      : 'Simpan sebagai Draft';

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
            Dashboard Admin · Ruang Unggah
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold uppercase tracking-tight text-ink">
            {isEditMode ? 'Edit Karya' : 'Unggah Karya Baru'}
          </h1>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink"
        >
          Kembali ke Dashboard
        </Link>
      </header>

      {noSlotsAvailable && (
        <Banner tone="warning">
          Semua 32 slot terpakai. Hapus atau pindahkan karya terlebih dahulu.
        </Banner>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-2xl border border-line bg-surface p-5 lg:col-span-7">
          <div>
            <label
              htmlFor="work-title"
              className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
            >
              Judul Karya
            </label>
            <input
              id="work-title"
              type="text"
              value={title}
              aria-invalid={fieldErrors.title ? 'true' : undefined}
              onChange={(e) => {
                setTitle(e.target.value);
                clearError('title');
              }}
              placeholder="Contoh: Zoetrope Kuda Berlari (1834)"
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
            />
            {fieldErrors.title && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger">
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="work-description"
              className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
            >
              Deskripsi Karya
            </label>
            <textarea
              id="work-description"
              rows={4}
              value={description}
              aria-invalid={fieldErrors.description ? 'true' : undefined}
              onChange={(e) => {
                setDescription(e.target.value);
                clearError('description');
              }}
              placeholder="Jelaskan sejarah, cara kerja optik, dan detail teknis alat (minimal 20 karakter)."
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
            />
            {fieldErrors.description && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger">
                {fieldErrors.description}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="work-category"
                className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
              >
                Kategori
              </label>
              <select
                id="work-category"
                value={categoryId}
                aria-invalid={fieldErrors.category_id ? 'true' : undefined}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  clearError('category_id');
                }}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option value="">Pilih kategori</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {fieldErrors.category_id && (
                <p role="alert" className="mt-1 text-xs font-medium text-danger">
                  {fieldErrors.category_id}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="work-slot"
                className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
              >
                Slot Pameran
              </label>
              <SlotPicker
                id="work-slot"
                value={slotIndex}
                options={slotOptions}
                disabled={noSlotsAvailable}
                invalid={Boolean(fieldErrors.slot_index)}
                onChange={(next) => {
                  setSlotIndex(next);
                  clearError('slot_index');
                }}
              />
              {fieldErrors.slot_index && (
                <p role="alert" className="mt-1 text-xs font-medium text-danger">
                  {fieldErrors.slot_index}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="work-interaction"
                className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
              >
                Tipe Interaksi
              </label>
              <select
                id="work-interaction"
                value={interactionType}
                onChange={(e) => {
                  setInteractionType(e.target.value as InteractionType);
                  clearError('interaction_type');
                }}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option value="static">Statis (Static)</option>
                <option value="axis_spin">Putar Sumbu (Axis Spin)</option>
                <option value="animation_clip">Klip Animasi (Animation Clip)</option>
              </select>
            </div>

            {interactionType === 'axis_spin' && (
              <div>
                <label
                  htmlFor="work-spin-axis"
                  className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
                >
                  Sumbu Putar
                </label>
                <select
                  id="work-spin-axis"
                  value={spinAxis}
                  onChange={(e) => {
                    setSpinAxis(e.target.value as SpinAxis);
                    clearError('spin_axis');
                  }}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  <option value="x">Sumbu X</option>
                  <option value="y">Sumbu Y</option>
                  <option value="z">Sumbu Z</option>
                </select>
                {fieldErrors.spin_axis && (
                  <p role="alert" className="mt-1 text-xs font-medium text-danger">
                    {fieldErrors.spin_axis}
                  </p>
                )}
              </div>
            )}
          </div>

          {interactionType !== 'static' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="work-default-rpm"
                  className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
                >
                  RPM Awal
                </label>
                <input
                  id="work-default-rpm"
                  type="number"
                  min={0}
                  value={defaultRpm}
                  onChange={(e) => {
                    setDefaultRpm(Number(e.target.value));
                    clearError('default_rpm');
                  }}
                  className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3.5 py-2 font-mono text-sm text-ink focus:border-ink focus:outline-none"
                />
                {fieldErrors.default_rpm && (
                  <p role="alert" className="mt-1 text-xs font-medium text-danger">
                    {fieldErrors.default_rpm}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="work-max-rpm"
                  className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
                >
                  RPM Maksimum
                </label>
                <input
                  id="work-max-rpm"
                  type="number"
                  min={0}
                  value={maxRpm}
                  onChange={(e) => {
                    setMaxRpm(Number(e.target.value));
                    clearError('max_rpm');
                  }}
                  className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3.5 py-2 font-mono text-sm text-ink focus:border-ink focus:outline-none"
                />
                {fieldErrors.max_rpm && (
                  <p role="alert" className="mt-1 text-xs font-medium text-danger">
                    {fieldErrors.max_rpm}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-canvas p-4">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-ink">
                Status Publikasi
              </p>
              <p className="text-xs text-ink-soft">
                Karya berstatus Draft hanya terlihat di Dashboard Admin.
              </p>
            </div>
            <Switch
              id="work-status-switch"
              checked={status === 'published'}
              onChange={(checked) => {
                if (checked) {
                  setConfirmPublishOpen(true);
                } else {
                  setStatus('draft');
                }
              }}
              labelOff="Draft"
              labelOn="Tayang"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            disabled={
              isSubmitting ||
              isValidatingModel ||
              isValidatingPoster ||
              noSlotsAvailable
            }
            className="w-full"
          >
            {submitLabel}
          </Button>
        </div>

        <div className="space-y-5 rounded-2xl border border-line bg-surface p-5 lg:col-span-5">
          <DropZone
            id="work-model-drop"
            label="Model 3D (.glb)"
            accept=".glb"
            hint="Tarik & lepas .glb (maks 8 MB, 80.000 tris)"
            file={modelFile}
            error={fieldErrors.model_path}
            onFile={handleModelFile}
            onClear={() => {
              setModelFile(null);
              setModelTriangles(null);
              disposeParsedPreview();
              setModelBlob(null, editBooth?.model_url ?? null);
            }}
            preview={
              modelPreviewUrl ? (
                <div className="relative h-60 w-full">
                  <DynamicInspect3DCanvas
                    modelUrl={modelPreviewUrl}
                    title={title || 'Pratinjau 3D'}
                    interactionType={interactionType}
                    spinAxis={spinAxis}
                    rpm={interactionType === 'static' ? 0 : defaultRpm}
                    defaultRpm={interactionType === 'static' ? 0 : defaultRpm}
                    isPlaying={interactionType !== 'static' && defaultRpm > 0}
                  />
                  {modelTriangles !== null && (
                    <span className="absolute bottom-2 right-2 rounded-md border border-line bg-surface/95 px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
                      {modelTriangles.toLocaleString('id-ID')} tris
                    </span>
                  )}
                </div>
              ) : undefined
            }
          />

          <DropZone
            id="work-poster-drop"
            label="Poster Edukatif"
            accept="image/webp,image/png,image/jpeg"
            hint="Tarik & lepas poster WebP/PNG/JPG (maks 3 MB)"
            file={posterFile}
            error={fieldErrors.poster_path}
            onFile={handlePosterFile}
            onClear={() => {
              setPosterFile(null);
              setPosterBlob(null, editBooth?.poster_url ?? null);
            }}
            preview={
              posterPreviewUrl ? (
                <div className="flex max-h-56 items-center justify-center p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterPreviewUrl}
                    alt="Pratinjau Poster"
                    className="max-h-52 w-auto rounded-lg object-contain"
                  />
                </div>
              ) : undefined
            }
          />
        </div>
      </form>

      {confirmPublishOpen && (
        <ConfirmDialog
          eyebrow="Konfirmasi Publikasi"
          title="Tayangkan karya?"
          confirmLabel="Ya, Tayangkan"
          onCancel={() => setConfirmPublishOpen(false)}
          onConfirm={() => {
            setStatus('published');
            setConfirmPublishOpen(false);
          }}
        >
          Karya berstatus Tayang akan langsung terlihat oleh pengunjung di
          galeri 3D setelah disimpan. Anda tetap bisa mengembalikannya ke Draft
          kapan saja.
        </ConfirmDialog>
      )}
    </div>
  );
}
