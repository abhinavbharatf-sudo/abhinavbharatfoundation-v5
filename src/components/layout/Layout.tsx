import { resolveLayoutMode } from '../../lib/config/layoutConfig';
import StandalonePortalLayout from './StandalonePortalLayout';
import FoundationWebsiteLayout from './FoundationWebsiteLayout';

interface LayoutProps {
  children: React.ReactNode;
}

/**
 * Centralized environment-aware layout dispatcher:
 * - Production -> StandalonePortalLayout (Foundation Header & Footer hidden)
 * - Development / Testing / Preview / VITE_LAYOUT_MODE=foundation -> FoundationWebsiteLayout
 */
const Layout = ({ children }: LayoutProps) => {
  const layoutMode = resolveLayoutMode();

  if (layoutMode === 'standalone') {
    return <StandalonePortalLayout>{children}</StandalonePortalLayout>;
  }

  return <FoundationWebsiteLayout>{children}</FoundationWebsiteLayout>;
};

export default Layout;
