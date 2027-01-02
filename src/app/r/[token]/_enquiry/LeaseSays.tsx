import { leaseCopy } from '@/copy/lease';
import { firstNameOf } from '@/domain/accounts/first-run';
import { formatDate, formatEuro } from '@/lib/format';
import type { RenterLeasePage } from '@/server/leases/pages';
import { buttonProps } from '@/ui/Button';

const { renter: copy, sign } = leaseCopy;

/** Where a renter stands from the lease to the keys, in the same words wherever it's said. */
export function leaseSays({ home, name, lease }: RenterLeasePage): {
  title: string;
  line: string | null;
} {
  const { standing, terms } = lease;
  const { person } = home.from;
  switch (standing.at) {
    case 'sign':
      return { title: sign.title, line: lease.onPaper ? sign.onPaper(person) : null };
    case 'signed':
      return { title: copy.signed, line: copy.next(standing.next.map(firstNameOf)) };
    case 'pay':
      return {
        title: copy.pay(formatEuro(lease.leftCents)),
        line: lease.hasPart ? copy.payPart : copy.payLine,
      };
    case 'said_paid':
      return {
        title: copy.watching,
        line: lease.hasPart
          ? copy.watchingPart(formatEuro(lease.leftCents))
          : copy.watchingLine(person),
      };
    case 'keys':
      return standing.ready
        ? { title: copy.welcome(name), line: null }
        : { title: copy.keys(formatDate(terms.startDate)), line: copy.keysLine(person) };
  }
}

/** On to the lease's own page, behind its six-digit code. A plain link, for that page's policy. */
export function ToLease({ token, page }: { token: string; page: RenterLeasePage }) {
  const { lease } = page;
  const { at } = lease.standing;
  const label =
    at === 'sign' ? (lease.onPaper ? null : sign.open) : at === 'pay' ? copy.paySee : null;
  if (label) {
    return (
      <a href={`/r/${token}/lease`} {...buttonProps('primary', true)}>
        {label}
      </a>
    );
  }
  return lease.allSigned ? (
    <a href={`/r/${token}/lease`} {...buttonProps('secondary', true)}>
      {copy.seePapers}
    </a>
  ) : null;
}
