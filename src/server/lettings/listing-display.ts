import { sql } from 'drizzle-orm';
import { lettings } from '@/db/schema';

// Redact before projecting a home into public search, metadata or the detail page.
const areaOnly = sql`${lettings.moreFacts} #>> '{listing,street}' = 'false'`;
export const displayLine = sql<string>`case when ${areaOnly} then
 case when ${lettings.propertyType}='studio' then 'Studio' else ${lettings.bedrooms}::text || '-bed ' || ${lettings.propertyType} end
 else ${lettings.addressLine1} end`;
export const displaySecond = sql<
  string | null
>`case when ${areaOnly} then null else ${lettings.addressLine2} end`;
export const displayCode = sql<
  string | null
>`case when ${lettings.moreFacts} ? 'listing' then null else ${lettings.eircode} end`;
