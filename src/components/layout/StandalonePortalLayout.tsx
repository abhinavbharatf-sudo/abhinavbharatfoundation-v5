import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface StandalonePortalLayoutProps {
  children: React.ReactNode;
}

/**
 * Production layout: renders portal content cleanly without the global
 * Foundation Header, TopInfoBar, or Foundation Footer, and without leaving
 * unused top header spacing.
 */
const StandalonePortalLayout = ({ children }: StandalonePortalLayoutProps) => {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col" data-layout-mode="standalone">
      <main className="flex-grow">{children}</main>
    </div>
  );
};

export default StandalonePortalLayout;
