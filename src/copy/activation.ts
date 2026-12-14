import type { LeftOut } from '@/domain/search/left-out';
import type { SetupStepCode } from '@/domain/dashboard/setup-checklist';
import type { Portal } from '@/domain/lettings/setup';
import { portals as portalNames } from '@/domain/lettings/setup';

/**
 * The words of the setup checklist and the prompts (section 9 of the UX redesign). The people
 * who read these are letting homes, not renters, but they are written the same way: plain, short,
 * and each says what happens next.
 */

/** "Daft", "Daft and MyHome". */
function portalWords(on: readonly Portal[]): string {
  const names = on.map((portal) => portalNames[portal]);
  return names.length > 1
    ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    : (names[0] ?? 'Daft and MyHome');
}

export const checklistCopy = {
  title: 'Get set up',
  /** Once, the first time Today finds it complete. */
  allSet: 'You’re all set. Anything that needs you shows here.',
  step: (
    code: SetupStepCode,
    who: { ownHome: boolean; portals: readonly Portal[] },
  ): { name: string; why: string; action: string } => {
    switch (code) {
      case 'add_letting':
        return who.ownHome
          ? {
              name: 'Add your home',
              why: 'It takes about ten minutes. Then Gaff answers every enquiry about it.',
              action: 'Add your home',
            }
          : {
              name: 'Add your first letting',
              why: 'It takes about ten minutes. Then Gaff answers every enquiry about it.',
              action: 'Add a letting',
            };
      case 'see_test':
        return {
          name: 'See Gaff answer an enquiry',
          why: 'Send a made-up enquiry and read the reply a renter would get, straight away.',
          action: 'Send a test enquiry',
        };
      case 'forwarding':
        return {
          name: `Send your ${portalWords(who.portals)} enquiries to Gaff`,
          why: 'One rule in your email, about two minutes. Then Gaff answers those too.',
          action: 'Set up forwarding',
        };
      case 'invite_team':
        return {
          name: 'Invite your team',
          why: 'Colleagues see every letting and can cover for each other.',
          action: 'Invite your team',
        };
    }
  },
  /** The list's name for the first step stays the same as it moves on to the test. */
  listName: (code: SetupStepCode, who: { ownHome: boolean; portals: readonly Portal[] }) =>
    checklistCopy.step(code === 'see_test' ? 'add_letting' : code, who).name,
} as const;

/** UX-SR-24: each fact a home can leave out, as a renter asks for it. */
const leftOutWords: Record<LeftOut, string> = {
  outdoor: 'outdoor space',
  appliances: 'a dishwasher',
  parking: 'parking',
  bathrooms: 'a second bathroom',
  furnishing: 'a furnished or an unfurnished home',
  floor: 'the ground floor or a lift',
  broadband: 'fibre broadband',
};

/** "outdoor space, a dishwasher or parking". */
const anyOf = (words: readonly string[]) =>
  words.length <= 1
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;

export const promptCopy = {
  notNow: 'Not now',
  /** Read out with "Not now", so it says which prompt waits. */
  notNowFor: (title: string) => ` (${title})`,
  add_viewing_times: {
    title: 'Add viewing times',
    text: (address: string) =>
      `People have answered about ${address}. Add a time and they book themselves.`,
    action: 'Add viewing times',
  },
  invite_team: {
    title: 'Invite your team',
    text: 'Colleagues see every letting and can cover for each other.',
    action: 'Invite your team',
  },
  stop_checking: {
    title: 'Stop checking every answer?',
    text: 'You’ve sent Gaff’s last 20 answers without a change. Grounded answers could go straight out.',
    action: 'Change this',
  },
  answer_more: {
    title: 'Gaff can answer more if you add a fact',
    text: 'Five or more people have asked the same thing about one home. Add the answer to its facts and Gaff answers it from then on.',
    action: 'Add a fact',
  },
  /** UX-SR-24: a home on Gaff that leaves out facts renters search on. */
  add_home_facts: {
    title: 'Add what this home has',
    text: (leftOut: readonly LeftOut[]) =>
      `Renters who ask for ${anyOf(leftOut.slice(0, 3).map((fact) => leftOutWords[fact]))} see this home after the ones that say so.`,
    action: 'Add what it has',
  },
  /** "It's just me", in the invite flow when it is opened from the checklist. */
  justMe: 'It’s just me',
} as const;
