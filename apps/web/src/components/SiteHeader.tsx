import React, { useEffect, useState } from 'react';
import type { Route } from '../app/router';

interface SiteHeaderProps {
  route: Route;
  onNavigate: (to: Route) => void;
}

const HOME_SECTIONS = [
  { id: 'premise', label: 'Premise' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'method', label: 'Method' },
  { id: 'underground', label: 'Underground' },
];

export const SiteHeader: React.FC<SiteHeaderProps> = ({ route, onNavigate }) => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [route]);

  const goToSection = (id: string) => {
    setMenuOpen(false);
    if (route !== 'home') {
      onNavigate('home');
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <header
      className={`vy-header${scrolled ? ' is-scrolled' : ''}${route === 'demo' ? ' is-on-dark' : ''}`}
    >
      <div className="vy-header-inner">
        <button
          type="button"
          className="vy-brand"
          onClick={() => {
            if (route === 'home') window.scrollTo({ top: 0, behavior: 'smooth' });
            else onNavigate('home');
          }}
          aria-label="VYORA — go to homepage"
        >
          <svg className="vy-brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <path d="M16 3v16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M16 11c-4.4 0-7-2.6-7.6-6 4.4 0 7.6 2 7.6 6Z" fill="currentColor" opacity=".85" />
            <path d="M16 13.5c4.4 0 7-2.6 7.6-6-4.4 0-7.6 2-7.6 6Z" fill="currentColor" opacity=".55" />
            <path
              d="M16 19c0 4.2-2.4 7.2-6 9M16 19c0 4.6 2.8 7.2 6.4 8.4M16 19v8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity=".7"
            />
          </svg>
          <span className="vy-brand-word">VYORA</span>
        </button>

        <nav className="vy-nav" aria-label="Primary">
          {HOME_SECTIONS.map((s) => (
            <button key={s.id} type="button" className="vy-nav-link" onClick={() => goToSection(s.id)}>
              {s.label}
            </button>
          ))}
          {route !== 'demo' && (
            <button type="button" className="vy-nav-link" onClick={() => onNavigate('demo')}>
              Field demo
            </button>
          )}
        </nav>

        <div className="vy-header-actions">
          <button
            type="button"
            className="vy-btn vy-btn-cta vy-header-cta"
            onClick={() => onNavigate(route === 'demo' ? 'home' : 'demo')}
          >
            {route === 'demo' ? 'Back to story' : 'Open the demo'}
          </button>
          <button
            type="button"
            className="vy-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="vy-mobile-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="vy-menu-toggle-label">{menuOpen ? 'Close' : 'Menu'}</span>
            <span className={`vy-menu-bars${menuOpen ? ' is-open' : ''}`} aria-hidden="true">
              <i />
              <i />
            </span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div id="vy-mobile-menu" className="vy-mobile-menu">
          {HOME_SECTIONS.map((s) => (
            <button key={s.id} type="button" className="vy-mobile-link" onClick={() => goToSection(s.id)}>
              <span className="vy-mobile-index">{String(HOME_SECTIONS.indexOf(s) + 1).padStart(2, '0')}</span>
              {s.label}
            </button>
          ))}
          <button
            type="button"
            className="vy-mobile-link"
            onClick={() => {
              setMenuOpen(false);
              onNavigate('demo');
            }}
          >
            <span className="vy-mobile-index">05</span>
            Field demo
          </button>
        </div>
      )}
    </header>
  );
};
