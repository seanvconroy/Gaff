/**
 * The service a lease is signed with. Gaff writes the lease and says who signs and in which
 * order; the service collects the signatures inside Gaff's own page and seals the result. What
 * somebody has signed is only ever read from the service itself, never believed from a webhook
 * or from a page (as with ID checks, ADR-0020). Adapters: DocuSeal, and a stand-in.
 */
export interface SignerToSend {
  /** Gaff's own id for them, and their place on the lease: "Renter 1", "Landlord 2". */
  id: string;
  role: string;
  name: string;
  email: string;
  /** Everybody with the same turn can sign at once, after all those before. */
  turn: number;
}

export interface LeaseToSend {
  id: string;
  title: string;
  /** Gaff's own lease, laid out with a place for each signature; or the agency's, by its
   * reference with the service, and what goes in its blanks. */
  words: { html: string } | { template: string; blanks: Record<string, string> };
  signers: readonly SignerToSend[];
}

export interface SentLease {
  ref: string;
  /** `form`: where the service's form for them opens. Null where Gaff's own button signs. */
  signers: ReadonlyArray<{ id: string; ref: string; form: string | null }>;
}

export interface SealedFrom {
  ref: string;
  title: string;
  sections: ReadonlyArray<{ heading: string; paragraphs: readonly string[] }>;
  /** "Ana Silva signed on 10 February 2027 at 10:04am", in order. */
  signatures: readonly string[];
}

export interface SigningProvider {
  name: 'stand_in' | 'docuseal';
  send(lease: LeaseToSend): Promise<SentLease>;
  /** Who has signed so far, by the service's own references. Null where Gaff itself knows. */
  read(ref: string): Promise<ReadonlyArray<{ ref: string; at: Date }> | null>;
  /** The finished lease as a PDF. Null while the service is still sealing it. */
  sealed(lease: SealedFrom): Promise<Buffer | null>;
  /** Nobody can sign it any more, and the service lets its copy go. */
  close(ref: string): Promise<void>;
  /** An agency's own lease, as it will be filled in: its reference with the service. */
  keepTemplate(file: { name: string; pdf: Buffer }): Promise<string>;
  /** What opens the service's screen for placing its blanks. Null where there's none. */
  placing(template: string, by: { email: string }): { token: string } | null;
}
