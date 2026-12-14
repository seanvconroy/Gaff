import type { AiTask } from '@/domain/ai/tasks';
import * as advert from './advert';
import * as answers from './answers';
import * as description from './description';
import * as document from './document';
import * as people from './people';
import * as wording from './wording';

/**
 * Each task's prompt version, logged with every call (P3, P6). On its own, so a call's record
 * can name the version without Claude's client libraries being loaded (Q68).
 */
export const promptVersions: Record<AiTask, string> = {
  answers: answers.version,
  advert: advert.version,
  people: people.version,
  wording: wording.version,
  description: description.version,
  document: document.version,
};
