import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { photoStore } from '@/adapters/photos';
import { withOrg } from '@/db/client';
import { lettingDrafts, lettingPhotos } from '@/db/schema';
import { photoLimit, visualFacts } from '@/domain/lettings/description-photos';
import { widthFor } from '@/domain/lettings/photo-files';
import { sizedPhotoKey } from '@/domain/lettings/photos';
import { runAi } from '@/server/ai/usage';
import type { Member } from '@/server/auth/member';
import { showingOrder } from './queries';

export async function thumbnail(bytes: Buffer) {
  const clean = await sharp(bytes, { limitInputPixels: 16_000_000 })
    .rotate()
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 78 })
    .toBuffer();
  return clean.toString('base64');
}

// Consent binds to the photos visible on the previous screen. A concurrent upload,
// deletion or cover change must never substitute a different image.
export async function inspectDraftPhotos(
  member: Member,
  draftId: string,
  selected: readonly string[],
  now: Date,
) {
  if (
    member.organisationKind !== 'private_landlord' ||
    !selected.length ||
    selected.length > photoLimit
  )
    return [];
  try {
    const rows = await withOrg(member.organisationId, (tx) =>
      tx
        .select({
          id: lettingPhotos.id,
          key: lettingPhotos.storageKey,
          widths: lettingPhotos.widths,
        })
        .from(lettingPhotos)
        .innerJoin(lettingDrafts, eq(lettingPhotos.draftId, lettingDrafts.id))
        .where(
          and(
            eq(lettingDrafts.id, draftId),
            eq(lettingDrafts.createdBy, member.userId),
            eq(lettingPhotos.kind, 'photo'),
          ),
        )
        .orderBy(...showingOrder)
        .limit(photoLimit),
    );
    if (rows.length !== selected.length || rows.some((row, i) => row.id !== selected[i])) return [];
    const images = await Promise.all(
      rows.map(async (row) => {
        const size = widthFor(row.widths, 512);
        if (size === null) return null;
        const photo = await photoStore().get(sizedPhotoKey(row.key, size));
        return photo ? thumbnail(photo.bytes) : null;
      }),
    );
    const ready = images.filter((image): image is string => !!image);
    if (!ready.length) return [];
    const run = await runAi({
      task: 'description',
      organisationId: member.organisationId,
      now,
      call: (ai) => ai.inspectInteriors(ready),
    });
    return visualFacts(run.output, ready.length);
  } catch {
    // A missing derivative or unavailable vision service still permits a text draft.
    return [];
  }
}
