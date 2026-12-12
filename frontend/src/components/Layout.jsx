import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';

// New page = start at the top (the browser does not do this for client-side navigation).
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function Layout() {
  // On the home page the hero artwork runs underneath the floating header, so the page does not reserve space for it.
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  return (
    <div className={`app${isHome ? ' app--home' : ''} app--forest`}>
      <a className="skip-link" href="#main">Skip to main content</a>
      <ScrollToTop />
      <Navbar />
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
