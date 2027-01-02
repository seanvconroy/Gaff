import type { ComponentProps } from 'react';
import { enquiryPageCopy } from '@/copy/enquiry-page';
import type { AnsweringHome } from '@/server/answering/home';
import type { EnquiryFrame } from '@/ui/EnquiryFrame';

/** Whoever lets the home, at the top and foot of a page opened by link. */
export function frameFrom(
  from: AnsweringHome['from'],
): ComponentProps<typeof EnquiryFrame>['from'] {
  const who = [from.name, from.licence ? `PSRA ${from.licence}` : null].filter(Boolean).join(', ');
  return {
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
  };
}
