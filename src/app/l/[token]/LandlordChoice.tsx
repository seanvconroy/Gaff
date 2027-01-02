import { Choose } from '@/app/_choosing/Choose';
import { leaseCopy } from '@/copy/lease';
import { choosingCopy } from '@/copy/choosing';
import type { LandlordChoice as Choice } from '@/server/applying/landlord';
import type { LandlordLeasePage } from '@/server/leases/pages';
import { buttonProps } from '@/ui/Button';
import { EnquiryFrame } from '@/ui/EnquiryFrame';
import { frameFrom } from '../../_frame/from';
import { landlordSays } from './lease-says';
import { chooseAsLandlord } from './actions';

/** The one thing we ask of a landlord before the lease: who they'd like. By link, no account. */
export function LandlordChoice({
  token,
  page,
  lease,
}: {
  token: string;
  page: Choice;
  lease: LandlordLeasePage | null;
}) {
  const { home, households, offered, landlord } = page;
  const { from } = home;
  const shared = {
    from: frameFrom(from),
    photo: home.home.photo,
    address: home.home.address,
  };
  const { landlord: copy } = choosingCopy;
  if (lease) {
    const { isTurn, signAs, onPaper, hasCopy } = lease.lease;
    const label =
      isTurn && signAs && !onPaper ? leaseCopy.sign.open : hasCopy ? leaseCopy.landlord.copy : null;
    return (
      <EnquiryFrame
        {...shared}
        {...landlordSays(lease)}
        action={
          label ? (
            // A plain link: the signing page's own policy comes with its document.
            <a
              href={`/l/${token}/lease`}
              {...buttonProps(label === leaseCopy.sign.open ? 'primary' : 'secondary', true)}
            >
              {label}
            </a>
          ) : undefined
        }
      />
    );
  }
  if (offered) {
    return (
      <EnquiryFrame
        {...shared}
        title={copy.thanks(landlord)}
        line={copy.next(from.person, offered.name)}
      />
    );
  }
  if (households.length === 0) {
    return <EnquiryFrame {...shared} title={copy.nobodyTitle} line={copy.nobody(from.person)} />;
  }
  const title = choosingCopy.choose.title(landlord);
  return (
    <EnquiryFrame {...shared} title={title}>
      <Choose title={title} households={households} choose={chooseAsLandlord.bind(null, token)} />
    </EnquiryFrame>
  );
}
