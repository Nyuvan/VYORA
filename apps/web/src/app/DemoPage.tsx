import React from 'react';
import type { Route } from './router';
import { AuthGate } from '../features/auth/AuthGate';
import { VyoraWorkspace } from '../features/demo/VyoraWorkspace';
import { parseVyoraStore } from '../types/storeSchema';
import { L, useLanguage } from '../i18n';

interface DemoPageProps {
  onNavigate: (to: Route) => void;
}

export const DemoPage: React.FC<DemoPageProps> = ({ onNavigate }) => {
  const { language } = useLanguage();
  return (
    <>
      <section className="vy-demo-head">
        <div className="vy-wrap">
          <p className="vy-section-label vy-section-label-light">
            <span>{L(language, 'Field demo', 'खेत डेमो')}</span>{' '}
            {L(language, 'Bihar · Kharif maize', 'बिहार · खरीफ मक्का')}
          </p>
          <h1 className="vy-demo-title">
            {language === 'hi' ? (
              <>नमूना खेत, <em>शुरू से अंत तक।</em></>
            ) : (
              <>The sample plot, <em>end to end.</em></>
            )}
          </h1>
          <p className="vy-demo-lede">
            {L(
              language,
              'The workspace talks to the VYORA API. Observations are validated and assessed by the Blood diagnostic engine, and farms, fields, observations and assessments persist on the server. Sample records created by “Reset sample demo” are labelled as sample data.',
              'यह वर्कस्पेस VYORA API से जुड़ता है। अवलोकन Blood नैदानिक इंजन जाँचता और मूल्यांकित करता है, और खेत, प्लॉट, अवलोकन तथा मूल्यांकन सर्वर पर सेव रहते हैं। “नमूना डेमो रीसेट करें” से बने रिकॉर्ड नमूना डेटा के रूप में चिह्नित होते हैं।',
            )}
          </p>
          <div className="vy-demo-meta">
            <span className="vy-demo-meta-item">
              <span className="vy-tag vy-tag-observed">{L(language, 'Observed', 'देखा गया')}</span>{' '}
              {L(language, 'what a person saw in the field', 'जो व्यक्ति ने खेत में देखा')}
            </span>
            <span className="vy-demo-meta-item">
              <span className="vy-tag vy-tag-farmer-reported">{L(language, 'Farmer-reported', 'किसान द्वारा बताया')}</span>{' '}
              {L(language, 'supplied from memory, unverified', 'याद से बताया, बिना पुष्टि')}
            </span>
            <span className="vy-demo-meta-item">
              <span className="vy-tag vy-tag-inferred">{L(language, 'Inferred', 'अनुमानित')}</span>{' '}
              {L(language, 'a rule’s reasoning, not a diagnosis', 'नियम का अनुमान, रोग-निदान नहीं')}
            </span>
            <span className="vy-demo-meta-item">
              <span className="vy-tag vy-tag-missing">{L(language, 'Missing', 'जानकारी नहीं')}</span>{' '}
              {L(language, 'evidence that would change the answer', 'ऐसा प्रमाण जो उत्तर बदल सकता है')}
            </span>
          </div>
        </div>
      </section>

      <section className="vy-demo-body">
        <div className="vy-wrap">
          <AuthGate>
            {(client, onUnauthorized) => (
              <VyoraWorkspace apiClient={client} onUnauthorized={onUnauthorized} storeParser={parseVyoraStore} />
            )}
          </AuthGate>

          <aside className="vy-demo-footnote" aria-label={L(language, 'About this demo', 'इस डेमो के बारे में')}>
            <div>
              <h2 className="vy-heading-xs">{L(language, 'How the assessment works', 'मूल्यांकन कैसे काम करता है')}</h2>
              <p>
                {L(
                  language,
                  'Deterministic maize rules written for this demo. There is no live AI vision model, no sensor feed and no weather service connected. Priority reflects how strongly the recorded evidence points at an explanation — it is not a calibrated probability.',
                  'इस डेमो के लिए लिखे गए तय नियम। कोई लाइव AI विज़न मॉडल, सेंसर फ़ीड या मौसम सेवा नहीं जुड़ी है। प्राथमिकता बताती है कि दर्ज प्रमाण किसी कारण की ओर कितनी मज़बूती से इशारा करते हैं — यह कोई निश्चित संभावना नहीं है।',
                )}
              </p>
            </div>
            <div>
              <h2 className="vy-heading-xs">{L(language, 'What it will not do', 'यह क्या नहीं करेगा')}</h2>
              <p>
                {L(
                  language,
                  'It will not prescribe fertiliser or pesticide from leaf colour, claim an intervention caused an improvement, or present a leaf photo as proof of soil or root conditions. Those boundaries are enforced in the rules, not just in the wording.',
                  'यह पत्ती के रंग से खाद या कीटनाशक की सिफ़ारिश नहीं करेगा, यह दावा नहीं करेगा कि किसी कार्य से सुधार हुआ, और पत्ती की फ़ोटो को मिट्टी या जड़ों की स्थिति का प्रमाण नहीं बताएगा। ये सीमाएँ केवल शब्दों में नहीं, नियमों में भी लागू हैं।',
                )}
              </p>
            </div>
            <div>
              <h2 className="vy-heading-xs">{L(language, 'Where your data lives', 'आपका डेटा कहाँ रहता है')}</h2>
              <p>
                {L(
                  language,
                  'On the VYORA API server (local JSON store by default, PostgreSQL/Supabase when configured). The browser does not use localStorage as its authoritative database. Field photographs are stored privately on the server (Supabase Storage in production) and downloaded through short-lived signed links; they are visual records only.',
                  'VYORA API सर्वर पर (डिफ़ॉल्ट रूप से लोकल JSON स्टोर, कॉन्फ़िगर होने पर PostgreSQL/Supabase)। ब्राउज़र localStorage को मुख्य डेटाबेस के रूप में नहीं रखता। खेत की फ़ोटो सर्वर पर निजी रूप से संग्रहीत होती हैं (प्रोडक्शन में Supabase Storage) और थोड़ी देर के हस्ताक्षरित लिंक से मिलती हैं; ये केवल दृश्य रिकॉर्ड हैं।',
                )}
              </p>
            </div>
          </aside>

          <p className="vy-demo-back">
            <button type="button" className="vy-text-link" onClick={() => onNavigate('home')}>
              <span aria-hidden="true">←</span> {L(language, 'Back to the story', 'कहानी पर वापस')}
            </button>
          </p>
        </div>
      </section>
    </>
  );
};
