import React from 'react';
import type {
  EpistemicTag,
  FieldAssessment,
  FieldObservation,
} from '../../domain/models';

interface EvidenceAssessmentPanelProps {
  observation: FieldObservation;
  assessment: FieldAssessment;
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

export const EvidenceAssessmentPanel: React.FC<EvidenceAssessmentPanelProps> = ({
  observation,
  assessment,
}) => {
  return (
    <section className="vyora-card vyora-assessment-panel" aria-labelledby="vyora-assessment-heading">
      <div className="vyora-panel-header">
        <div>
          <div className="vyora-badge-group">
            <span
              className="vyora-badge vyora-badge-neutral"
              title={assessment.engineMode}
              aria-label={assessment.engineMode}
            >
              {assessment.engineMode ===
              'Deterministic Bihar Maize Rules v1 (no live AI vision model)'
                ? 'Rules v1 · no live vision AI'
                : assessment.engineMode}
            </span>
            {observation.isSample && (
              <span className="vyora-badge vyora-badge-sample">Based on Sample Observation</span>
            )}
          </div>
          <h2 id="vyora-assessment-heading" className="vyora-heading-sm">
            Evidence-Based Assessment
          </h2>
          <p className="vyora-muted-text">
            Recorded {new Date(observation.recordedAt).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="vyora-guardrail-box" role="note">
        <p>
          <strong>Investigation triage only:</strong> {assessment.priorityDisclaimer}
        </p>
        <p>
          <strong>Input safety boundary:</strong> {assessment.prescriptiveGuardrail}
        </p>
      </div>

      <div className="vyora-evidence-columns">
        <div className="vyora-evidence-block">
          <h3 className="vyora-heading-xs">Observed &amp; Farmer-Reported</h3>
          <ul className="vyora-evidence-list">
            {assessment.observedAndReported.map((item) => (
              <li key={item.id}>
                <span className={tagClassName(item.tag)}>{item.tag}</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="vyora-evidence-block">
          <h3 className="vyora-heading-xs">Measured Evidence</h3>
          <ul className="vyora-evidence-list">
            {assessment.measuredEvidence.map((item) => (
              <li key={item.id}>
                <span className={tagClassName(item.tag)}>{item.tag}</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="vyora-evidence-block">
          <h3 className="vyora-heading-xs">Missing Evidence</h3>
          <ul className="vyora-evidence-list">
            {assessment.missingEvidence.map((item) => (
              <li key={item.id}>
                <span className={tagClassName(item.tag)}>{item.tag}</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="vyora-hypotheses-section">
        <h3 className="vyora-heading-xs">Plausible Explanations to Investigate</h3>
        <div className="vyora-hypothesis-list">
          {assessment.hypotheses.map((hyp) => (
            <article key={hyp.id} className="vyora-hypothesis-card">
              <header className="vyora-hypothesis-header">
                <span className={tagClassName(hyp.tag)}>{hyp.tag}</span>
                <span className="vyora-priority-pill">{hyp.priority}</span>
              </header>
              <h4 className="vyora-hypothesis-title">{hyp.title}</h4>
              <p className="vyora-hypothesis-rationale">{hyp.rationale}</p>
              <div className="vyora-hypothesis-meta">
                <div>
                  <strong>Supporting cues:</strong>
                  <ul>
                    {hyp.supportingSignals.map((sig) => (
                      <li key={sig}>{sig}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <strong>Missing / unverified:</strong>
                  <ul>
                    {hyp.contradictingOrMissing.map((miss) => (
                      <li key={miss}>{miss}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="vyora-next-checks">
        <h3 className="vyora-heading-xs">Conservative Next Investigations</h3>
        <ol className="vyora-ordered-list">
          {assessment.conservativeNextInvestigations.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
    </section>
  );
};
