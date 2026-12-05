'use client';

import React, { useRef, useState } from 'react';

export interface DropZoneProps {
  id: string;
  label: string;
  accept: string;
  hint: string;
  file: File | null;
  error?: string;
  preview?: React.ReactNode;
  onFile: (file: File) => void;
  onClear: () => void;
}

export function DropZone({
  id,
  label,
  accept,
  hint,
  file,
  error,
  preview,
  onFile,
  onClear,
}: DropZoneProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [multiNotice, setMultiNotice] = useState<string | null>(null);

  function handleFileList(files: FileList | File[] | null | undefined) {
    if (!files || files.length === 0) return;
    if (files.length > 1) {
      setMultiNotice('Hanya 1 berkas yang dipakai.');
    } else {
      setMultiNotice(null);
    }
    onFile(files[0]);
  }

  function openPicker() {
    inputRef.current?.click();
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="font-mono text-xs font-bold uppercase tracking-wider text-ink"
        >
          {label}
        </label>
        {file && (
          <button
            type="button"
            onClick={() => {
              setMultiNotice(null);
              if (inputRef.current) inputRef.current.value = '';
              onClear();
            }}
            className="font-mono text-[11px] font-bold text-danger hover:underline"
          >
            Hapus berkas
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        onChange={(e) => handleFileList(e.target.files)}
        className="sr-only"
        tabIndex={-1}
      />

      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        data-invalid={error ? 'true' : undefined}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPicker();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          handleFileList(e.dataTransfer?.files);
        }}
        className={`flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          isDragOver
            ? 'border-accent bg-accent/10'
            : error
              ? 'border-danger bg-danger/5'
              : 'border-line bg-canvas hover:border-ink/50'
        }`}
      >
        {file ? (
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink">{file.name}</p>
            <p className="font-mono text-xs text-ink-soft">
              {(file.size / (1024 * 1024)).toFixed(2)} MB · Klik atau lepas berkas baru untuk mengganti
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink">{hint}</p>
            <p className="font-mono text-[11px] text-ink-soft">
              Klik area ini atau tekan Enter untuk memilih berkas
            </p>
          </div>
        )}
      </div>

      {multiNotice && (
        <p className="font-mono text-xs text-ink-soft">{multiNotice}</p>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}

      {preview && (
        <div className="overflow-hidden rounded-xl border border-line bg-muted">
          {preview}
        </div>
      )}
    </div>
  );
}
