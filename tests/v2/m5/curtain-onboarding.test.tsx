import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/dynamic', () => ({
  default: () =>
    function MockDynamic() {
      return <div data-testid="curtain-canvas" />;
    },
}));

const isWebGL2Supported = vi.fn(() => true);
vi.mock('@/components/three/SceneCanvas', () => ({
  isWebGL2Supported: () => isWebGL2Supported(),
}));

const enterExperience = vi.fn();
vi.mock('@/lib/vr/enterExperience', () => ({
  enterExperience: (...args: unknown[]) => enterExperience(...args),
}));

import { CurtainOnboarding } from '@/components/onboarding/CurtainOnboarding';

const SCROLL_HEIGHT = 5000;
const CLIENT_HEIGHT = 1000;

function getRoot(): HTMLElement {
  const root = screen.getByTestId('onboarding-root');
  Object.defineProperty(root, 'scrollHeight', { configurable: true, value: SCROLL_HEIGHT });
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: CLIENT_HEIGHT });
  return root;
}

function scrollTo(progress: number): void {
  const root = getRoot();
  root.scrollTop = progress * (SCROLL_HEIGHT - CLIENT_HEIGHT);
  fireEvent.scroll(root);
}

function currentStage(): number {
  return Number(screen.getByTestId('onboarding-root').getAttribute('data-stage'));
}

describe('M5.3 CurtainOnboarding', () => {
  beforeEach(() => {
    localStorage.clear();
    isWebGL2Supported.mockReturnValue(true);
    enterExperience.mockReset().mockImplementation(async (mode: string) => mode);
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
  });

  it('starts with neither mode selected', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.6);
    const radios = screen.getAllByRole('radio', { name: /Mode/ });
    expect(radios).toHaveLength(2);
    for (const r of radios) expect(r).toHaveAttribute('aria-checked', 'false');
  });

  it('scroll cannot pass stage 02 while mode is null', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.95);
    expect(currentStage()).toBe(2);
    expect(screen.getByText('Pilih salah satu mode untuk melanjutkan')).toBeInTheDocument();
    expect(screen.getByTestId('onboarding-root').scrollTop).toBeLessThan(0.76 * 4000);
  });

  it('End key does not pass lock', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    const root = getRoot();
    fireEvent.keyDown(root, { key: 'End' });
    scrollTo(1);
    expect(currentStage()).toBe(2);
  });

  it('selecting a mode unlocks stage 03', async () => {
    const user = userEvent.setup();
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.6);
    await user.click(screen.getByRole('radio', { name: /Mode Non-VR/ }));
    scrollTo(0.9);
    expect(currentStage()).toBe(3);
  });

  it('Mulai Tur Pameran persists and finishes with chosen mode and avatar', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(<CurtainOnboarding onFinish={onFinish} onSkip={vi.fn()} />);
    scrollTo(0.6);
    await user.click(screen.getByRole('radio', { name: /Mode Non-VR/ }));
    scrollTo(0.9);
    expect(screen.getByRole('radio', { name: 'Terracotta' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('radio', { name: 'Sage' }));
    await user.click(screen.getByRole('button', { name: 'Mulai Tur Pameran' }));
    expect(localStorage.getItem('exhibition_onboarding_v1')).toBe('completed');
    expect(enterExperience).toHaveBeenCalledWith('non-vr', { nickname: 'Tamu', avatarPreset: 'sage' });
    await waitFor(() =>
      expect(onFinish).toHaveBeenCalledWith({ mode: 'non-vr', avatarPreset: 'sage' })
    );
  });

  it('Esc skips and persists', () => {
    const onSkip = vi.fn();
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={onSkip} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('exhibition_onboarding_v1')).toBe('completed');
  });

  it('Lewati skips and persists', async () => {
    const user = userEvent.setup();
    const onSkip = vi.fn();
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={onSkip} />);
    await user.click(screen.getByRole('button', { name: 'Lewati' }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('exhibition_onboarding_v1')).toBe('completed');
  });

  it('2D fallback enforces mode', () => {
    isWebGL2Supported.mockReturnValue(false);
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.queryByTestId('curtain-canvas')).toBeNull();
    scrollTo(1);
    expect(currentStage()).toBe(2);
    expect(screen.getByText('Pilih salah satu mode untuk melanjutkan')).toBeInTheDocument();
  });

  it('renders the curtain canvas when WebGL2 is available', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByTestId('curtain-canvas')).toBeInTheDocument();
  });

  it('restores body overflow on unmount', () => {
    document.body.style.overflow = 'auto';
    const { unmount } = render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('shows stage 00 and 01 copy', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByText('Gulir untuk membuka tirai')).toBeInTheDocument();
    scrollTo(0.3);
    expect(screen.getByText('Museum Animasi Pra-Sinema')).toBeInTheDocument();
  });
});
