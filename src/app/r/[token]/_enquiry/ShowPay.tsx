'use client';

import { FileText, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { paperSays, renterChecksCopy } from '@/copy/home-checks';
import { MAX_DOCUMENT_BYTES } from '@/domain/documents/files';
import { amountPeriods } from '@/domain/documents/kinds';
import { type WayToPay, waysToPay } from '@/domain/home-checks/paying';
import type { Paper, Papers } from '@/server/home-checks/papers';
import { Button } from '@/ui/Button';
import { FieldError, SelectField, TextField } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import {
  finishPaperAction,
  othersPayAction,
  paperStandsAction,
  removePaperAction,
  sendPapersAction,
  startPaperAction,
  typeInAction,
} from '../home-check-actions';
import styles from './enquiry.module.css';

const copy = renterChecksCopy.pay;

/** One document on its way: straight to the private store where it can be, or through Gaff. */
async function sendOne(token: string, way: WayToPay, file: File): Promise<string | null> {
  if (file.size === 0) return 'empty';
  if (file.size > MAX_DOCUMENT_BYTES) return 'too_big';
  const started = await startPaperAction(token, { contentType: file.type, bytes: file.size });
  if (started.via === 'none') return started.problem;
  if (started.via === 'store') {
    const { url, method, headers } = started.target;
    const sent = await fetch(url, { method, headers, body: file });
    return sent.ok ? finishPaperAction(token, started.uploadId, way) : 'failed';
  }
  const body = new FormData();
  body.set('way', way);
  body.set('file', file);
  const answer = await fetch(`/r/${token}/proof`, { method: 'POST', body });
  return answer.ok ? ((await answer.json()) as { problem: string | null }).problem : 'failed';
}

/**
 * "Show you can pay the rent": their last three payslips, all at once, or whatever they have
 * instead. Each is read as it lands, and anything to fix is said here, to them, before anyone
 * else sees it. Nobody is asked to explain in words.
 */
export function ShowPay({
  token,
  view,
  name,
  person,
  others,
  first,
}: {
  token: string;
  view: Papers;
  /** The name to look for on each. */
  name: string;
  /** Whoever lets the home: "Aoife". */
  person: string;
  /** "Luís", where somebody else moving in could be paying instead. */
  others: string | null;
  /** This is the page's one thing to do. */
  first: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [way, setWay] = useState<WayToPay>('payslips');
  const [choosing, setChoosing] = useState(false);
  const [going, setGoing] = useState<{ n: number; of: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { papers, isEnough, canAdd } = view;
  const hasAny = papers.length > 0;
  const variant = first ? 'primary' : 'secondary';

  async function add(files: File[]) {
    setProblem(null);
    let wrong: string | null = null;
    for (const [i, file] of files.entries()) {
      setGoing({ n: i + 1, of: files.length });
      wrong = (await sendOne(token, way, file).catch(() => 'failed')) ?? wrong;
      if (wrong === 'link' || wrong === 'full') break;
    }
    setGoing(null);
    setProblem(wrong);
    if (input.current) input.current.value = '';
    router.refresh();
  }

  const reading = going ? (going.of > 1 ? copy.addingOf(going.n, going.of) : copy.adding) : null;
  const unread = papers.some((paper) => paper.kind === 'other_income' && !paper.reading);
  return (
    <>
      {hasAny ? (
        <ul className={styles.people} aria-label={copy.yours}>
          {papers.map((paper) => (
            <PaperRow key={paper.id} token={token} paper={paper} name={name} person={person} />
          ))}
        </ul>
      ) : (
        <p>
          {copy.ask[way]}
          {way === 'support' || way === 'studying' ? ` ${copy.private(person)}` : null}
        </p>
      )}
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept="application/pdf,image/jpeg,image/png"
        aria-label={copy.add}
        onChange={(event) => void add([...(event.target.files ?? [])])}
      />
      {problem ? (
        <FieldError id="pay-problem">{copy.problems[problem] ?? copy.problems.failed!}</FieldError>
      ) : null}
      {hasAny && isEnough && !unread ? (
        <form action={sendPapersAction.bind(null, token)}>
          <SubmitButton variant={variant} fullWidth pendingLabel={copy.sending}>
            {copy.send}
          </SubmitButton>
        </form>
      ) : null}
      {canAdd ? (
        <Button
          variant={hasAny && (isEnough || unread) ? 'quiet' : variant}
          fullWidth
          disabled={going !== null}
          aria-describedby={problem ? 'pay-problem' : undefined}
          onClick={() => input.current?.click()}
        >
          {reading ?? (hasAny ? copy.addMore : way === 'payslips' ? copy.add : copy.addOne)}
        </Button>
      ) : null}
      {hasAny && !isEnough && !unread ? (
        <form action={sendPapersAction.bind(null, token)}>
          <SubmitButton variant="quiet" fullWidth pendingLabel={copy.sending}>
            {copy.sendFewer}
          </SubmitButton>
        </form>
      ) : null}
      {hasAny ? null : (
        <Button
          variant="quiet"
          fullWidth
          aria-haspopup="dialog"
          disabled={going !== null}
          onClick={() => setChoosing(true)}
        >
          {copy.other}
        </Button>
      )}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title={copy.otherTitle}>
        <div className={formClass}>
          {waysToPay
            .filter((each) => each !== way)
            .map((each) => (
              <Button
                key={each}
                variant="secondary"
                fullWidth
                onClick={() => {
                  setWay(each);
                  setChoosing(false);
                }}
              >
                {copy.ways[each]}
              </Button>
            ))}
          {others ? (
            <form action={othersPayAction.bind(null, token)}>
              <SubmitButton variant="secondary" fullWidth>
                {copy.others(others)}
              </SubmitButton>
            </form>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}

/** Some things are settled by adding another or taking one off, not by saying it's right. */
const canStand = (flag: string) => flag !== 'not_read' && flag !== 'same_twice';

function PaperRow({
  token,
  paper,
  name,
  person,
}: {
  token: string;
  paper: Paper;
  name: string;
  person: string;
}) {
  const [typing, setTyping] = useState(false);
  const [state, action] = useSend(typeInAction.bind(null, token, paper.id), copy.problems.failed!);
  const { kind, reading, flags, stands } = paper;
  const isUnread = kind === 'other_income' && reading === null;
  const says = paperSays(reading);
  return (
    <li className={styles.paperRow}>
      <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
      <div className={styles.paperWords}>
        <p className={styles.personName}>{copy.kind(kind)}</p>
        {says ? <p>{says}</p> : null}
        {stands ? (
          <p className={styles.told}>{copy.stood}</p>
        ) : (
          flags.map((flag) => <p key={flag}>{copy.flag(flag, kind, name, person)}</p>)
        )}
        {!stands && flags.length > 0 && flags.every(canStand) ? (
          <form action={paperStandsAction.bind(null, token, paper.id)}>
            <button type="submit" className={styles.change}>
              {copy.stands}
            </button>
          </form>
        ) : null}
        {isUnread ? (
          <button
            type="button"
            className={styles.change}
            aria-haspopup="dialog"
            onClick={() => setTyping(true)}
          >
            {copy.typeIn}
          </button>
        ) : null}
      </div>
      <form action={removePaperAction.bind(null, token, paper.id)}>
        <button type="submit" className={styles.remove} aria-label={copy.remove(kind)}>
          <X size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </form>
      <Sheet open={typing} onClose={() => setTyping(false)} title={copy.typeTitle}>
        <form action={action} className={formClass} noValidate key={state.attempt ?? 0}>
          <TextField
            name="amount"
            label={copy.amount}
            inputMode="decimal"
            defaultValue={state.values?.amount}
            error={state.errors?.amount}
          />
          <SelectField
            name="period"
            label={copy.period}
            defaultValue={state.values?.period}
            options={amountPeriods.map((value) => ({ value, label: copy.periods[value] }))}
            error={state.errors?.period}
          />
          {state.errors?.form ? <FieldError id="type-in">{state.errors.form}</FieldError> : null}
          <SubmitButton fullWidth>{copy.save}</SubmitButton>
        </form>
      </Sheet>
    </li>
  );
}
