import type { ReactNode } from 'react';
import { applyingCopy } from '@/copy/applying';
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
import type { ApplyingStanding } from '@/domain/applying/applying';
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
import type { RenterLeasePage } from '@/server/leases/pages';
import { AnswerList } from '@/ui/AnswerList';
import { AskSheet } from '@/ui/AskSheet';
import { ButtonLink, buttonProps } from '@/ui/Button';
import { EnquiryFrame, Told } from '@/ui/EnquiryFrame';
import { SubmitButton } from '@/ui/SubmitButton';
import { frameFrom } from '../../_frame/from';
import { stayAction, togetherAction, withdrawAction } from './applying-actions';
import { AnotherDay } from './_enquiry/AnotherDay';
import { Apply } from './_enquiry/Apply';
import { Checks, type ChecksOnPage, checksTitle } from './_enquiry/Checks';
import { ChangeTold } from './_enquiry/ChangeTold';
import { leaseSays, ToLease } from './_enquiry/LeaseSays';
import { KeepProfile } from './_enquiry/KeepProfile';
import styles from './_enquiry/enquiry.module.css';
import { Leave } from './_enquiry/Leave';
import { PickTime } from './_enquiry/PickTime';
import {
  anotherTimeAction,
  askAction,
  askToViewAction,
  canMakeItAction,
  cantMakeItAction,
  saidCameAction,
  tellAction,
  viewAndTellAction,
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
  viewing: wantsToView,
  changing,
  fromProfile,
  offersProfile,
  kept,
  checks,
  lease,
}: {
  token: string;
  page: HomePage;
  /** Opened from "Ask a question" in an email. */
  asking: boolean;
  /** Opened from "Ask to view" in an email: straight to what's still to ask. */
  viewing: boolean;
  /** Picking another time for a viewing they've booked. */
  changing: boolean;
  /** What their own profile adds to what their enquiry said. */
  fromProfile: RenterAnswers;
  /** They have just answered the last question, signed out. */
  offersProfile: boolean;
  kept: 'yes' | 'no' | null;
  /** Their checks, once the home is offered to them. */
  checks: ChecksOnPage | null;
  /** Their lease, from the day it's sent. */
  lease: RenterLeasePage | null;
}) {
  const { home, answers, viewing, applying } = page;
  const { from } = home;
  const { address } = home.home;
  const ask = <AskSheet ask={askAction.bind(null, token)} startsOpen={asking} />;
  const told = answers.map((each) => <Told key={each.question} {...each} />);
  const shared = {
    from: frameFrom(from),
    photo: home.home.photo,
  };
  // Over, and never theirs: whatever they were waiting for isn't coming.
  if (home.isClosed && !lease) {
    const over = home.isWithdrawn ? applyingCopy.withdrawnHome : applyingCopy.let;
    return <EnquiryFrame {...shared} address={address} {...over} />;
  }
  if (applying.askedBy) {
    const { title, line, yes, no } = applyingCopy.together;
    return (
      <EnquiryFrame
        {...shared}
        address={address}
        title={title(applying.askedBy)}
        line={line(applying.askedBy)}
        action={
          <>
            <form action={togetherAction.bind(null, token, true)}>
              <SubmitButton fullWidth>{yes}</SubmitButton>
            </form>
            <form action={togetherAction.bind(null, token, false)}>
              <SubmitButton variant="secondary" fullWidth>
                {no}
              </SubmitButton>
            </form>
          </>
        }
      />
    );
  }
  if (applying.standing) {
    const { at } = applying.standing;
    const isLease = at === 'offered' && lease !== null;
    const step = isLease
      ? { sign: 4, signed: 4, pay: 5, said_paid: 5, keys: undefined }[lease.lease.standing.at]
      : { applied: 2, offered: 3 }[at as 'applied' | 'offered'];
    const says = sayApplying(applying.standing);
    return (
      <EnquiryFrame
        {...shared}
        progress={step ? { step, of: STEPS, name: copy.progress(step, STEPS) } : undefined}
        address={address}
        title={says.title}
        line={says.line}
        action={
          <>
            {says.action}
            {applying.isMember ? null : ask}
          </>
        }
      >
        {says.body}
        {told}
      </EnquiryFrame>
    );
  }
  if (home.isLet) {
    return <EnquiryFrame {...shared} address={address} {...applyingCopy.let} />;
  }
  if (!viewing) {
    const today = irishToday();
    const kept = toldLine(fromProfile, today, { sayNoPets: true });
    const [first] = stillToAsk({ ...fromProfile, ...page.application.answers });
    if (wantsToView && first) {
      const { title, line, body } = oneTap(first, viewAndTellAction.bind(null, token, first));
      return (
        <EnquiryFrame {...shared} address={address} title={title} line={line} action={ask}>
          {body}
          {kept ? <Told question={copy.fromProfile} answer={kept} /> : null}
          {changeWhatTheyTold()}
        </EnquiryFrame>
      );
    }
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
  // Applying starts here: nothing is asked of them yet but whether they'd like to.
  const isApplying = viewing.standing.at === 'came';
  return (
    <EnquiryFrame
      {...shared}
      progress={isApplying ? undefined : { step: 1, of: STEPS, name: copy.progress(1, STEPS) }}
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
      case 'past':
        return {
          title: applyingCopy.apply.title,
          body: (
            <Apply
              token={token}
              name={page.application.fullName}
              email={page.application.email}
              isAlone={page.application.answers.occupants === 1}
            />
          ),
        };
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

  /** From "You've applied" on: what they're waiting for, or what they can do about a no. */
  function sayApplying(standing: ApplyingStanding): Says {
    const { others, isMember } = applying;
    const leave = (from: 'applied' | 'offered') => (
      <Leave
        from={isMember ? 'member' : from}
        others={others}
        leave={withdrawAction.bind(null, token)}
      />
    );
    const body = others ? <Told question={applyingCopy.household} answer={others} /> : null;
    switch (standing.at) {
      case 'applied':
        return {
          title: applyingCopy.applied.title,
          line: applyingCopy.applied.line(from.person, from.owner),
          body,
          action: leave('applied'),
        };
      case 'offered':
        if (lease) {
          return {
            ...leaseSays(lease),
            body,
            action: (
              <>
                <ToLease token={token} page={lease} />
                {isMember || lease.lease.allSigned ? null : leave('offered')}
              </>
            ),
          };
        }
        return {
          ...(checks ? checksTitle(checks) : applyingCopy.offered),
          body: (
            <>
              {checks ? <Checks token={token} checks={checks} person={from.person} /> : null}
              {body}
            </>
          ),
          action: leave('offered'),
        };
      case 'someone_else':
        if (page.home.isLet) return applyingCopy.let;
        return standing.stays
          ? applyingCopy.stays
          : {
              title: applyingCopy.someoneElse.title,
              line: applyingCopy.someoneElse.line,
              action: (
                <form action={stayAction.bind(null, token)}>
                  <SubmitButton fullWidth>{applyingCopy.someoneElse.button}</SubmitButton>
                </form>
              ),
            };
      case 'none_chosen':
        return applyingCopy.noneChosen;
      case 'withdrawn':
        return applyingCopy.withdrawn;
    }
  }

  /** What their enquiry or they themselves have said, and a way to put it right. */
  function changeWhatTheyTold(): ReactNode {
    const today = irishToday();
    const said = page.application.answers;
    const line = toldLine(said, today, { sayNoPets: true });
    return line ? (
      <ChangeTold token={token} told={line} questions={changeQuestions(said, today)} />
    ) : null;
  }

  /** They've asked to view: what's missing, one tap each, and then what happens next. */
  function asked(): Says {
    const said = page.application.answers;
    const change = changeWhatTheyTold();
    const [question] = stillToAsk(said);
    if (question) {
      const says = oneTap(question, tellAction.bind(null, token, question));
      return {
        ...says,
        body: (
          <>
            {says.body}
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

/** One thing their enquiry left out, answered in one tap. */
function oneTap(question: ToldQuestion, tell: (data: FormData) => Promise<void>): Says {
  const today = irishToday();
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
      </>
    ),
  };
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
