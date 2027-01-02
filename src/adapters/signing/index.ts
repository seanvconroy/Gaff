import { env } from '@/lib/env';
import { plainPdf } from '@/lib/pdf';
import type { SigningProvider } from '@/ports/signing';
import { docuSeal } from './docuseal';

/**
 * Development and the test copy: Gaff's own "Sign as Ana Silva" button is the signature, so
 * there is nothing to read back, and the finished lease is a plain PDF with who signed and when.
 * Production refuses it (src/lib/env.ts).
 */
function standIn(): SigningProvider {
  return {
    name: 'stand_in',
    async send({ id, signers }) {
      return {
        ref: `stand-in-${id}`,
        signers: signers.map((signer) => ({
          id: signer.id,
          ref: `stand-in-${signer.id}`,
          form: null,
        })),
      };
    },
    async read() {
      return null;
    },
    async sealed({ title, sections, signatures }) {
      return plainPdf(title, [...sections, { heading: 'Signed', paragraphs: signatures }]);
    },
    async close() {},
    async keepTemplate() {
      return 'stand-in';
    },
    placing() {
      return null;
    },
  };
}

/** What leases are signed with: DocuSeal, or the stand-in above. */
export function signingProvider(): SigningProvider {
  const config = env();
  return config.SIGNING_PROVIDER === 'docuseal'
    ? docuSeal({ apiKey: config.DOCUSEAL_API_KEY!, accountEmail: config.DOCUSEAL_ACCOUNT_EMAIL! })
    : standIn();
}
