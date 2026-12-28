import React, { useState } from 'react';
import type {
  CropStageId,
  PhotoReference,
  SymptomId,
  WaterContextId,
} from '../../domain/models';
import {
  CROP_STAGE_LABELS,
  SYMPTOM_LABELS,
  WATER_CONTEXT_LABELS,
} from '../../domain/models';
import { generateLocalId } from '../../data/localStore';

export interface NewObservationPayload {
  cropStage: CropStageId;
  symptoms: SymptomId[];
  standingWater: boolean;
  standingWaterHours?: number;
  waterContext: WaterContextId;
  soilTestAvailable: boolean;
  soilTestNotes?: string;
  notes: string;
  photos: PhotoReference[];
}

interface FieldScoutFormProps {
  fieldName: string;
  onSubmitObservation: (payload: NewObservationPayload) => void;
}

const MAX_PHOTO_DATA_URL_CHARS = 350_000;

export const FieldScoutForm: React.FC<FieldScoutFormProps> = ({
  fieldName,
  onSubmitObservation,
}) => {
  const [cropStage, setCropStage] = useState<CropStageId>('V4_V6');
  const [symptoms, setSymptoms] = useState<SymptomId[]>(['lower_leaf_yellowing']);
  const [standingWater, setStandingWater] = useState<boolean>(true);
  const [standingWaterHours, setStandingWaterHours] = useState<string>('24');
  const [waterContext, setWaterContext] = useState<WaterContextId>('heavy_rain_poor_drainage');
  const [soilTestAvailable, setSoilTestAvailable] = useState<boolean>(false);
  const [soilTestNotes, setSoilTestNotes] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [photos, setPhotos] = useState<PhotoReference[]>([]);
  const [photoWarning, setPhotoWarning] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const toggleSymptom = (id: SymptomId) => {
    setSymptoms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handlePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setPhotoWarning('Only image files can be attached as field photo records.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      if (result && result.length > MAX_PHOTO_DATA_URL_CHARS) {
        setPhotoWarning(
          `Attached "${file.name}" metadata only (image exceeded local browser storage preview budget).`,
        );
        setPhotos((prev) => [
          ...prev,
          {
            id: generateLocalId('photo'),
            fileName: file.name,
            mimeType: file.type,
            capturedAt: new Date().toISOString(),
            note: 'Local visual record only; not analyzed by AI and never proof of underground status.',
          },
        ]);
        return;
      }

      setPhotoWarning(null);
      setPhotos((prev) => [
        ...prev,
        {
          id: generateLocalId('photo'),
          fileName: file.name,
          mimeType: file.type,
          previewDataUrl: result,
          capturedAt: new Date().toISOString(),
          note: 'Local visual record only; not analyzed by AI and never proof of underground status.',
        },
      ]);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedHours =
      standingWater && standingWaterHours.trim() !== ''
        ? Number(standingWaterHours)
        : undefined;

    if (
      standingWater &&
      parsedHours !== undefined &&
      (!Number.isFinite(parsedHours) || parsedHours < 0 || parsedHours > 720)
    ) {
      setValidationError('Standing water duration must be between 0 and 720 hours.');
      return;
    }

    if (symptoms.length === 0 && notes.trim().length < 5) {
      setValidationError(
        'Select at least one visible symptom or write a brief field note (5+ chars).',
      );
      return;
    }

    setValidationError(null);
    onSubmitObservation({
      cropStage,
      symptoms,
      standingWater,
      standingWaterHours: parsedHours,
      waterContext,
      soilTestAvailable,
      soilTestNotes: soilTestAvailable ? soilTestNotes.trim() : undefined,
      notes: notes.trim(),
      photos,
    });

    setNotes('');
    setPhotos([]);
    setSavedNotice(
      'Observation saved to browser localStorage. Refreshing the page will keep this record.',
    );
  };

  return (
    <section className="vyora-card vyora-scout-form" aria-labelledby="vyora-scout-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-scout-heading" className="vyora-heading-sm">
            Field Scout Entry
          </h2>
          <p className="vyora-muted-text">
            Recording for <strong>{fieldName}</strong>. Enter only what you actually observed.
          </p>
        </div>
      </div>

      {validationError && (
        <p className="vyora-alert vyora-alert-warn" role="alert">
          {validationError}
        </p>
      )}
      {savedNotice && (
        <p className="vyora-alert vyora-alert-ok" role="status">
          {savedNotice}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="vyora-stack">
        <div className="vyora-form-grid">
          <div className="vyora-field-group">
            <label htmlFor="vyora-crop-stage" className="vyora-label">
              Maize growth stage
            </label>
            <select
              id="vyora-crop-stage"
              className="vyora-input"
              value={cropStage}
              onChange={(e) => setCropStage(e.target.value as CropStageId)}
            >
              {(Object.keys(CROP_STAGE_LABELS) as CropStageId[]).map((stageId) => (
                <option key={stageId} value={stageId}>
                  {CROP_STAGE_LABELS[stageId]}
                </option>
              ))}
            </select>
          </div>

          <div className="vyora-field-group">
            <label htmlFor="vyora-water-context" className="vyora-label">
              Irrigation &amp; moisture context
            </label>
            <select
              id="vyora-water-context"
              className="vyora-input"
              value={waterContext}
              onChange={(e) => setWaterContext(e.target.value as WaterContextId)}
            >
              {(Object.keys(WATER_CONTEXT_LABELS) as WaterContextId[]).map((ctxId) => (
                <option key={ctxId} value={ctxId}>
                  {WATER_CONTEXT_LABELS[ctxId]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="vyora-fieldset">
          <legend className="vyora-label">Visible symptoms observed above ground</legend>
          <div className="vyora-checkbox-grid">
            {(Object.keys(SYMPTOM_LABELS) as SymptomId[]).map((symId) => (
              <label key={symId} className="vyora-checkbox-label">
                <input
                  type="checkbox"
                  checked={symptoms.includes(symId)}
                  onChange={() => toggleSymptom(symId)}
                />
                <span>{SYMPTOM_LABELS[symId]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="vyora-fieldset">
          <legend className="vyora-label">Standing water on field surface?</legend>
          <div className="vyora-inline-options">
            <label className="vyora-radio-label">
              <input
                type="radio"
                name="vyora-standing-water"
                checked={standingWater === true}
                onChange={() => setStandingWater(true)}
              />
              <span>Yes — water standing in furrows / low spots</span>
            </label>
            <label className="vyora-radio-label">
              <input
                type="radio"
                name="vyora-standing-water"
                checked={standingWater === false}
                onChange={() => setStandingWater(false)}
              />
              <span>No standing water</span>
            </label>
          </div>
          {standingWater && (
            <div className="vyora-field-group vyora-mt-sm">
              <label htmlFor="vyora-water-hours" className="vyora-label">
                Approximate hours water has stood (optional)
              </label>
              <input
                id="vyora-water-hours"
                type="number"
                min="0"
                max="720"
                className="vyora-input"
                value={standingWaterHours}
                onChange={(e) => setStandingWaterHours(e.target.value)}
                placeholder="e.g., 24"
              />
            </div>
          )}
        </fieldset>

        <div className="vyora-field-group">
          <label className="vyora-checkbox-label">
            <input
              type="checkbox"
              checked={soilTestAvailable}
              onChange={(e) => setSoilTestAvailable(e.target.checked)}
            />
            <span>I have a measured soil lab test / pH reading for this observation</span>
          </label>
          {soilTestAvailable && (
            <input
              type="text"
              className="vyora-input vyora-mt-sm"
              aria-label="Measured soil test details"
              placeholder="Enter actual measured pH, N, or Zn values"
              value={soilTestNotes}
              onChange={(e) => setSoilTestNotes(e.target.value)}
            />
          )}
        </div>

        <div className="vyora-field-group">
          <label htmlFor="vyora-scout-notes" className="vyora-label">
            Field notes (location in plot, recent fertilizer/rain, root look if dug)
          </label>
          <textarea
            id="vyora-scout-notes"
            rows={3}
            className="vyora-input"
            placeholder="e.g., Yellowing concentrated near eastern bund where rain drained slowly..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="vyora-field-group">
          <label htmlFor="vyora-photo-upload" className="vyora-label">
            Optional field photo (stored locally on this device only)
          </label>
          <input
            id="vyora-photo-upload"
            type="file"
            accept="image/*"
            className="vyora-file-input"
            onChange={handlePhotoChange}
          />
          <p className="vyora-helper-text">
            Photos are kept as local visual records only. VYORA does not run an AI diagnosis model on
            photos, and a leaf photo never proves underground soil or root conditions.
          </p>
          {photoWarning && (
            <p className="vyora-alert vyora-alert-warn" role="status">
              {photoWarning}
            </p>
          )}
          {photos.length > 0 && (
            <ul className="vyora-photo-list">
              {photos.map((photo) => (
                <li key={photo.id} className="vyora-photo-item">
                  {photo.previewDataUrl && (
                    <img
                      src={photo.previewDataUrl}
                      alt={`Local field record: ${photo.fileName}`}
                      className="vyora-photo-thumb"
                    />
                  )}
                  <div>
                    <strong>{photo.fileName}</strong>
                    <p className="vyora-muted-text">{photo.note}</p>
                  </div>
                  <button
                    type="button"
                    className="vyora-btn vyora-btn-ghost"
                    onClick={() =>
                      setPhotos((prev) => prev.filter((item) => item.id !== photo.id))
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="vyora-button-row">
          <button type="submit" className="vyora-btn vyora-btn-primary">
            Save field observation
          </button>
        </div>
      </form>
    </section>
  );
};
