import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';

const canvasPropsSpy = vi.fn();

vi.mock('@react-three/fiber', () => ({
  Canvas: (props: Record<string, unknown>) => {
    canvasPropsSpy(props);
    return <div data-testid="r3f-canvas" />;
  },
}));

import SceneCanvas, { isWebGL2Supported } from '@/components/three/SceneCanvas';

describe('SceneCanvas and SceneLoader contract', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts SceneCanvas.tsx with the "use client" directive', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/three/SceneCanvas.tsx'),
      'utf8'
    );
    expect(src.trimStart().startsWith("'use client'")).toBe(true);
  });

  it('loads SceneCanvas via next/dynamic with ssr: false in SceneLoader.tsx', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/three/SceneLoader.tsx'),
      'utf8'
    );
    expect(src).toMatch(/import\s+dynamic\s+from\s+['"]next\/dynamic['"]/);
    expect(src).toMatch(/ssr\s*:\s*false/);
    expect(src).toMatch(/import\(\s*['"]\.\/SceneCanvas['"]\s*\)/);
  });

  it('returns false from isWebGL2Supported and renders friendly fallback when WebGL2 is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    expect(isWebGL2Supported()).toBe(false);

    render(<SceneCanvas />);

    expect(
      screen.getByText(/Perangkat atau browser Anda belum mendukung WebGL 2\.0/i)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('r3f-canvas')).not.toBeInTheDocument();
  });

  it('renders R3F Canvas and releases probe WebGL2 context via WEBGL_lose_context', async () => {
    canvasPropsSpy.mockClear();
    const loseContextMock = vi.fn();
    const getExtensionMock = vi.fn().mockReturnValue({
      loseContext: loseContextMock,
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      getExtension: getExtensionMock,
    } as unknown as WebGL2RenderingContext);

    expect(isWebGL2Supported()).toBe(true);
    expect(getExtensionMock).toHaveBeenCalledWith('WEBGL_lose_context');
    expect(loseContextMock).toHaveBeenCalledTimes(1);

    render(
      <SceneCanvas>
        <div data-testid="scene-child" />
      </SceneCanvas>
    );

    expect(await screen.findByTestId('r3f-canvas')).toBeInTheDocument();
    expect(canvasPropsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        camera: expect.objectContaining({
          position: [0, 1.6, 4],
        }),
      })
    );
  });
});
