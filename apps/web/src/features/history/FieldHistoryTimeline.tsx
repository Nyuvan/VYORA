import React, { useState } from 'react';
import type {
  FieldHistoryEntry,
  FieldRecord,
  HistoryDiffSummary,
  HistoryEntryKind,
  SymptomId,
} from '../../domain/models';
import { SYMPTOM_LABELS } from '../../domain/models';
import { sortHistoryChronological } from '../../domain/historyDiff';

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
  onAddFollowUp: (payload: NewFollowUpPayload) => void;
}

export const FieldHistoryTimeline: React.FC<FieldHistoryTimelineProps> = ({
  field,
  entries,
  diffSummary,
  onAddFollowUp,
}) => {
  const orderedEntries = sortHistoryChronological(entries);
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<'follow_up' | 'intervention'>('follow_up');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [standingWaterObserved, setStandingWaterObserved] = useState(false);
  const [symptomsObserved, setSymptomsObserved] = useState<SymptomId[]>([
    'lower_leaf_yellowing',
  ]);
  const [actionTaken, setActionTaken] = useState('');
  const [measuredFollowUp, setMeasuredFollowUp] = useState('');
  const [error, setError] = useState<string | null>(null);

  const toggleSymptom = (id: SymptomId) => {
    setSymptomsObserved((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError('Enter a short title for this follow-up or field action.');
      return;
    }
    if (details.trim().length < 5) {
      setError('Describe what was checked or done (5+ characters).');
      return;
    }

    setError(null);
    onAddFollowUp({
      kind,
      title: title.trim(),
      details: details.trim(),
      standingWaterObserved,
      symptomsObserved,
      actionTaken: actionTaken.trim() || undefined,
      measuredFollowUp: measuredFollowUp.trim() || undefined,
    });

    setTitle('');
    setDetails('');
    setActionTaken('');
    setMeasuredFollowUp('');
    setShowForm(false);
  };

  return (
    <section className="vyora-card vyora-history-panel" aria-labelledby="vyora-history-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-history-heading" className="vyora-heading-sm">
            Field History &amp; Follow-Up Log
          </h2>
          <p className="vyora-muted-text">
            Chronological record for <strong>{field.name}</strong>. Separates observed change from
            unverified cause.
          </p>
        </div>
        <button
          type="button"
          className="vyora-btn vyora-btn-secondary"
          onClick={() => setShowForm((prev) => !prev)}
          aria-expanded={showForm}
        >
          {showForm ? 'Close follow-up' : '+ Log follow-up / action'}
        </button>
      </div>

      {diffSummary && (
        <div className="vyora-diff-grid" aria-label="Change and uncertainty summary">
          <div className="vyora-diff-box">
            <h3 className="vyora-heading-xs">What changed</h3>
            <ul>
              {diffSummary.whatChanged.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="vyora-diff-box">
            <h3 className="vyora-heading-xs">What remains unknown</h3>
            <ul>
              {diffSummary.whatRemainsUnknown.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <p className="vyora-alert vyora-alert-neutral vyora-span-full" role="note">
            <strong>Causal boundary:</strong> {diffSummary.causalCaution}
          </p>
        </div>
      )}

      {showForm && (
        <form className="vyora-subform" onSubmit={handleSubmit} noValidate>
          <h3 className="vyora-heading-xs">Record Follow-up or Field Action</h3>

          {error && (
            <p className="vyora-alert vyora-alert-warn" role="alert">
              {error}
            </p>
          )}

          <div className="vyora-form-grid">
            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-kind" className="vyora-label">
                Entry type
              </label>
              <select
                id="vyora-followup-kind"
                className="vyora-input"
                value={kind}
                onChange={(e) => setKind(e.target.value as 'follow_up' | 'intervention')}
              >
                <option value="follow_up">Follow-up observation</option>
                <option value="intervention">Field action / drainage / management</option>
              </select>
            </div>

            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-title" className="vyora-label">
                Summary title
              </label>
              <input
                id="vyora-followup-title"
                type="text"
                className="vyora-input"
                placeholder="e.g., 48h check after opening eastern bund drain"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="vyora-field-group vyora-span-full">
              <label htmlFor="vyora-followup-details" className="vyora-label">
                Observed state &amp; details
              </label>
              <textarea
                id="vyora-followup-details"
                rows={2}
                className="vyora-input"
                placeholder="e.g., Standing water drained from furrows; lower leaf yellowing unchanged on eastern edge."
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
                <span>Standing water is still visible at this check</span>
              </label>
            </div>

            <fieldset className="vyora-fieldset vyora-span-full">
              <legend className="vyora-label">Symptoms currently visible</legend>
              <div className="vyora-checkbox-grid">
                {(Object.keys(SYMPTOM_LABELS) as SymptomId[]).map((symId) => (
                  <label key={symId} className="vyora-checkbox-label">
                    <input
                      type="checkbox"
                      checked={symptomsObserved.includes(symId)}
                      onChange={() => toggleSymptom(symId)}
                    />
                    <span>{SYMPTOM_LABELS[symId]}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-action" className="vyora-label">
                Physical action taken (optional)
              </label>
              <input
                id="vyora-followup-action"
                type="text"
                className="vyora-input"
                placeholder="e.g., Cleared outlet channel; inspected 3 roots"
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
              />
            </div>

            <div className="vyora-field-group">
              <label htmlFor="vyora-followup-measured" className="vyora-label">
                Measured test / count (optional — only if actually measured)
              </label>
              <input
                id="vyora-followup-measured"
                type="text"
                className="vyora-input"
                placeholder="e.g., KVK soil pH 7.9, 2/10 whorls with frass"
                value={measuredFollowUp}
                onChange={(e) => setMeasuredFollowUp(e.target.value)}
              />
            </div>
          </div>

          <div className="vyora-button-row">
            <button type="submit" className="vyora-btn vyora-btn-primary">
              Save follow-up entry
            </button>
          </div>
        </form>
      )}

      <ol className="vyora-timeline">
        {orderedEntries.map((entry) => (
          <li key={entry.id} className="vyora-timeline-item">
            <div className="vyora-timeline-meta">
              <time dateTime={entry.recordedAt}>
                {new Date(entry.recordedAt).toLocaleString()}
              </time>
              <span
                className={`vyora-badge ${
                  entry.isSample ? 'vyora-badge-sample' : 'vyora-badge-local'
                }`}
              >
                {entry.isSample ? 'Sample Demo' : 'Local Entry'}
              </span>
              <span className="vyora-badge vyora-badge-neutral">{entry.kind}</span>
            </div>
            <h3 className="vyora-timeline-title">{entry.title}</h3>
            <p className="vyora-timeline-body">{entry.details}</p>
            {entry.actionTaken && (
              <p className="vyora-timeline-note">
                <strong>Action logged (Farmer-reported):</strong> {entry.actionTaken}
              </p>
            )}
            {entry.measuredFollowUp && (
              <p className="vyora-timeline-note">
                <strong>Measured check:</strong> {entry.measuredFollowUp}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
};
