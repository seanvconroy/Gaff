import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LOGO_BOX } from '@/domain/organisations/logo';
import { prepareLogo } from './logo-pipeline';

/** A dark square mark on a clear ground with an empty edge round it, as a logo is often sent. */
async function markOnClear(size: number): Promise<Buffer> {
  const mark = await sharp({
    create: { width: size / 2, height: size / 2, channels: 4, background: '#0f3d3e' },
  })
    .png()
    .toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: mark, left: size / 4, top: size / 4 }])
    .withMetadata({ exif: { IFD0: { Copyright: 'Somebody' } } })
    .png()
    .toBuffer();
}

describe('UX-LS-16, ADR-0023: a logo is made again from its pixels', () => {
  it('UX-LS-16: is laid on white, its empty edge cut away, and kept within the box', async () => {
    const made = await prepareLogo(await markOnClear(1200));
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const meta = await sharp(made.bytes).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBeLessThanOrEqual(LOGO_BOX.width);
    expect(meta.height).toBeLessThanOrEqual(LOGO_BOX.height);
    // The edge went: what is left is the mark, square.
    expect(meta.width).toBe(meta.height);
    // Nothing that came with the file survives.
    expect(meta.exif).toBeUndefined();
    // On white, so a dark logo reads in the dark theme too: no clear pixels are left.
    const { channels } = await sharp(made.bytes).stats();
    expect(channels.length === 4 ? channels[3]!.min : 255).toBe(255);
  });

  it('UX-LS-16: refuses what isn’t a picture, and one too small to read', async () => {
    expect(await prepareLogo(Buffer.from('not a picture'))).toEqual({
      ok: false,
      problem: 'not_a_picture',
    });
    const tiny = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#000000' },
    })
      .png()
      .toBuffer();
    expect(await prepareLogo(tiny)).toEqual({ ok: false, problem: 'too_small' });
  });
});
