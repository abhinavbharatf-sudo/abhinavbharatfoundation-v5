import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';

interface FoundationWebsiteLayoutProps {
  children: React.ReactNode;
}

/**
 * Development / Testing / Preview / Full-Website layout: renders the exact
 * preserved original Foundation Header (with TopInfoBar) and Footer.
 */
const FoundationWebsiteLayout = ({ children }: FoundationWebsiteLayoutProps) => {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col" data-layout-mode="foundation">
      <Header />
      <main className="flex-grow pt-[128px] md:pt-[156px] lg:pt-[168px]">
        {children}
      </main>
      <Footer />
    </div>
  );
};

export default FoundationWebsiteLayout;
