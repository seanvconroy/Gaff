'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { leaseCopy } from '@/copy/lease';
import type { LeaseDocument } from '@/copy/templates/lease';
import { Button } from '@/ui/Button';
import { FieldError } from '@/ui/Field';
import { DocuSeal } from './DocuSeal';
import styles from './lease.module.css';
import { ReadLease } from './ReadLease';

const copy = leaseCopy.sign;

/** What pressing "Sign as Ana Silva" came to. */
export type Signed = { problem: string } | { form: string } | { signed: true };

/** The one thing to do with a lease: read it if you like, and sign it. */
export function SignLease({
  name,
  document,
  sign,
  settle,
}: {
  name: string;
  /** Null for an agency's own lease: the signing form holds the whole of it. */
  document: LeaseDocument | null;
  sign: () => Promise<Signed>;
  /** Has Gaff ask the signing service who has signed. */
  settle: () => Promise<void>;
}) {
  const router = useRouter();
  const [form, setForm] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (form) {
    return (
      <DocuSeal
        kind="form"
        doneOn="completed"
        attributes={{
          src: form,
          expand: 'true',
          'allow-typed-signature': 'true',
          'with-title': 'false',
          'with-download-button': 'false',
          'send-copy-email': 'false',
        }}
        onDone={() =>
          start(async () => {
            await settle().catch(() => undefined);
            router.refresh();
          })
        }
      />
    );
  }
  return (
    <div className={styles.sign}>
      {document ? <ReadLease document={document} /> : null}
      {problem ? <FieldError id="sign-problem">{problem}</FieldError> : null}
      <Button
        variant="primary"
        fullWidth
        disabled={busy}
        aria-describedby={problem ? 'sign-problem' : undefined}
        onClick={() =>
          start(async () => {
            setProblem(null);
            const came = await sign().catch((): Signed => ({ problem: leaseCopy.failed }));
            if ('problem' in came) setProblem(came.problem);
            else if ('form' in came) setForm(came.form);
            else router.refresh();
          })
        }
      >
        {busy ? copy.signing : copy.as(name)}
      </Button>
      <p className={styles.foot}>{copy.counts}</p>
    </div>
  );
}
