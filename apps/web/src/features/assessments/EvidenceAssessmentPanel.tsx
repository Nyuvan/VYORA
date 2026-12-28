import React from 'react';
import type {
  EpistemicTag,
  FieldAssessment,
  FieldObservation,
} from '../../domain/models';
import {
  L,
  formatDateTime,
  tagLabel,
  translateBloodText,
  useLanguage,
} from '../../i18n';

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
  const { language } = useLanguage();
  const t = (value: string) => translateBloodText(value, language);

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
              {assessment.engineMode}
            </span>
            {observation.isSample && (
              <span className="vyora-badge vyora-badge-sample">
                {L(language, 'Based on Sample Observation', 'नमूना अवलोकन पर आधारित')}
              </span>
            )}
          </div>
          <h2 id="vyora-assessment-heading" className="vyora-heading-sm">
            {L(language, 'Evidence-based assessment', 'प्रमाण-आधारित मूल्यांकन')}
          </h2>
          <p className="vyora-muted-text">
            {L(language, 'Recorded', 'दर्ज समय')}: {formatDateTime(observation.recordedAt, language)}
          </p>
        </div>
      </div>

      <div className="vyora-guardrail-box" role="note">
        <p>
          <strong>{L(language, 'Investigation triage only:', 'केवल जाँच की दिशा:')}</strong>{' '}
          {L(
            language,
            'Deterministic Blood rules rank investigation targets only. This is not a diagnosis or a calibrated probability.',
            'Blood के तय नियम केवल यह बताते हैं कि पहले किस चीज़ की जाँच करनी चाहिए। यह रोग-निदान या निश्चित संभावना नहीं है।',
          )}
        </p>
        <p>
          <strong>{L(language, 'Input safety boundary:', 'सुरक्षित सीमा:')}</strong>{' '}
          {L(
            language,
            'No pesticide or fertiliser prescription is generated from leaf colour, photo, or incomplete evidence.',
            'पत्ती के रंग, फ़ोटो या अधूरे प्रमाण से कीटनाशक या खाद की सिफ़ारिश नहीं की जाती।',
          )}
        </p>
      </div>

      <div className="vyora-evidence-columns">
        <div className="vyora-evidence-block">
          <h3 className="vyora-heading-xs">
            {L(language, 'Observed & Farmer-Reported', 'देखा गया और किसान द्वारा बताया')}
          </h3>
          <ul className="vyora-evidence-list">
            {assessment.observedAndReported.map((item) => (
              <li key={item.id}>
                <span className={tagClassName(item.tag)}>{tagLabel(item.tag, language)}</span>
                <span>{t(item.text)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="vyora-evidence-block">
          <h3 className="vyora-heading-xs">{L(language, 'Measured Evidence', 'मापा गया प्रमाण')}</h3>
          {assessment.measuredEvidence.length > 0 ? (
            <ul className="vyora-evidence-list">
              {assessment.measuredEvidence.map((item) => (
                <li key={item.id}>
                  <span className={tagClassName(item.tag)}>{tagLabel(item.tag, language)}</span>
                  <span>{t(item.text)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="vyora-muted-text">
              {L(
                language,
                'No measured soil test or lab value has been recorded for this observation yet.',
                'इस अवलोकन के लिए अभी कोई मापी गई मिट्टी जाँच या प्रयोगशाला मान दर्ज नहीं है।',
              )}
            </p>
          )}
        </div>

        <div className="vyora-evidence-block">
          <h3 className="vyora-heading-xs">{L(language, 'Missing Evidence', 'जो प्रमाण नहीं है')}</h3>
          <ul className="vyora-evidence-list">
            {assessment.missingEvidence.map((item) => (
              <li key={item.id}>
                <span className={tagClassName(item.tag)}>{tagLabel(item.tag, language)}</span>
                <span>{t(item.text)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="vyora-hypotheses-section">
        <h3 className="vyora-heading-xs">
          {L(language, 'Plausible Explanations to Investigate', 'जाँचने योग्य संभावित कारण')}
        </h3>
        <div className="vyora-hypothesis-list">
          {assessment.hypotheses.map((hyp) => (
            <article key={hyp.id} className="vyora-hypothesis-card">
              <header className="vyora-hypothesis-header">
                <span className={tagClassName(hyp.tag)}>{tagLabel(hyp.tag, language)}</span>
                <span className="vyora-priority-pill">
                  {hyp.priority === 'Primary investigation'
                    ? L(language, 'Primary investigation', 'पहली जाँच')
                    : hyp.priority === 'Secondary differential'
                      ? L(language, 'Secondary differential', 'दूसरा संभावित कारण')
                      : L(language, 'Watch item', 'नज़र रखें')}
                </span>
              </header>
              <h4 className="vyora-hypothesis-title">{t(hyp.title)}</h4>
              <p className="vyora-hypothesis-rationale">{t(hyp.rationale)}</p>
              <div className="vyora-hypothesis-meta">
                <div>
                  <strong>{L(language, 'Supporting cues:', 'समर्थन करने वाले संकेत:')}</strong>
                  <ul>
                    {hyp.supportingSignals.map((sig) => (
                      <li key={sig}>{t(sig)}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <strong>{L(language, 'Missing / unverified:', 'अनुपस्थित / बिना पुष्टि:')}</strong>
                  <ul>
                    {hyp.contradictingOrMissing.map((miss) => (
                      <li key={miss}>{t(miss)}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="vyora-next-checks">
        <h3 className="vyora-heading-xs">
          {L(language, 'Conservative Next Investigations', 'अगली सुरक्षित जाँचें')}
        </h3>
        <ol className="vyora-ordered-list">
          {assessment.conservativeNextInvestigations.map((step) => (
            <li key={step}>{t(step)}</li>
          ))}
        </ol>
      </div>
    </section>
  );
};
