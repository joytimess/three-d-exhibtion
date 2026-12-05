import { describe, expect, it } from 'vitest';
import { evaluateRlsChecks } from '../../../scripts/verify-rls-draft-isolation.mjs';

const good = {
  draftRows: 0,
  publishedRowsHaveOnlyPublished: true,
  categories: 6,
  anonInsertError: 'new row violates row-level security policy for table "booths"',
  profilesRows: 0,
};

describe('M6.2 evaluateRlsChecks', () => {
  it('passes when anon is properly isolated', () => {
    expect(evaluateRlsChecks(good)).toEqual({ ok: true, failures: [] });
  });

  it('flags anon reading drafts', () => {
    const r = evaluateRlsChecks({ ...good, draftRows: 1 });
    expect(r.ok).toBe(false);
    expect(r.failures).toContain('anon dapat membaca draft');
  });

  it('flags non-published rows in the anon booth listing', () => {
    const r = evaluateRlsChecks({ ...good, publishedRowsHaveOnlyPublished: false });
    expect(r.failures).toContain('anon melihat karya non-published');
  });

  it('flags wrong category count', () => {
    expect(evaluateRlsChecks({ ...good, categories: 5 }).failures).toContain(
      'jumlah kategori harus 6 (ditemukan 5)'
    );
  });

  it('flags a successful anon insert', () => {
    expect(evaluateRlsChecks({ ...good, anonInsertError: null }).failures).toContain(
      'anon berhasil menyisipkan booth'
    );
  });

  it('flags anon profile reads', () => {
    expect(evaluateRlsChecks({ ...good, profilesRows: 2 }).failures).toContain(
      'anon dapat membaca profiles'
    );
  });
});
