import React, { useState } from 'react';
import type { FarmRecord, FieldRecord } from '../../domain/models';

export interface NewFieldPayload {
  farmMode: 'existing' | 'new';
  existingFarmId: string;
  newFarmName: string;
  newFarmDistrict: string;
  fieldName: string;
  season: FieldRecord['season'];
  areaHectares: number;
  soilDescription: string;
  soilLabAvailable: boolean;
  soilLabSummary?: string;
}

interface FarmFieldPanelProps {
  farms: FarmRecord[];
  fields: FieldRecord[];
  selectedFieldId: string;
  onSelectField: (fieldId: string) => void;
  onCreateField: (payload: NewFieldPayload) => void;
  onResetDemo: () => void;
}

export const FarmFieldPanel: React.FC<FarmFieldPanelProps> = ({
  farms,
  fields,
  selectedFieldId,
  onSelectField,
  onCreateField,
  onResetDemo,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [farmMode, setFarmMode] = useState<'existing' | 'new'>('existing');
  const [existingFarmId, setExistingFarmId] = useState(farms[0]?.id ?? '');
  const [newFarmName, setNewFarmName] = useState('');
  const [newFarmDistrict, setNewFarmDistrict] = useState('Begusarai');
  const [fieldName, setFieldName] = useState('');
  const [season, setSeason] = useState<FieldRecord['season']>('Kharif');
  const [areaHectares, setAreaHectares] = useState('0.5');
  const [soilDescription, setSoilDescription] = useState(
    'Alluvial sandy loam (farmer-reported)',
  );
  const [soilLabAvailable, setSoilLabAvailable] = useState(false);
  const [soilLabSummary, setSoilLabSummary] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedArea = Number(areaHectares);

    if (farmMode === 'new' && newFarmName.trim().length < 2) {
      setFormError('Enter a farm name (at least 2 characters).');
      return;
    }
    if (farmMode === 'new' && newFarmDistrict.trim().length < 2) {
      setFormError('Enter the Bihar district name.');
      return;
    }
    if (fieldName.trim().length < 2) {
      setFormError('Enter a field or plot name.');
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea <= 0 || parsedArea > 500) {
      setFormError('Enter a realistic field area in hectares (0.05 to 500).');
      return;
    }

    setFormError(null);
    onCreateField({
      farmMode,
      existingFarmId: existingFarmId || farms[0]?.id || '',
      newFarmName: newFarmName.trim(),
      newFarmDistrict: newFarmDistrict.trim(),
      fieldName: fieldName.trim(),
      season,
      areaHectares: parsedArea,
      soilDescription: soilDescription.trim() || 'Soil texture not specified',
      soilLabAvailable,
      soilLabSummary: soilLabSummary.trim() || undefined,
    });

    setFieldName('');
    setNewFarmName('');
    setSoilLabSummary('');
    setShowAddForm(false);
  };

  return (
    <section className="vyora-card vyora-farm-panel" aria-labelledby="vyora-fields-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-fields-heading" className="vyora-heading-sm">
            Farms &amp; Maize Plots
          </h2>
          <p className="vyora-muted-text">
            Local-first workspace. Seeded Bihar plot is explicitly marked as Sample Demo.
          </p>
        </div>
        <div className="vyora-button-row">
          <button
            type="button"
            className="vyora-btn vyora-btn-secondary"
            onClick={() => setShowAddForm((prev) => !prev)}
            aria-expanded={showAddForm}
          >
            {showAddForm ? 'Close form' : '+ Add field'}
          </button>
          <button
            type="button"
            className="vyora-btn vyora-btn-ghost"
            onClick={onResetDemo}
          >
            Reset sample demo
          </button>
        </div>
      </div>

      <div className="vyora-field-list" role="radiogroup" aria-label="Select maize field">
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
              onClick={() => onSelectField(field.id)}
            >
              <span className="vyora-field-chip-title">{field.name}</span>
              <span className="vyora-field-chip-meta">
                {farm ? `${farm.district}, ${farm.state}` : 'Bihar'} · {field.season} ·{' '}
                {field.areaHectares} ha
              </span>
              <span
                className={`vyora-badge ${
                  field.isSample ? 'vyora-badge-sample' : 'vyora-badge-local'
                }`}
              >
                {field.isSample ? 'Sample Demo' : 'Local Record'}
              </span>
            </button>
          );
        })}
      </div>

      {showAddForm && (
        <form className="vyora-subform" onSubmit={handleSubmit} noValidate>
          <h3 className="vyora-heading-xs">Add Local Farm or Maize Plot</h3>

          {formError && (
            <p className="vyora-alert vyora-alert-warn" role="alert">
              {formError}
            </p>
          )}

          <div className="vyora-form-grid">
            <div className="vyora-field-group">
              <label htmlFor="vyora-farm-mode" className="vyora-label">
                Farm selection
              </label>
              <select
                id="vyora-farm-mode"
                className="vyora-input"
                value={farmMode}
                onChange={(e) => setFarmMode(e.target.value as 'existing' | 'new')}
              >
                <option value="existing">Use existing farm</option>
                <option value="new">Create new Bihar farm</option>
              </select>
            </div>

            {farmMode === 'existing' ? (
              <div className="vyora-field-group">
                <label htmlFor="vyora-existing-farm" className="vyora-label">
                  Existing farm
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
                    Farm name
                  </label>
                  <input
                    id="vyora-new-farm-name"
                    type="text"
                    className="vyora-input"
                    placeholder="e.g., Mahto Family Plot"
                    value={newFarmName}
                    onChange={(e) => setNewFarmName(e.target.value)}
                    required
                  />
                </div>
                <div className="vyora-field-group">
                  <label htmlFor="vyora-new-farm-district" className="vyora-label">
                    Bihar district
                  </label>
                  <input
                    id="vyora-new-farm-district"
                    type="text"
                    className="vyora-input"
                    placeholder="e.g., Samastipur, Purnea, Khagaria"
                    value={newFarmDistrict}
                    onChange={(e) => setNewFarmDistrict(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            <div className="vyora-field-group">
              <label htmlFor="vyora-field-name" className="vyora-label">
                Field / plot name
              </label>
              <input
                id="vyora-field-name"
                type="text"
                className="vyora-input"
                placeholder="e.g., North Canal Plot"
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                required
              />
            </div>

            <div className="vyora-field-group">
              <label htmlFor="vyora-field-season" className="vyora-label">
                Maize season
              </label>
              <select
                id="vyora-field-season"
                className="vyora-input"
                value={season}
                onChange={(e) => setSeason(e.target.value as FieldRecord['season'])}
              >
                <option value="Kharif">Kharif (Monsoon)</option>
                <option value="Rabi">Rabi (Winter)</option>
                <option value="Spring">Spring / Zaid</option>
              </select>
            </div>

            <div className="vyora-field-group">
              <label htmlFor="vyora-field-area" className="vyora-label">
                Plot area (hectares)
              </label>
              <input
                id="vyora-field-area"
                type="number"
                step="0.05"
                min="0.05"
                max="500"
                className="vyora-input"
                value={areaHectares}
                onChange={(e) => setAreaHectares(e.target.value)}
              />
            </div>

            <div className="vyora-field-group vyora-span-full">
              <label htmlFor="vyora-soil-desc" className="vyora-label">
                Soil &amp; drainage notes (farmer-reported)
              </label>
              <input
                id="vyora-soil-desc"
                type="text"
                className="vyora-input"
                value={soilDescription}
                onChange={(e) => setSoilDescription(e.target.value)}
              />
            </div>

            <div className="vyora-field-group vyora-span-full">
              <label className="vyora-checkbox-label">
                <input
                  type="checkbox"
                  checked={soilLabAvailable}
                  onChange={(e) => setSoilLabAvailable(e.target.checked)}
                />
                <span>A recent Soil Health Card / lab soil test is available for this plot</span>
              </label>
            </div>

            {soilLabAvailable && (
              <div className="vyora-field-group vyora-span-full">
                <label htmlFor="vyora-soil-lab-summary" className="vyora-label">
                  Recorded lab values (enter only actual measured values)
                </label>
                <input
                  id="vyora-soil-lab-summary"
                  type="text"
                  className="vyora-input"
                  placeholder="e.g., pH 7.8, Zn 0.45 ppm (2026 Soil Health Card)"
                  value={soilLabSummary}
                  onChange={(e) => setSoilLabSummary(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="vyora-button-row">
            <button type="submit" className="vyora-btn vyora-btn-primary">
              Save plot locally
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
