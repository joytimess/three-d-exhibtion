import { describe, it, expect } from 'vitest';
import { validateBoothPayload } from '@/lib/validation/booth';

const CATS = new Set(['cat-1', 'cat-2']);

const VALID_CREATE = {
  title: '<b>Zoe</b>trope Study',
  description: 'Silinder animasi optik abad ke-19 dengan dua belas bingkai gambar.',
  category_id: 'cat-2',
  slot_index: 3,
  interaction_type: 'axis_spin',
  spin_axis: 'y',
  default_rpm: 30,
  max_rpm: 120,
  status: 'draft',
  model_path: 'models/admin-1/asset-01.glb',
  poster_path: 'posters/admin-1/asset-01.webp',
};

describe('validateBoothPayload (M3.1)', () => {
  it('passes valid create payload and sanitizes title/description', () => {
    const res = validateBoothPayload(VALID_CREATE, {
      categoryIds: CATS,
      mode: 'create',
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.title).toBe('Zoetrope Study');
      expect(res.value.slot_index).toBe(3);
      expect(res.value.spin_axis).toBe('y');
    }
  });

  it('rejects non-object input', () => {
    const res = validateBoothPayload(null, { categoryIds: CATS, mode: 'create' });
    expect(res).toEqual({
      ok: false,
      errors: { title: 'Data formulir tidak valid.' },
    });
  });

  it('empty object returns errors for every required field in create mode', () => {
    const res = validateBoothPayload({}, { categoryIds: CATS, mode: 'create' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(Object.keys(res.errors).sort()).toEqual([
        'category_id',
        'default_rpm',
        'description',
        'interaction_type',
        'max_rpm',
        'model_path',
        'poster_path',
        'slot_index',
        'status',
        'title',
      ]);
    }
  });

  it.each([
    ['title', { ...VALID_CREATE, title: 'ab' }, 'Judul wajib diisi (3–120 karakter).'],
    ['description', { ...VALID_CREATE, description: 'terlalu pendek' }, 'Deskripsi wajib diisi (20–1500 karakter).'],
    ['category_id', { ...VALID_CREATE, category_id: 'unknown' }, 'Pilih kategori yang valid.'],
    ['slot_index', { ...VALID_CREATE, slot_index: 32 }, 'Pilih slot 01–32.'],
    ['interaction_type', { ...VALID_CREATE, interaction_type: 'other' }, 'Pilih tipe interaksi.'],
    ['spin_axis', { ...VALID_CREATE, spin_axis: null }, 'Pilih sumbu putar.'],
    ['default_rpm', { ...VALID_CREATE, default_rpm: 150, max_rpm: 120 }, 'RPM awal tidak boleh melebihi RPM maksimum.'],
    ['status', { ...VALID_CREATE, status: 'approved' }, 'Status tidak valid.'],
    ['model_path', { ...VALID_CREATE, model_path: 'models/../x.glb' }, 'Model .glb wajib diunggah.'],
    ['poster_path', { ...VALID_CREATE, poster_path: 'posters/u/x.gif' }, 'Poster wajib diunggah.'],
  ] as const)('rejects invalid %s with exact message', (field, payload, expectedMsg) => {
    const res = validateBoothPayload(payload, { categoryIds: CATS, mode: 'create' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors[field]).toBe(expectedMsg);
    }
  });

  it('forces rpm to 0/120 and spin_axis to null for static interaction', () => {
    const res = validateBoothPayload(
      {
        ...VALID_CREATE,
        interaction_type: 'static',
        spin_axis: 'x',
        default_rpm: 50,
        max_rpm: 90,
      },
      { categoryIds: CATS, mode: 'create' }
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.spin_axis).toBeNull();
      expect(res.value.default_rpm).toBe(0);
      expect(res.value.max_rpm).toBe(120);
    }
  });

  it('allows omitting model_path and poster_path in edit mode', () => {
    const { model_path: _m, poster_path: _p, ...editInput } = VALID_CREATE;
    void _m;
    void _p;
    const res = validateBoothPayload(editInput, { categoryIds: CATS, mode: 'edit' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.model_path).toBe('');
      expect(res.value.poster_path).toBe('');
    }
  });
});
