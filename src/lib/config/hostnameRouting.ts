/**
 * Hostname-based portal surface resolution for the unified MAHA-AGRI / ABF SPA.
 *
 * Production surface isolation:
 * - careers.abfindiagov.org   -> 'careers' (CareersHome at /, all /careers/* preserved)
 * - abfindiagov.org           -> 'under_construction' (Under Construction ONLY; Main Portal blocked)
 * - www.abfindiagov.org       -> 'under_construction' (Under Construction ONLY; Main Portal blocked)
 * - partners.abfindiagov.org  -> 'partners' (existing EDBP routing/behavior preserved)
 * - all other hostnames       -> 'default' (local dev / staging / preview behavior preserved)
 *
 * NOTE: api.abfindiagov.org is a separate NestJS backend service and is not served by this SPA.
 */

export type PortalSurface = 'careers' | 'under_construction' | 'partners' | 'default';

export const CAREERS_HOSTNAMES: readonly string[] = ['careers.abfindiagov.org'];
export const UNDER_CONSTRUCTION_HOSTNAMES: readonly string[] = [
  'abfindiagov.org',
  'www.abfindiagov.org',
];
export const PARTNERS_HOSTNAMES: readonly string[] = ['partners.abfindiagov.org'];

export function normalizeHostname(hostname: string | null | undefined): string {
  if (!hostname) return '';
  return hostname.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
}

export function resolvePortalSurface(hostname?: string | null): PortalSurface {
  const raw =
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined' && window.location
        ? window.location.hostname
        : '';

  const normalized = normalizeHostname(raw);
  if (!normalized) return 'default';

  if (CAREERS_HOSTNAMES.includes(normalized)) {
    return 'careers';
  }
  if (UNDER_CONSTRUCTION_HOSTNAMES.includes(normalized)) {
    return 'under_construction';
  }
  if (PARTNERS_HOSTNAMES.includes(normalized)) {
    return 'partners';
  }
  return 'default';
}

export function getSurfaceDocumentTitle(surface: PortalSurface): string | null {
  switch (surface) {
    case 'careers':
      return 'Abhinav Bharat Foundation | Careers & Recruitment Portal';
    case 'under_construction':
      return 'Abhinav Bharat Foundation | Under Construction';
    default:
      return null;
  }
}
