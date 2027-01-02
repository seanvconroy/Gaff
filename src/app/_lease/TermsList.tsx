import { leaseCopy } from '@/copy/lease';
import { lengthLabel, type LeaseTerms } from '@/domain/leases/lease';
import { formatDateWithYear, formatEuro } from '@/lib/format';
import { SummaryList } from '@/ui/SummaryList';

const { terms: copy } = leaseCopy;

/** A lease in five lines, for whoever is about to sign it. */
export function TermsList({ terms }: { terms: LeaseTerms }) {
  return (
    <SummaryList
      layout="split"
      rows={[
        { label: copy.starts, value: formatDateWithYear(terms.startDate) },
        { label: copy.length, value: lengthLabel(terms.months) },
        { label: copy.rent, value: `${formatEuro(terms.rentCents)} a month` },
        { label: copy.deposit, value: formatEuro(terms.depositCents) },
        ...(terms.bookingCents > 0
          ? [{ label: copy.booking, value: formatEuro(terms.bookingCents) }]
          : []),
        { label: copy.repairs, value: copy.repairsLine },
      ]}
    />
  );
}
