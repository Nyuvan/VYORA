import React, { useState } from 'react';
import type {
  EpistemicTag,
  FieldObservation,
  RootZoneLayer,
} from '../../domain/models';
import { L, tagLabel, translateBloodText, useLanguage } from '../../i18n';

interface RootZoneCrossSectionProps {
  observation: FieldObservation;
  layers: RootZoneLayer[];
}

function tagClassName(tag: EpistemicTag): string {
  switch (tag) {
    case 'Observed':
      return 'vyora-tag vyora-tag-observed';
    case 'Farmer-reported':
      return 'vyora-tag vyora-tag-reported';
    case 'Measured':
      return 'vyora-tag vyora-tag-measured';
    case 'Inferred':
      return 'vyora-tag vyora-tag-inferred';
    case 'Illustrative':
      return 'vyora-tag vyora-tag-illustrative';
    case 'Missing':
      return 'vyora-tag vyora-tag-missing';
  }
}

export const RootZoneCrossSection: React.FC<RootZoneCrossSectionProps> = ({
  observation,
  layers,
}) => {
  const { language } = useLanguage();
  const [selectedLayerId, setSelectedLayerId] = useState<RootZoneLayer['id']>('topsoil');
  const activeLayer = layers.find((layer) => layer.id === selectedLayerId) ?? layers[0];
  const t = (value: string) => translateBloodText(value, language);

  const hasLowerYellowing = observation.symptoms.includes('lower_leaf_yellowing');
  const hasUpperBanding = observation.symptoms.includes('upper_leaf_banding');

  const handleZoneKeyDown = (
    event: React.KeyboardEvent,
    layerId: RootZoneLayer['id'],
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedLayerId(layerId);
    }
  };

  return (
    <section
      className="vyora-card vyora-underground-panel"
      aria-labelledby="vyora-underground-heading"
    >
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-underground-heading" className="vyora-heading-sm">
            {L(language, 'Root-zone cross-section', 'जड़-क्षेत्र का चित्र')}
          </h2>
          <p className="vyora-muted-text">
            {L(
              language,
              'Select a layer below or in the diagram to inspect what is Measured, Inferred, or Illustrative.',
              'नीचे या चित्र में किसी परत को चुनकर देखें कि क्या मापा गया, अनुमानित है, या केवल उदाहरण है।',
            )}
          </p>
        </div>
      </div>

      <div className="vyora-underground-layout">
        <div className="vyora-underground-svg-wrap">
          <svg
            viewBox="0 0 360 320"
            className="vyora-underground-svg"
            role="img"
            aria-label={L(
              language,
              'Interactive maize canopy and root-zone soil cross-section distinguishing surface observations from illustrative underground roots',
              'मक्का के पौधे और जड़-क्षेत्र की मिट्टी का चित्र, जिसमें सतह के अवलोकन और उदाहरण के जड़ें अलग दिखाई गई हैं',
            )}
          >
            <rect
              x="0"
              y="0"
              width="360"
              height="108"
              fill={selectedLayerId === 'canopy' ? '#f3efe4' : '#f8f5ec'}
              stroke={selectedLayerId === 'canopy' ? '#1c4028' : 'none'}
              strokeWidth="2"
              tabIndex={0}
              role="button"
              aria-label={L(language, 'Inspect Above-ground Canopy and Whorl (Observed)', 'ऊपर का पौधा और भीतरी पत्तियाँ देखें (देखा गया)')}
              onClick={() => setSelectedLayerId('canopy')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'canopy')}
              style={{ cursor: 'pointer' }}
            />
            <path d="M176 108 L176 34" stroke="#1f4d2e" strokeWidth="6" strokeLinecap="round" />
            <path
              d="M176 86 C150 76, 125 84, 108 94"
              fill="none"
              stroke={hasLowerYellowing ? '#b67d2a' : '#2d6a40'}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M176 82 C204 72, 226 80, 244 92"
              fill="none"
              stroke={hasLowerYellowing ? '#b67d2a' : '#2d6a40'}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M176 54 C156 38, 134 40, 122 50"
              fill="none"
              stroke={hasUpperBanding ? '#c9973b' : '#1f4d2e'}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M176 52 C196 36, 218 38, 232 48"
              fill="none"
              stroke={hasUpperBanding ? '#c9973b' : '#1f4d2e'}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <text x="12" y="22" fontSize="11" fontWeight="600" fill="#182a1e">
              {L(language, 'Canopy · Observed / Reported', 'ऊपरी पौधा · देखा / बताया')}
            </text>

            <rect
              x="0"
              y="108"
              width="360"
              height="34"
              fill={
                observation.standingWater
                  ? '#7b9198'
                  : selectedLayerId === 'surface'
                    ? '#8d6e52'
                    : '#7b5f46'
              }
              opacity={observation.standingWater ? 0.85 : 0.9}
              stroke={selectedLayerId === 'surface' ? '#1c4028' : 'none'}
              strokeWidth="2"
              tabIndex={0}
              role="button"
              aria-label={L(language, 'Inspect Soil Surface and Drainage Interface (Farmer-reported)', 'मिट्टी की सतह और निकासी देखें (किसान द्वारा बताया)')}
              onClick={() => setSelectedLayerId('surface')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'surface')}
              style={{ cursor: 'pointer' }}
            />
            {observation.standingWater && (
              <path
                d="M14 122 Q45 117 78 122 T142 122 T206 122 T270 122 T346 122"
                fill="none"
                stroke="#e9f2f4"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
            )}
            <text x="12" y="130" fontSize="11" fontWeight="600" fill="#fdfbf5">
              0–5 cm {L(language, 'Surface', 'सतह')} ·{' '}
              {observation.standingWater
                ? L(language, 'Standing water reported', 'खड़ा पानी बताया गया')
                : L(language, 'Farmer-reported', 'किसान द्वारा बताया')}
            </text>

            <rect
              x="0"
              y="142"
              width="360"
              height="86"
              fill={selectedLayerId === 'topsoil' ? '#5c4430' : '#4f3a29'}
              stroke={selectedLayerId === 'topsoil' ? '#f0e7d5' : 'none'}
              strokeWidth="2"
              tabIndex={0}
              role="button"
              aria-label={L(language, 'Inspect Primary Root and Rhizosphere Zone 5 to 25 cm', 'मुख्य जड़ और जड़-क्षेत्र 5 से 25 सेमी देखें')}
              onClick={() => setSelectedLayerId('topsoil')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'topsoil')}
              style={{ cursor: 'pointer' }}
            />
            <rect
              x="0"
              y="228"
              width="360"
              height="92"
              fill={selectedLayerId === 'subsoil' ? '#3a2b1e' : '#312318'}
              stroke={selectedLayerId === 'subsoil' ? '#f0e7d5' : 'none'}
              strokeWidth="2"
              tabIndex={0}
              role="button"
              aria-label={L(language, 'Inspect Subsurface Profile 25 to 60 cm (Illustrative)', 'नीचे की मिट्टी की परत 25 से 60 सेमी देखें (उदाहरण)')}
              onClick={() => setSelectedLayerId('subsoil')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'subsoil')}
              style={{ cursor: 'pointer' }}
            />

            <g
              fill="none"
              stroke="#d9cbb1"
              strokeLinecap="round"
              strokeDasharray="4 3"
              pointerEvents="none"
            >
              <path d="M176 112 C176 155, 175 215, 176 284" strokeWidth="3" />
              <path d="M176 146 C152 162, 128 182, 108 214" strokeWidth="2.2" />
              <path d="M176 150 C200 166, 224 188, 248 216" strokeWidth="2.2" />
              <path d="M150 170 C138 194, 134 226, 128 264" strokeWidth="1.6" />
              <path d="M204 174 C216 202, 224 234, 232 268" strokeWidth="1.6" />
            </g>

            <text x="12" y="162" fontSize="11" fontWeight="600" fill="#f7f1e3">
              5–25 cm {L(language, 'Root Zone', 'जड़ क्षेत्र')} ·{' '}
              {observation.soilTestAvailable
                ? L(language, 'Measured test noted', 'मापी गई जाँच दर्ज')
                : L(language, 'Inferred / Unmeasured', 'अनुमानित / मापी नहीं गई')}
            </text>
            <text x="12" y="248" fontSize="11" fontWeight="600" fill="#e6dcc8">
              25–60 cm {L(language, 'Subsoil · Illustrative root schematic', 'नीची परत · जड़ों का उदाहरण चित्र')}
            </text>
          </svg>
        </div>

        <div className="vyora-underground-details">
          <div className="vyora-layer-tabs" role="tablist" aria-label={L(language, 'Soil and plant strata', 'मिट्टी और पौधे की परतें')}>
            {layers.map((layer) => (
              <button
                key={layer.id}
                type="button"
                role="tab"
                aria-selected={layer.id === activeLayer.id}
                className={`vyora-layer-tab ${layer.id === activeLayer.id ? 'is-active' : ''}`}
                onClick={() => setSelectedLayerId(layer.id)}
              >
                <span>{t(layer.depthLabel)}</span>
                <span className={tagClassName(layer.tag)}>{tagLabel(layer.tag, language)}</span>
              </button>
            ))}
          </div>

          <div className="vyora-layer-inspector" role="tabpanel">
            <div className="vyora-badge-group">
              <span className={tagClassName(activeLayer.tag)}>{tagLabel(activeLayer.tag, language)}</span>
              <span className="vyora-badge vyora-badge-neutral">{t(activeLayer.depthLabel)}</span>
            </div>
            <h3 className="vyora-heading-xs">{t(activeLayer.label)}</h3>
            <p className="vyora-layer-headline">{t(activeLayer.headline)}</p>
            <p>{t(activeLayer.detail)}</p>
            <p className="vyora-alert vyora-alert-warn" role="note">
              <strong>{L(language, 'Epistemic boundary:', 'प्रमाण की सीमा:')}</strong>{' '}
              {t(activeLayer.epistemicWarning)}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
