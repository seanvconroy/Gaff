import { describe, expect, it } from 'vitest';
import { LOGO_BOX, MIN_LOGO_PIXELS, mayHaveLogo } from './logo';

describe('UX-LS-16, Q86: a lister’s logo', () => {
  it('UX-LS-16: an agency and a landlord’s team may have one', () => {
    expect(mayHaveLogo('agency')).toBe(true);
    expect(mayHaveLogo('landlord')).toBe(true);
  });

  it('rule 3, UX-LS-7: a private landlord is a person, and nothing on Gaff pictures a person', () => {
    expect(mayHaveLogo('private_landlord')).toBe(false);
  });

  it('UX-LS-16: is kept in a box with room for a square mark and a wide wordmark', () => {
    expect(LOGO_BOX.width).toBe(LOGO_BOX.height * 2);
    expect(MIN_LOGO_PIXELS).toBeLessThan(LOGO_BOX.height);
  });
});
