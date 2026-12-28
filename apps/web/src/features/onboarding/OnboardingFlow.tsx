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

interface OnboardingFlowProps {
  profile: ApiProfile | null;
  /** Persist a draft or completed profile; resolves true when the server saved it. */
  onSaveProfile: (input: ProfileInput) => Promise<boolean>;
}

function initialStep(profile: ApiProfile | null): 0 | 1 | 2 {
  if (!profile || profile.displayName.trim().length < 2) return 0;
  if (!profile.state.trim() || profile.district.trim().length < 2) return 1;
  return 2;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ profile, onSaveProfile }) => {
  const { language, setLanguage } = useLanguage();
  const [step, setStep] = useState<0 | 1 | 2>(() => initialStep(profile));
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [state, setState] = useState(profile?.state || 'Bihar');
  const [district, setDistrict] = useState(profile?.district || '');
  const [primaryCrops, setPrimaryCrops] = useState<string[]>(
    profile?.primaryCrops?.length ? profile.primaryCrops : ['maize'],
  );
  const [experience, setExperience] = useState(
    profile?.farmingExperienceYears === null || profile?.farmingExperienceYears === undefined
      ? ''
      : String(profile.farmingExperienceYears),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleCrop = (id: string) => {
    setPrimaryCrops((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleLanguage = async (next: Language) => {
    setLanguage(next);
    setBusy(true);
    try {
      await onSaveProfile({ language: next });
    } finally {
      setBusy(false);
    }
  };

  const validateStep = (): string | null => {
    if (step === 0 && displayName.trim().length < 2) {
      return L(language, 'Enter your name (at least 2 characters).', 'अपना नाम लिखें (कम से कम 2 अक्षर)।');
    }
    if (step === 1) {
      if (state.trim().length < 2) {
        return L(language, 'Select your state.', 'अपना राज्य चुनें।');
      }
      if (district.trim().length < 2) {
        return L(language, 'Enter your district.', 'अपना ज़िला लिखें।');
      }
    }
    if (step === 2) {
      if (primaryCrops.length === 0) {
        return L(language, 'Select at least one crop you grow.', 'कम से कम एक फसल चुनें जो आप उगाते हैं।');
      }
      if (experience.trim() !== '') {
        const years = Number(experience);
        if (!Number.isInteger(years) || years < 0 || years > 100) {
          return L(language, 'Enter farming experience in whole years (0–100), or leave it blank.', 'खेती का अनुभव पूरे वर्षों में लिखें (0–100), या खाली छोड़ें।');
        }
      }
    }
    return null;
  };

  const handleContinue = async (event: React.FormEvent) => {
    event.preventDefault();
    const problem = validateStep();
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      if (step === 0) {
        const saved = await onSaveProfile({ displayName: displayName.trim(), language });
        if (saved) setStep(1);
      } else if (step === 1) {
        const saved = await onSaveProfile({ state, district: district.trim(), language });
        if (saved) setStep(2);
      } else {
        const years = experience.trim() === '' ? null : Number(experience);
        const saved = await onSaveProfile({
          displayName: displayName.trim(),
          language,
          state,
          district: district.trim(),
          primaryCrops,
          farmingExperienceYears: years,
          onboardingCompleted: true,
        });
        if (!saved) {
          setFormError(L(language, 'Could not complete onboarding. Check the error above and try again.', 'ऑनबोर्डिंग पूरी नहीं हो सकी। ऊपर दी गई त्रुटि देखें और फिर कोशिश करें।'));
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const stepLabels = [
    L(language, 'About you', 'आपके बारे में'),
    L(language, 'Your location', 'आपका स्थान'),
    L(language, 'Your farming', 'आपकी खेती'),
  ];

  return (
    <section className="vyora-card vyora-onboarding" aria-labelledby="vyora-onboarding-heading">
      <div className="vyora-panel-header">
        <div>
          <p className="vyora-badge vyora-badge-local">{L(language, 'Welcome to VYORA', 'VYORA में आपका स्वागत है')}</p>
          <h2 id="vyora-onboarding-heading" className="vyora-heading-md">
            {L(language, 'Set up your farmer profile', 'अपनी किसान प्रोफ़ाइल तैयार करें')}
          </h2>
          <p className="vyora-muted-text">
            {L(
              language,
              'This helps keep your field records useful and lets you use the app in your language. Your progress is saved at each step.',
              'इससे आपके खेत के रिकॉर्ड उपयोगी रहते हैं और आप ऐप को अपनी भाषा में चला सकते हैं। हर चरण में आपकी प्रगति सेव होती है।',
            )}
          </p>
        </div>
      </div>

      <ol className="vyora-stepper" aria-label={L(language, 'Onboarding steps', 'ऑनबोर्डिंग चरण')}>
        {stepLabels.map((label, index) => (
          <li
            key={label}
            className={`vyora-stepper-item ${index === step ? 'is-active' : ''} ${index < step ? 'is-done' : ''}`}
            aria-current={index === step ? 'step' : undefined}
          >
            <span className="vyora-stepper-index">{index + 1}</span>
            <span>{label}</span>
          </li>
        ))}
      </ol>

      <form className="vyora-auth-form" onSubmit={handleContinue} noValidate>
        {formError && (
          <p className="vyora-alert vyora-alert-warn" role="alert">
            {formError}
          </p>
        )}

        {step === 0 && (
          <>
            <div className="vyora-field-group">
              <label htmlFor="vyora-onboard-name" className="vyora-label">
                {L(language, 'Your name', 'आपका नाम')}
              </label>
              <input
                id="vyora-onboard-name"
                type="text"
                className="vyora-input"
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={L(language, 'e.g., Ramesh Kumar', 'जैसे, रमेश कुमार')}
                required
              />
            </div>
            <div className="vyora-field-group">
              <label htmlFor="vyora-onboard-language" className="vyora-label">
                {L(language, 'Preferred language', 'पसंदीदा भाषा')}
              </label>
              <select
                id="vyora-onboard-language"
                className="vyora-input"
                value={language}
                onChange={(e) => void handleLanguage(e.target.value as Language)}
                disabled={busy}
              >
                <option value="en">English</option>
                <option value="hi">हिंदी (Hindi)</option>
              </select>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="vyora-form-grid">
              <div className="vyora-field-group">
                <label htmlFor="vyora-onboard-state" className="vyora-label">
                  {L(language, 'State', 'राज्य')}
                </label>
                <select
                  id="vyora-onboard-state"
                  className="vyora-input"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  required
                >
                  {INDIAN_STATES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {stateLabel(item.value, language)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="vyora-field-group">
                <label htmlFor="vyora-onboard-district" className="vyora-label">
                  {L(language, 'District', 'ज़िला')}
                </label>
                <input
                  id="vyora-onboard-district"
                  type="text"
                  className="vyora-input"
                  list="vyora-bihar-districts"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder={L(language, 'e.g., Samastipur', 'जैसे, समस्तीपुर')}
                  required
                />
                {state === 'Bihar' && (
                  <datalist id="vyora-bihar-districts">
                    {BIHAR_DISTRICT_SUGGESTIONS.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                )}
              </div>
            </div>
            <p className="vyora-helper-text">
              {L(
                language,
                'Bihar is selected as the starting region. You can choose any state and district.',
                'शुरुआत के लिए बिहार चुना गया है। आप कोई भी राज्य और ज़िला चुन सकते हैं।',
              )}
            </p>
          </>
        )}

        {step === 2 && (
          <>
            <fieldset className="vyora-fieldset">
              <legend className="vyora-label">
                {L(language, 'Primary crops you grow', 'मुख्य फसलें जो आप उगाते हैं')}
              </legend>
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
            <div className="vyora-field-group">
              <label htmlFor="vyora-onboard-experience" className="vyora-label">
                {L(language, 'Farming experience in years (optional)', 'खेती का अनुभव वर्षों में (वैकल्पिक)')}
              </label>
              <input
                id="vyora-onboard-experience"
                type="number"
                min="0"
                max="100"
                step="1"
                className="vyora-input"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder={L(language, 'e.g., 12', 'जैसे, 12')}
              />
            </div>
          </>
        )}

        <div className="vyora-button-row">
          {step > 0 && (
            <button
              type="button"
              className="vyora-btn vyora-btn-secondary"
              onClick={() => {
                setFormError(null);
                setStep((prev) => (prev === 2 ? 1 : 0));
              }}
              disabled={busy}
            >
              {L(language, 'Back', 'पीछे')}
            </button>
          )}
          <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
            {busy
              ? L(language, 'Saving…', 'सेव हो रहा है…')
              : step === 2
                ? L(language, 'Finish onboarding', 'ऑनबोर्डिंग पूरी करें')
                : L(language, 'Save & continue', 'सेव करें और आगे बढ़ें')}
          </button>
        </div>
      </form>
    </section>
  );
};
