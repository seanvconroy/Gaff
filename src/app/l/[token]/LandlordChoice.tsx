import { Choose } from '@/app/_choosing/Choose';
import { choosingCopy } from '@/copy/choosing';
import { enquiryPageCopy } from '@/copy/enquiry-page';
import type { LandlordChoice as Choice } from '@/server/applying/landlord';
import { EnquiryFrame } from '@/ui/EnquiryFrame';
import { chooseAsLandlord } from './actions';

/** The one thing we ask of a landlord before the lease: who they'd like. By link, no account. */
export function LandlordChoice({ token, page }: { token: string; page: Choice }) {
  const { home, households, offered, landlord } = page;
  const { from } = home;
  const who = [from.name, from.licence ? `PSRA ${from.licence}` : null].filter(Boolean).join(', ');
  const shared = {
    from: {
      name: from.name,
      logo: from.logo,
      privacyUrl: from.privacyUrl,
      small: from.phone ? (
        <>
          {who}, <a href={`tel:${from.phone.replace(/[^\d+]/g, '')}`}>{from.phone}</a>
        </>
      ) : (
        `${who}. ${enquiryPageCopy.replyToReach}`
      ),
    },
    photo: home.home.photo,
    address: home.home.address,
  };
  const { landlord: copy } = choosingCopy;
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
