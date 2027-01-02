import type { ReactNode } from 'react';
import { applyingCopy } from '@/copy/applying';
import { renterChecksCopy as copy } from '@/copy/home-checks';
import { householdName } from '@/domain/applying/applying';
import { type CheckStep, checkSteps } from '@/domain/home-checks/steps';
import { formatDateWithYear } from '@/lib/format';
import type { Papers } from '@/server/home-checks/papers';
import type { RenterChecks } from '@/server/home-checks/renter';
import { ButtonLink } from '@/ui/Button';
import { StepList } from '@/ui/StepList';
import { SubmitButton } from '@/ui/SubmitButton';
import { CodeGate } from '../CodeGate';
import {
  bothNamesAction,
  inPersonAction,
  keepIdAction,
  keptIdAction,
  scanAction,
} from '../home-check-actions';
import { AskSomeoneElse, NameReferee } from './NameReferee';
import { PartnerLink } from './PartnerLink';
import { ShowPay } from './ShowPay';
import styles from './enquiry.module.css';

/** A chosen renter's checks, as their page shows them. */
export interface ChecksOnPage {
  view: RenterChecks;
  /** The code from their inbox has been entered, or they're signed in with it. */
  isOpen: boolean;
  /** Which inbox a code would go to. */
  sentTo: string;
  papers: Papers | null;
  /** When the ID check they keep on their profile was done. */
  keptId: Date | null;
  /** They've just passed one, and could keep it. */
  offersKeep: boolean;
}

/** What the page's heading says while the checks are under way. */
export function checksTitle({ view }: ChecksOnPage): { title: string; line: string | null } {
  if (view.isAllBack) return copy.allBack;
  if (view.next) return { title: applyingCopy.offered.title, line: applyingCopy.offered.line };
  const others = view.waitingOn.map((each) => each.name);
  return {
    title: copy.allSent.title,
    line: others.length > 0 ? copy.allSent.others(householdName(others)) : null,
  };
}

/** Three things, one at a time, each done where it's said. */
export function Checks({
  token,
  checks,
  person,
}: {
  token: string;
  checks: ChecksOnPage;
  person: string;
}) {
  const { view, isOpen, sentTo, papers, keptId, offersKeep } = checks;
  if (view.isAllBack) return null;
  const { states, next, identity, reference } = view;

  const now: Record<CheckStep, () => ReactNode> = {
    identity: () => {
      if (identity.otherName) {
        return (
          <>
            <p>{copy.identity.otherName(identity.otherName, identity.name)}</p>
            <form action={bothNamesAction.bind(null, token)}>
              <SubmitButton fullWidth>{copy.identity.bothMine}</SubmitButton>
            </form>
            {identity.mayScan ? (
              <form action={scanAction.bind(null, token)}>
                <SubmitButton variant="quiet" fullWidth pendingLabel={copy.identity.scanning}>
                  {copy.identity.scanAnother}
                </SubmitButton>
              </form>
            ) : null}
          </>
        );
      }
      if (keptId) {
        return (
          <>
            <p>{copy.identity.useKept(formatDateWithYear(keptId))}</p>
            <form action={keptIdAction.bind(null, token)}>
              <SubmitButton fullWidth>{copy.identity.use}</SubmitButton>
            </form>
            <ButtonLink href={`/r/${token}?q=new_id`} variant="quiet" fullWidth>
              {copy.identity.again}
            </ButtonLink>
          </>
        );
      }
      if (!identity.mayScan) {
        return (
          <>
            <p>{copy.identity.onlyPerson(person)}</p>
            <form action={inPersonAction.bind(null, token)}>
              <SubmitButton fullWidth>{copy.identity.showPerson(person)}</SubmitButton>
            </form>
          </>
        );
      }
      return (
        <>
          <p>
            {identity.problem
              ? (copy.identity.problems[identity.problem] ?? copy.identity.problems.other)
              : copy.identity.line}
          </p>
          <form action={scanAction.bind(null, token)}>
            <SubmitButton fullWidth pendingLabel={copy.identity.scanning}>
              {copy.identity.scan}
            </SubmitButton>
          </form>
          <form action={inPersonAction.bind(null, token)}>
            <SubmitButton variant="quiet" fullWidth>
              {copy.identity.inPerson(person)}
            </SubmitButton>
          </form>
        </>
      );
    },
    pay: () =>
      papers ? (
        <ShowPay
          token={token}
          view={papers}
          name={identity.name}
          person={person}
          others={view.mayLeavePay ? householdName(view.others) : null}
          first
        />
      ) : null,
    reference: () => (
      <>
        {reference.missed ? (
          <p>{copy.reference.missed[reference.missed](reference.name ?? '')}</p>
        ) : null}
        <NameReferee
          token={token}
          startsAs={
            reference.missed && reference.missed !== 'undelivered' ? 'employer' : 'landlord'
          }
          first
        />
      </>
    ),
  };

  const steps = checkSteps.map((step) => {
    const words = copy.steps[step];
    const state = states[step];
    const isNext = step === next;
    const waits =
      state !== 'waiting'
        ? null
        : step === 'identity'
          ? copy.steps.identity.waiting(person)
          : copy.steps.reference.waiting(reference.name ?? '');
    return {
      name: words.title,
      state:
        state === 'done'
          ? ('done' as const)
          : state === 'waiting'
            ? ('under_way' as const)
            : isNext
              ? ('next' as const)
              : ('to_come' as const),
      stateLabel: state === 'done' ? copy.done : '',
      note: waits ?? (state === 'to_do' ? words.hint : null),
      body:
        isNext && isOpen ? (
          now[step]()
        ) : isOpen && state === 'waiting' ? (
          step === 'reference' ? (
            <AskSomeoneElse token={token} />
          ) : identity.mayScan ? (
            <form action={scanAction.bind(null, token)}>
              <SubmitButton variant="quiet" fullWidth>
                {copy.identity.scanInstead}
              </SubmitButton>
            </form>
          ) : null
        ) : null,
    };
  });
  const partner = view.isLead && next === null ? view.waitingOn : [];
  return (
    <>
      <StepList label={copy.list} steps={steps} />
      {next && !isOpen ? <CodeGate token={token} sentTo={sentTo} button={copy.start} /> : null}
      {isOpen && offersKeep ? (
        <div className={styles.keep}>
          <p className={styles.personName}>{copy.identity.keep}</p>
          <p>{copy.identity.keepLine}</p>
          <form action={keepIdAction.bind(null, token)}>
            <SubmitButton variant="secondary" fullWidth>
              {copy.identity.keepButton}
            </SubmitButton>
          </form>
        </div>
      ) : null}
      {isOpen
        ? partner.map(({ memberId, ...each }) =>
            memberId ? (
              <PartnerLink key={memberId} token={token} partner={{ memberId, ...each }} />
            ) : null,
          )
        : null}
    </>
  );
}
