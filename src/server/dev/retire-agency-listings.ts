import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db, withOrg } from '@/db/client';
import { lettings, organisations, users } from '@/db/schema';
import { findMember } from '@/server/auth/member';
import { setOnGaff } from '@/server/lettings/go-live';

/** The exact addresses from the previous seed, including the numbered development units. */
const previousListings = [
  {
    admin: 'ann@liffey-quay.test',
    licence: '001239',
    addresses: [
      'Apartment 4, 7 Beechfield Terrace',
      'Flat 2, 31 Orchard Row',
      '19 Millbrook Avenue',
      'Studio 5, 12 Canal View',
      ...[3, 5, 8, 11, 14, 17, 22, 25].map((n) => `Apartment ${n}, The Boatyard`),
    ],
  },
  {
    admin: 'cian@corrib-homes.test',
    licence: '001236',
    addresses: [
      '8 Seapoint Grove',
      'Apartment 12, The Weir',
      '23 Ardmore Park',
      ...[2, 6, 9].map((n) => `Apartment ${n}, Newcastle Green`),
      'House 7, Newcastle Green',
      'House 11, Newcastle Green',
    ],
  },
];

/**
 * On an existing test copy, switch off publication for the former samples. Preserve the
 * organisations, enquiries and letting histories. Leave other homes and re-lets alone.
 */
export async function retireAgencyListings(): Promise<number> {
  const [team] = await db()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, 'seed@team.gaff.test'));
  if (!team) return 0;
  let retired = 0;
  for (const previous of previousListings) {
    const [agency] = await db()
      .select({ id: organisations.id })
      .from(organisations)
      .where(
        and(
          eq(organisations.kind, 'agency'),
          eq(organisations.confirmedBy, team.id),
          eq(organisations.psraLicenceNumber, previous.licence),
        ),
      );
    if (!agency) continue;
    const [admin] = await db()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, previous.admin));
    if (!admin) continue;
    const member = await findMember(admin.id, agency.id);
    if (member?.role !== 'admin') continue;

    const homes = await withOrg(agency.id, (tx) =>
      tx
        .select({ id: lettings.id })
        .from(lettings)
        .where(
          and(
            eq(lettings.organisationId, agency.id),
            eq(lettings.createdBy, admin.id),
            eq(lettings.status, 'live'),
            eq(lettings.onGaff, true),
            isNull(lettings.previousLettingId),
            inArray(lettings.addressLine1, previous.addresses),
          ),
        ),
    );
    for (const home of homes) await setOnGaff(member, home.id, false);
    retired += homes.length;
  }
  return retired;
}
