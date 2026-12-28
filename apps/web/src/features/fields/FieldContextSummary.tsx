import React from 'react';
import type { FarmRecord, FieldRecord } from '../../domain/models';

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
  return (
    <section className="vyora-card vyora-context-bar" aria-labelledby="vyora-active-field-title">
      <div className="vyora-context-top">
        <div>
          <div className="vyora-badge-group">
            <span
              className={`vyora-badge ${
                field.isSample ? 'vyora-badge-sample' : 'vyora-badge-local'
              }`}
            >
              {field.isSample ? 'Sample Demo Data' : 'User Local Record'}
            </span>
            <span className="vyora-badge vyora-badge-neutral">
              {field.crop} · {field.season}
            </span>
          </div>
          <h2 id="vyora-active-field-title" className="vyora-heading-md">
            {field.name}
          </h2>
          <p className="vyora-muted-text">
            {farm ? `${farm.name} — ${farm.district}, ${farm.state}` : 'Bihar, India'} ·{' '}
            {field.areaHectares} ha · {observationCount} scout entry(s) saved locally
          </p>
        </div>
      </div>

      <dl className="vyora-context-facts">
        <div className="vyora-fact-item">
          <dt>
            Soil context{' '}
            <span className="vyora-tag vyora-tag-reported">{field.soilDescriptionSource}</span>
          </dt>
          <dd>{field.soilDescription}</dd>
        </div>
        <div className="vyora-fact-item">
          <dt>
            Soil lab / sensor evidence{' '}
            <span
              className={`vyora-tag ${
                field.soilLabAvailable ? 'vyora-tag-measured' : 'vyora-tag-missing'
              }`}
            >
              {field.soilLabAvailable ? 'Measured' : 'Missing'}
            </span>
          </dt>
          <dd>
            {field.soilLabAvailable
              ? field.soilLabSummary || 'Lab report marked present (check observation details).'
              : 'Unavailable — no lab N/Zn/pH report or field sensor connected.'}
          </dd>
        </div>
      </dl>
    </section>
  );
};
