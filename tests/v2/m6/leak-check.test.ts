import { describe, expect, it } from 'vitest';
import { findLeaks } from '../../../scripts/check-service-role-leak.mjs';

describe('M6.3 findLeaks', () => {
  it('flags service_role material', () => {
    const hits = findLeaks([{ path: 'a.js', content: 'x={"role":"service_role"}' }]);
    expect(hits).toEqual(['a.js: service_role']);
  });

  it('flags the env variable name', () => {
    expect(
      findLeaks([{ path: 'b.js', content: 'process.env.SUPABASE_SERVICE_ROLE_KEY' }])
    ).toEqual(['b.js: SUPABASE_SERVICE_ROLE_KEY']);
  });

  it('flags the literal secret value when provided', () => {
    expect(
      findLeaks([{ path: 'c.js', content: 'k="eyJfake.service.role.key.value"' }], 'eyJfake.service.role.key.value')
    ).toEqual(['c.js: nilai kunci service-role']);
  });

  it('returns nothing for clean files', () => {
    expect(findLeaks([{ path: 'd.js', content: 'console.log("ok")' }])).toEqual([]);
  });
});
