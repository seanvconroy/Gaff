'use client';

import { FileText } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';
import { Button } from './Button';
import { FieldError } from './Field';
import styles from './FileSlot.module.css';

/**
 * A place for one file that has a name of its own (a BER certificate): "Add" until it's there,
 * then its name opens it, and it can be changed or removed. It is sent as soon as it's chosen,
 * like a photo, so nothing waits for the form round it.
 */
export function FileSlot({
  name,
  label,
  hint,
  href,
  most,
  tooBig,
  failed,
  add,
  remove,
}: {
  name: string;
  label: string;
  hint?: string;
  /** Where the file opens, once there is one. */
  href: string | null;
  /** The largest file, in bytes, and what to say about one that's larger. */
  most: number;
  tooBig: string;
  failed: string;
  /** Sends the file, in a form's `file` field. Null, or what was wrong with it. */
  add: (data: FormData) => Promise<string | null>;
  /** Left out where a file can be changed but not taken away. */
  remove?: () => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (work: () => Promise<string | null>) =>
    start(async () => {
      setProblem(await work().catch(() => failed));
    });
  return (
    <div className={styles.slot}>
      <div className={styles.row}>
        <p className={styles.label}>
          {href ? (
            <a href={href} target="_blank" rel="noopener">
              <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
              {label}
            </a>
          ) : (
            label
          )}
        </p>
        <input
          ref={input}
          type="file"
          hidden
          aria-label={label}
          accept="application/pdf,image/jpeg,image/png"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (file.size > most) return setProblem(tooBig);
            const data = new FormData();
            data.set('file', file);
            run(() => add(data));
          }}
        />
        <div className={styles.buttons}>
          {href && remove ? (
            <Button
              variant="quiet"
              disabled={busy}
              aria-label={`Remove ${label}`}
              onClick={() => run(() => remove().then(() => null))}
            >
              Remove
            </Button>
          ) : null}
          <Button
            variant="secondary"
            disabled={busy}
            aria-label={`${href ? 'Change' : 'Add'} ${label}`}
            aria-describedby={problem ? `${name}-error` : undefined}
            onClick={() => input.current?.click()}
          >
            {busy ? 'Adding…' : href ? 'Change' : 'Add'}
          </Button>
        </div>
      </div>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      {problem ? <FieldError id={`${name}-error`}>{problem}</FieldError> : null}
    </div>
  );
}
