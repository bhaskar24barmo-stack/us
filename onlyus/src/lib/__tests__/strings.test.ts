import { describe, expect, it } from 'vitest';
import { COPY } from '@/copy';
import { STRINGS, findExclamationInErrors } from '@/lib/strings';

describe('strings registry', () => {
  it('keeps COPY and STRINGS aligned with clean error tone (zero exclamation marks)', () => {
    expect(STRINGS).toBe(COPY);
    expect(findExclamationInErrors(STRINGS.errors)).toEqual([]);
    expect(STRINGS.account.deleteError.includes('!')).toBe(false);
    expect(STRINGS.listStates.syncErrorTitle.includes('!')).toBe(false);
  });

  it('provides account deletion, privacy policy, and list state copy', () => {
    expect(STRINGS.account.deleteKeyword).toBe('DELETE');
    expect(STRINGS.privacy.summaryBullets.length).toBeGreaterThanOrEqual(3);
    expect(STRINGS.privacy.url).toContain('/privacy');
    expect(STRINGS.listStates.retryAction).toBeTruthy();
    expect(STRINGS.listStates.offlineBanner).toBeTruthy();
  });
});
