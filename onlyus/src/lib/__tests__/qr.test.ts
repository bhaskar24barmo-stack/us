import { describe, expect, it } from 'vitest';
import { buildPairShareUrl, extractPairCodeFromInput, parseOnlyUsDeepLink } from '@/lib/pairing';
import { generateQrMatrix } from '@/lib/qr';

describe('qr encoder and share extraction', () => {
  it('generates a deterministic square QR matrix with intact finder patterns', () => {
    const qr = generateQrMatrix('https://onlyus-nu.vercel.app/?join=ONLYUS-AB12CD');
    expect(qr.version).toBeGreaterThanOrEqual(2);
    expect(qr.size).toBe(17 + qr.version * 4);
    expect(qr.modules).toHaveLength(qr.size);

    // Verify top-left 7x7 finder outer border is solid dark
    for (let i = 0; i < 7; i += 1) {
      expect(qr.modules[0][i]).toBe(true);
      expect(qr.modules[6][i]).toBe(true);
      expect(qr.modules[i][0]).toBe(true);
      expect(qr.modules[i][6]).toBe(true);
    }
    // Center 3x3 dark block inside top-left finder
    expect(qr.modules[3][3]).toBe(true);
  });

  it('extracts pair codes from raw codes, shared URLs, and deep links', () => {
    expect(extractPairCodeFromInput('ab12cd')).toBe('ONLYUS-AB12CD');
    expect(extractPairCodeFromInput('https://onlyus-nu.vercel.app/?join=ONLYUS-XY89ZT')).toBe(
      'ONLYUS-XY89ZT'
    );
    expect(extractPairCodeFromInput('Join me on ONLYUS! Code: ONLYUS-K9M2P4')).toBe('ONLYUS-K9M2P4');
    expect(buildPairShareUrl('AB12CD', 'https://onlyus-nu.vercel.app/')).toBe(
      'https://onlyus-nu.vercel.app/?join=ONLYUS-AB12CD'
    );
    expect(parseOnlyUsDeepLink('https://onlyus-nu.vercel.app/?join=ONLYUS-K9M2P4')).toEqual({
      route: '/us',
      pairCode: 'ONLYUS-K9M2P4',
    });
  });
});
