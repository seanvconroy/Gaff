/** An email received at a Gaff address (R5), from any provider, before it's understood. */
export interface InboundEmail {
  provider: 'resend' | 'mailgun' | 'dev';
  providerMessageId: string;
  recipient: string;
  from: string;
  /**
   * The service that received it checked that the domain it says it's from really sent it (a
   * DKIM or DMARC pass). Never read from the email's own headers, which anyone can write. SPF
   * doesn't count: it fails on any forwarded email. False when the service doesn't say.
   */
  senderProven: boolean;
  replyTo?: string;
  subject: string;
  text: string;
  receivedAt: Date;
}

/** "halcyon-lettings+r7k2m9x4qp@in.gaff.ie" → { slug: "halcyon-lettings", ref: "r7k2m9x4qp" }. */
export function parseGaffAddress(
  address: string,
  inboundDomain: string,
): { slug: string; ref: string | null } | null {
  const match = /^([a-z0-9-]+)(?:\+([a-z0-9]+))?@(.+)$/i.exec(address.trim().toLowerCase());
  if (!match || match[3] !== inboundDomain.toLowerCase()) return null;
  return { slug: match[1]!, ref: match[2] ?? null };
}
