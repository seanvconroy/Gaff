'use client';

import { SendHorizontal } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { enquiryPageCopy } from '@/copy/enquiry-page';
import styles from './AskSheet.module.css';
import { Button } from './Button';
import { FieldError } from './Field';
import { Sheet } from './Sheet';

const copy = enquiryPageCopy.sheet;

interface Said {
  question: string;
  /** Null while it is being answered. */
  answer: string | null;
}

/**
 * A question about a home, asked and answered like a conversation. It says first that an AI
 * assistant answers. What can't be answered there and then goes to a person, and says so.
 */
export function AskSheet({
  ask,
  startsOpen = false,
}: {
  ask: (question: string) => Promise<{ ok: true; said: string } | { ok: false }>;
  /** The email's own "Ask a question" link opens it. */
  startsOpen?: boolean;
}) {
  const [open, setOpen] = useState(startsOpen);
  const [said, setSaid] = useState<Said[]>([]);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const answering = said.at(-1)?.answer === null;

  useEffect(() => {
    if (said.length > 0) end.current?.scrollIntoView({ block: 'nearest' });
  }, [said]);

  const send = async (question: string) => {
    if (!question.trim() || answering) return;
    setFailed(false);
    setText('');
    setSaid((before) => [...before, { question: question.trim(), answer: null }]);
    const result = await ask(question).catch(() => ({ ok: false as const }));
    if (result.ok) {
      setSaid((all) => [...all.slice(0, -1), { question: question.trim(), answer: result.said }]);
    } else {
      // Nothing typed is lost: it goes back in the box to send again.
      setSaid((all) => all.slice(0, -1));
      setText(question);
      setFailed(true);
    }
  };

  return (
    <>
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {enquiryPageCopy.ask}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={copy.title}
        description={copy.who}
        footer={
          <form
            className={styles.form}
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              void send(text);
            }}
          >
            <input
              className={styles.input}
              aria-label={copy.field}
              aria-invalid={failed || undefined}
              aria-describedby={failed ? 'ask-failed' : undefined}
              placeholder={copy.field}
              name="question"
              autoComplete="off"
              maxLength={500}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <Button type="submit" variant="primary" aria-label={copy.send} disabled={answering}>
              <SendHorizontal size={20} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </form>
        }
      >
        <div className={styles.messages} role="log" aria-label={copy.title}>
          {said.map(({ question, answer }, i) => (
            <div className={styles.turn} key={i}>
              <p className={styles.question}>{question}</p>
              <p className={styles.answer}>
                {answer ?? (
                  <>
                    <span aria-hidden="true">…</span>
                    <span className="visually-hidden">{copy.sending}</span>
                  </>
                )}
              </p>
            </div>
          ))}
          <div ref={end} />
        </div>
        {said.length === 0 && !failed ? (
          <ul className={styles.examples}>
            {copy.examples.map((example) => (
              <li key={example}>
                <button type="button" className={styles.example} onClick={() => void send(example)}>
                  {example}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {failed ? <FieldError id="ask-failed">{copy.failed}</FieldError> : null}
      </Sheet>
    </>
  );
}
