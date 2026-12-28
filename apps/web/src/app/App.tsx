import React from 'react';
import { useRoute } from './router';
import { HomePage } from './HomePage';
import { DemoPage } from './DemoPage';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { useLanguage } from '../i18n';

export const App: React.FC = () => {
  const { route, navigate } = useRoute();
  const { language } = useLanguage();

  return (
    <div className="vy-shell" data-route={route}>
      <a className="vy-skip" href="#vy-main">
        {language === 'hi' ? 'मुख्य सामग्री पर जाएँ' : 'Skip to content'}
      </a>
      <SiteHeader route={route} onNavigate={navigate} />
      <main id="vy-main" className="vy-main">
        {route === 'demo' ? <DemoPage onNavigate={navigate} /> : <HomePage onNavigate={navigate} />}
      </main>
      <SiteFooter onNavigate={navigate} />
    </div>
  );
};
