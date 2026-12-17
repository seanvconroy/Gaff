import { z } from 'zod';
import { counties, lettingFields, normaliseEircode } from './new-letting';

// Suggestions and older drafts may still be missing an Eircode.
export const addressInput = z.object({
  addressLine1: z.string().max(120),
  addressLine2: z.string().max(120).optional(),
  area: z.string().max(80),
  county: z.string().max(40),
  eircode: z.string().max(12).optional(),
});
export type AddressInput = z.infer<typeof addressInput>;

export function confirmAddress(input: AddressInput) {
  const { addressLine1, addressLine2, area, county } = lettingFields();
  const eircode = z
    .string()
    .trim()
    .min(1, 'Enter the property’s Eircode.')
    .transform((value, ctx) => {
      const code = normaliseEircode(value);
      if (code) return code;
      ctx.addIssue({ code: 'custom', message: 'Enter a valid Eircode, like D06 EN29.' });
      return z.NEVER;
    })
    .prefault('');
  return z.object({ addressLine1, addressLine2, area, county, eircode }).safeParse(input);
}

// Only recase provider text, leaving mixed-case names and manually entered text intact.
export function addressCase(value: string) {
  return value.replace(/[\p{L}\p{M}\d]+(?:['’][\p{L}\p{M}]+)*/gu, (word) => {
    if (
      word !== word.toUpperCase() ||
      /^(GPO|ESB|UCD|DCU|UCC|TCD|NUI|IFSC|IDA|D6W|[A-Z]*\d+[A-Z]?)$/.test(word)
    )
      return word;
    return word
      .toLowerCase()
      .replace(/^\p{L}/u, (c) => c.toUpperCase())
      .replace(/^([OD]['’]|Mc)(\p{L})/u, (_, prefix, c) => prefix + c.toUpperCase());
  });
}

export function formattedAddress(a: AddressInput): AddressInput {
  return {
    ...a,
    addressLine1: addressCase(a.addressLine1),
    addressLine2: a.addressLine2 && addressCase(a.addressLine2),
    area: addressCase(a.area),
    eircode: normaliseEircode(a.eircode ?? '') ?? undefined,
  };
}

function countyName(line: string) {
  const name = line.replace(/^(?:county|co\.?)\s+/i, '').toLowerCase();
  return counties.find((c) => c.toLowerCase() === name);
}

// A suggestion contains postal lines, not necessarily a town and county. Never use a
// street or house name as the public area just because it is the last line.
export function suggestedAddress(raw: string[], code?: string | null): AddressInput {
  const eircode = normaliseEircode(code ?? '') ?? undefined;
  const lines = raw.filter((l) => !normaliseEircode(l)).map(addressCase);
  const last = lines.at(-1) ?? '';
  const county = lines.length > 1 ? countyName(last) : undefined;
  const explicitCounty = /^(?:County|Co\.?)\s+/i.test(last);
  if (county) lines.pop();
  let area = '';
  const town = lines.at(-1) ?? '';
  const district = /^Dublin (?:[1-9]|1\d|2[024]|6W)$/i;
  if (lines.length > 1 && district.test(town)) area = lines.pop()!;
  else if (
    county &&
    explicitCounty &&
    lines.length > 1 &&
    !/\d|\b(road|street|avenue|drive|lane|court|terrace|apartment|unit|flat)\b/i.test(town)
  )
    area = lines.pop()!;
  else if (county && !explicitCounty) area = county;
  return {
    addressLine1: lines[0] ?? '',
    addressLine2: lines.slice(1).join(', ') || undefined,
    area,
    county: county ?? (district.test(area) ? 'Dublin' : ''),
    eircode,
  };
}
