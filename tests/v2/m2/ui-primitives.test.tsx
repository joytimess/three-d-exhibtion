import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';

describe('v2 UI primitives', () => {
  it('Button renders primary variant and handles click', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button variant="primary" onClick={onClick}>Simpan</Button>);
    const btn = screen.getByRole('button', { name: 'Simpan' });
    expect(btn.className).toContain('bg-ink');
    await user.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('Badge renders children with tone styles', () => {
    render(<Badge tone="success">Tayang</Badge>);
    expect(screen.getByText('Tayang')).toBeInTheDocument();
  });

  it('Switch toggles and exposes aria-checked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Switch
        id="pub-switch"
        checked={false}
        onChange={onChange}
        labelOff="Draft"
        labelOn="Tayang"
      />
    );
    const sw = screen.getByRole('switch');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('Banner danger/warning uses role=alert and info/success uses role=status', () => {
    const { rerender } = render(<Banner tone="danger" title="Gagal">Pesan error</Banner>);
    expect(screen.getByRole('alert')).toHaveTextContent('Pesan error');

    rerender(<Banner tone="warning">Perhatian</Banner>);
    expect(screen.getByRole('alert')).toHaveTextContent('Perhatian');

    rerender(<Banner tone="info">Info</Banner>);
    expect(screen.getByRole('status')).toHaveTextContent('Info');
  });
});
