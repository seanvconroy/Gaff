/**
 * UX-LG-4 (rule 10): the companies that handle personal details for Gaff. This is Gaff's own
 * record, not a page: the privacy notice and the data processing terms name these companies by
 * kind (Q73, 16 December 2026), and give the list itself to anyone who asks. A test holds the
 * list to the approved vendors, and holds the pages to name every kind of company on it, and to
 * say how a transfer outside the EEA is protected whenever one is.
 *
 * `forListers` marks a sub-processor: a company that handles the details of a lister's renters
 * on Gaff's behalf (GDPR Article 28). Google and Apple are not: each decides for itself what it
 * does with what a person gives it.
 *
 * A vendor is added here when it is approved and before it is switched on, never after.
 */
export type ProviderKind =
  'hosting' | 'messages' | 'ai' | 'identity' | 'address' | 'sign-in' | 'signing' | 'inbox';

/** How the pages name each kind of company. */
export const providerKinds: Record<ProviderKind, string> = {
  hosting: 'hosting and storage providers, who run Gaff’s website and hold its data',
  messages: 'email and text message providers, who send and receive Gaff’s messages',
  ai: 'AI service providers, who run the models behind the AI assistant and don’t use what they receive to train them',
  identity: 'an identity check provider, who runs photo ID checks',
  address: 'an address search provider, who finds an address as a lister types it',
  'sign-in': 'sign-in and map providers, where you choose to sign in with them or use the map',
  signing: 'an e-signature provider, who shows a lease to the people signing it and seals it',
  inbox: 'email providers, where a lister connects the inbox its enquiries arrive in',
};

export interface Provider {
  name: string;
  kinds: readonly ProviderKind[];
  /** What Gaff uses it for. */
  does: string;
  /** Where, and what makes a transfer outside the EEA lawful. */
  where: string;
  forListers: boolean;
}

export const providers: readonly Provider[] = [
  {
    name: 'Vercel',
    kinds: ['hosting'],
    does: 'Runs Gaff’s website and servers',
    where:
      'Servers in Dublin. A US company: the EU–US Data Privacy Framework and standard contractual clauses',
    forListers: true,
  },
  {
    name: 'Supabase',
    kinds: ['hosting'],
    does: 'Holds Gaff’s database and files',
    where:
      'Ireland. A US company: standard contractual clauses for any access from outside the EEA',
    forListers: true,
  },
  {
    name: 'Resend',
    kinds: ['messages'],
    does: 'Sends and receives Gaff’s email',
    where:
      'Sent from Ireland, and stored in the United States under the EU–US Data Privacy Framework',
    forListers: true,
  },
  {
    name: 'Amazon Web Services (Amazon Bedrock)',
    kinds: ['ai'],
    does: 'Runs the AI models behind the assistant, which are Anthropic’s Claude',
    where:
      'The EU. On Gaff’s test copy, Anthropic’s own service in the United States is used instead, under standard contractual clauses',
    forListers: true,
  },
  {
    name: 'Sinch',
    kinds: ['messages'],
    does: 'Sends text messages',
    where: 'The EU',
    forListers: true,
  },
  {
    name: 'Stripe (Stripe Identity)',
    kinds: ['identity'],
    does: 'Runs photo ID checks',
    where:
      'Stripe Payments Europe in Ireland, and the United States under the EU–US Data Privacy Framework',
    forListers: true,
  },
  {
    name: 'DocuSeal',
    kinds: ['signing'],
    does: 'Shows a lease to the people signing it, and seals it once they have',
    where: 'The EU',
    forListers: true,
  },
  {
    name: 'Autoaddress',
    kinds: ['address'],
    does: 'Finds an address as a lister types it',
    where: 'Ireland',
    forListers: false,
  },
  {
    name: 'Google',
    kinds: ['sign-in', 'inbox'],
    does: 'Signing in with Google, the map, and reading enquiries from a Gmail inbox its owner connects',
    where: 'Google Ireland, under its own privacy policy',
    forListers: false,
  },
  {
    name: 'Microsoft',
    kinds: ['inbox'],
    does: 'Reading enquiries from an Outlook inbox its owner connects. The inbox is its owner’s, with Microsoft',
    where: 'Microsoft Ireland Operations, under its owner’s own agreement with Microsoft',
    forListers: false,
  },
  {
    name: 'Apple',
    kinds: ['sign-in'],
    does: 'Signing in with Apple',
    where: 'Apple Distribution International in Ireland, under its own privacy policy',
    forListers: false,
  },
];

/** The kinds of company the given providers are, each once, in the order above. */
export function kindsOf(list: readonly Provider[]): string[] {
  return [...new Set(list.flatMap((provider) => provider.kinds))].map(
    (kind) => providerKinds[kind],
  );
}

/** Whether any of them handles details outside the EEA. */
export const leavesTheEea = (list: readonly Provider[]) =>
  list.some((provider) => /United States|US company/.test(provider.where));
