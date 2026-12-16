import sharp from 'sharp';
import { MAX_PHOTO_INPUT_PIXELS, sniffPhotoType } from '@/domain/lettings/photo-files';
import { LOGO_BOX, MIN_LOGO_PIXELS } from '@/domain/organisations/logo';

/**
 * Q87: a logo is made again from its pixels, as a home's photo is (ADR-0023): its real type is
 * read from its bytes, it is turned the right way up, its empty edges are cut away, it is laid
 * on white (so a dark logo on a clear ground reads in the dark theme too) and kept as one small
 * PNG that fits the box a card and a page draw it in. No metadata survives.
 */
export type LogoProblem = 'not_a_picture' | 'too_small' | 'unreadable';

const reading = { limitInputPixels: MAX_PHOTO_INPUT_PIXELS, failOn: 'error' as const };

export async function prepareLogo(
  input: Buffer,
): Promise<{ ok: true; bytes: Buffer } | { ok: false; problem: LogoProblem }> {
  const type = sniffPhotoType(input);
  if (!type || type === 'image/heic') return { ok: false, problem: 'not_a_picture' };
  try {
    const meta = await sharp(input, reading).metadata();
    if (Math.max(meta.width ?? 0, meta.height ?? 0) < MIN_LOGO_PIXELS) {
      return { ok: false, problem: 'too_small' };
    }
    const flat = await sharp(input, reading)
      .rotate()
      .flatten({ background: '#ffffff' })
      .png()
      .toBuffer();
    // A plain edge round the mark is cut away, so every logo fills the box it is drawn in.
    const trimmed = await sharp(flat)
      .trim({ background: '#ffffff', threshold: 12 })
      .toBuffer()
      .catch(() => flat);
    const bytes = await sharp(trimmed)
      .resize({ ...LOGO_BOX, fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return { ok: true, bytes };
  } catch {
    return { ok: false, problem: 'unreadable' };
  }
}
