import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DropZone } from '@/components/dashboard/upload/DropZone';

describe('DropZone (M3.3)', () => {
  const glbFile = new File([new Uint8Array([0x67, 0x6c, 0x54, 0x46])], 'model.glb', {
    type: 'model/gltf-binary',
  });
  const glbFile2 = new File([new Uint8Array([0x67, 0x6c, 0x54, 0x46])], 'model2.glb', {
    type: 'model/gltf-binary',
  });

  it('accepts a dropped file', () => {
    const onFile = vi.fn();
    render(
      <DropZone
        id="model-drop"
        label="Model 3D (.glb)"
        accept=".glb"
        hint="Tarik & lepas .glb (maks 8 MB, 80.000 tris)"
        file={null}
        onFile={onFile}
        onClear={vi.fn()}
      />
    );

    const zone = screen.getByRole('button', { name: /Model 3D/i });
    fireEvent.drop(zone, { dataTransfer: { files: [glbFile] } });
    expect(onFile).toHaveBeenCalledWith(glbFile);
  });

  it('keyboard Enter opens the hidden file input picker', () => {
    render(
      <DropZone
        id="model-drop"
        label="Model 3D (.glb)"
        accept=".glb"
        hint="hint"
        file={null}
        onFile={vi.fn()}
        onClear={vi.fn()}
      />
    );

    const input = document.getElementById('model-drop') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {});
    const zone = screen.getByRole('button', { name: /Model 3D/i });
    fireEvent.keyDown(zone, { key: 'Enter' });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });

  it('takes only the first file and shows hint for multi-file drop', () => {
    const onFile = vi.fn();
    render(
      <DropZone
        id="model-drop"
        label="Model 3D (.glb)"
        accept=".glb"
        hint="hint"
        file={null}
        onFile={onFile}
        onClear={vi.fn()}
      />
    );

    fireEvent.drop(screen.getByRole('button', { name: /Model 3D/i }), {
      dataTransfer: { files: [glbFile, glbFile2] },
    });
    expect(onFile).toHaveBeenCalledWith(glbFile);
    expect(screen.getByText('Hanya 1 berkas yang dipakai.')).toBeInTheDocument();
  });
});
