import React from 'react';
import type { Route } from '../app/router';
import { L, useLanguage } from '../i18n';

interface SiteFooterProps {
  onNavigate: (to: Route) => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate }) => {
  const { language } = useLanguage();
  return (
    <footer className="vy-footer">
      <div className="vy-footer-inner">
        <div className="vy-footer-brand">
          <p className="vy-footer-word">VYORA</p>
          <p className="vy-footer-line">
            {L(language, 'Intelligence beneath the surface.', 'सतह के नीचे की समझ।')}
          </p>
          <p className="vy-footer-note">
            {L(
              language,
              'A first version for a Bihar maize use case. Observations are assessed by the deterministic Blood engine and stored on the VYORA server; photographs are private.',
              'बिहार में मक्के के लिए पहला संस्करण। अवलोकन तय नियमों वाला Blood इंजन मूल्यांकित करता है और VYORA सर्वर पर सेव रहते हैं; फ़ोटो निजी रहती हैं।',
            )}
          </p>
        </div>

        <div className="vy-footer-col">
          <h3 className="vy-footer-head">{L(language, 'What this is', 'यह क्या है')}</h3>
          <ul>
            <li>{L(language, 'Field observation record', 'खेत के अवलोकन का रिकॉर्ड')}</li>
            <li>{L(language, 'Deterministic evidence triage', 'तय नियमों से प्रमाण के आधार पर जाँच की दिशा')}</li>
            <li>{L(language, 'Honest, labelled uncertainty', 'ईमानदारी से चिह्नित अनिश्चितता')}</li>
            <li>{L(language, 'Server-persisted field history', 'सर्वर पर सेव खेत का इतिहास')}</li>
          </ul>
        </div>

        <div className="vy-footer-col">
          <h3 className="vy-footer-head">{L(language, 'What this is not', 'यह क्या नहीं है')}</h3>
          <ul>
            <li>{L(language, 'Not a diagnosis', 'रोग-निदान नहीं')}</li>
            <li>{L(language, 'Not a yield forecast', 'पैदावार का अनुमान नहीं')}</li>
            <li>{L(language, 'Not a fertiliser prescription', 'खाद की सिफ़ारिश नहीं')}</li>
            <li>{L(language, 'Not a live sensor or AI vision system', 'लाइव सेंसर या AI विज़न सिस्टम नहीं')}</li>
          </ul>
        </div>

        <div className="vy-footer-col">
          <h3 className="vy-footer-head">{L(language, 'Go to', 'यहाँ जाएँ')}</h3>
          <ul>
            <li>
              <button type="button" className="vy-footer-link" onClick={() => onNavigate('home')}>
                {L(language, 'The story', 'कहानी')}
              </button>
            </li>
            <li>
              <button type="button" className="vy-footer-link" onClick={() => onNavigate('demo')}>
                {L(language, 'Field demo', 'खेत डेमो')}
              </button>
            </li>
          </ul>
        </div>
      </div>
      <div className="vy-footer-base">
        <span>
          {L(
            language,
            'Sample records labelled · Accounts via Supabase Auth · Private photographs',
            'नमूना रिकॉर्ड चिह्नित · खाते Supabase Auth से · निजी फ़ोटो',
          )}
        </span>
        <span>{L(language, 'Bihar · Kharif maize · v0.1', 'बिहार · खरीफ मक्का · v0.1')}</span>
      </div>
    </footer>
  );
};
