import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('next/dynamic', () => ({
  default: () =>
    function StubOnboarding(props: {
      onFinish(r: { mode: 'non-vr'; avatarPreset: 'sage' }): void;
      onSkip(): void;
    }) {
      return (
        <div role="dialog" aria-label="onboarding-stub">
          <button onClick={() => props.onFinish({ mode: 'non-vr', avatarPreset: 'sage' })}>
            stub-finish
          </button>
          <button onClick={props.onSkip}>stub-skip</button>
        </div>
      );
    },
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({})),
}));
const fetchPublishedBooths = vi.fn();
vi.mock('@/lib/supabase/booths', () => ({
  fetchPublishedBooths: (...args: unknown[]) => fetchPublishedBooths(...args),
}));
const fetchCategories = vi.fn();
vi.mock('@/lib/supabase/categories', () => ({
  fetchCategories: (...args: unknown[]) => fetchCategories(...args),
}));

import HomePage from '@/app/page';

async function renderHome() {
  const ui = await HomePage();
  return render(ui);
}

describe('M5.4 Editorial Split Home with onboarding gate', () => {
  beforeEach(() => {
    localStorage.clear();
    push.mockReset();
    window.history.pushState({}, '', '/');
    fetchPublishedBooths.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    fetchCategories.mockResolvedValue(
      ['Thaumatrope', 'Zoetrope', 'Flipbook / Kineograph', 'Praxinoscope', 'Zoopraxiscope', 'Phenakistoscope'].map(
        (name, i) => ({ id: `c${i}`, name, slug: `c${i}`, sort_order: i })
      )
    );
  });

  afterEach(() => cleanup());

  it('first visit (empty storage) shows onboarding dialog', async () => {
    await renderHome();
    expect(await screen.findByRole('dialog', { name: 'onboarding-stub' })).toBeInTheDocument();
  });

  it('completed storage shows Home without onboarding', async () => {
    localStorage.setItem('exhibition_onboarding_v1', 'completed');
    await renderHome();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: /Museum Animasi Pra-Sinema/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Masuk Ruang Pameran' })).toHaveAttribute('href', '/exhibition');
    expect(screen.getByRole('link', { name: 'Masuk Admin' })).toHaveAttribute('href', '/login');
  });

  it('renders no canvas and lists categories and live stats', async () => {
    localStorage.setItem('exhibition_onboarding_v1', 'completed');
    const { container } = await renderHome();
    expect(container.querySelector('canvas')).toBeNull();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Karya Tayang')).toBeInTheDocument();
    expect(screen.getByText('Kategori')).toBeInTheDocument();
    expect(screen.getByText('Slot')).toBeInTheDocument();
    expect(screen.getByText('Phenakistoscope')).toBeInTheDocument();
  });

  it('server fetch failure degrades to zeros', async () => {
    localStorage.setItem('exhibition_onboarding_v1', 'completed');
    fetchPublishedBooths.mockRejectedValue(new Error('down'));
    fetchCategories.mockRejectedValue(new Error('down'));
    await renderHome();
    expect(screen.getByText('Karya Tayang')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('Putar Ulang Panduan clears storage and reopens onboarding', async () => {
    localStorage.setItem('exhibition_onboarding_v1', 'completed');
    const user = userEvent.setup();
    await renderHome();
    await user.click(screen.getByRole('button', { name: 'Putar Ulang Panduan' }));
    expect(localStorage.getItem('exhibition_onboarding_v1')).toBeNull();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('?replay=1 clears storage and opens onboarding', async () => {
    localStorage.setItem('exhibition_onboarding_v1', 'completed');
    window.history.pushState({}, '', '/?replay=1');
    await renderHome();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(localStorage.getItem('exhibition_onboarding_v1')).toBeNull();
  });

  it('onFinish pushes /exhibition', async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(await screen.findByRole('button', { name: 'stub-finish' }));
    expect(push).toHaveBeenCalledWith('/exhibition');
  });

  it('onSkip stays on / and closes the overlay', async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(await screen.findByRole('button', { name: 'stub-skip' }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
