import React, { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SlotPicker } from '@/components/dashboard/SlotPicker';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  SLOT_MAP_POSITIONS,
  buildSlotOptions,
  filterSlotOptions,
} from '@/lib/exhibition/slotMap';

const booths = [
  { id: 'a', title: 'Zoetrope Kuda', status: 'published' as const, slot_index: 0 },
  { id: 'b', title: 'Thaumatrope', status: 'draft' as const, slot_index: 2 },
];

describe('slotMap', () => {
  it('has a floor-plan position for each of the 32 slots', () => {
    expect(SLOT_MAP_POSITIONS).toHaveLength(32);
  });

  it('marks occupied slots and treats the edited work\'s own slot as selectable', () => {
    const options = buildSlotOptions(booths, 'a');
    expect(options[0]).toMatchObject({ isCurrent: true, selectable: true });
    expect(options[2]).toMatchObject({ isCurrent: false, selectable: false });
    expect(options[1]).toMatchObject({ occupant: null, selectable: true });
  });

  it('searches by number, zone, occupant title and status word', () => {
    const options = buildSlotOptions(booths);
    expect(filterSlotOptions(options, 'thaum', 'all').map((o) => o.index)).toEqual([2]);
    expect(filterSlotOptions(options, '', 'taken').map((o) => o.index)).toEqual([0, 2]);
    expect(filterSlotOptions(options, 'kosong', 'all')).toHaveLength(30);
    expect(filterSlotOptions(options, 'galeri', 'free').every((o) => o.zone === 'Galeri')).toBe(true);
  });
});

function Harness({ initial = '1' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <SlotPicker
      id="slot"
      value={value}
      onChange={setValue}
      options={buildSlotOptions(booths)}
    />
  );
}

describe('SlotPicker', () => {
  it('shows occupied/free labels, filters by search and blocks taken slots', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: /Slot 02/ }));

    const dialog = screen.getByRole('dialog');
    const taken = within(dialog).getByTestId('slot-option-0');
    expect(taken).toHaveTextContent('Terisi');
    expect(taken).toHaveTextContent('Zoetrope Kuda');
    expect(within(dialog).getByTestId('slot-option-1')).toHaveTextContent('Kosong');
    expect(within(dialog).getAllByTestId(/^slot-dot-/)).toHaveLength(32);
    expect(within(dialog).getByTestId('slot-dot-0')).toHaveAttribute('data-state', 'taken');

    await user.click(taken); // occupied → ignored
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Cari slot'), 'galeri');
    expect(within(dialog).queryByTestId('slot-option-31')).toBeNull();
    expect(within(dialog).getByTestId('slot-option-3')).toBeInTheDocument();

    await user.click(within(dialog).getByTestId('slot-option-3'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /Slot 04/ })).toBeInTheDocument();
  });

  it('selects the highlighted slot with arrow keys + Enter and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<Harness initial="" />);
    await user.click(screen.getByRole('button', { name: /Pilih slot/ }));
    await user.keyboard('{ArrowDown}{Enter}');
    // first selectable slot is Slot 02 (Slot 01 is occupied)
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /Slot 02/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Slot 02/ }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('picks a free slot by clicking its dot on the floor plan', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: /Slot 02/ }));
    await user.click(screen.getByTestId('slot-dot-9'));
    expect(screen.getByRole('button', { name: /Slot 10/ })).toBeInTheDocument();
  });
});

describe('ConfirmDialog', () => {
  it('confirms, cancels and closes on Escape', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        title="Tayangkan karya?"
        confirmLabel="Ya"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        isi
      </ConfirmDialog>
    );
    expect(screen.getByRole('button', { name: 'Ya' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Ya' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
