import React, { useState } from 'react';
import type {
  FieldHistoryEntry,
  FieldRecord,
  HistoryDiffSummary,
  HistoryEntryKind,
  SymptomId,
} from '../../domain/models';
import { sortHistoryChronological } from '../../domain/historyDiff';
import { L, SYMPTOM_IDS, formatDateTime, symptomLabel, useLanguage } from '../../i18n';

export interface NewFollowUpPayload {
  kind: Extract<HistoryEntryKind, 'follow_up' | 'intervention'>;
  title: string;
  details: string;
  standingWaterObserved: boolean;
  symptomsObserved: SymptomId[];
  actionTaken?: string;
  measuredFollowUp?: string;
}

interface FieldHistoryTimelineProps {
  field: FieldRecord;
  entries: FieldHistoryEntry[];
  diffSummary: HistoryDiffSummary | null;
  onAddFollowUp: (payload: NewFollowUpPayload) => Promise<boolean> | boolean;
}

export const FieldHistoryTimeline: React.FC<FieldHistoryTimelineProps> = ({
  field,
  entries,
  diffSummary,
  onAddFollowUp,
}) => {
  const { language } = useLanguage();
  const orderedEntries = sortHistoryChronological(entries);
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<'follow_up' | 'intervention'>('follow_up');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [standingWaterObserved, setStandingWaterObserved] = useState(false);
  const [symptomsObserved, setSymptomsObserved] = useState<SymptomId[]>(['lower_leaf_yellowing']);
  const [actionTaken, setActionTaken] = useState('');
  const [measuredFollowUp, setMeasuredFollowUp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleSymptom = (id: SymptomId) => {
    setSymptomsObserved((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError(L(language, 'Enter a short title for this follow-up or field action.', 'इस फ़ॉलो-अप या खेत के कार्य के लिए छोटा शीर्षक लिखें।'));
      return;
    }
    if (details.trim().length < 5) {
      setError(L(language, 'Describe what was checked or done (5+ characters).', 'जो देखा या किया गया उसका विवरण लिखें (कम से कम 5 अक्षर)।'));
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const saved = await onAddFollowUp({
        kind,
        title: title.trim(),
        details: details.trim(),
        standingWaterObserved,
        symptomsObserved,
        actionTaken: actionTaken.trim() || undefined,
        measuredFollowUp: measuredFollowUp.trim() || undefined,
      });

      if (!saved) {
        setError(L(language, 'Could not save follow-up to the server. See the error above and retry.', 'फ़ॉलो-अप सर्वर पर सेव नहीं हो सका। ऊपर दी गई त्रुटि देखें और फिर कोशिश करें।'));
        return;
      }

      setTitle('');
      setDetails('');
      setActionTaken('');
      setMeasuredFollowUp('');
      setShowForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const kindLabel = (value: HistoryEntryKind) =>
    value === 'observation'
      ? L(language, 'Observation', 'अवलोकन')
      : value === 'intervention'
        ? L(language, 'Field action', 'खेत का कार्य')
        : L(language, 'Follow-up', 'फ़ॉलो-अप');

  return (
    <section className="vyora-card vyora-history-panel" aria-labelledby="vyora-history-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-history-heading" className="vyora-heading-sm">
            {L(language, 'Field history & follow-up log', 'खेत का इतिहास और फ़ॉलो-अप')}
          </h2>
          <p className="vyora-muted-text">
            {L(language, 'Chronological record for', 'समय-क्रम रिकॉर्ड:')} <strong>{field.name}</strong>.{' '}
            {L(language, 'Separates observed change from unverified cause.', 'देखे गए बदलाव को बिना पुष्टि वाले कारण से अलग रखता है।')}
          </p>
        </div>
        <button
          type="button"
          className="vyora-btn vyora-btn-secondary"
          onClick={() => setShowForm((prev) => !prev)}
          aria-expanded={showForm}
        >
          {showForm ? L(language, 'Close follow-up', 'फ़ॉलो-अप बंद करें') : `+ ${L(language, 'Log follow-up / action', 'फ़ॉलो-अप / कार्य दर्ज करें')}`}
        </button>
      </div>

      {diffSummary && (
        <div className="vyora-diff-grid" aria-label={L(language, 'Change and uncertainty summary', 'बदलाव और अनिश्चितता का सार')}>
          <div className="vyora-diff-box">
            <h3 className="vyora-heading-xs">{L(language, 'What changed', 'क्या बदला')}</h3>
            <ul>
              {diffSummary.whatChanged.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="vyora-diff-box">
            <h3 className="vyora-heading-xs">{L(language, 'What remains unknown', 'क्या अभी भी अनजान है')}</h3>
            <ul>
              {diffSummary.whatRemainsUnknown.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <p className="vyora-alert vyora-alert-neutral vyora-span-full" role="note">
            <strong>{L(language, 'Causal boundary:', 'कारण की सीमा:')}</strong> {diffSummary.causalCaution}
          </p>
        </div>
      )}

      {showForm && (
        <form className="vyora-subform" onSubmit={handleSubmit} noValidate>
          <h3 className="vyora-heading-xs">{L(language, 'Record follow-up or field action', 'फ़ॉलो-अप या खेत का कार्य दर्ज करें')}</h3>

          {error && (
            <p className="vyora-alert vyora-alert-warn" role="alert">
              {error}
            </p>
          )}

          <div className="vyora-form-grid">
            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-kind" className="vyora-label">
                {L(language, 'Entry type', 'प्रविष्टि का प्रकार')}
              </label>
              <select
                id="vyora-followup-kind"
                className="vyora-input"
                value={kind}
                onChange={(e) => setKind(e.target.value as 'follow_up' | 'intervention')}
              >
                <option value="follow_up">{L(language, 'Follow-up observation', 'फ़ॉलो-अप अवलोकन')}</option>
                <option value="intervention">{L(language, 'Field action / drainage / management', 'खेत का कार्य / निकासी / प्रबंधन')}</option>
              </select>
            </div>

            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-title" className="vyora-label">
                {L(language, 'Summary title', 'सारांश शीर्षक')}
              </label>
              <input
                id="vyora-followup-title"
                type="text"
                className="vyora-input"
                placeholder={L(language, 'e.g., 48h check after opening eastern bund drain', 'जैसे, पूर्वी मेंड़ की नाली खोलने के 48 घंटे बाद जाँच')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="vyora-field-group vyora-span-full">
              <label htmlFor="vyora-followup-details" className="vyora-label">
                {L(language, 'Observed state & details', 'देखी गई स्थिति और विवरण')}
              </label>
              <textarea
                id="vyora-followup-details"
                rows={2}
                className="vyora-input"
                placeholder={L(language, 'e.g., Standing water drained from furrows; lower leaf yellowing unchanged on eastern edge.', 'जैसे, नालियों से खड़ा पानी निकल गया; पूर्वी किनारे पर नीचे की पत्तियों का पीलापन वैसा ही है।')}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                required
              />
            </div>

            <div className="vyora-field-group vyora-span-full">
              <label className="vyora-checkbox-label">
                <input
                  type="checkbox"
                  checked={standingWaterObserved}
                  onChange={(e) => setStandingWaterObserved(e.target.checked)}
                />
                <span>{L(language, 'Standing water is still visible at this check', 'इस जाँच में पानी अभी भी खड़ा दिख रहा है')}</span>
              </label>
            </div>

            <fieldset className="vyora-fieldset vyora-span-full">
              <legend className="vyora-label">{L(language, 'Symptoms currently visible', 'अभी दिख रहे लक्षण')}</legend>
              <div className="vyora-checkbox-grid">
                {SYMPTOM_IDS.map((symId) => (
                  <label key={symId} className="vyora-checkbox-label">
                    <input
                      type="checkbox"
                      checked={symptomsObserved.includes(symId)}
                      onChange={() => toggleSymptom(symId)}
                    />
                    <span>{symptomLabel(symId, language)}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-action" className="vyora-label">
                {L(language, 'Physical action taken (optional)', 'किया गया शारीरिक कार्य (वैकल्पिक)')}
              </label>
              <input
                id="vyora-followup-action"
                type="text"
                className="vyora-input"
                placeholder={L(language, 'e.g., Cleared outlet channel; inspected 3 roots', 'जैसे, निकासी नाली साफ़ की; 3 जड़ें देखीं')}
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
              />
            </div>

            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-measured" className="vyora-label">
                {L(language, 'Measured test / count (optional — only if actually measured)', 'मापी गई जाँच / गिनती (वैकल्पिक — केवल असली माप हो तो)')}
              </label>
              <input
                id="vyora-followup-measured"
                type="text"
                className="vyora-input"
                placeholder={L(language, 'e.g., KVK soil pH 7.9, 2/10 whorls with frass', 'जैसे, KVK मिट्टी pH 7.9, 10 में से 2 भीतरी पत्तियों में कीड़े का मल')}
                value={measuredFollowUp}
                onChange={(e) => setMeasuredFollowUp(e.target.value)}
              />
            </div>
          </div>

          <div className="vyora-button-row">
            <button type="submit" className="vyora-btn vyora-btn-primary" disabled={submitting}>
              {submitting ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save follow-up entry', 'फ़ॉलो-अप प्रविष्टि सेव करें')}
            </button>
          </div>
        </form>
      )}

      {orderedEntries.length === 0 ? (
        <p className="vyora-alert vyora-alert-neutral" role="status">
          {L(language, 'No field history entries yet.', 'अभी खेत के इतिहास में कोई प्रविष्टि नहीं है।')}
        </p>
      ) : (
        <ol className="vyora-timeline">
          {orderedEntries.map((entry) => (
            <li key={entry.id} className="vyora-timeline-item">
              <div className="vyora-timeline-meta">
                <time dateTime={entry.recordedAt}>{formatDateTime(entry.recordedAt, language)}</time>
                <span className={`vyora-badge ${entry.isSample ? 'vyora-badge-sample' : 'vyora-badge-local'}`}>
                  {entry.isSample ? L(language, 'Sample Demo', 'नमूना डेमो') : L(language, 'Server Entry', 'सर्वर प्रविष्टि')}
                </span>
                <span className="vyora-badge vyora-badge-neutral">{kindLabel(entry.kind)}</span>
              </div>
              <h3 className="vyora-timeline-title">{entry.title}</h3>
              <p className="vyora-timeline-body">{entry.details}</p>
              {entry.actionTaken && (
                <p className="vyora-timeline-note">
                  <strong>{L(language, 'Action logged (Farmer-reported):', 'दर्ज कार्य (किसान द्वारा बताया):')}</strong> {entry.actionTaken}
                </p>
              )}
              {entry.measuredFollowUp && (
                <p className="vyora-timeline-note">
                  <strong>{L(language, 'Measured check:', 'मापी गई जाँच:')}</strong> {entry.measuredFollowUp}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
