import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { withOrg } from '@/db/client';
import { lettings } from '@/db/schema';
import { questionsFor } from '@/domain/criteria/criteria';
import { keptMoreFacts } from '@/domain/lettings/more-facts';
import { facilities, issue, privateSchema, type Listing } from '@/domain/lettings/private-listing';
import { missesOf } from '@/domain/search/match';
import { addPhoto } from '@/server/lettings/photos';
import { privateAnswers } from '@/server/lettings/private-listing';
import { findHomes } from '@/server/search/homes';
import { resolveSearch } from '@/server/search/where';
import { aPng } from '../fixtures/photos';
import { aLiveLetting, createTestMember } from './helpers';

it('matches only stated facilities without imposing new restrictions on enquiries', async () => {
  const member = await createTestMember({ kind: 'private_landlord' });
  const { lettingId } = await aLiveLetting(member);
  await addPhoto(member, lettingId, aPng([14, 35, 84]));
  const org = member.organisationId;
  const store = async (v: Listing) => {
    expect(issue(v, 6, 0)).toBeUndefined();
    const answers = privateAnswers(v, null);
    expect(questionsFor(answers.criteria!)).not.toContain('hasPets');
    expect(answers.noSmokingIndoors).toBe(false);
    const [row] = await withOrg(org, (tx) =>
      tx
        .update(lettings)
        .set({
          moreFacts: keptMoreFacts(answers),
          parking: answers.parking ?? null,
          criteria: answers.criteria,
          noSmokingIndoors: answers.noSmokingIndoors,
        })
        .where(eq(lettings.id, lettingId))
        .returning(),
    );
    return row!.publicRef!;
  };
  try {
    const where = ['ranelagh'];
    const { g } = await resolveSearch({ where });
    const v = privateSchema.parse({
      step: 6,
      type: 'apartment',
      single: 1,
      facilities: [...facilities],
      pets: true,
      smoking: true,
    });
    const ref = await store(v);
    const all = {
      where,
      parking: true,
      washer: true,
      dryer: true,
      dishwasher: true,
      broadband: true,
      bikeStorage: true,
      lift: true,
      stepFree: true,
      gardenPatio: true,
      balcony: true,
      pets: true,
      smoking: true,
    } as const;
    const home = (await findHomes(all, g)).fits.find((h) => h.id === ref);
    expect(home).toBeDefined();
    expect(missesOf(home!, all)).toEqual([]);
    expect(
      missesOf(home!, { garden: true, fibre: true })
        .map((m) => m.point)
        .sort(),
    ).toEqual(['fibre', 'garden']);

    await store({ ...v, pets: undefined, smoking: undefined, facilities: ['lift', 'garden'] });
    const partial = (await findHomes({ where, lift: true, gardenPatio: true }, g)).fits.find(
      (h) => h.id === ref,
    );
    expect(partial).toBeDefined();
    for (const key of [
      'stepFree',
      'bikeStorage',
      'balcony',
      'smoking',
      'pets',
      'garden',
    ] as const) {
      const filters = { where, [key]: true };
      expect(missesOf(partial!, filters).map((m) => m.point)).toEqual([key]);
      expect((await findHomes(filters, g)).fits.some((h) => h.id === ref)).toBe(false);
    }
  } finally {
    await withOrg(org, (tx) =>
      tx.update(lettings).set({ status: 'withdrawn' }).where(eq(lettings.id, lettingId)),
    );
  }
});
