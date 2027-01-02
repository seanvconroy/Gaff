'use client';

import { useState } from 'react';
import { paperSays, teamChecksCopy as copy } from '@/copy/home-checks';
import type { CheckStep } from '@/domain/home-checks/steps';
import { isWorthChecking } from '@/domain/home-checks/worth';
import type { AdultSeen, HomeChecks } from '@/server/home-checks/team';
import { CheckRows } from '@/ui/CheckRows';
import { FieldError } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { goOnWithout, sawTheirId } from './actions';
import styles from './checks.module.css';

/** What came back about a household, three rows of it, each opening what it's made from. */
export function TeamChecks({ lettingId, checks }: { lettingId: string; checks: HomeChecks }) {
  const [step, setStep] = useState<CheckStep>('identity');
  const [open, setOpen] = useState(false);
  const { adults, hasLandlord } = checks;
  const rows = copy.rows(adults);
  return (
    <>
      <CheckRows
        label={copy.list}
        rows={rows}
        onPick={(id) => {
          setStep(id as CheckStep);
          setOpen(true);
        }}
      />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={rows.find((row) => row.id === step)!.title}
      >
        <div className={styles.adults}>
          {adults.map((adult) => (
            <section key={adult.identity.checkId} className={styles.adult}>
              {adults.length > 1 ? <h3 className="type-heading">{adult.name}</h3> : null}
              {step === 'identity' ? (
                <Id lettingId={lettingId} adult={adult} />
              ) : step === 'pay' ? (
                <Pay lettingId={lettingId} adult={adult} />
              ) : (
                <Reference lettingId={lettingId} adult={adult} hasLandlord={hasLandlord} />
              )}
            </section>
          ))}
        </div>
      </Sheet>
    </>
  );
}

const Worth = () => <p className={styles.look}>{copy.worthChecking}</p>;

function Id({ lettingId, adult }: { lettingId: string; adult: AdultSeen }) {
  const { identity, name, firstName } = adult;
  const [state, action] = useSend(sawTheirId.bind(null, lettingId, identity.checkId), copy.failed);
  if (identity.nameOnId) {
    return identity.differs ? (
      <>
        <Worth />
        <p>
          {copy.identity.differs(identity.nameOnId, name, firstName, identity.state === 'done')}
        </p>
      </>
    ) : (
      <p>
        {
          {
            scan: copy.identity.scanned,
            in_person: copy.identity.in_person,
            video: copy.identity.video,
          }[identity.seen]
        }
      </p>
    );
  }
  return (
    <form action={action} className={styles.adult}>
      <p>{identity.asksPerson ? copy.identity.asks(firstName) : copy.notYet(firstName)}</p>
      <p>{copy.identity.seeLine(name)}</p>
      {state.errors?.form ? <FieldError id="saw-id">{state.errors.form}</FieldError> : null}
      <SubmitButton variant="secondary" fullWidth name="how" value="in_person">
        {copy.identity.sawInPerson}
      </SubmitButton>
      <SubmitButton variant="secondary" fullWidth name="how" value="video">
        {copy.identity.sawOnVideo}
      </SubmitButton>
    </form>
  );
}

function Pay({ lettingId, adult }: { lettingId: string; adult: AdultSeen }) {
  const { pay, firstName } = adult;
  if (pay.leftToOthers) return <p>{copy.pay.leftToOthers}</p>;
  if (pay.papers.length === 0) return <p>{copy.notYet(firstName)}</p>;
  const each = copy.pay.each(pay.papers);
  return (
    <>
      {each ? <p>{each}</p> : null}
      <ul className={styles.papers}>
        {pay.papers.map((paper) => (
          <li key={paper.id} className={styles.paper}>
            {paper.opens ? (
              <a
                className={styles.open}
                href={`/my-homes/${lettingId}/documents/${paper.id}`}
                target="_blank"
                rel="noopener"
              >
                {copy.pay.kind(paper.kind)}
              </a>
            ) : (
              <p className={styles.name}>{copy.pay.kind(paper.kind)}</p>
            )}
            {paperSays(paper.reading) ? <p>{paperSays(paper.reading)}</p> : null}
            {paper.flags.length > 0 || paper.typedIn ? <Worth /> : null}
            {paper.flags.map((flag) => (
              <p key={flag}>{copy.pay.flag(flag, paper.reading)}</p>
            ))}
            {paper.typedIn ? <p>{copy.pay.typedIn(firstName)}</p> : null}
            {paper.stands && paper.flags.length > 0 ? <p>{copy.pay.says(firstName)}</p> : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function Reference({
  lettingId,
  adult,
  hasLandlord,
}: {
  lettingId: string;
  adult: AdultSeen;
  hasLandlord: boolean;
}) {
  const { reference, firstName } = adult;
  const [state, action] = useSend(
    goOnWithout.bind(null, lettingId, reference.checkId),
    copy.failed,
  );
  if (reference.goneWithout) return <p>{copy.reference.without}</p>;
  const from =
    reference.name && reference.is ? copy.reference.from(reference.name, reference.is) : null;
  const doubts = reference.doubts.map((doubt) => <p key={doubt}>{copy.reference.doubt[doubt]}</p>);
  if (reference.said) {
    return (
      <>
        {isWorthChecking.reference(adult) ? <Worth /> : null}
        <p className={styles.name}>{reference.said.short}</p>
        {from ? <p>{from}</p> : null}
        {reference.said.rest ? <p>{reference.said.rest}</p> : null}
        {doubts}
      </>
    );
  }
  return (
    <form action={action} className={styles.adult}>
      <p>{from ? copy.reference.asked(from) : copy.notYet(firstName)}</p>
      {doubts}
      {hasLandlord ? <p>{copy.reference.goOnLine}</p> : null}
      {state.errors?.form ? <FieldError id="go-on">{state.errors.form}</FieldError> : null}
      <SubmitButton variant="secondary" fullWidth>
        {hasLandlord ? copy.reference.agreed : copy.reference.goOn}
      </SubmitButton>
    </form>
  );
}
