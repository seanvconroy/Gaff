import { homeRefereeCopy as copy } from '@/copy/home-checks';
import { firstNameOf } from '@/domain/accounts/first-run';
import type { HomeReference } from '@/server/home-checks/referee';
import { EnquiryFrame } from '@/ui/EnquiryFrame';
import { ReferenceForm } from './ReferenceForm';

/** A referee's page on the new letting side: who it's for, who sees it, and a tap a question. */
export function HomeReferencePage({ token, asked }: { token: string; asked: HomeReference }) {
  const { from, renter, ended, questions } = asked;
  const first = firstNameOf(renter);
  const says = ended
    ? ended === 'answered'
      ? { title: copy.thanks.title, line: copy.thanks.line(first) }
      : copy.told
    : { title: copy.title(renter), line: copy.line(first, from.name) };
  return (
    <EnquiryFrame
      from={{
        name: from.name,
        logo: from.logo,
        privacyUrl: from.privacyUrl,
        small: [from.name, from.licence ? `PSRA ${from.licence}` : null, from.phone]
          .filter(Boolean)
          .join(', '),
      }}
      photo={null}
      title={says.title}
      line={says.line}
    >
      {ended ? null : (
        <>
          <p>{copy.small(from.name)}</p>
          <ReferenceForm token={token} questions={questions} />
        </>
      )}
    </EnquiryFrame>
  );
}
