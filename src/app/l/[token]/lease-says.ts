import { leaseCopy } from '@/copy/lease';
import { firstNameOf } from '@/domain/accounts/first-run';
import { householdName } from '@/domain/applying/applying';
import { formatDate } from '@/lib/format';
import type { LandlordLeasePage } from '@/server/leases/pages';

const { landlord: copy, sign } = leaseCopy;

/** Where a landlord stands from the lease on, in the same words wherever it's said. */
export function landlordSays({ home, name, lease }: LandlordLeasePage): {
  title: string;
  line: string;
} {
  const { person } = home.from;
  const who = householdName(lease.renters);
  const next = lease.next.map(firstNameOf);
  if (lease.isPaid) {
    return { title: copy.paid, line: copy.paidLine(who, formatDate(lease.terms.startDate)) };
  }
  if (lease.allSigned) return { title: copy.done, line: copy.doneLine(person) };
  if (lease.onPaper) {
    return { title: copy.signedTitle(name), line: sign.onPaper(person) };
  }
  if (!lease.signAs) {
    return { title: copy.signedTitle(name), line: copy.agentSigns(person, who) };
  }
  if (lease.hasSigned) return { title: copy.signedTitle(name), line: copy.next(next) };
  return lease.isTurn
    ? { title: sign.landlordTitle, line: copy.have(who) }
    : { title: copy.signedTitle(name), line: copy.waiting(who) };
}
