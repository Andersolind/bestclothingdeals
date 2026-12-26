'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useApp } from '../context/AppContext.jsx';
import LiveTicker from './LiveTicker.jsx';
import SiteHeader from './SiteHeader.jsx';
import SiteFooter from './SiteFooter.jsx';
import CompareDock from './CompareDock.jsx';

const CommandPalette = dynamic(() => import('./CommandPalette.jsx'), { ssr: false });

export default function AppShell({ children }) {
  const app = useApp();

  useEffect(() => {
    function onGlobalKeydown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        app.setCommandOpen((open) => !open);
      } else if (e.key === 'Escape' && app.commandOpen) {
        app.setCommandOpen(false);
      }
    }
    window.addEventListener('keydown', onGlobalKeydown);
    return () => window.removeEventListener('keydown', onGlobalKeydown);
  }, [app]);

  return (
    <>
      <a className="vd-skip" href="#contenu">
        {app.t('skipToContent')}
      </a>

      <div className="bb-gate-backdrop" data-gate-backdrop="">
        <LiveTicker />
        <SiteHeader />

        <main id="contenu" tabIndex={-1}>
          {children}
        </main>

        <SiteFooter />
        <CompareDock />
      </div>

      {app.commandOpen && <CommandPalette />}

      {app.toastMessage && (
        <div className="vd-toast" role="status" aria-live="polite">
          {app.toastMessage}
        </div>
      )}
    </>
  );
}
