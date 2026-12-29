/**
 * Centralized, build-time environment-aware layout configuration.
 *
 * Security guardrail:
 * - Intentionally does NOT accept browser-controlled query parameters or
 *   localStorage flags to expose development layouts in Production.
 *
 * Layout mapping:
 * - Production build (MODE=production, not staging/development) -> 'standalone'
 *   (hides original Foundation Header & Footer; renders StandalonePortalLayout)
 * - Development / Testing / Staging / Preview -> 'foundation'
 *   (shows preserved original Foundation Header, TopInfoBar & Footer; renders FoundationWebsiteLayout)
 *
 * Future full Foundation website launch:
 * - Set build-time env VITE_LAYOUT_MODE=foundation (or update resolveLayoutMode default)
 *   to re-enable the exact preserved original Header & Footer without redesigning them.
 */

export type LayoutMode = 'standalone' | 'foundation';

export interface LayoutConfigInput {
  mode?: string;
  prod?: boolean;
  appEnv?: string;
  layoutModeOverride?: string;
}

export function resolveLayoutMode(input?: LayoutConfigInput): LayoutMode {
  const metaEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env
      : ({} as Record<string, unknown>);

  const mode = String(input?.mode ?? metaEnv.MODE ?? '').trim().toLowerCase();
  const prod = Boolean(input?.prod ?? metaEnv.PROD ?? mode === 'production');
  const appEnv = String(input?.appEnv ?? metaEnv.VITE_APP_ENV ?? '').trim().toLowerCase();
  const override = String(input?.layoutModeOverride ?? metaEnv.VITE_LAYOUT_MODE ?? '').trim().toLowerCase();

  if (override === 'foundation') return 'foundation';
  if (override === 'standalone') return 'standalone';

  // FINAL APPROVED ARCHITECTURE:
  // Original Foundation Header, TopInfoBar, and Footer remain ACTIVE across
  // Production, Development, Testing, Staging, and Preview.
  // StandalonePortalLayout is archived and intentionally NOT active by default.
  void mode;
  void prod;
  void appEnv;
  return 'foundation';
}

export function isFoundationChromeEnabled(input?: LayoutConfigInput): boolean {
  return resolveLayoutMode(input) === 'foundation';
}
