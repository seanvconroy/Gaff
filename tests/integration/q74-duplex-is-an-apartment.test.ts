import { readFileSync } from 'node:fs';
import { eq, inArray, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db, withOrg, withSystem } from '@/db/client';
import { developments, lettingDrafts, lettings, rentComparables, unitTypes } from '@/db/schema';
import { propertyTypes } from '@/domain/lettings/new-letting';
import { addPhoto } from '@/server/lettings/photos';
import { findHomes } from '@/server/search/homes';
import { resolveSearch } from '@/server/search/where';
import { aPng } from '../fixtures/photos';
import { aLiveLetting, createTestMember, type Member } from './helpers';

/**
 * Q75 (16 December 2026): "Duplex" is no longer a type of home, and migration 0054 makes every
 * one an apartment: a home, a type of home in a development, a comparable rent and an unfinished
 * draft. The test database is made new for each run, so the migration ran over nothing; here
 * rows are written as a duplex, as they stood before, and the migration's own statements are
 * run again over them, in one transaction, as the migrator runs them.
 */
const MIGRATION = 'drizzle/0054_duplex_is_an_apartment.sql';

async function runMigration(): Promise<void> {
  const statements = readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter(Boolean);
  // With no organisation and no system setting of the test's own: what lets it change every
  // lister's rows is what the migration itself says, for its own transaction.
  await db().transaction(async (tx) => {
    for (const statement of statements) await tx.execute(sql.raw(statement));
  });
}

/** A live home with a photo, so it is on Gaff; and its reference. */
async function aHome(member: Member, facts: Record<string, string>) {
  const { lettingId } = await aLiveLetting(member, {
    area: 'Clifden',
    county: 'Galway',
    eircode: '',
    ...facts,
  });
  await addPhoto(member, lettingId, aPng([36, 99, 168]));
  const [row] = await withOrg(member.organisationId, (tx) =>
    tx.select({ ref: lettings.publicRef }).from(lettings).where(eq(lettings.id, lettingId)),
  );
  return { lettingId, ref: row!.ref };
}

describe('Q75: a duplex is an apartment', () => {
  it('Q75: "Duplex" is not a type of home a lister can choose', () => {
    expect(Object.keys(propertyTypes)).toEqual(['apartment', 'house', 'studio', 'other']);
  });

  it('Q75: the migration makes every duplex an apartment, for every lister, and touches nothing else', async () => {
    const [agency, landlord] = [
      await createTestMember(),
      await createTestMember({ kind: 'private_landlord' }),
    ];
    // One home each for two listers, and a house that must stay a house.
    const first = await aHome(agency, { addressLine1: '2 Sky Road' });
    const second = await aHome(landlord, { addressLine1: '4 Sky Road' });
    const house = await aHome(agency, { addressLine1: '6 Sky Road', propertyType: 'house' });
    const made = await withSystem(async (tx) => {
      await tx
        .update(lettings)
        .set({ propertyType: 'duplex' })
        .where(inArray(lettings.id, [first.lettingId, second.lettingId]));
      const [development] = await tx
        .insert(developments)
        .values({
          organisationId: agency.organisationId,
          name: 'Sky Road Court',
          createdBy: agency.userId,
        })
        .returning({ id: developments.id });
      const types = await tx
        .insert(unitTypes)
        .values(
          ['duplex', 'apartment'].map((propertyType, i) => ({
            organisationId: agency.organisationId,
            developmentId: development!.id,
            name: `Type ${i + 1}`,
            propertyType,
            bedrooms: 2,
            createdBy: agency.userId,
          })),
        )
        .returning({ id: unitTypes.id });
      const comparables = await tx
        .insert(rentComparables)
        .values(
          ['duplex', 'house'].map((propertyType, position) => ({
            organisationId: agency.organisationId,
            lettingId: first.lettingId,
            position,
            area: 'Clifden',
            propertyType,
            bedrooms: 2,
            monthlyRentCents: 150_000,
            addedBy: agency.userId,
          })),
        )
        .returning({ id: rentComparables.id });
      const drafts = await tx
        .insert(lettingDrafts)
        .values(
          [
            { propertyType: 'duplex', bedrooms: '2', area: 'Clifden' },
            { propertyType: 'house', bedrooms: '3' },
            { bedrooms: '1' },
          ].map((answers) => ({
            organisationId: landlord.organisationId,
            createdBy: landlord.userId,
            answers: answers as never,
          })),
        )
        .returning({ id: lettingDrafts.id });
      return {
        types: types.map((row) => row.id),
        comparables: comparables.map((row) => row.id),
        drafts: drafts.map((row) => row.id),
      };
    });

    // Before: a search for apartments in Clifden doesn't find a duplex as one that fits.
    const apartments = async () => {
      const { filters, g } = await resolveSearch({ where: ['clifden'], type: ['apartment'] });
      const { fits, close } = await findHomes(filters, g);
      return {
        fits: fits.map((home) => home.id),
        close: close.map((each) => each.home.id),
      };
    };
    const before = await apartments();
    expect(before.fits).not.toContain(first.ref);
    expect(before.fits).not.toContain(second.ref);
    // Q88: another type of home is no close match, so none of the three is shown at all.
    expect(before.close).toEqual([]);

    await runMigration();

    const after = await withSystem(async (tx) => ({
      homes: await tx
        .select({ id: lettings.id, propertyType: lettings.propertyType })
        .from(lettings)
        .where(inArray(lettings.id, [first.lettingId, second.lettingId, house.lettingId])),
      types: await tx
        .select({ propertyType: unitTypes.propertyType })
        .from(unitTypes)
        .where(inArray(unitTypes.id, made.types))
        .orderBy(unitTypes.name),
      comparables: await tx
        .select({ propertyType: rentComparables.propertyType })
        .from(rentComparables)
        .where(inArray(rentComparables.id, made.comparables))
        .orderBy(rentComparables.position),
      drafts: await tx
        .select({ id: lettingDrafts.id, answers: lettingDrafts.answers })
        .from(lettingDrafts)
        .where(inArray(lettingDrafts.id, made.drafts)),
      // Nowhere is a duplex left, whoever's it is.
      left: await tx.execute<{ n: number }>(sql`
        select (select count(*) from lettings where property_type = 'duplex')
          + (select count(*) from unit_types where property_type = 'duplex')
          + (select count(*) from rent_comparables where property_type = 'duplex')
          + (select count(*) from letting_drafts where answers ->> 'propertyType' = 'duplex') as n`),
    }));
    const typeOf = (id: string) => after.homes.find((home) => home.id === id)?.propertyType;
    expect(typeOf(first.lettingId)).toBe('apartment');
    expect(typeOf(second.lettingId)).toBe('apartment');
    expect(typeOf(house.lettingId)).toBe('house');
    expect(after.types.map((row) => row.propertyType)).toEqual(['apartment', 'apartment']);
    expect(after.comparables.map((row) => row.propertyType)).toEqual(['apartment', 'house']);
    // A draft keeps everything else it held; one that said another type, or none, is as it was.
    const answersOf = (id: string) => after.drafts.find((draft) => draft.id === id)?.answers;
    expect(answersOf(made.drafts[0]!)).toEqual({
      propertyType: 'apartment',
      bedrooms: '2',
      area: 'Clifden',
    });
    expect(answersOf(made.drafts[1]!)).toEqual({ propertyType: 'house', bedrooms: '3' });
    expect(answersOf(made.drafts[2]!)).toEqual({ bedrooms: '1' });
    expect(Number(after.left.rows[0]!.n)).toBe(0);

    // After: both are apartments to a search, and the house is still no apartment (Q88: and
    // so no close match either).
    const found = await apartments();
    expect(found.fits).toEqual(expect.arrayContaining([first.ref, second.ref]));
    expect(found.fits).not.toContain(house.ref);
    expect(found.close).not.toContain(house.ref);

    // The migration opened nothing: with no organisation set there is still nothing to read.
    expect(await db().select().from(lettings)).toEqual([]);
    expect(await db().select().from(lettingDrafts)).toEqual([]);
  });
});
