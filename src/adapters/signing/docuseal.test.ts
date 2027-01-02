import { describe, expect, it } from 'vitest';
import { docuSeal } from './docuseal';

interface Asked {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
  key: string | null;
}

/** DocuSeal as its public documentation has it, with the answers a test gives it. */
function service(answers: Array<{ status?: number; json?: unknown; file?: string }>) {
  const asked: Asked[] = [];
  const request: typeof fetch = async (url, init) => {
    asked.push({
      url: String(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
      key: new Headers(init?.headers).get('X-Auth-Token'),
    });
    const { status = 200, json, file } = answers[asked.length - 1]!;
    return new Response(file ?? JSON.stringify(json), { status });
  };
  return {
    asked,
    signing: docuSeal({ apiKey: 'key', accountEmail: 'team@gaff.example', request }),
  };
}
const signers = [
  { id: 'a', role: 'Renter 1', turn: 1, name: 'Ana Silva', email: 'ana@example.ie' },
  { id: 'b', role: 'Landlord 1', turn: 2, name: 'Declan Roche', email: 'declan@example.ie' },
];
const made = [
  { id: 11, submission_id: 7, slug: 'sA', external_id: 'a' },
  { id: 12, submission_id: 7, slug: 'sB', external_id: 'b' },
];

describe('DocuSeal: signing a lease inside Gaff’s own page', () => {
  it('asks its EU servers, renters first, and never has it write to anyone', async () => {
    const { asked, signing } = service([{ json: { id: 7, submitters: made } }]);
    const sent = await signing.send({ id: 'l', title: 'Lease', words: { html: '<p>' }, signers });
    expect(sent).toEqual({
      ref: '7',
      signers: [
        { id: 'a', ref: '11', form: 'https://docuseal.eu/s/sA' },
        { id: 'b', ref: '12', form: 'https://docuseal.eu/s/sB' },
      ],
    });
    expect(asked[0]).toMatchObject({
      url: 'https://api.docuseal.eu/submissions/html',
      method: 'POST',
      key: 'key',
      body: {
        send_email: false,
        send_sms: false,
        order: 'preserved',
        submitters: [
          { role: 'Renter 1', order: 0, send_email: false },
          { role: 'Landlord 1', order: 1, send_email: false },
        ],
      },
    });
  });

  it('fills the blanks of an agency’s own lease', async () => {
    const { asked, signing } = service([{ json: made }]);
    const words = { template: '31', blanks: { Rent: '€2,150' } };
    expect((await signing.send({ id: 'l', title: 'Lease', words, signers })).ref).toBe('7');
    expect(asked[0]).toMatchObject({
      url: 'https://api.docuseal.eu/submissions',
      body: { template_id: 31, submitters: [{ values: { Rent: '€2,150' } }, {}] },
    });
  });

  it('reads who has signed from the service itself', async () => {
    const at = '2027-01-04T10:00:00.000Z';
    const { signing } = service([
      {
        json: {
          status: 'pending',
          submitters: [
            { id: 11, status: 'completed', completed_at: at },
            { id: 12, status: 'sent', completed_at: null },
          ],
        },
      },
    ]);
    expect(await signing.read('7')).toEqual([{ ref: '11', at: new Date(at) }]);
  });

  it('fetches the sealed lease once it’s finished, and only from DocuSeal', async () => {
    const done = (url: string) => ({
      json: { status: 'completed', combined_document_url: url, submitters: [] },
    });
    const of = { ref: '7', title: 'Lease', sections: [], signatures: [] };
    const { signing } = service([done('https://files.docuseal.eu/x.pdf'), { file: '%PDF-' }]);
    expect((await signing.sealed(of))!.toString()).toBe('%PDF-');
    await expect(
      service([done('https://docuseal.eu.example.com/x.pdf')]).signing.sealed(of),
    ).rejects.toThrow('isn’t its own');
    const early = service([{ json: { status: 'pending', submitters: [] } }]);
    expect(await early.signing.sealed(of)).toBeNull();
  });

  it('says only the step and the status when it fails: never who was signing', async () => {
    const { signing } = service([{ status: 422, json: { error: 'ana@example.ie' } }]);
    const sending = signing.send({ id: 'l', title: 'Lease', words: { html: '' }, signers });
    await expect(sending).rejects.toThrow(/^DocuSeal: POST \/submissions\/html answered 422$/);
  });
});
