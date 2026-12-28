import React, { useState } from 'react';
import type { ApiProfile, ProfileInput } from '../../data/apiClient';
import {
  BIHAR_DISTRICT_SUGGESTIONS,
  INDIAN_STATES,
  L,
  PRIMARY_CROP_OPTIONS,
  cropOptionLabel,
  stateLabel,
  useLanguage,
  type Language,
} from '../../i18n';

interface ProfileSettingsPanelProps {
  profile: ApiProfile;
  onSaveProfile: (input: ProfileInput) => Promise<boolean>;
  onClose: () => void;
}

export const ProfileSettingsPanel: React.FC<ProfileSettingsPanelProps> = ({
  profile,
  onSaveProfile,
  onClose,
}) => {
  const { language } = useLanguage();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [profileLanguage, setProfileLanguage] = useState<Language>(profile.language);
  const [state, setState] = useState(profile.state || 'Bihar');
  const [district, setDistrict] = useState(profile.district);
  const [primaryCrops, setPrimaryCrops] = useState<string[]>(profile.primaryCrops || []);
  const [experience, setExperience] = useState(
    profile.farmingExperienceYears === null ? '' : String(profile.farmingExperienceYears),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleCrop = (id: string) => {
    setPrimaryCrops((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (displayName.trim().length < 2) {
      setError(L(language, 'Enter your name (at least 2 characters).', 'अपना नाम लिखें (कम से कम 2 अक्षर)।'));
      return;
    }
    if (state.trim().length < 2 || district.trim().length < 2) {
      setError(L(language, 'Select your state and enter your district.', 'अपना राज्य चुनें और ज़िला लिखें।'));
      return;
    }
    if (primaryCrops.length === 0) {
      setError(L(language, 'Select at least one primary crop.', 'कम से कम एक मुख्य फसल चुनें।'));
      return;
    }
    let years: number | null = null;
    if (experience.trim() !== '') {
      years = Number(experience);
      if (!Number.isInteger(years) || years < 0 || years > 100) {
        setError(L(language, 'Enter experience in whole years (0–100), or leave it blank.', 'अनुभव पूरे वर्षों में लिखें (0–100), या खाली छोड़ें।'));
        return;
      }
    }
    setError(null);
    setBusy(true);
    try {
      const saved = await onSaveProfile({
        displayName: displayName.trim(),
        language: profileLanguage,
        state,
        district: district.trim(),
        primaryCrops,
        farmingExperienceYears: years,
        onboardingCompleted: true,
      });
      if (saved) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="vyora-card vyora-profile-panel" aria-labelledby="vyora-profile-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-profile-heading" className="vyora-heading-sm">
            {L(language, 'Your farmer profile', 'आपकी किसान प्रोफ़ाइल')}
          </h2>
          <p className="vyora-muted-text">
            {L(language, 'Update your details and preferred language at any time.', 'अपनी जानकारी और पसंदीदा भाषा कभी भी बदलें।')}
          </p>
        </div>
        <button type="button" className="vyora-btn vyora-btn-ghost" onClick={onClose}>
          {L(language, 'Close', 'बंद करें')}
        </button>
      </div>

      {error && (
        <p className="vyora-alert vyora-alert-warn" role="alert">
          {error}
        </p>
      )}

      <form className="vyora-auth-form" onSubmit={handleSubmit} noValidate>
        <div className="vyora-form-grid">
          <div className="vyora-field-group">
            <label htmlFor="vyora-profile-name" className="vyora-label">
              {L(language, 'Your name', 'आपका नाम')}
            </label>
            <input
              id="vyora-profile-name"
              type="text"
              className="vyora-input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </div>
          <div className="vyora-field-group">
            <label htmlFor="vyora-profile-language" className="vyora-label">
              {L(language, 'Preferred language', 'पसंदीदा भाषा')}
            </label>
            <select
              id="vyora-profile-language"
              className="vyora-input"
              value={profileLanguage}
              onChange={(e) => setProfileLanguage(e.target.value as Language)}
            >
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
            </select>
          </div>
          <div className="vyora-field-group">
            <label htmlFor="vyora-profile-state" className="vyora-label">
              {L(language, 'State', 'राज्य')}
            </label>
            <select
              id="vyora-profile-state"
              className="vyora-input"
              value={state}
              onChange={(e) => setState(e.target.value)}
            >
              {INDIAN_STATES.map((item) => (
                <option key={item.value} value={item.value}>
                  {stateLabel(item.value, language)}
                </option>
              ))}
            </select>
          </div>
          <div className="vyora-field-group">
            <label htmlFor="vyora-profile-district" className="vyora-label">
              {L(language, 'District', 'ज़िला')}
            </label>
            <input
              id="vyora-profile-district"
              type="text"
              className="vyora-input"
              list="vyora-profile-bihar-districts"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              required
            />
            {state === 'Bihar' && (
              <datalist id="vyora-profile-bihar-districts">
                {BIHAR_DISTRICT_SUGGESTIONS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            )}
          </div>
          <div className="vyora-field-group">
            <label htmlFor="vyora-profile-experience" className="vyora-label">
              {L(language, 'Farming experience in years (optional)', 'खेती का अनुभव वर्षों में (वैकल्पिक)')}
            </label>
            <input
              id="vyora-profile-experience"
              type="number"
              min="0"
              max="100"
              className="vyora-input"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
            />
          </div>
        </div>

        <fieldset className="vyora-fieldset">
          <legend className="vyora-label">{L(language, 'Primary crops', 'मुख्य फसलें')}</legend>
          <div className="vyora-checkbox-grid">
            {PRIMARY_CROP_OPTIONS.map((crop) => (
              <label key={crop.id} className="vyora-checkbox-label">
                <input
                  type="checkbox"
                  checked={primaryCrops.includes(crop.id)}
                  onChange={() => toggleCrop(crop.id)}
                />
                <span>{cropOptionLabel(crop.id, language)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="vyora-button-row">
          <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
            {busy ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save profile', 'प्रोफ़ाइल सेव करें')}
          </button>
        </div>
      </form>
    </section>
  );
};
