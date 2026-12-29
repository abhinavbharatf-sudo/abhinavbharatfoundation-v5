/**
 * Single authoritative source of truth for ABF V5 Supabase project reference IDs.
 *
 * Pure constants with zero runtime or env-loading side effects so both browser
 * configuration (`env.ts`) and security/Node helpers (`turnstileConfig.ts`)
 * share identical canonical IDs without duplication or drift.
 */
export const PRODUCTION_SUPABASE_PROJECT_REF = 'ehqpudikkkedgmsvycks'; // Exact 20-char ABF ENTERPRISES PLATFORM PRODUCTION ref
export const STAGING_SUPABASE_PROJECT_REF = 'vlpschmvotaunsxcunnn'; // Exact 20-char MAHA-AGRI-STAGING ref
