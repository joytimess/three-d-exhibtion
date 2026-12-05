import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/dynamic', () => ({
  default: () =>
    function MockDynamic(props: { avatarPreset?: string }) {
      return <div data-testid="curtain-canvas" data-avatar={props.avatarPreset} />;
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
    expect(screen.getByText('Buka tirai ruang pameran')).toBeInTheDocument();
    expect(screen.getByText('Gulir untuk membuka tirai')).toBeInTheDocument();
    scrollTo(0.3);
    expect(screen.getByText('Museum Animasi Pra-Sinema')).toBeInTheDocument();
  });

  it('hides and disables layers that are not on screen', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mulai Tur Pameran' })).toBeNull();
    scrollTo(0.35);
    expect(screen.getByTestId('stage-layer-1')).toHaveStyle({ opacity: '1' });
    expect(screen.getByTestId('stage-layer-0')).toHaveAttribute('hidden');
    expect(screen.getByTestId('stage-layer-0')).toHaveAttribute('inert');
    expect(screen.getByTestId('stage-layer-1')).not.toHaveAttribute('inert');
  });

  it('zooms the active layer in from a smaller scale', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.23);
    const layer = screen.getByTestId('stage-layer-1');
    const scale = Number(/scale\(([\d.]+)\)/.exec(layer.style.transform)?.[1]);
    expect(scale).toBeGreaterThanOrEqual(0.84);
    expect(scale).toBeLessThan(1);
  });

  it('has no navbar, step numbers, step labels or stage rail', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    for (const p of [0, 0.35, 0.6]) {
      scrollTo(p);
      expect(screen.queryByRole('banner')).toBeNull();
      expect(screen.queryByRole('navigation')).toBeNull();
      expect(screen.queryByText('EXHIBITION 2026')).toBeNull();
      expect(screen.queryByText(/\d\d \/ 03/)).toBeNull();
      expect(screen.queryByText(/^0[0-3] ·/)).toBeNull();
      expect(screen.queryByTestId('onboarding-step-code')).toBeNull();
      expect(screen.queryByTestId('onboarding-progress')).toBeNull();
    }
  });

  it('Lewati keeps a plain accessible name while showing the Esc hint', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    const btn = screen.getByRole('button', { name: 'Lewati' });
    expect(btn).toHaveTextContent('Esc');
  });

  it('next buttons are held at stage 02 until a mode is chosen', async () => {
    const user = userEvent.setup();
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    const root = getRoot();
    const scrollToSpy = vi.fn();
    (root as unknown as { scrollTo: unknown }).scrollTo = scrollToSpy;
    scrollTo(0.6);
    await user.click(screen.getByRole('button', { name: 'Pilih salah satu mode untuk melanjutkan' }));
    const top = (scrollToSpy.mock.calls[0][0] as { top: number }).top;
    expect(top / (SCROLL_HEIGHT - CLIENT_HEIGHT)).toBeLessThan(0.76);
    expect(screen.getByTestId('mode-lock-banner')).toHaveAttribute('data-nudge', 'true');

    scrollToSpy.mockClear();
    await user.click(screen.getByRole('radio', { name: /Mode VR Cardboard/ }));
    expect(screen.getByTestId('mode-lock-banner')).toHaveAttribute('data-nudge', 'false');
    await user.click(screen.getByRole('button', { name: /Scroll ke tahap akhir/ }));
    const top2 = (scrollToSpy.mock.calls[0][0] as { top: number }).top;
    expect(top2 / (SCROLL_HEIGHT - CLIENT_HEIGHT)).toBeGreaterThan(0.86);
  });

  it('the opening CTA scrolls to the welcome layer', async () => {
    const user = userEvent.setup();
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    const root = getRoot();
    const scrollToSpy = vi.fn();
    (root as unknown as { scrollTo: unknown }).scrollTo = scrollToSpy;
    await user.click(screen.getByRole('button', { name: 'Gulir untuk membuka tirai' }));
    const top = (scrollToSpy.mock.calls[0][0] as { top: number }).top;
    expect(top / (SCROLL_HEIGHT - CLIENT_HEIGHT)).toBeGreaterThan(0.24);
    expect(top / (SCROLL_HEIGHT - CLIENT_HEIGHT)).toBeLessThan(0.5);
  });

  it('passes the chosen avatar to the 3D scene so the matching rig is highlighted', async () => {
    const user = userEvent.setup();
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByTestId('curtain-canvas')).toHaveAttribute('data-avatar', 'terracotta');
    scrollTo(0.6);
    await user.click(screen.getByRole('radio', { name: /Mode Non-VR/ }));
    scrollTo(0.95);
    await user.click(screen.getByRole('radio', { name: 'Charcoal' }));
    expect(screen.getByTestId('curtain-canvas')).toHaveAttribute('data-avatar', 'charcoal');
  });

  it('scrolling into the lock raises the nudge on the lock banner', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.6);
    expect(screen.getByTestId('mode-lock-banner')).toHaveAttribute('data-nudge', 'false');
    scrollTo(0.95);
    expect(screen.getByTestId('mode-lock-banner')).toHaveAttribute('data-nudge', 'true');
  });

  it('banner confirms the chosen mode and the next button follows the lock state', async () => {
    const user = userEvent.setup();
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.6);
    expect(screen.getByTestId('mode-lock-banner')).toHaveTextContent(/terkunci/i);
    await user.click(screen.getByRole('radio', { name: /Mode VR Cardboard/ }));
    expect(screen.getByTestId('mode-lock-banner')).toHaveTextContent(/Mode VR Cardboard dipilih/);
    expect(screen.getByRole('button', { name: /Scroll ke tahap akhir/ })).toBeInTheDocument();
  });

  it('start button label stays stable and avatars are a 3-radio group', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.6);
    // choose via DOM click to stay synchronous
    fireEvent.click(screen.getByRole('radio', { name: /Mode Non-VR/ }));
    scrollTo(0.95);
    const group = screen.getByRole('radiogroup', { name: 'Pilih karakter' });
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Mulai Tur Pameran' })).toBeEnabled();
  });

  it('floor plan on the welcome layer is decorative', () => {
    render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
    scrollTo(0.35);
    expect(screen.getByText('Denah Museum')).toBeInTheDocument();
    expect(screen.queryByText(/Layout C|42m/)).not.toBeInTheDocument();
    expect(screen.getByTestId('stage-layer-1').querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
