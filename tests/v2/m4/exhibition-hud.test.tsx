import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ExhibitionHud } from '@/components/exhibition/ExhibitionHud';
import { HintToast } from '@/components/exhibition/HintToast';
import { ChatHud2D } from '@/components/exhibition/ChatHud2D';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

function mockViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: query.includes('max-width') ? width < 640 : width >= 640,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    })),
  });
}

describe('M4.6 Responsive Exhibition HUD, MobileMenuSheet, HintToast & Collapsed Chat', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    useMultiplayerStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('at 375px shows only wordmark and Buka menu button; opening sheet reveals actions and never shows admin links', () => {
    mockViewportWidth(375);
    const onToggleDirectory = vi.fn();
    const onChangeMode = vi.fn();

    render(
      <ExhibitionHud
        worksCount={12}
        onToggleDirectory={onToggleDirectory}
        isDirectoryOpen={false}
        onChangeMode={onChangeMode}
        readiness={<span data-testid="readiness">Siap</span>}
      />
    );

    expect(screen.queryByText('Upload Karya')).toBeNull();
    expect(screen.queryByText('Kurasi Admin')).toBeNull();

    const menuBtn = screen.getByRole('button', { name: 'Buka menu' });
    fireEvent.click(menuBtn);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Direktori Karya' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Ganti Mode' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('at 1440px renders Direktori Karya and Ganti Mode inline with no admin links', () => {
    mockViewportWidth(1440);
    render(
      <ExhibitionHud
        worksCount={8}
        onToggleDirectory={vi.fn()}
        isDirectoryOpen={false}
        onChangeMode={vi.fn()}
        readiness={null}
      />
    );

    expect(screen.getByText('08 Karya')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Direktori Karya' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ganti Mode' })).toBeInTheDocument();
    expect(screen.queryByText('Upload Karya')).toBeNull();
    expect(screen.queryByText('Kurasi Admin')).toBeNull();
  });

  it('HintToast auto-hides after 4000ms and does not render again in the same session', () => {
    const { unmount } = render(
      <HintToast message="Klik lantai untuk berjalan" />
    );

    expect(screen.getByRole('status')).toHaveTextContent('Klik lantai untuk berjalan');

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByRole('status')).toBeNull();
    unmount();

    render(<HintToast message="Klik lantai untuk berjalan" />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ChatHud2D starts collapsed by default and expands on click', () => {
    render(<ChatHud2D onSendChat={vi.fn(() => true)} />);

    expect(screen.queryByRole('textbox')).toBeNull();
    const toggleBtn = screen.getByRole('button', { name: /Chat/i });
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('textbox', { name: /Tulis pesan chat/i })).toBeInTheDocument();
  });
});
