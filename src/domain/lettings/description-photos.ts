import { z } from 'zod';
import type { Fact } from '@/domain/answers/guardrails';

export const photoLimit = 5;

// Visual observations are restricted to fixed fittings. No text from the image or
// from the vision model can become a writing instruction or a public description.
export const fittings = [
  'kitchen island',
  'fireplace',
  'bay window',
  'skylight',
  'exposed beams',
  'patio doors',
] as const;
export const photoReading = z.strictObject({
  sensitive: z.boolean(),
  observations: z.array(
    z.strictObject({
      photo: z.number().int(),
      feature: z.enum(fittings),
      clear: z.boolean(),
    }),
  ),
});
export type PhotoReading = z.infer<typeof photoReading>;

export function visualFacts(input: unknown, count: number): Fact[] {
  const reading = photoReading.safeParse(input);
  if (!reading.success || reading.data.sensitive || count > photoLimit) return [];
  const seen = new Set<string>();
  const facts: Fact[] = [];
  for (const { photo, feature, clear } of reading.data.observations) {
    if (!clear || photo < 1 || photo > count || seen.has(feature)) continue;
    seen.add(feature);
    facts.push({ id: 'photo:' + fittings.indexOf(feature), text: 'Visible fitting: ' + feature });
    if (facts.length === 2) break;
  }
  return facts;
}
