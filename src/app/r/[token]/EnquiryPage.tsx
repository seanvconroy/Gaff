import { enquiryPageCopy as copy } from '@/copy/enquiry-page';
import { homeLine } from '@/copy/templates/letters';
import type { HomePage } from '@/server/answering/page';
import { AskSheet } from '@/ui/AskSheet';
import { EnquiryFrame, Told } from '@/ui/EnquiryFrame';
import { SubmitButton } from '@/ui/SubmitButton';
import { askAction, askToViewAction } from './enquiry-actions';

/** From asking to view to getting the keys: viewing, applying, checks and the lease follow. */
const STEPS = 5;

/** The renter's own page for a home that started from an enquiry: where they stand, and one button. */
export function EnquiryPage({
  token,
  page: { home, askedToView, answers },
  asking,
}: {
  token: string;
  page: HomePage;
  /** Opened from "Ask a question" in an email. */
  asking: boolean;
}) {
  const { from } = home;
  const { address } = home.home;
  const who = [from.name, from.licence ? `PSRA ${from.licence}` : null].filter(Boolean).join(', ');
  const ask = <AskSheet ask={askAction.bind(null, token)} startsOpen={asking} />;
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
        `${who}. ${copy.replyToReach}`
      ),
    },
    photo: home.home.photo,
    children: answers.map((each) => <Told key={each.question} {...each} />),
  };
  return askedToView ? (
    <EnquiryFrame
      {...shared}
      progress={{ step: 1, of: STEPS, name: copy.progress(1, STEPS) }}
      address={address}
      title={copy.askedToView}
      line={copy.willSendTimes(from.person)}
      action={ask}
    />
  ) : (
    <EnquiryFrame
      {...shared}
      title={address}
      line={homeLine(home.home)}
      action={
        <>
          <form action={askToViewAction.bind(null, token)}>
            <SubmitButton fullWidth>{copy.askToView}</SubmitButton>
          </form>
          {ask}
        </>
      }
    />
  );
}
