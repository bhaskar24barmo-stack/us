import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveProfileRole } from '@/services/profileRole';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('resolveProfileRole', () => {
  it('matches the configured primary email case-insensitively', () => {
    vi.stubEnv('VITE_PRIMARY_USER_EMAIL', 'primary@example.com');

    expect(resolveProfileRole('PRIMARY@example.com')).toBe('me');
    expect(resolveProfileRole('partner@example.com')).toBe('partner');
  });

  it('supports an explicit role in Supabase user metadata', () => {
    vi.stubEnv('VITE_PRIMARY_USER_EMAIL', 'primary@example.com');

    expect(resolveProfileRole('partner@example.com', { onlyus_role: 'me' })).toBe('me');
    expect(resolveProfileRole('primary@example.com', { onlyus_role: 'partner' })).toBe('partner');
  });

  it('uses a safe generic role when no primary email is configured', () => {
    vi.stubEnv('VITE_PRIMARY_USER_EMAIL', '');

    expect(resolveProfileRole('someone@example.com')).toBe('me');
  });
});
