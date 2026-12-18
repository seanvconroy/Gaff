import { sql } from 'drizzle-orm';
import { lettings } from '@/db/schema';

// Redact before projecting a home into public search, metadata or the detail page.
const areaOnly = sql`(${lettings.moreFacts} ? 'listing' and (${lettings.moreFacts} #>> '{listing,street}') is distinct from 'true')`;
// Older listings that showed their street never consented to a precise public pin.
export const exactPin = sql<boolean>`coalesce(${lettings.moreFacts} @> '{"listing":{"street":true,"exactPin":true}}'::jsonb,false)`;
export const displayLine = sql<string>`case when ${areaOnly} then ${lettings.area}
 when ${lettings.moreFacts} ? 'listing' then concat_ws(', ',${lettings.addressLine1},nullif(${lettings.addressLine2},''))
 else ${lettings.addressLine1} end`;
// Single-line labels for notifications and the dashboard. Keep legacy addresses unchanged.
export const displayTitle = sql<string>`case when ${lettings.moreFacts} ? 'listing' then
 concat_ws(', ', case when not ${areaOnly} then ${displayLine} end, ${lettings.area},
 case when position(lower(${lettings.county}) in lower(${lettings.area})) = 0 then ${lettings.county} end)
 else ${lettings.addressLine1} end`;
export const displaySecond = sql<
  string | null
>`case when ${lettings.moreFacts} ? 'listing' then null else ${lettings.addressLine2} end`;
export const displayCode = sql<
  string | null
>`case when ${lettings.moreFacts} ? 'listing' then null else ${lettings.eircode} end`;
