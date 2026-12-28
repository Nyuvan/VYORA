import React, { useState } from 'react';
import type {
  CropStageId,
  SymptomId,
  WaterContextId,
} from '../../domain/models';
import { generateLocalId } from '../../data/localStore';
import {
  CROP_STAGE_IDS,
  L,
  SYMPTOM_IDS,
  WATER_CONTEXT_IDS,
  cropStageLabel,
  symptomLabel,
  useLanguage,
  waterContextLabel,
} from '../../i18n';

export interface NewObservationPayload {
  cropStage: CropStageId;
  symptoms: SymptomId[];
  standingWater: boolean;
  standingWaterHours?: number;
  waterContext: WaterContextId;
  soilTestAvailable: boolean;
  soilTestNotes?: string;
  notes: string;
  photoFiles: File[];
}

interface FieldScoutFormProps {
  fieldName: string;
  onSubmitObservation: (payload: NewObservationPayload) => Promise<boolean> | boolean;
}

interface AttachedPhoto {
  id: string;
  file: File;
  previewUrl?: string;
  fileName: string;
  mimeType: string;
  capturedAt: string;
}

const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const FieldScoutForm: React.FC<FieldScoutFormProps> = ({
  fieldName,
  onSubmitObservation,
}) => {
  const { language } = useLanguage();
  const [cropStage, setCropStage] = useState<CropStageId>('V4_V6');
  const [symptoms, setSymptoms] = useState<SymptomId[]>(['lower_leaf_yellowing']);
  const [standingWater, setStandingWater] = useState<boolean>(true);
  const [standingWaterHours, setStandingWaterHours] = useState<string>('24');
  const [waterContext, setWaterContext] = useState<WaterContextId>('heavy_rain_poor_drainage');
  const [soilTestAvailable, setSoilTestAvailable] = useState<boolean>(false);
  const [soilTestNotes, setSoilTestNotes] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [photos, setPhotos] = useState<AttachedPhoto[]>([]);
  const [photoWarning, setPhotoWarning] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleSymptom = (id: SymptomId) => {
    setSymptoms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handlePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    const warnings: string[] = [];
    const next = [...photos];
    for (const file of files) {
      if (next.length >= MAX_PHOTOS) {
        warnings.push(
          L(language, `You can attach at most ${MAX_PHOTOS} photos per observation.`, `प्रति अवलोकन अधिकतम ${MAX_PHOTOS} फ़ोटो लगा सकते हैं।`),
        );
        break;
      }
      const type = (file.type || '').toLowerCase();
      if (!ALLOWED_PHOTO_TYPES.includes(type)) {
        warnings.push(
          L(
            language,
            `"${file.name}" skipped: only JPEG, PNG, or WebP images are accepted.`,
            `"${file.name}" छोड़ी गई: केवल JPEG, PNG या WebP चित्र स्वीकार्य हैं।`,
          ),
        );
        continue;
      }
      if (file.size === 0) {
        warnings.push(L(language, `"${file.name}" skipped: file is empty.`, `"${file.name}" छोड़ी गई: फ़ाइल खाली है।`));
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        warnings.push(L(language, `"${file.name}" skipped: file exceeds 5 MB.`, `"${file.name}" छोड़ी गई: फ़ाइल 5 MB से बड़ी है।`));
        continue;
      }
      next.push({
        id: generateLocalId('photo'),
        file,
        previewUrl: typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : undefined,
        fileName: file.name,
        mimeType: type,
        capturedAt: new Date().toISOString(),
      });
    }
    setPhotos(next);
    setPhotoWarning(warnings.length > 0 ? warnings.join(' ') : null);
  };

  const removePhoto = (photo: AttachedPhoto) => {
    if (photo.previewUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
      URL.revokeObjectURL(photo.previewUrl);
    }
    setPhotos((prev) => prev.filter((item) => item.id !== photo.id));
  };

  const handleSubmit = async (event: React.FormEvent) => {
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
      setValidationError(
        L(language, 'Standing water duration must be between 0 and 720 hours.', 'खड़े पानी की अवधि 0 से 720 घंटे के बीच लिखें।'),
      );
      return;
    }

    if (symptoms.length === 0 && notes.trim().length < 5) {
      setValidationError(
        L(
          language,
          'Select at least one visible symptom or write a brief field note (5+ characters).',
          'कम से कम एक दिखने वाला लक्षण चुनें या खेत का छोटा विवरण लिखें (कम से कम 5 अक्षर)।',
        ),
      );
      return;
    }

    setValidationError(null);
    setSavedNotice(null);
    setSubmitting(true);
    try {
      const saved = await onSubmitObservation({
        cropStage,
        symptoms,
        standingWater,
        standingWaterHours: parsedHours,
        waterContext,
        soilTestAvailable,
        soilTestNotes: soilTestAvailable ? soilTestNotes.trim() : undefined,
        notes: notes.trim(),
        photoFiles: photos.map((photo) => photo.file),
      });

      if (!saved) {
        setSavedNotice(null);
        return;
      }

      for (const photo of photos) {
        if (photo.previewUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
          URL.revokeObjectURL(photo.previewUrl);
        }
      }
      setNotes('');
      setPhotos([]);
      setPhotoWarning(null);
      setSavedNotice(
        L(
          language,
          'Observation saved to the VYORA server and assessed by Blood. Refreshing the page will keep this record.',
          'अवलोकन VYORA सर्वर पर सेव हो गया और Blood द्वारा मूल्यांकित हुआ। पेज रीफ़्रेश करने पर यह रिकॉर्ड बना रहेगा।',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="vyora-card vyora-scout-form" aria-labelledby="vyora-scout-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-scout-heading" className="vyora-heading-sm">
            {L(language, 'Field observation', 'खेत का अवलोकन')}
          </h2>
          <p className="vyora-muted-text">
            {L(language, 'Recording for', 'रिकॉर्ड हो रहा है:')} <strong>{fieldName}</strong>.{' '}
            {L(language, 'Enter only what you actually observed.', 'केवल वही लिखें जो आपने वास्तव में देखा।')}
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
              {L(language, 'Maize growth stage', 'मक्का की वृद्धि अवस्था')}
            </label>
            <select
              id="vyora-crop-stage"
              className="vyora-input"
              value={cropStage}
              onChange={(e) => setCropStage(e.target.value as CropStageId)}
            >
              {CROP_STAGE_IDS.map((stageId) => (
                <option key={stageId} value={stageId}>
                  {cropStageLabel(stageId, language)}
                </option>
              ))}
            </select>
          </div>

          <div className="vyora-field-group">
            <label htmlFor="vyora-water-context" className="vyora-label">
              {L(language, 'Irrigation & moisture context', 'सिंचाई और नमी की स्थिति')}
            </label>
            <select
              id="vyora-water-context"
              className="vyora-input"
              value={waterContext}
              onChange={(e) => setWaterContext(e.target.value as WaterContextId)}
            >
              {WATER_CONTEXT_IDS.map((ctxId) => (
                <option key={ctxId} value={ctxId}>
                  {waterContextLabel(ctxId, language)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="vyora-fieldset">
          <legend className="vyora-label">
            {L(language, 'Visible symptoms observed above ground', 'ज़मीन के ऊपर दिखे लक्षण')}
          </legend>
          <div className="vyora-checkbox-grid">
            {SYMPTOM_IDS.map((symId) => (
              <label key={symId} className="vyora-checkbox-label">
                <input
                  type="checkbox"
                  checked={symptoms.includes(symId)}
                  onChange={() => toggleSymptom(symId)}
                />
                <span>{symptomLabel(symId, language)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="vyora-fieldset">
          <legend className="vyora-label">
            {L(language, 'Standing water on field surface?', 'खेत की सतह पर पानी खड़ा है?')}
          </legend>
          <div className="vyora-inline-options">
            <label className="vyora-radio-label">
              <input
                type="radio"
                name="vyora-standing-water"
                checked={standingWater === true}
                onChange={() => setStandingWater(true)}
              />
              <span>
                {L(language, 'Yes — water standing in furrows / low spots', 'हाँ — नालियों / निचली जगहों पर पानी खड़ा है')}
              </span>
            </label>
            <label className="vyora-radio-label">
              <input
                type="radio"
                name="vyora-standing-water"
                checked={standingWater === false}
                onChange={() => setStandingWater(false)}
              />
              <span>{L(language, 'No standing water', 'कोई खड़ा पानी नहीं')}</span>
            </label>
          </div>
          {standingWater && (
            <div className="vyora-field-group vyora-mt-sm">
              <label htmlFor="vyora-water-hours" className="vyora-label">
                {L(language, 'Approximate hours water has stood (optional)', 'पानी कितने घंटे खड़ा रहा — अनुमान (वैकल्पिक)')}
              </label>
              <input
                id="vyora-water-hours"
                type="number"
                min="0"
                max="720"
                className="vyora-input"
                value={standingWaterHours}
                onChange={(e) => setStandingWaterHours(e.target.value)}
                placeholder={L(language, 'e.g., 24', 'जैसे, 24')}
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
            <span>
              {L(
                language,
                'I have a measured soil lab test / pH reading for this observation',
                'इस अवलोकन के लिए मिट्टी की प्रयोगशाला रिपोर्ट / pH माप उपलब्ध है',
              )}
            </span>
          </label>
          {soilTestAvailable && (
            <input
              type="text"
              className="vyora-input vyora-mt-sm"
              aria-label={L(language, 'Measured soil test details', 'मापी गई मिट्टी जाँच का विवरण')}
              placeholder={L(language, 'Enter actual measured pH, N, or Zn values', 'असली मापे गए pH, N या Zn मान लिखें')}
              value={soilTestNotes}
              onChange={(e) => setSoilTestNotes(e.target.value)}
            />
          )}
        </div>

        <div className="vyora-field-group">
          <label htmlFor="vyora-scout-notes" className="vyora-label">
            {L(
              language,
              'Field notes (location in plot, recent fertilizer/rain, root look if dug)',
              'खेत का विवरण (प्लॉट में जगह, हाल की खाद/बारिश, खोदकर देखी जड़ें)',
            )}
          </label>
          <textarea
            id="vyora-scout-notes"
            rows={3}
            className="vyora-input"
            placeholder={L(
              language,
              'e.g., Yellowing concentrated near eastern bund where rain drained slowly...',
              'जैसे, पूर्वी मेंड़ के पास पीलापन ज़्यादा है, जहाँ बारिश का पानी धीरे निकला...',
            )}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="vyora-field-group">
          <label htmlFor="vyora-photo-upload" className="vyora-label">
            {L(
              language,
              'Optional field photographs (JPEG, PNG, or WebP, up to 5 MB each, stored privately)',
              'वैकल्पिक खेत की फ़ोटो (JPEG, PNG या WebP, हर एक 5 MB तक, निजी रूप से संग्रहीत)',
            )}
          </label>
          <input
            id="vyora-photo-upload"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="vyora-file-input"
            onChange={handlePhotoChange}
          />
          <p className="vyora-helper-text">
            {L(
              language,
              'Photographs are uploaded to private VYORA storage after the observation is saved. They are visual records only: VYORA does not run an AI diagnosis model on photos, and a leaf photo never proves underground soil or root conditions.',
              'अवलोकन सेव होने के बाद फ़ोटो निजी VYORA स्टोरेज में अपलोड होती हैं। ये केवल दृश्य रिकॉर्ड हैं: VYORA फ़ोटो पर AI निदान नहीं चलाता, और पत्ती की फ़ोटो ज़मीन के नीचे की मिट्टी या जड़ों की स्थिति का प्रमाण नहीं है।',
            )}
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
                  {photo.previewUrl && (
                    <img
                      src={photo.previewUrl}
                      alt={L(language, `Selected field photograph: ${photo.fileName}`, `चुनी गई खेत की फ़ोटो: ${photo.fileName}`)}
                      className="vyora-photo-thumb"
                    />
                  )}
                  <div>
                    <strong>{photo.fileName}</strong>
                    <p className="vyora-muted-text">
                      {L(
                        language,
                        'Visual field record only; stored privately, not analyzed by AI and never proof of underground status.',
                        'केवल दृश्य खेत रिकॉर्ड; निजी रूप से संग्रहीत, AI द्वारा विश्लेषित नहीं और ज़मीन के नीचे की स्थिति का प्रमाण नहीं।',
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="vyora-btn vyora-btn-ghost"
                    onClick={() => removePhoto(photo)}
                  >
                    {L(language, 'Remove', 'हटाएँ')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="vyora-button-row">
          <button type="submit" className="vyora-btn vyora-btn-primary" disabled={submitting}>
            {submitting ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save field observation', 'खेत का अवलोकन सेव करें')}
          </button>
        </div>
      </form>
    </section>
  );
};
