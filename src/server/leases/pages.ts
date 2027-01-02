import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { withOrg } from '@/db/client';
import { landlords, leases, lettings } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import { householdName } from '@/domain/applying/applying';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { holderOfIn, openRenterLink } from '@/server/applying/apply';
import type { Member } from '@/server/auth/member';
import { type LandlordVisit, landlordVisitFrom } from '@/server/decisions/landlord-visit';
import { linkIsOpen } from '@/server/renter/gate';
import { leaseByIdIn } from './state';
import {
  type LandlordLease,
  landlordLeaseIn,
  type PayInto,
  payIntoIn,
  type RenterLease,
  renterLeaseIn,
} from './view';

export interface RenterLeasePage {
  home: AnsweringHome;
  /** Who's looking, by first name. */
  name: string;
  lease: RenterLease;
  /** Where the money goes. Only ever shown past the code. */
  payInto: PayInto | null;
}

/** A renter's lease, by their own link. */
export async function renterLeaseFor(token: string): Promise<RenterLeasePage | null> {
  const link = await openRenterLink(token);
  if (!link) return null;
  return withOrg(link.organisationId, async (tx) => {
    const holder = await holderOfIn(tx, link);
    const home = holder ? await answeringHomeIn(tx, holder.application.lettingId) : null;
    const lease = holder && home ? await renterLeaseIn(tx, holder) : null;
    if (!holder || !home || !lease) return null;
    return {
      home,
      name: firstNameOf(holder.member?.fullName ?? holder.application.fullName),
      lease,
      payInto: await payIntoIn(tx, holder),
    };
  });
}

export interface LandlordLeasePage {
  visit: LandlordVisit;
  home: AnsweringHome;
  name: string;
  email: string;
  lease: LandlordLease;
}

/** A landlord's side of it, by their own link. */
export async function landlordLeaseFor(token: string): Promise<LandlordLeasePage | null> {
  const visit = await landlordVisitFrom(token);
  if (!visit) return null;
  return withOrg(visit.organisationId, async (tx) => {
    const home = await answeringHomeIn(tx, visit.lettingId);
    const [landlord] = await tx
      .select({ name: landlords.name, email: landlords.email })
      .from(landlords)
      .where(eq(landlords.id, visit.landlordId));
    const lease = await landlordLeaseIn(tx, visit.lettingId, visit.landlordId);
    if (!home || !landlord || !lease) return null;
    return { visit, home, name: firstNameOf(landlord.name), email: landlord.email, lease };
  });
}

/** Past the six-digit code sent to the landlord's own inbox, or signed in with that address. */
export async function landlordLeaseOpen(token: string, email: string): Promise<boolean> {
  return linkIsOpen(token, email);
}

/** Homes that are let and finished with, and the lease kept for each, newest first. */
export async function letHomesFor(
  member: Member,
): Promise<Array<{ lettingId: string; address: string; who: string; startDate: string }>> {
  return withOrg(member.organisationId, async (tx) => {
    const rows = await tx
      .select({ leaseId: leases.id, lettingId: lettings.id, address: lettings.addressLine1 })
      .from(leases)
      .innerJoin(lettings, eq(lettings.id, leases.lettingId))
      .where(and(eq(lettings.status, 'let'), isNotNull(leases.keysAt)))
      .orderBy(desc(leases.keysAt));
    const homes = [];
    for (const { leaseId, lettingId, address } of rows) {
      const { lease, signers } = (await leaseByIdIn(tx, leaseId))!;
      homes.push({
        lettingId,
        address,
        who: householdName(signers.filter((s) => s.party === 'renter').map((s) => s.name)),
        startDate: lease.terms.startDate,
      });
    }
    return homes;
  });
}
