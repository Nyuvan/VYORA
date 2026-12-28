import React, { useEffect, useState } from 'react';
import type { FarmRecord, FieldRecord } from '../../domain/models';
import {
  BIHAR_DISTRICT_SUGGESTIONS,
  FIELD_CROP_OPTIONS,
  INDIAN_STATES,
  L,
  fieldCropLabel,
  formatDate,
  seasonLabel,
  stateLabel,
  useLanguage,
} from '../../i18n';

export type AreaUnit = 'hectare' | 'acre';

export interface NewFieldPayload {
  farmMode: 'existing' | 'new';
  existingFarmId: string;
  newFarmName: string;
  newFarmDistrict: string;
  newFarmState: string;
  newFarmAreaHectares: number | null;
  fieldName: string;
  crop: string;
  season: FieldRecord['season'];
  areaValue: number;
  areaUnit: AreaUnit;
  sowingDate: string | null;
  soilDescription: string;
  soilLabAvailable: boolean;
  soilLabSummary?: string;
}

export interface FieldUpdatePayload {
  name: string;
  crop: string;
  season: FieldRecord['season'];
  areaValue: number;
  areaUnit: AreaUnit;
  sowingDate: string | null;
  soilDescription: string;
  soilLabAvailable: boolean;
  soilLabSummary: string | null;
}

export interface FarmUpdatePayload {
  name: string;
  district: string;
  state: string;
  areaHectares: number | null;
}

interface FarmFieldPanelProps {
  farms: FarmRecord[];
  fields: FieldRecord[];
  selectedFieldId: string;
  profileState: string;
  profileDistrict: string;
  onSelectField: (fieldId: string) => void;
  onCreateField: (payload: NewFieldPayload) => Promise<boolean> | boolean;
  onUpdateField: (fieldId: string, payload: FieldUpdatePayload) => Promise<boolean> | boolean;
  onUpdateFarm: (farmId: string, payload: FarmUpdatePayload) => Promise<boolean> | boolean;
  onResetDemo: () => void;
}

interface FieldFormState {
  name: string;
  crop: string;
  season: FieldRecord['season'];
  areaValue: string;
  areaUnit: AreaUnit;
  sowingDate: string;
  soilDescription: string;
  soilLabAvailable: boolean;
  soilLabSummary: string;
}

const DEFAULT_SOIL = '';

function emptyFieldForm(): FieldFormState {
  return {
    name: '',
    crop: 'Maize',
    season: 'Kharif',
    areaValue: '0.5',
    areaUnit: 'hectare',
    sowingDate: '',
    soilDescription: DEFAULT_SOIL,
    soilLabAvailable: false,
    soilLabSummary: '',
  };
}

function fieldToForm(field: FieldRecord): FieldFormState {
  return {
    name: field.name,
    crop: field.crop || 'Maize',
    season: field.season,
    areaValue: String(field.areaValue ?? field.areaHectares ?? ''),
    areaUnit: field.areaUnit || 'hectare',
    sowingDate: field.sowingDate || '',
    soilDescription: field.soilDescription,
    soilLabAvailable: field.soilLabAvailable,
    soilLabSummary: field.soilLabSummary || '',
  };
}

function formatArea(areaValue: number | undefined, areaUnit: AreaUnit | undefined, areaHectares: number, language: 'en' | 'hi'): string {
  const value = areaValue ?? areaHectares;
  const unit = areaUnit || 'hectare';
  if (unit === 'acre') {
    return language === 'hi' ? `${value} एकड़` : `${value} acres`;
  }
  return language === 'hi' ? `${value} हेक्टेयर` : `${value} ha`;
}

interface FieldDetailsFieldsProps {
  idPrefix: string;
  form: FieldFormState;
  onChange: (patch: Partial<FieldFormState>) => void;
  language: 'en' | 'hi';
}

const FieldDetailsFields: React.FC<FieldDetailsFieldsProps> = ({ idPrefix, form, onChange, language }) => (
  <div className="vyora-form-grid">
    <div className="vyora-field-group">
      <label htmlFor={`${idPrefix}-name`} className="vyora-label">
        {L(language, 'Field / plot name', 'खेत / प्लॉट का नाम')}
      </label>
      <input
        id={`${idPrefix}-name`}
        type="text"
        className="vyora-input"
        placeholder={L(language, 'e.g., North Canal Plot', 'जैसे, उत्तर नहर प्लॉट')}
        value={form.name}
        onChange={(e) => onChange({ name: e.target.value })}
        required
      />
    </div>

    <div className="vyora-field-group">
      <label htmlFor={`${idPrefix}-crop`} className="vyora-label">
        {L(language, 'Crop', 'फसल')}
      </label>
      <select
        id={`${idPrefix}-crop`}
        className="vyora-input"
        value={form.crop}
        onChange={(e) => onChange({ crop: e.target.value })}
      >
        {FIELD_CROP_OPTIONS.map((crop) => (
          <option key={crop.value} value={crop.value}>
            {language === 'hi' ? crop.hi : crop.en}
          </option>
        ))}
      </select>
    </div>

    <div className="vyora-field-group">
      <label htmlFor={`${idPrefix}-season`} className="vyora-label">
        {L(language, 'Season / crop cycle', 'मौसम / फसल चक्र')}
      </label>
      <select
        id={`${idPrefix}-season`}
        className="vyora-input"
        value={form.season}
        onChange={(e) => onChange({ season: e.target.value as FieldRecord['season'] })}
      >
        <option value="Kharif">{L(language, 'Kharif (Monsoon)', 'खरीफ (मानसून)')}</option>
        <option value="Rabi">{L(language, 'Rabi (Winter)', 'रबी (सर्दी)')}</option>
        <option value="Spring">{L(language, 'Spring / Zaid', 'ज़ायद / बसंत')}</option>
      </select>
    </div>

    <div className="vyora-field-group">
      <label htmlFor={`${idPrefix}-sowing`} className="vyora-label">
        {L(language, 'Sowing date (optional)', 'बुवाई की तारीख (वैकल्पिक)')}
      </label>
      <input
        id={`${idPrefix}-sowing`}
        type="date"
        className="vyora-input"
        value={form.sowingDate}
        onChange={(e) => onChange({ sowingDate: e.target.value })}
      />
    </div>

    <div className="vyora-field-group">
      <label htmlFor={`${idPrefix}-area`} className="vyora-label">
        {L(language, 'Plot area', 'प्लॉट का क्षेत्रफल')}
      </label>
      <input
        id={`${idPrefix}-area`}
        type="number"
        step="0.01"
        min="0.01"
        max="100000"
        className="vyora-input"
        value={form.areaValue}
        onChange={(e) => onChange({ areaValue: e.target.value })}
      />
    </div>

    <div className="vyora-field-group">
      <label htmlFor={`${idPrefix}-unit`} className="vyora-label">
        {L(language, 'Area unit', 'क्षेत्रफल की इकाई')}
      </label>
      <select
        id={`${idPrefix}-unit`}
        className="vyora-input"
        value={form.areaUnit}
        onChange={(e) => onChange({ areaUnit: e.target.value as AreaUnit })}
      >
        <option value="hectare">{L(language, 'Hectare', 'हेक्टेयर')}</option>
        <option value="acre">{L(language, 'Acre', 'एकड़')}</option>
      </select>
    </div>

    <div className="vyora-field-group vyora-span-full">
      <label htmlFor={`${idPrefix}-soil`} className="vyora-label">
        {L(language, 'Soil & drainage notes (farmer-reported)', 'मिट्टी और निकासी का विवरण (किसान द्वारा बताया)')}
      </label>
      <input
        id={`${idPrefix}-soil`}
        type="text"
        className="vyora-input"
        value={form.soilDescription}
        onChange={(e) => onChange({ soilDescription: e.target.value })}
      />
    </div>

    <div className="vyora-field-group vyora-span-full">
      <label className="vyora-checkbox-label">
        <input
          type="checkbox"
          checked={form.soilLabAvailable}
          onChange={(e) => onChange({ soilLabAvailable: e.target.checked })}
        />
        <span>
          {L(
            language,
            'A recent Soil Health Card / lab soil test is available for this plot',
            'इस प्लॉट के लिए हाल की मिट्टी स्वास्थ्य कार्ड / प्रयोगशाला रिपोर्ट उपलब्ध है',
          )}
        </span>
      </label>
    </div>

    {form.soilLabAvailable && (
      <div className="vyora-field-group vyora-span-full">
        <label htmlFor={`${idPrefix}-soil-lab`} className="vyora-label">
          {L(
            language,
            'Recorded lab values (enter only actual measured values)',
            'दर्ज प्रयोगशाला मान (केवल असली मापे गए मान लिखें)',
          )}
        </label>
        <input
          id={`${idPrefix}-soil-lab`}
          type="text"
          className="vyora-input"
          placeholder={L(language, 'e.g., pH 7.8, Zn 0.45 ppm (2026 Soil Health Card)', 'जैसे, pH 7.8, Zn 0.45 ppm (2026 मिट्टी स्वास्थ्य कार्ड)')}
          value={form.soilLabSummary}
          onChange={(e) => onChange({ soilLabSummary: e.target.value })}
        />
      </div>
    )}
  </div>
);

export const FarmFieldPanel: React.FC<FarmFieldPanelProps> = ({
  farms,
  fields,
  selectedFieldId,
  profileState,
  profileDistrict,
  onSelectField,
  onCreateField,
  onUpdateField,
  onUpdateFarm,
  onResetDemo,
}) => {
  const { language } = useLanguage();
  const [showAddForm, setShowAddForm] = useState(fields.length === 0);
  const [farmMode, setFarmMode] = useState<'existing' | 'new'>(fields.length > 0 && farms.length > 0 ? 'existing' : 'new');
  const resolvedFarmMode = farms.length === 0 ? 'new' : farmMode;
  const [existingFarmId, setExistingFarmId] = useState(farms[0]?.id ?? '');
  const [newFarmName, setNewFarmName] = useState('');
  const [newFarmDistrict, setNewFarmDistrict] = useState(profileDistrict || (profileState === 'Bihar' || !profileState ? 'Begusarai' : ''));
  const [newFarmState, setNewFarmState] = useState(profileState || 'Bihar');
  const [newFarmArea, setNewFarmArea] = useState('');
  const [fieldForm, setFieldForm] = useState<FieldFormState>(emptyFieldForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editFieldForm, setEditFieldForm] = useState<FieldFormState>(emptyFieldForm);
  const [editFieldError, setEditFieldError] = useState<string | null>(null);
  const [editingFarmId, setEditingFarmId] = useState<string | null>(null);
  const [editFarm, setEditFarm] = useState<FarmUpdatePayload>({ name: '', district: '', state: 'Bihar', areaHectares: null });
  const [editFarmError, setEditFarmError] = useState<string | null>(null);

  useEffect(() => {
    if (fields.length === 0) setShowAddForm(true);
  }, [fields.length]);

  useEffect(() => {
    if (farms.length > 0 && !farms.some((f) => f.id === existingFarmId)) {
      setExistingFarmId(farms[0].id);
    }
  }, [farms, existingFarmId]);

  useEffect(() => {
    if (!profileDistrict && !profileState) return;
    setNewFarmState((prev) => (prev ? prev : profileState || 'Bihar'));
    setNewFarmDistrict((prev) => prev || profileDistrict || '');
  }, [profileDistrict, profileState]);

  const selectedField = fields.find((f) => f.id === selectedFieldId);
  const selectedFarm = selectedField ? farms.find((f) => f.id === selectedField.farmId) : undefined;

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsedArea = Number(fieldForm.areaValue);
    const parsedFarmArea = newFarmArea.trim() === '' ? null : Number(newFarmArea);

    if (resolvedFarmMode === 'new' && newFarmName.trim().length < 2) {
      setFormError(L(language, 'Enter a farm name (at least 2 characters).', 'खेत का नाम लिखें (कम से कम 2 अक्षर)।'));
      return;
    }
    if (resolvedFarmMode === 'new' && newFarmDistrict.trim().length < 2) {
      setFormError(L(language, 'Enter the district name.', 'ज़िले का नाम लिखें।'));
      return;
    }
    if (resolvedFarmMode === 'new' && newFarmArea.trim() !== '' && (!Number.isFinite(parsedFarmArea) || (parsedFarmArea as number) < 0 || (parsedFarmArea as number) > 100000)) {
      setFormError(L(language, 'Enter farm area in hectares (0 or more), or leave it blank.', 'खेत का क्षेत्रफल हेक्टेयर में लिखें (0 या अधिक), या खाली छोड़ें।'));
      return;
    }
    if (fieldForm.name.trim().length < 2) {
      setFormError(L(language, 'Enter a field or plot name.', 'खेत या प्लॉट का नाम लिखें।'));
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea <= 0 || parsedArea > 100000) {
      setFormError(L(language, 'Enter a realistic positive plot area.', 'प्लॉट का सही और धनात्मक क्षेत्रफल लिखें।'));
      return;
    }
    if (!Number.isFinite(parsedFarmArea) && parsedFarmArea !== null) {
      setFormError(L(language, 'Enter a valid farm area.', 'सही खेत क्षेत्रफल लिखें।'));
      return;
    }

    setFormError(null);
    setBusy(true);
    try {
      const saved = await onCreateField({
        farmMode: resolvedFarmMode,
        existingFarmId: existingFarmId || farms[0]?.id || '',
        newFarmName: newFarmName.trim(),
        newFarmDistrict: newFarmDistrict.trim(),
        newFarmState,
        newFarmAreaHectares: parsedFarmArea,
        fieldName: fieldForm.name.trim(),
        crop: fieldForm.crop,
        season: fieldForm.season,
        areaValue: parsedArea,
        areaUnit: fieldForm.areaUnit,
        sowingDate: fieldForm.sowingDate || null,
        soilDescription: fieldForm.soilDescription.trim() || 'Soil texture not specified',
        soilLabAvailable: fieldForm.soilLabAvailable,
        soilLabSummary: fieldForm.soilLabSummary.trim() || undefined,
      });
      if (!saved) {
        setFormError(L(language, 'Could not save farm/field to the server. See the error above and retry.', 'खेत/प्लॉट सर्वर पर सेव नहीं हो सका। ऊपर दी गई त्रुटि देखें और फिर कोशिश करें।'));
        return;
      }
      setFieldForm(emptyFieldForm());
      setNewFarmName('');
      setNewFarmArea('');
      setShowAddForm(false);
    } finally {
      setBusy(false);
    }
  };

  const beginEditField = () => {
    if (!selectedField) return;
    setEditingFarmId(null);
    setEditFarmError(null);
    setEditFieldError(null);
    setEditingFieldId(selectedField.id);
    setEditFieldForm(fieldToForm(selectedField));
  };

  const handleUpdateField = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingFieldId) return;
    const parsedArea = Number(editFieldForm.areaValue);
    if (editFieldForm.name.trim().length < 2) {
      setEditFieldError(L(language, 'Enter a field or plot name.', 'खेत या प्लॉट का नाम लिखें।'));
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea <= 0 || parsedArea > 100000) {
      setEditFieldError(L(language, 'Enter a realistic positive plot area.', 'प्लॉट का सही और धनात्मक क्षेत्रफल लिखें।'));
      return;
    }
    setEditFieldError(null);
    setBusy(true);
    try {
      const saved = await onUpdateField(editingFieldId, {
        name: editFieldForm.name.trim(),
        crop: editFieldForm.crop,
        season: editFieldForm.season,
        areaValue: parsedArea,
        areaUnit: editFieldForm.areaUnit,
        sowingDate: editFieldForm.sowingDate || null,
        soilDescription: editFieldForm.soilDescription.trim() || 'Soil texture not specified',
        soilLabAvailable: editFieldForm.soilLabAvailable,
        soilLabSummary: editFieldForm.soilLabAvailable ? editFieldForm.soilLabSummary.trim() || null : null,
      });
      if (!saved) {
        setEditFieldError(L(language, 'Could not update this plot. See the error above and retry.', 'प्लॉट अपडेट नहीं हो सका। ऊपर दी गई त्रुटि देखें और फिर कोशिश करें।'));
        return;
      }
      setEditingFieldId(null);
    } finally {
      setBusy(false);
    }
  };

  const beginEditFarm = () => {
    if (!selectedFarm) return;
    setEditingFieldId(null);
    setEditFieldError(null);
    setEditFarmError(null);
    setEditingFarmId(selectedFarm.id);
    setEditFarm({
      name: selectedFarm.name,
      district: selectedFarm.district,
      state: selectedFarm.state || 'Bihar',
      areaHectares: selectedFarm.areaHectares ?? null,
    });
  };

  const handleUpdateFarm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingFarmId) return;
    if (editFarm.name.trim().length < 2) {
      setEditFarmError(L(language, 'Enter a farm name (at least 2 characters).', 'खेत का नाम लिखें (कम से कम 2 अक्षर)।'));
      return;
    }
    if (editFarm.district.trim().length < 2) {
      setEditFarmError(L(language, 'Enter the district name.', 'ज़िले का नाम लिखें।'));
      return;
    }
    if (editFarm.areaHectares !== null && (!Number.isFinite(editFarm.areaHectares) || editFarm.areaHectares < 0 || editFarm.areaHectares > 100000)) {
      setEditFarmError(L(language, 'Enter farm area in hectares (0 or more), or leave it blank.', 'खेत का क्षेत्रफल हेक्टेयर में लिखें (0 या अधिक), या खाली छोड़ें।'));
      return;
    }
    setEditFarmError(null);
    setBusy(true);
    try {
      const saved = await onUpdateFarm(editingFarmId, {
        name: editFarm.name.trim(),
        district: editFarm.district.trim(),
        state: editFarm.state,
        areaHectares: editFarm.areaHectares,
      });
      if (!saved) {
        setEditFarmError(L(language, 'Could not update this farm. See the error above and retry.', 'खेत अपडेट नहीं हो सका। ऊपर दी गई त्रुटि देखें और फिर कोशिश करें।'));
        return;
      }
      setEditingFarmId(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="vyora-card vyora-farm-panel" aria-labelledby="vyora-fields-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-fields-heading" className="vyora-heading-sm">
            {L(language, 'Farms & plots', 'खेत और प्लॉट')}
          </h2>
          <p className="vyora-muted-text">
            {L(
              language,
              'Your farms, plots, observations and Blood assessments are saved on the VYORA server.',
              'आपके खेत, प्लॉट, अवलोकन और Blood मूल्यांकन VYORA सर्वर पर सेव रहते हैं।',
            )}
          </p>
        </div>
        <div className="vyora-button-row">
          <button
            type="button"
            className="vyora-btn vyora-btn-secondary"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setEditingFieldId(null);
              setEditingFarmId(null);
            }}
            aria-expanded={showAddForm}
          >
            {showAddForm ? L(language, 'Close form', 'फ़ॉर्म बंद करें') : `+ ${L(language, 'Add farm/plot', 'खेत/प्लॉट जोड़ें')}`}
          </button>
          {selectedField && (
            <button type="button" className="vyora-btn vyora-btn-ghost" onClick={beginEditField} disabled={busy}>
              {L(language, 'Edit plot', 'प्लॉट बदलें')}
            </button>
          )}
          {selectedFarm && (
            <button type="button" className="vyora-btn vyora-btn-ghost" onClick={beginEditFarm} disabled={busy}>
              {L(language, 'Edit farm', 'खेत बदलें')}
            </button>
          )}
          <button type="button" className="vyora-btn vyora-btn-ghost" onClick={onResetDemo} disabled={busy}>
            {L(language, 'Reset sample demo', 'नमूना डेमो रीसेट करें')}
          </button>
        </div>
      </div>

      {fields.length === 0 && (
        <p className="vyora-alert vyora-alert-neutral" role="status">
          {L(
            language,
            'No plots yet. Add your first farm and plot below to start recording observations.',
            'अभी कोई प्लॉट नहीं है। अवलोकन दर्ज करना शुरू करने के लिए नीचे अपना पहला खेत और प्लॉट जोड़ें।',
          )}
        </p>
      )}

      <div className="vyora-field-list" role="radiogroup" aria-label={L(language, 'Select a plot', 'प्लॉट चुनें')}>
        {fields.map((field) => {
          const farm = farms.find((item) => item.id === field.farmId);
          const isSelected = field.id === selectedFieldId;
          return (
            <button
              key={field.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`vyora-field-chip ${isSelected ? 'is-selected' : ''}`}
              onClick={() => {
                onSelectField(field.id);
                setEditingFieldId(null);
                setEditingFarmId(null);
              }}
            >
              <span className="vyora-field-chip-title">{field.name}</span>
              <span className="vyora-field-chip-meta">
                {farm ? `${farm.name} · ${farm.district}, ${stateLabel(farm.state, language)}` : '—'}
              </span>
              <span className="vyora-field-chip-meta">
                {fieldCropLabel(field.crop, language)} · {seasonLabel(field.season, language)} · {formatArea(field.areaValue, field.areaUnit, field.areaHectares, language)}
                {field.sowingDate
                  ? ` · ${L(language, 'Sown', 'बुवाई')} ${formatDate(field.sowingDate, language)}`
                  : ''}
              </span>
              <span className={`vyora-badge ${field.isSample ? 'vyora-badge-sample' : 'vyora-badge-local'}`}>
                {field.isSample ? L(language, 'Sample Demo', 'नमूना डेमो') : L(language, 'Server Record', 'सर्वर रिकॉर्ड')}
              </span>
            </button>
          );
        })}
      </div>

      {editingFieldId && selectedField && (
        <form className="vyora-subform" onSubmit={handleUpdateField} noValidate>
          <h3 className="vyora-heading-xs">{L(language, 'Edit plot details', 'प्लॉट का विवरण बदलें')}</h3>
          {editFieldError && (
            <p className="vyora-alert vyora-alert-warn" role="alert">
              {editFieldError}
            </p>
          )}
          <FieldDetailsFields
            idPrefix="vyora-edit-field"
            form={editFieldForm}
            onChange={(patch) => setEditFieldForm((prev) => ({ ...prev, ...patch }))}
            language={language}
          />
          <div className="vyora-button-row">
            <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
              {busy ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save plot changes', 'प्लॉट में बदलाव सेव करें')}
            </button>
            <button type="button" className="vyora-btn vyora-btn-secondary" onClick={() => setEditingFieldId(null)}>
              {L(language, 'Cancel', 'रद्द करें')}
            </button>
          </div>
        </form>
      )}

      {editingFarmId && selectedFarm && (
        <form className="vyora-subform" onSubmit={handleUpdateFarm} noValidate>
          <h3 className="vyora-heading-xs">{L(language, 'Edit farm details', 'खेत का विवरण बदलें')}</h3>
          {editFarmError && (
            <p className="vyora-alert vyora-alert-warn" role="alert">
              {editFarmError}
            </p>
          )}
          <div className="vyora-form-grid">
            <div className="vyora-field-group">
              <label htmlFor="vyora-edit-farm-name" className="vyora-label">
                {L(language, 'Farm name', 'खेत का नाम')}
              </label>
              <input
                id="vyora-edit-farm-name"
                type="text"
                className="vyora-input"
                value={editFarm.name}
                onChange={(e) => setEditFarm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </div>
            <div className="vyora-field-group">
              <label htmlFor="vyora-edit-farm-state" className="vyora-label">
                {L(language, 'State', 'राज्य')}
              </label>
              <select
                id="vyora-edit-farm-state"
                className="vyora-input"
                value={editFarm.state}
                onChange={(e) => setEditFarm((prev) => ({ ...prev, state: e.target.value }))}
              >
                {INDIAN_STATES.map((state) => (
                  <option key={state.value} value={state.value}>
                    {stateLabel(state.value, language)}
                  </option>
                ))}
              </select>
            </div>
            <div className="vyora-field-group">
              <label htmlFor="vyora-edit-farm-district" className="vyora-label">
                {L(language, 'District', 'ज़िला')}
              </label>
              <input
                id="vyora-edit-farm-district"
                type="text"
                className="vyora-input"
                list="vyora-edit-farm-districts"
                value={editFarm.district}
                onChange={(e) => setEditFarm((prev) => ({ ...prev, district: e.target.value }))}
                required
              />
              {editFarm.state === 'Bihar' && (
                <datalist id="vyora-edit-farm-districts">
                  {BIHAR_DISTRICT_SUGGESTIONS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              )}
            </div>
            <div className="vyora-field-group">
              <label htmlFor="vyora-edit-farm-area" className="vyora-label">
                {L(language, 'Approx. farm area (hectares, optional)', 'अनुमानित खेत क्षेत्रफल (हेक्टेयर, वैकल्पिक)')}
              </label>
              <input
                id="vyora-edit-farm-area"
                type="number"
                min="0"
                step="0.01"
                className="vyora-input"
                value={editFarm.areaHectares === null ? '' : String(editFarm.areaHectares)}
                onChange={(e) =>
                  setEditFarm((prev) => ({
                    ...prev,
                    areaHectares: e.target.value.trim() === '' ? null : Number(e.target.value),
                  }))
                }
              />
            </div>
          </div>
          <div className="vyora-button-row">
            <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
              {busy ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save farm changes', 'खेत में बदलाव सेव करें')}
            </button>
            <button type="button" className="vyora-btn vyora-btn-secondary" onClick={() => setEditingFarmId(null)}>
              {L(language, 'Cancel', 'रद्द करें')}
            </button>
          </div>
        </form>
      )}

      {showAddForm && (
        <form className="vyora-subform" onSubmit={handleCreate} noValidate>
          <h3 className="vyora-heading-xs">{L(language, 'Add a farm or plot', 'खेत या प्लॉट जोड़ें')}</h3>

          {formError && (
            <p className="vyora-alert vyora-alert-warn" role="alert">
              {formError}
            </p>
          )}

          <div className="vyora-form-grid">
            <div className="vyora-field-group">
              <label htmlFor="vyora-farm-mode" className="vyora-label">
                {L(language, 'Farm selection', 'खेत चुनें')}
              </label>
              <select
                id="vyora-farm-mode"
                className="vyora-input"
                value={resolvedFarmMode}
                disabled={farms.length === 0}
                onChange={(e) => setFarmMode(e.target.value as 'existing' | 'new')}
              >
                {farms.length > 0 && (
                  <option value="existing">{L(language, 'Use existing farm', 'मौजूदा खेत चुनें')}</option>
                )}
                <option value="new">{L(language, 'Create a new farm', 'नया खेत बनाएँ')}</option>
              </select>
            </div>

            {resolvedFarmMode === 'existing' ? (
              <div className="vyora-field-group">
                <label htmlFor="vyora-existing-farm" className="vyora-label">
                  {L(language, 'Existing farm', 'मौजूदा खेत')}
                </label>
                <select
                  id="vyora-existing-farm"
                  className="vyora-input"
                  value={existingFarmId}
                  onChange={(e) => setExistingFarmId(e.target.value)}
                >
                  {farms.map((farm) => (
                    <option key={farm.id} value={farm.id}>
                      {farm.name} ({farm.district})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div className="vyora-field-group">
                  <label htmlFor="vyora-new-farm-name" className="vyora-label">
                    {L(language, 'Farm name', 'खेत का नाम')}
                  </label>
                  <input
                    id="vyora-new-farm-name"
                    type="text"
                    className="vyora-input"
                    placeholder={L(language, 'e.g., Mahto Family Plot', 'जैसे, महतो पारिवारिक खेत')}
                    value={newFarmName}
                    onChange={(e) => setNewFarmName(e.target.value)}
                    required
                  />
                </div>
                <div className="vyora-field-group">
                  <label htmlFor="vyora-new-farm-state" className="vyora-label">
                    {L(language, 'State', 'राज्य')}
                  </label>
                  <select
                    id="vyora-new-farm-state"
                    className="vyora-input"
                    value={newFarmState}
                    onChange={(e) => setNewFarmState(e.target.value)}
                  >
                    {INDIAN_STATES.map((state) => (
                      <option key={state.value} value={state.value}>
                        {stateLabel(state.value, language)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="vyora-field-group">
                  <label htmlFor="vyora-new-farm-district" className="vyora-label">
                    {L(language, 'District', 'ज़िला')}
                  </label>
                  <input
                    id="vyora-new-farm-district"
                    type="text"
                    className="vyora-input"
                    list="vyora-new-farm-districts"
                    placeholder={L(language, 'e.g., Samastipur', 'जैसे, समस्तीपुर')}
                    value={newFarmDistrict}
                    onChange={(e) => setNewFarmDistrict(e.target.value)}
                    required
                  />
                  {newFarmState === 'Bihar' && (
                    <datalist id="vyora-new-farm-districts">
                      {BIHAR_DISTRICT_SUGGESTIONS.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div className="vyora-field-group">
                  <label htmlFor="vyora-new-farm-area" className="vyora-label">
                    {L(language, 'Approx. farm area (hectares, optional)', 'अनुमानित खेत क्षेत्रफल (हेक्टेयर, वैकल्पिक)')}
                  </label>
                  <input
                    id="vyora-new-farm-area"
                    type="number"
                    min="0"
                    step="0.01"
                    className="vyora-input"
                    value={newFarmArea}
                    onChange={(e) => setNewFarmArea(e.target.value)}
                    placeholder={L(language, 'Optional', 'वैकल्पिक')}
                  />
                </div>
              </>
            )}
          </div>

          <FieldDetailsFields
            idPrefix="vyora-new-field"
            form={fieldForm}
            onChange={(patch) => setFieldForm((prev) => ({ ...prev, ...patch }))}
            language={language}
          />

          <p className="vyora-helper-text">
            {L(
              language,
              'Blood v1 diagnostic rules are calibrated for maize. Other crops can be recorded, but automated assessment applies to maize only.',
              'Blood v1 के नैदानिक नियम मक्का के लिए तैयार हैं। अन्य फसलों का रिकॉर्ड रखा जा सकता है, लेकिन स्वचालित मूल्यांकन केवल मक्का पर लागू होता है।',
            )}
          </p>

          <div className="vyora-button-row">
            <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
              {busy ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save farm and plot', 'खेत और प्लॉट सेव करें')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
