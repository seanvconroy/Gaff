'use client';

import { useEffect, useRef, useState } from 'react';
import { leaseCopy } from '@/copy/lease';
import { Button } from '@/ui/Button';
import { FieldError } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Skeleton, SkeletonGroup } from '@/ui/Skeleton';
import styles from './lease.module.css';

const SCRIPTS = {
  form: 'https://cdn.docuseal.com/js/form.js',
  builder: 'https://cdn.docuseal.com/js/builder.js',
} as const;

/** DocuSeal's own element, loaded once from its one address and only on a signing page. */
function load(src: string): Promise<void> {
  return new Promise((done, failed) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => done();
    script.onerror = () => {
      script.remove();
      failed(new Error('The signing script didn’t load'));
    };
    document.head.append(script);
  });
}

/**
 * DocuSeal inside Gaff's own page: the form somebody signs, or the screen an agency places the
 * blanks of its own lease on. What it says happened is never believed: `onDone` only has Gaff
 * ask DocuSeal itself.
 */
export function DocuSeal({
  kind,
  attributes,
  doneOn,
  onDone,
}: {
  kind: keyof typeof SCRIPTS;
  attributes: Record<string, string>;
  /** The element's event that means it's finished: "completed", or "save". */
  doneOn: string;
  onDone: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'open' | 'blocked'>('loading');
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  const settings = JSON.stringify(attributes);
  useEffect(() => {
    let gone = false;
    const element = document.createElement(`docuseal-${kind}`);
    for (const [name, value] of Object.entries(JSON.parse(settings) as Record<string, string>)) {
      element.setAttribute(`data-${name}`, value);
    }
    element.addEventListener('load', () => setState('open'));
    element.addEventListener(doneOn, () => done.current());
    load(SCRIPTS[kind]).then(
      () => {
        if (!gone) box.current?.append(element);
      },
      () => {
        if (!gone) setState('blocked');
      },
    );
    return () => {
      gone = true;
      element.remove();
    };
  }, [kind, doneOn, settings]);
  if (state === 'blocked') {
    return (
      <div className={formClass}>
        <FieldError id="signing-blocked">{leaseCopy.sign.blocked}</FieldError>
        <Button variant="secondary" fullWidth onClick={() => window.location.reload()}>
          {leaseCopy.sign.again}
        </Button>
      </div>
    );
  }
  return (
    <>
      {state === 'loading' ? (
        <SkeletonGroup label={leaseCopy.sign.opening}>
          <Skeleton shape="photo" />
          <Skeleton shape="control" />
        </SkeletonGroup>
      ) : null}
      <div ref={box} className={styles.frame} />
    </>
  );
}
