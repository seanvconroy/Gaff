import { createHmac } from 'node:crypto';
import { z } from 'zod';
import type { SigningProvider } from '@/ports/signing';

/** DocuSeal's servers in the EU: a separate service, with its own account and key. */
export const DOCUSEAL_API = 'https://api.docuseal.eu';
export const DOCUSEAL_FORMS = 'https://docuseal.eu';

const submittersSchema = z.array(
  z.object({
    id: z.number(),
    submission_id: z.number().optional(),
    slug: z.string(),
    external_id: z.string().nullish(),
  }),
);
/** From a template the answer is the signers; from HTML it's the submission that holds them. */
const sentSchema = z.union([
  submittersSchema,
  z.object({ id: z.number(), submitters: submittersSchema }),
]);
const readSchema = z.object({
  status: z.string(),
  combined_document_url: z.string().nullish(),
  documents: z.array(z.object({ url: z.string() })).default([]),
  submitters: z.array(
    z.object({ id: z.number(), status: z.string(), completed_at: z.string().nullish() }),
  ),
});

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * DocuSeal, for signing a lease inside Gaff's own page. Built from its public documentation and
 * not yet run against an account: docs/launch-checklist.md lists what the phone test settles
 * (deleting its copy for good, and fewer signers than an agency's own lease has places for).
 */
export function docuSeal({
  apiKey,
  accountEmail,
  request = fetch,
}: {
  apiKey: string;
  accountEmail: string;
  request?: typeof fetch;
}): SigningProvider {
  const call = async (method: string, path: string, body?: unknown) => {
    const response = await request(`${DOCUSEAL_API}${path}`, {
      method,
      headers: { 'X-Auth-Token': apiKey, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    // What was sent names people: only the step and the status are ever said.
    if (!response.ok) throw new Error(`DocuSeal: ${method} ${path} answered ${response.status}`);
    return response.json() as Promise<unknown>;
  };
  const submission = async (ref: string) =>
    readSchema.parse(await call('GET', `/submissions/${encodeURIComponent(ref)}`));

  return {
    name: 'docuseal',
    async send({ title, words, signers }) {
      const shared = {
        // Every word to a renter or a landlord is Gaff's own.
        send_email: false,
        send_sms: false,
        order: 'preserved',
        submitters: signers.map((signer) => ({
          role: signer.role,
          name: signer.name,
          email: signer.email,
          external_id: signer.id,
          order: signer.turn - 1,
          send_email: false,
          ...('blanks' in words ? { values: words.blanks } : {}),
        })),
      };
      const answer = sentSchema.parse(
        'html' in words
          ? await call('POST', '/submissions/html', {
              ...shared,
              name: title,
              documents: [{ name: title, html: words.html }],
            })
          : await call('POST', '/submissions', { ...shared, template_id: Number(words.template) }),
      );
      const found = Array.isArray(answer) ? answer : answer.submitters;
      const ref = Array.isArray(answer) ? answer[0]?.submission_id : answer.id;
      if (!ref) throw new Error('DocuSeal: no submission in the answer');
      return {
        ref: String(ref),
        signers: signers.map((signer) => {
          const own = found.find((each) => each.external_id === signer.id);
          if (!own) throw new Error('DocuSeal: a signer is missing from the answer');
          return {
            id: signer.id,
            ref: String(own.id),
            form: `${DOCUSEAL_FORMS}/s/${encodeURIComponent(own.slug)}`,
          };
        }),
      };
    },
    async read(ref) {
      return (await submission(ref)).submitters
        .filter((each) => each.status === 'completed' && each.completed_at)
        .map((each) => ({ ref: String(each.id), at: new Date(each.completed_at!) }));
    },
    async sealed({ ref }) {
      const { status, combined_document_url, documents } = await submission(ref);
      const url = combined_document_url ?? documents[0]?.url;
      if (status !== 'completed' || !url) return null;
      // The address is DocuSeal's answer, so only its own servers are ever asked for the file.
      const { protocol, hostname } = new URL(url);
      if (protocol !== 'https:' || !/(^|\.)docuseal\.(eu|com)$/.test(hostname)) {
        throw new Error('DocuSeal: the finished lease is at an address that isn’t its own');
      }
      const file = await request(url, { signal: AbortSignal.timeout(20_000) });
      if (!file.ok) throw new Error(`DocuSeal: the finished lease answered ${file.status}`);
      return Buffer.from(await file.arrayBuffer());
    },
    async close(ref) {
      await call('DELETE', `/submissions/${encodeURIComponent(ref)}`);
    },
    async keepTemplate({ name, pdf }) {
      const answer = await call('POST', '/templates/pdf', {
        name,
        documents: [{ name, file: pdf.toString('base64') }],
      });
      return String(z.object({ id: z.number() }).parse(answer).id);
    },
    placing(template, { email }) {
      const head = base64url({ alg: 'HS256', typ: 'JWT' });
      const body = base64url({
        user_email: accountEmail,
        integration_email: email,
        template_id: Number(template),
      });
      const signature = createHmac('sha256', apiKey).update(`${head}.${body}`).digest('base64url');
      return { token: `${head}.${body}.${signature}` };
    },
  };
}
