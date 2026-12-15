/**
 * UX-LG-4 (rule 10): the companies that handle personal details for Gaff, as the privacy notice
 * and the data processing terms name them. One list, so the two pages can't disagree, and a
 * test holds it to the approved vendors (tests/compliance/legal-pages.test.ts).
 *
 * `forListers` marks a sub-processor: a company that handles the details of a lister's renters
 * on Gaff's behalf (GDPR Article 28). Google and Apple are not: each decides for itself what it
 * does with what a person gives it.
 *
 * A vendor is added here when it is approved and before it is switched on, never after.
 */
export interface Provider {
  name: string;
  /** What Gaff uses it for. */
  does: string;
  /** What it handles. */
  handles: string;
  /** Where, and what makes a transfer outside the EEA lawful. */
  where: string;
  forListers: boolean;
}

export const providers: readonly Provider[] = [
  {
    name: 'Vercel',
    does: 'Runs Gaff’s website and servers',
    handles:
      'Everything sent to and from Gaff, including the network address and browser of each request',
    where:
      'Servers in Dublin. A US company: the EU–US Data Privacy Framework and standard contractual clauses',
    forListers: true,
  },
  {
    name: 'Supabase',
    does: 'Holds Gaff’s database and files',
    handles: 'Everything Gaff stores',
    where:
      'Ireland. A US company: standard contractual clauses for any access from outside the EEA',
    forListers: true,
  },
  {
    name: 'Resend',
    does: 'Sends and receives Gaff’s email',
    handles: 'Email addresses and the messages themselves',
    where:
      'Sent from Ireland, and stored in the United States under the EU–US Data Privacy Framework',
    forListers: true,
  },
  {
    name: 'Amazon Web Services (Amazon Bedrock)',
    does: 'Runs the AI models behind the assistant, which are Anthropic’s Claude',
    handles:
      'The text of a question with names and contact details taken out, and a chosen renter’s work and income documents. Nothing is used to train a model',
    where:
      'The EU. On Gaff’s test copy, Anthropic’s own service in the United States is used instead, under standard contractual clauses',
    forListers: true,
  },
  {
    name: 'Sinch',
    does: 'Sends text messages',
    handles: 'A mobile number and the text sent to it',
    where: 'The EU',
    forListers: true,
  },
  {
    name: 'Stripe (Stripe Identity)',
    does: 'Runs photo ID checks',
    handles:
      'A photo of an ID document and a selfie, which Stripe compares. Gaff receives the result and the name, never the images',
    where:
      'Stripe Payments Europe in Ireland, and the United States under the EU–US Data Privacy Framework',
    forListers: true,
  },
  {
    name: 'Autoaddress',
    does: 'Finds an address as a lister types it',
    handles: 'The address typed',
    where: 'Ireland',
    forListers: false,
  },
  {
    name: 'Google',
    does: 'Signing in with Google, and the map',
    handles:
      'For sign-in: your Google account’s ID, email address and name. For the map: your network address, your browser and the part of the map in view',
    where:
      'Google Ireland. Google decides for itself how it uses what it receives, under its own privacy policy',
    forListers: false,
  },
  {
    name: 'Apple',
    does: 'Signing in with Apple',
    handles: 'Your Apple account’s ID, and your email address and name the first time',
    where: 'Apple Distribution International in Ireland, under its own privacy policy',
    forListers: false,
  },
];
