import { env } from '@/lib/env';
import type { AiProvider } from '@/ports/ai';
import { fakeAi } from './fake';
import { promptVersions } from './prompts/versions';

let cached: AiProvider | undefined;

/**
 * The one AI provider, for every task (ADR-0017; the live line's Q37): the Claude API on the
 * test copy and in development, Claude on Bedrock in the EU in production (production refuses
 * anything else), and the stand-in for tests. Use it through `runAi` (src/server/ai/usage.ts).
 */
export function aiProvider(): AiProvider {
  if (cached) return cached;
  const config = env();
  switch (config.AI_PROVIDER) {
    case 'anthropic':
      cached = whenCalled('anthropic', config.AI_MODEL, async () => {
        const [{ claudeProvider }, { claudeApiClient }] = await loadClaude();
        return claudeProvider({
          name: 'anthropic',
          client: claudeApiClient(config.ANTHROPIC_API_KEY!),
          model: config.AI_MODEL,
        });
      });
      break;
    case 'bedrock':
      cached = whenCalled('bedrock', config.AI_MODEL, async () => {
        const [{ claudeProvider }, { bedrockClient }] = await loadClaude();
        return claudeProvider({
          name: 'bedrock',
          client: bedrockClient(config.AWS_REGION),
          model: config.AI_MODEL,
        });
      });
      break;
    default:
      cached = fakeAi;
  }
  return cached;
}

const loadClaude = () => Promise.all([import('./claude'), import('./clients')]);

/**
 * Q68: a provider whose code is loaded at its first call, and kept. Claude's client libraries
 * are large, and many pages can reach a use case that might one day call the model (asking to
 * view a home, say) without ever calling it: none of them should load the libraries to be drawn.
 * What a call's record needs before the call (the name, the model, a prompt's version) is known
 * without them.
 */
function whenCalled(
  name: 'anthropic' | 'bedrock',
  model: string,
  load: () => Promise<AiProvider>,
): AiProvider {
  let loading: Promise<AiProvider> | undefined;
  const real = () => (loading ??= load());
  return {
    name,
    model,
    promptVersion: (task) => promptVersions[task],
    draftAnswers: async (request) => (await real()).draftAnswers(request),
    readAdvert: async (request) => (await real()).readAdvert(request),
    readPeopleQuestion: async (request) => (await real()).readPeopleQuestion(request),
    checkWording: async (request) => (await real()).checkWording(request),
    draftDescription: async (request) => (await real()).draftDescription(request),
    readDocument: async (request) => (await real()).readDocument(request),
  };
}

/** Tests swap the provider for a scripted one, then put the configured one back. */
export function setAiProviderForTests(provider: AiProvider | undefined): void {
  cached = provider;
}
