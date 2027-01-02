import type { ReactNode } from 'react';
import { enquiryPageCopy as copy } from '@/copy/enquiry-page';
import { homeLine } from '@/copy/templates/letters';
import type { RenterAnswers } from '@/domain/criteria/answers';
import {
  choicesFor,
  chosenFor,
  stillToAsk,
  type ToldQuestion,
  toldLine,
  toldQuestions,
} from '@/domain/enquiries/told';
import { paperLabel, paperPath } from '@/domain/home-papers/papers';
import type { ViewingStanding } from '@/domain/viewings/places';
import {
  formatDate,
  formatDateTime,
  formatDayAndMonth,
  formatTime,
  irishToday,
} from '@/lib/format';
import type { HomePage } from '@/server/answering/page';
import { signInProviderModes } from '@/server/auth/auth';
import { AnswerList } from '@/ui/AnswerList';
import { AskSheet } from '@/ui/AskSheet';
import { ButtonLink, buttonProps } from '@/ui/Button';
import { EnquiryFrame, Told } from '@/ui/EnquiryFrame';
import { SubmitButton } from '@/ui/SubmitButton';
import { AnotherDay } from './_enquiry/AnotherDay';
import { ChangeTold } from './_enquiry/ChangeTold';
import { KeepProfile } from './_enquiry/KeepProfile';
import styles from './_enquiry/enquiry.module.css';
import { PickTime } from './_enquiry/PickTime';
import {
  anotherTimeAction,
  askAction,
  askToViewAction,
  canMakeItAction,
  cantMakeItAction,
  saidCameAction,
  tellAction,
} from './enquiry-actions';

/** From asking to view to getting the keys: viewing, applying, checks and the lease follow. */
const STEPS = 5;

/** One thing a renter's page says, and the one thing it asks. */
interface Says {
  title: string;
  line?: string | null;
  body?: ReactNode;
  action?: ReactNode;
}

/** The renter's own page for a home that started from an enquiry: where they stand, and one button. */
export function EnquiryPage({
  token,
  page,
  asking,
  changing,
  fromProfile,
  offersProfile,
  kept,
}: {
  token: string;
  page: HomePage;
  /** Opened from "Ask a question" in an email. */
  asking: boolean;
  /** Picking another time for a viewing they've booked. */
  changing: boolean;
  /** What their own profile adds to what their enquiry said. */
  fromProfile: RenterAnswers;
  /** They have just answered the last question, signed out. */
  offersProfile: boolean;
  kept: 'yes' | 'no' | null;
}) {
  const { home, answers, viewing } = page;
  const { from } = home;
  const { address } = home.home;
  const who = [from.name, from.licence ? `PSRA ${from.licence}` : null].filter(Boolean).join(', ');
  const ask = <AskSheet ask={askAction.bind(null, token)} startsOpen={asking} />;
  const told = answers.map((each) => <Told key={each.question} {...each} />);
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
  };
  if (!viewing) {
    const kept = toldLine(fromProfile, irishToday(), { sayNoPets: true });
    return (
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
      >
        {kept ? <Told question={copy.fromProfile} answer={kept} /> : null}
        {home.home.papers.length > 0 ? (
          <ul className={styles.papers}>
            {home.home.papers.map((kind) => (
              <li key={kind}>
                <a className={styles.paper} href={`/r/${token}/papers/${paperPath(kind)}`}>
                  {paperLabel(kind)}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {told}
      </EnquiryFrame>
    );
  }
  const says = sayAt(viewing.standing);
  return (
    <EnquiryFrame
      {...shared}
      progress={{ step: 1, of: STEPS, name: copy.progress(1, STEPS) }}
      address={address}
      title={says.title}
      line={says.line}
      action={
        <>
          {says.action}
          {ask}
        </>
      }
    >
      {says.body}
      {told}
    </EnquiryFrame>
  );

  function sayAt(standing: ViewingStanding): Says {
    const now = new Date();
    const booking = viewing!.booking;
    switch (standing.at) {
      case 'asked':
        return asked();
      case 'waiting':
        return copy.waiting;
      case 'pick': {
        const days = [...new Set(standing.times.map((time) => formatDate(time.startsAt, now)))];
        return {
          title: copy.pick.title,
          line: copy.pick.line(from.person, days.join(' or ')),
          body: <PickTime token={token} days={daysToPick(standing.times, now)} moves={false} />,
          action: (
            <form action={cantMakeItAction.bind(null, token)}>
              <SubmitButton variant="secondary" fullWidth>
                {days.length === 1 ? copy.pick.cant(days[0]!.split(' ')[0]!) : copy.pick.cantAny}
              </SubmitButton>
            </form>
          ),
        };
      }
      case 'full':
        return copy.full;
      case 'cant':
        return {
          title: copy.cant.title,
          line: copy.cant.line(from.person),
          action: standing.again ? (
            <form action={canMakeItAction.bind(null, token)}>
              <SubmitButton variant="secondary" fullWidth>
                {copy.cant.after}
              </SubmitButton>
            </form>
          ) : undefined,
        };
      case 'not_invited':
        return { title: copy.notInvited.title, line: copy.notInvited.line(from.person) };
      case 'booked':
        return changing
          ? {
              title: copy.booked.changeTitle,
              line: standing.times.length === 0 ? copy.booked.noOthers : null,
              body:
                standing.times.length > 0 ? (
                  <PickTime token={token} days={daysToPick(standing.times, now)} moves />
                ) : null,
              action: (
                <>
                  <ButtonLink href={`/r/${token}`} variant="secondary" fullWidth>
                    {copy.booked.keep(formatTime(booking!.startsAt))}
                  </ButtonLink>
                  <form action={cantMakeItAction.bind(null, token)}>
                    <SubmitButton variant="quiet" fullWidth>
                      {copy.booked.cant}
                    </SubmitButton>
                  </form>
                </>
              ),
            }
          : {
              title: formatDateTime(booking!.startsAt, now),
              line: copy.booked.line(from.person),
              action: (
                <>
                  <a href={`/r/${token}/viewing.ics`} {...buttonProps('secondary', true)}>
                    {copy.booked.calendar}
                  </a>
                  <ButtonLink href={`/r/${token}?change=1`} variant="quiet" fullWidth>
                    {copy.booked.change}
                  </ButtonLink>
                </>
              ),
            };
      case 'did_you_come':
        return {
          title: copy.didYouCome.title,
          line: copy.didYouCome.line(formatDateTime(booking!.startsAt, now)),
          action: (
            <form action={saidCameAction.bind(null, token)}>
              <AnswerList
                name="came"
                label={copy.didYouCome.title}
                answers={[
                  { value: 'yes', label: copy.didYouCome.yes },
                  { value: 'no', label: copy.didYouCome.no },
                ]}
              />
            </form>
          ),
        };
      case 'came':
        return { title: copy.came.title, line: copy.came.line(from.person) };
      case 'missed':
        return {
          title: copy.missed.title,
          line: copy.missed.line,
          action: (
            <form action={anotherTimeAction.bind(null, token)}>
              <SubmitButton fullWidth>{copy.missed.button}</SubmitButton>
            </form>
          ),
        };
    }
  }

  /** They've asked to view: what's missing, one tap each, and then what happens next. */
  function asked(): Says {
    const today = irishToday();
    const said = page.application.answers;
    const line = toldLine(said, today, { sayNoPets: true });
    const change = line ? (
      <ChangeTold token={token} told={line} questions={changeQuestions(said, today)} />
    ) : null;
    const [question] = stillToAsk(said);
    if (question) {
      const tell = tellAction.bind(null, token, question);
      return {
        title: copy.questions[question],
        line: question === 'hasPets' ? copy.petsHint : null,
        body: (
          <>
            <form action={tell} key={question}>
              <AnswerList
                name="answer"
                label={copy.questions[question]}
                answers={choicesFor(question, today)}
              />
            </form>
            {question === 'moveInDate' ? <AnotherDay tell={tell} today={today} /> : null}
            {change}
          </>
        ),
      };
    }
    const modes = signInProviderModes();
    return {
      title: copy.asked.title,
      line: copy.asked.line(from.person),
      body: (
        <>
          {kept ? <p>{kept === 'yes' ? copy.profile.kept : copy.profile.otherEmail}</p> : null}
          {offersProfile ? (
            <KeepProfile
              token={token}
              google={modes.google !== 'off'}
              apple={modes.apple !== 'off'}
            />
          ) : null}
          {change}
        </>
      ),
    };
  }
}

/** Times under their days, as they're picked. */
function daysToPick(times: ReadonlyArray<{ id: string; startsAt: Date }>, now: Date) {
  const days = new Map<string, Array<{ value: string; label: string }>>();
  for (const time of times) {
    const day = formatDate(time.startsAt, now);
    days.set(day, [...(days.get(day) ?? []), { value: time.id, label: formatTime(time.startsAt) }]);
  }
  return [...days].map(([label, each]) => ({ label, times: each }));
}

/** Every answer they've given, with its choices. One that isn't among them is added to them. */
function changeQuestions(said: RenterAnswers, today: string) {
  return toldQuestions
    .filter((question) => said[question] !== undefined)
    .map((question: ToldQuestion) => {
      const chosen = chosenFor(question, said, today)!;
      const choices = choicesFor(question, today);
      return {
        question,
        label: copy.questions[question],
        chosen,
        choices:
          question === 'moveInDate' && !choices.some((choice) => choice.value === chosen)
            ? [...choices, { value: chosen, label: formatDayAndMonth(chosen) }]
            : choices,
      };
    });
}
