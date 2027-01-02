import { type LastEnding, RENT_RULES } from '@/domain/leases/rent';
import { formatDateWithYear, formatEuro } from '@/lib/format';
import type { LeaseDocument } from './lease';

/**
 * What a renter is told about how their rent was set (2004 Act, section 12(1)(i)), as a page of
 * its own. It isn't the RTB's form, and doesn't say it is. Draft wording for the solicitor.
 */
export const RENT_NOTICE_TEMPLATE = `rent_notice@1:${RENT_RULES}`;

export interface RentNoticeFacts {
  address: string;
  landlords: readonly string[];
  agent: string | null;
  tenants: readonly string[];
  rentCents: number;
  startDate: string;
  last: { rentCents: number; setOn: string } | null;
  ending: LastEnding | null;
  lastRegistration: string | null;
}

const endings: Record<Exclude<LastEnding, 'other'>, string> = {
  left: 'the last tenants ended their tenancy themselves',
  breach: 'the last tenancy ended because its terms weren’t kept',
  unsuitable: 'the last tenancy ended because the home no longer suited the people living there',
  changed: 'the home has been changed substantially since the last tenancy',
};

export function rentNotice(facts: RentNoticeFacts): LeaseDocument {
  const { last, ending } = facts;
  const rent = `${formatEuro(facts.rentCents)} a month`;
  const how = !last
    ? 'Nobody rented this home in the two years before the tenancy began, so there is no earlier rent to work from. The rent is not above the market rent, which the three homes attached show.'
    : ending && ending !== 'other'
      ? `The rent was set to the market rent, which the three homes attached show, because ${endings[ending]}.`
      : 'The rent is not above the last rent with the increase the law allows for the time since, which is the lower of 2% a year and the rise in consumer prices. The calculation is attached. It is not above the market rent, which the three homes attached show.';
  return {
    template: RENT_NOTICE_TEMPLATE,
    title: 'How your rent was set',
    sections: [
      {
        heading: 'The home',
        paragraphs: [
          facts.address,
          `Landlord: ${facts.landlords.join(' and ')}`,
          ...(facts.agent ? [`Agent: ${facts.agent}`] : []),
          `Tenants: ${facts.tenants.join(', ')}`,
        ],
      },
      {
        heading: 'The rent',
        paragraphs: [`${rent}, from ${formatDateWithYear(facts.startDate)}.`],
      },
      {
        heading: 'The last rent',
        paragraphs: last
          ? [
              `${formatEuro(last.rentCents)} a month, set on ${formatDateWithYear(last.setOn)}.`,
              ...(facts.lastRegistration
                ? [`RTB registration number of that tenancy: ${facts.lastRegistration}`]
                : []),
            ]
          : ['None in the last two years.'],
      },
      { heading: 'How it was worked out', paragraphs: [how] },
      {
        heading: 'If you think it’s wrong',
        paragraphs: ['You can ask the Residential Tenancies Board to look at it: rtb.ie.'],
      },
    ],
  };
}
