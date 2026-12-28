import React from 'react';
import type { FarmRecord, FieldRecord } from '../../domain/models';
import { L, fieldCropLabel, formatDate, seasonLabel, stateLabel, tagLabel, useLanguage } from '../../i18n';

interface FieldContextSummaryProps {
  farm?: FarmRecord;
  field: FieldRecord;
  observationCount: number;
}

export const FieldContextSummary: React.FC<FieldContextSummaryProps> = ({
  farm,
  field,
  observationCount,
}) => {
  const { language } = useLanguage();
  const areaValue = field.areaValue ?? field.areaHectares;
  const areaUnit = field.areaUnit || 'hectare';
  const areaText =
    areaUnit === 'acre'
      ? L(language, `${areaValue} acres`, `${areaValue} एकड़`)
      : L(language, `${areaValue} ha`, `${areaValue} हेक्टेयर`);

  return (
    <section className="vyora-card vyora-context-bar" aria-labelledby="vyora-active-field-title">
      <div className="vyora-context-top">
        <div>
          <div className="vyora-badge-group">
            <span className={`vyora-badge ${field.isSample ? 'vyora-badge-sample' : 'vyora-badge-local'}`}>
              {field.isSample ? L(language, 'Sample Demo Data', 'नमूना डेमो डेटा') : L(language, 'Server Record', 'सर्वर रिकॉर्ड')}
            </span>
            <span className="vyora-badge vyora-badge-neutral">
              {fieldCropLabel(field.crop, language)} · {seasonLabel(field.season, language)}
            </span>
          </div>
          <h2 id="vyora-active-field-title" className="vyora-heading-md">
            {field.name}
          </h2>
          <p className="vyora-muted-text">
            {farm ? `${farm.name} — ${farm.district}, ${stateLabel(farm.state, language)}` : L(language, 'Location not set', 'स्थान दर्ज नहीं')} ·{' '}
            {areaText} · {observationCount}{' '}
            {L(language, 'observation(s) saved on server', 'अवलोकन सर्वर पर सेव')}
            {field.sowingDate
              ? ` · ${L(language, 'Sown', 'बुवाई')} ${formatDate(field.sowingDate, language)}`
              : ''}
          </p>
        </div>
      </div>

      <dl className="vyora-context-facts">
        <div className="vyora-fact-item">
          <dt>
            {L(language, 'Soil context', 'मिट्टी का विवरण')}{' '}
            <span className="vyora-tag vyora-tag-reported">
              {tagLabel(field.soilDescriptionSource, language)}
            </span>
          </dt>
          <dd>{field.soilDescription || L(language, 'Not recorded', 'दर्ज नहीं')}</dd>
        </div>
        <div className="vyora-fact-item">
          <dt>
            {L(language, 'Soil lab / sensor evidence', 'मिट्टी प्रयोगशाला / सेंसर प्रमाण')}{' '}
            <span
              className={`vyora-tag ${
                field.soilLabAvailable ? 'vyora-tag-measured' : 'vyora-tag-missing'
              }`}
            >
              {tagLabel(field.soilLabAvailable ? 'Measured' : 'Missing', language)}
            </span>
          </dt>
          <dd>
            {field.soilLabAvailable
              ? field.soilLabSummary || L(language, 'Lab report marked present (check observation details).', 'प्रयोगशाला रिपोर्ट मौजूद बताई गई (अवलोकन विवरण देखें)।')
              : L(
                  language,
                  'Unavailable — no lab N/Zn/pH report or field sensor connected.',
                  'उपलब्ध नहीं — कोई प्रयोगशाला N/Zn/pH रिपोर्ट या खेत का सेंसर जुड़ा नहीं है।',
                )}
          </dd>
        </div>
      </dl>
    </section>
  );
};
