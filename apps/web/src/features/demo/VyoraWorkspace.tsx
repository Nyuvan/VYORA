import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeHistoryDiff } from '../../domain/historyDiff';
import type {
  AssessmentHypothesis,
  EpistemicTag,
  EvidenceItem,
  FieldAssessment,
  FieldHistoryEntry,
  FieldObservation,
  FieldRecord,
  RootZoneLayer,
  SymptomId,
  VyoraLocalStoreState,
} from '../../domain/models';
import type { BoundaryParser } from '../../data/localStore';
import {
  ApiError,
  VyoraApiClient,
  type ApiAssessment,
  type ApiFarm,
  type ApiField,
  type ApiHistory,
  type ApiObservation,
  type ApiPhotograph,
  type ApiProfile,
  type ProfileInput,
} from '../../data/apiClient';
import { EvidenceAssessmentPanel } from '../assessments/EvidenceAssessmentPanel';
import type { FieldUpdatePayload, FarmUpdatePayload, NewFieldPayload } from '../farms/FarmFieldPanel';
import { FarmFieldPanel } from '../farms/FarmFieldPanel';
import { FieldContextSummary } from '../fields/FieldContextSummary';
import type { NewFollowUpPayload } from '../history/FieldHistoryTimeline';
import { FieldHistoryTimeline } from '../history/FieldHistoryTimeline';
import { PlantBlackBox } from '../blackbox/PlantBlackBox';
import { FieldPhotographs } from '../photos/FieldPhotographs';
import type { NewObservationPayload } from '../observations/FieldScoutForm';
import { FieldScoutForm } from '../observations/FieldScoutForm';
import { RootZoneCrossSection } from '../underground/RootZoneCrossSection';
import { OnboardingFlow } from '../onboarding/OnboardingFlow';
import { ProfileSettingsPanel } from '../profile/ProfileSettingsPanel';
import { CROP_STAGE_LABELS, WATER_CONTEXT_LABELS } from '../../domain/models';
import { SYMPTOM_LABELS } from '../../domain/models';
import {
  L,
  cropOptionLabel,
  cropStageLabel,
  fieldCropLabel,
  translateBloodText,
  useLanguage,
} from '../../i18n';

interface VyoraWorkspaceProps {
  /** Optional legacy parser retained for compatibility; server mode does not use localStorage. */
  storeParser?: BoundaryParser<VyoraLocalStoreState>;
  /** Optional injected API client for tests/stories. */
  apiClient?: VyoraApiClient;
  /** Called when the API reports that the session is no longer valid. */
  onUnauthorized?: () => void;
}

const defaultClient = new VyoraApiClient();

interface RawWorkspaceData {
  farms: ApiFarm[];
  fields: ApiField[];
  histories: ApiHistory[];
}

function apiErrorMessage(err: unknown, language: 'en' | 'hi'): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return L(
        language,
        `Could not reach the VYORA API. Is the server running (npm run dev:api)? (${err.code})`,
        `VYORA API से संपर्क नहीं हो पाया। क्या सर्वर चल रहा है (npm run dev:api)? (${err.code})`,
      );
    }
    if (err.code === 'VALIDATION_ERROR') {
      return L(
        language,
        'The server rejected some entered details. Check the form values and try again.',
        'सर्वर ने कुछ भरी गई जानकारी स्वीकार नहीं की। फ़ॉर्म की जानकारी जाँचें और फिर कोशिश करें।',
      );
    }
    if (err.status === 404) {
      return L(language, 'That record was not found on the server.', 'वह रिकॉर्ड सर्वर पर नहीं मिला।');
    }
    return L(
      language,
      `Server error: ${err.message} (${err.code})`,
      `सर्वर त्रुटि: ${err.message} (${err.code})`,
    );
  }
  return err instanceof Error ? err.message : L(language, 'Unexpected server error', 'अनपेक्षित सर्वर त्रुटि');
}

function toFarmRecord(farm: ApiFarm): VyoraLocalStoreState['farms'][number] {
  return {
    id: farm.id,
    name: farm.name,
    district: farm.district,
    state: farm.state || 'Bihar',
    areaHectares: farm.areaHectares ?? null,
    isSample: false,
    createdAt: farm.createdAt,
  };
}

function toFieldRecord(field: ApiField): FieldRecord {
  return {
    id: field.id,
    farmId: field.farmId,
    name: field.name,
    crop: field.crop || 'Maize',
    season: field.season === 'Rabi' || field.season === 'Spring' ? field.season : 'Kharif',
    areaHectares: field.areaHectares,
    areaValue: field.areaValue ?? field.areaHectares,
    areaUnit: field.areaUnit === 'acre' ? 'acre' : 'hectare',
    sowingDate: field.sowingDate || null,
    soilDescription: field.soilDescription,
    soilDescriptionSource: field.soilDescriptionSource === 'Measured' ? 'Measured' : 'Farmer-reported',
    soilLabAvailable: field.soilLabAvailable,
    soilLabSummary: field.soilLabSummary || undefined,
    isSample: false,
    createdAt: field.createdAt,
  };
}

function toObservationRecord(obs: ApiObservation): FieldObservation {
  const cropStage = obs.cropStage in CROP_STAGE_LABELS
    ? (obs.cropStage as FieldObservation['cropStage'])
    : 'V4_V6';
  const waterContext = obs.waterContext in WATER_CONTEXT_LABELS
    ? (obs.waterContext as FieldObservation['waterContext'])
    : 'normal_moisture';
  return {
    id: obs.id,
    fieldId: obs.fieldId,
    recordedAt: obs.recordedAt,
    cropStage,
    symptoms: (obs.symptoms || []).filter((s): s is SymptomId => s in SYMPTOM_LABELS),
    standingWater: obs.standingWater,
    standingWaterHours: obs.standingWaterHours ?? undefined,
    waterContext,
    soilTestAvailable: obs.soilTestAvailable,
    soilTestNotes: obs.soilTestNotes || undefined,
    notes: obs.notes || '',
    photos: (obs.photos || []).map((p) => ({
      id: p.id,
      fileName: p.fileName || 'photo',
      mimeType: p.mimeType || 'image/jpeg',
      capturedAt: p.capturedAt || obs.recordedAt,
      note: p.note || '',
    })),
    isSample: false,
  };
}

function epistemicTag(cls: string): EpistemicTag {
  if (cls === 'farmer_reported') return 'Farmer-reported';
  if (cls === 'measured') return 'Measured';
  if (cls === 'inferred') return 'Inferred';
  if (cls === 'illustrative') return 'Illustrative';
  if (cls === 'missing') return 'Missing';
  return 'Observed';
}

function toFieldAssessment(a: ApiAssessment, language: 'en' | 'hi'): FieldAssessment {
  const evidence = a.evidence || [];
  const observedAndReported: EvidenceItem[] = evidence
    .filter((e) => e.epistemicClass !== 'measured' && e.epistemicClass !== 'missing')
    .map((e, idx) => ({
      id: e.id || `evidence-${idx}`,
      text: e.text,
      tag: epistemicTag(e.epistemicClass),
    }));
  const measuredEvidence: EvidenceItem[] = evidence
    .filter((e) => e.epistemicClass === 'measured')
    .map((e, idx) => ({
      id: e.id || `measured-${idx}`,
      text: e.text,
      tag: 'Measured',
    }));
  const missingEvidence: EvidenceItem[] = (a.missingInformation || []).map((text, idx) => ({
    id: `missing-info-${idx}`,
    text,
    tag: 'Missing',
  }));
  if (missingEvidence.length === 0 && a.missingEvidence) {
    missingEvidence.push({ id: 'missing-summary', text: a.missingEvidence, tag: 'Missing' });
  }
  const hypotheses: AssessmentHypothesis[] = [...(a.hypotheses || [])]
    .sort((x, y) => x.rank - y.rank)
    .map((h, idx) => ({
      id: h.id || `hyp-${h.rank ?? idx}`,
      title: h.title,
      priority: (h.rank ?? idx + 1) === 1 ? 'Primary investigation' : 'Secondary differential',
      tag: 'Inferred' as const,
      rationale: h.rationale,
      supportingSignals: h.supportingEvidence ? [h.supportingEvidence] : [],
      contradictingOrMissing: [h.contradictingEvidence, h.missingEvidence].filter(Boolean) as string[],
    }));
  const nextSteps = (a.recommendations || []).length > 0
    ? a.recommendations
    : [a.recommendation].filter(Boolean);
  return {
    observationId: a.observationId,
    generatedAt: a.createdAt,
    engineMode:
      language === 'hi'
        ? `Blood ${a.engineVersion} · v${a.version} · नियम-आधारित, कोई लाइव AI विज़न नहीं`
        : `Blood ${a.engineVersion} · v${a.version} · deterministic rules, no live AI vision`,
    priorityDisclaimer:
      'Deterministic Blood rules rank investigation targets only. This is not a diagnosis or a calibrated probability.',
    prescriptiveGuardrail:
      'No pesticide or fertiliser prescription is generated from leaf colour, photo, or incomplete evidence.',
    observedAndReported,
    measuredEvidence,
    missingEvidence,
    hypotheses,
    conservativeNextInvestigations: nextSteps,
  };
}

function toRootZoneLayers(rawResult: Record<string, unknown>): RootZoneLayer[] {
  const raw = rawResult?.root_zone_layers;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      const r = entry as Record<string, unknown>;
      return {
        id: String(r.id),
        label: String(r.label || ''),
        depthLabel: String(r.depth_label || ''),
        tag: epistemicTag(String(r.tag || '').toLowerCase().replace(/-/g, '_')),
        headline: String(r.headline || ''),
        detail: String(r.detail || ''),
        epistemicWarning: String(r.epistemic_warning || ''),
      } as RootZoneLayer;
    })
    .filter((l) => ['canopy', 'surface', 'topsoil', 'subsoil'].includes(l.id));
}

function mapFollowUpToEntry(fieldId: string, raw: Record<string, unknown>, kind: 'follow_up' | 'intervention'): FieldHistoryEntry {
  return {
    id: String(raw.id),
    fieldId,
    recordedAt: String(raw.recordedAt || raw.recorded_at || new Date().toISOString()),
    kind,
    title: String(raw.title || ''),
    details: String(raw.details || ''),
    actionTaken: (raw.actionTaken || raw.action_taken || undefined) as string | undefined,
    measuredFollowUp: (raw.measuredFollowUp || raw.measured_follow_up || undefined) as string | undefined,
    standingWaterObserved: Boolean(raw.standingWaterObserved ?? raw.standing_water_observed ?? false),
    symptomsObserved: ((raw.symptomsObserved || raw.symptoms_observed || []) as string[]).filter(
      (s): s is SymptomId => s in SYMPTOM_LABELS
    ),
    isSample: false,
  };
}

export const VyoraWorkspace: React.FC<VyoraWorkspaceProps> = ({ apiClient, onUnauthorized }) => {
  const client = apiClient || defaultClient;
  const { language, setLanguage } = useLanguage();
  const [raw, setRaw] = useState<RawWorkspaceData>({ farms: [], fields: [], histories: [] });
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [selectedFieldId, setSelectedFieldId] = useState<string>('');
  const [scoutFormResetKey, setScoutFormResetKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showProfileEdit, setShowProfileEdit] = useState(false);
  const hydratedLanguageRef = useRef(false);

  const reportError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        setNotice(null);
        setError(L(language, 'Your session is no longer valid. Please sign in again.', 'आपका सत्र अब मान्य नहीं है। कृपया फिर से साइन इन करें।'));
        onUnauthorized?.();
        return;
      }
      setError(apiErrorMessage(err, language));
    },
    [language, onUnauthorized]
  );

  const refreshFromServer = useCallback(
    async (preferredFieldId?: string) => {
      try {
        const [farmsRes, fieldsRes] = await Promise.all([client.listFarms(), client.listFields()]);
        const histories = await Promise.all(fieldsRes.items.map((f) => client.getFieldHistory(f.id)));
        setRaw({ farms: farmsRes.items, fields: fieldsRes.items, histories });
        if (preferredFieldId) setSelectedFieldId(preferredFieldId);
        setError(null);
      } catch (err) {
        reportError(err);
      }
    },
    [client, reportError]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      try {
        const [profileRes, farmsRes, fieldsRes] = await Promise.all([
          client.getProfile(),
          client.listFarms(),
          client.listFields(),
        ]);
        if (!active) return;
        const histories = await Promise.all(fieldsRes.items.map((f) => client.getFieldHistory(f.id)));
        if (!active) return;
        setRaw({ farms: farmsRes.items, fields: fieldsRes.items, histories });
        setProfile(profileRes.profile);
        if (!hydratedLanguageRef.current) {
          hydratedLanguageRef.current = true;
          if (profileRes.profile?.language && profileRes.profile.language !== language) {
            setLanguage(profileRes.profile.language);
          }
        }
        setError(null);
      } catch (err) {
        if (active) reportError(err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  // Keep the profile's saved language in sync when the user flips the header language switch.
  useEffect(() => {
    if (!profile || profile.language === language) return;
    let cancelled = false;
    void client
      .saveProfile({ language })
      .then((res) => {
        if (!cancelled) setProfile(res.profile);
      })
      .catch((err) => {
        if (!cancelled) reportError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [client, language, profile, reportError]);

  const derived = useMemo(() => {
    const farms = raw.farms.map(toFarmRecord);
    const fields = raw.fields.map(toFieldRecord);
    const observations: FieldObservation[] = [];
    const history: FieldHistoryEntry[] = [];
    const assessmentMap: Record<string, ApiAssessment> = {};
    const photographs: ApiPhotograph[] = [];

    for (const h of raw.histories) {
      for (const photo of h.photographs || []) photographs.push(photo);
      for (const obs of h.observations) {
        const mapped = toObservationRecord(obs);
        observations.push(mapped);
        const symptomCount = (obs.symptoms || []).length;
        const details =
          obs.notes ||
          (language === 'hi'
            ? `${symptomCount} लक्षण दर्ज; खड़ा पानी: ${obs.standingWater ? 'हाँ' : 'नहीं'}।`
            : `Recorded ${symptomCount} symptom(s); standing water: ${obs.standingWater ? 'Yes' : 'No'}.`);
        history.push({
          id: `obs-${obs.id}`,
          fieldId: obs.fieldId,
          recordedAt: obs.recordedAt,
          kind: 'observation',
          title:
            language === 'hi'
              ? `खेत का अवलोकन (${cropStageLabel(mapped.cropStage, language)})`
              : `Field observation (${cropStageLabel(mapped.cropStage, language)})`,
          details,
          observationId: obs.id,
          standingWaterObserved: obs.standingWater,
          symptomsObserved: mapped.symptoms,
          measuredFollowUp: obs.soilTestAvailable ? obs.soilTestNotes : undefined,
          isSample: false,
        });
      }
      for (const a of h.assessments) {
        const existing = assessmentMap[a.observationId];
        if (!existing || a.version >= existing.version) {
          assessmentMap[a.observationId] = a;
        }
        history.push({
          id: `assessment-${a.id}`,
          fieldId: a.fieldId,
          recordedAt: a.createdAt,
          kind: 'follow_up',
          title:
            language === 'hi'
              ? `Blood मूल्यांकन · ${a.engineVersion} · v${a.version}`
              : `Blood assessment · ${a.engineVersion} · v${a.version}`,
          details: translateBloodText(a.primaryHypothesis || a.recommendation, language),
          observationId: a.observationId,
          isSample: false,
        });
      }
      for (const fu of h.followUps || []) {
        history.push(mapFollowUpToEntry(h.field.id, fu, 'follow_up'));
      }
      for (const int of h.interventions || []) {
        history.push(mapFollowUpToEntry(h.field.id, int, 'intervention'));
      }
    }

    const store: VyoraLocalStoreState = { schemaVersion: 1, farms, fields, observations, history };
    return { store, assessmentMap, photographs };
  }, [raw, language]);

  useEffect(() => {
    setSelectedFieldId((prev) => {
      if (derived.store.fields.some((f) => f.id === prev)) return prev;
      return derived.store.fields[0]?.id ?? '';
    });
  }, [derived.store.fields]);

  const store = derived.store;
  const activeField: FieldRecord | undefined =
    store.fields.find((field) => field.id === selectedFieldId) ?? store.fields[0];
  const activeFarm = activeField ? store.farms.find((farm) => farm.id === activeField.farmId) : undefined;

  const fieldObservations = useMemo(() => {
    if (!activeField) return [];
    return store.observations
      .filter((obs) => obs.fieldId === activeField.id)
      .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
  }, [activeField, store.observations]);

  const latestObservation: FieldObservation | undefined = fieldObservations[0];

  const fieldHistory = useMemo(() => {
    if (!activeField) return [];
    return store.history.filter((entry) => entry.fieldId === activeField.id);
  }, [activeField, store.history]);

  const latestAssessment = latestObservation ? derived.assessmentMap[latestObservation.id] : undefined;

  const assessment = useMemo(() => {
    if (!latestAssessment) return null;
    return toFieldAssessment(latestAssessment, language);
  }, [latestAssessment, language]);

  const rootZoneLayers = useMemo(() => {
    if (!latestObservation || !latestAssessment) return [];
    return toRootZoneLayers(latestAssessment.rawResult);
  }, [latestObservation, latestAssessment]);

  const activeApiHistory = activeField
    ? raw.histories.find((h) => h.field.id === activeField.id)
    : undefined;

  const historyDiff = useMemo(() => {
    if (!activeField) return null;
    return computeHistoryDiff(activeField, fieldHistory, language);
  }, [activeField, fieldHistory, language]);

  const handleSaveProfile = async (input: ProfileInput): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const res = await client.saveProfile(input);
      setProfile(res.profile);
      if (res.profile.language !== language) setLanguage(res.profile.language);
      setNotice(L(language, 'Profile saved.', 'प्रोफ़ाइल सेव हो गई।'));
      return true;
    } catch (err) {
      reportError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCreateField = async (payload: NewFieldPayload): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      let targetFarmId = payload.existingFarmId;
      if (payload.farmMode === 'new') {
        const farm = await client.createFarm({
          name: payload.newFarmName,
          district: payload.newFarmDistrict,
          state: payload.newFarmState || 'Bihar',
          areaHectares: payload.newFarmAreaHectares,
        });
        targetFarmId = farm.id;
      }
      if (!targetFarmId) {
        setError(L(language, 'Create or select a farm before adding a plot.', 'प्लॉट जोड़ने से पहले खेत बनाएँ या चुनें।'));
        return false;
      }
      const created = await client.createField({
        farmId: targetFarmId,
        name: payload.fieldName,
        crop: payload.crop,
        season: payload.season,
        areaValue: payload.areaValue,
        areaUnit: payload.areaUnit,
        sowingDate: payload.sowingDate,
        soilDescription: payload.soilDescription,
        soilDescriptionSource: 'Farmer-reported',
        soilLabAvailable: payload.soilLabAvailable,
        soilLabSummary: payload.soilLabSummary,
      });
      await refreshFromServer(created.id);
      setNotice(
        L(language, `Saved plot "${created.name}" to the VYORA server.`, `प्लॉट "${created.name}" VYORA सर्वर पर सेव हो गया।`),
      );
      return true;
    } catch (err) {
      reportError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateField = async (fieldId: string, payload: FieldUpdatePayload): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await client.updateField(fieldId, payload);
      await refreshFromServer(updated.id);
      setNotice(L(language, `Updated plot "${updated.name}".`, `प्लॉट "${updated.name}" अपडेट हो गया।`));
      return true;
    } catch (err) {
      reportError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateFarm = async (farmId: string, payload: FarmUpdatePayload): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await client.updateFarm(farmId, payload);
      await refreshFromServer(activeField?.id);
      setNotice(L(language, `Updated farm "${updated.name}".`, `खेत "${updated.name}" अपडेट हो गया।`));
      return true;
    } catch (err) {
      reportError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleAddObservation = async (payload: NewObservationPayload): Promise<boolean> => {
    if (!activeField) return false;
    const shouldAssess = activeField.crop === 'Maize';
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await client.createObservation({
        fieldId: activeField.id,
        recordedAt: new Date().toISOString(),
        cropStage: payload.cropStage,
        symptoms: payload.symptoms,
        standingWater: payload.standingWater,
        standingWaterHours: payload.standingWaterHours,
        waterContext: payload.waterContext,
        soilTestAvailable: payload.soilTestAvailable,
        soilTestNotes: payload.soilTestNotes,
        notes: payload.notes,
      });
      let uploadedCount = 0;
      let uploadError: string | null = null;
      for (const file of payload.photoFiles) {
        try {
          await client.uploadObservationPhoto(created.id, file);
          uploadedCount += 1;
        } catch (err) {
          uploadError = L(
            language,
            `Photo "${file.name}" upload failed: ${apiErrorMessage(err, language)}`,
            `फ़ोटो "${file.name}" अपलोड नहीं हुई: ${apiErrorMessage(err, language)}`,
          );
          break;
        }
      }
      let bloodAssessment: ApiAssessment | null = null;
      let assessmentError: unknown = null;
      if (shouldAssess) {
        try {
          bloodAssessment = await client.assessObservation(created.id);
        } catch (err) {
          assessmentError = err;
        }
      }
      await refreshFromServer(activeField.id);
      if (uploadError || assessmentError) {
        setNotice(null);
        const parts = [uploadError, assessmentError ? apiErrorMessage(assessmentError, language) : null].filter(Boolean);
        setError(
          L(
            language,
            `Observation saved, but: ${parts.join(' · ')}`,
            `अवलोकन सेव हो गया, लेकिन: ${parts.join(' · ')}`,
          ),
        );
        return false;
      }
      const photoNote = uploadedCount > 0
        ? L(language, ` with ${uploadedCount} private photo${uploadedCount === 1 ? '' : 's'}`, ` के साथ ${uploadedCount} निजी फ़ोटो`)
        : '';
      if (bloodAssessment) {
        setNotice(
          L(
            language,
            `Observation saved${photoNote}; Blood assessment ${bloodAssessment.engineVersion} v${bloodAssessment.version} persisted.`,
            `अवलोकन सेव हुआ${photoNote}; Blood मूल्यांकन ${bloodAssessment.engineVersion} v${bloodAssessment.version} सेव हो गया।`,
          ),
        );
      } else {
        setNotice(
          L(
            language,
            `Observation saved${photoNote}. Blood v1 automated assessment applies to maize only.`,
            `अवलोकन सेव हुआ${photoNote}। Blood v1 का स्वचालित मूल्यांकन केवल मक्का पर लागू होता है।`,
          ),
        );
      }
      return true;
    } catch (err) {
      reportError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleAddFollowUp = async (payload: NewFollowUpPayload): Promise<boolean> => {
    if (!activeField) return false;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await client.createFollowUp(activeField.id, {
        kind: payload.kind,
        title: payload.title,
        details: payload.details,
        standingWaterObserved: payload.standingWaterObserved,
        symptomsObserved: payload.symptomsObserved,
        actionTaken: payload.actionTaken,
        measuredFollowUp: payload.measuredFollowUp,
      });
      await refreshFromServer(activeField.id);
      setNotice(L(language, 'Follow-up saved to the VYORA server.', 'फ़ॉलो-अप VYORA सर्वर पर सेव हो गया।'));
      return true;
    } catch (err) {
      reportError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const farm = await client.createFarm({
        name: 'Sample Demo Farm — Kalyanpur Cluster',
        district: 'Samastipur',
        state: 'Bihar',
      });
      const field = await client.createField({
        farmId: farm.id,
        name: 'Plot A — Kharif Maize (Sample Field)',
        crop: 'Maize',
        season: 'Kharif',
        areaValue: 0.8,
        areaUnit: 'hectare',
        soilDescription: 'Alluvial Gangetic loam, low-lying eastern bund (farmer-reported)',
        soilLabAvailable: false,
      });
      const obs = await client.createObservation({
        fieldId: field.id,
        cropStage: 'V4_V6',
        symptoms: ['lower_leaf_yellowing', 'patchy_stunting'],
        standingWater: true,
        standingWaterHours: 36,
        waterContext: 'heavy_rain_poor_drainage',
        soilTestAvailable: false,
        notes:
          'Sample record: Lower leaves turning pale yellow along low-lying eastern edge after 2 days of monsoon rain; water still standing in furrows (~36 hours). Soil lab report not available.',
      });
      await client.assessObservation(obs.id);
      await client.createFollowUp(field.id, {
        kind: 'intervention',
        title: 'Cleared eastern furrow outlet (Sample Demo)',
        details:
          'Opened shallow surface drain at eastern bund to release ponded rainwater. No fertilizer applied while water remained in soil.',
        standingWaterObserved: false,
        symptomsObserved: ['lower_leaf_yellowing', 'patchy_stunting'],
        actionTaken: 'Opened surface drainage channel along eastern bund',
      });
      setScoutFormResetKey((key) => key + 1);
      await refreshFromServer(field.id);
      setNotice(
        L(
          language,
          'Sample demo field created on the VYORA server and assessed by Blood. It is labelled as sample data.',
          'नमूना डेमो खेत VYORA सर्वर पर बना और Blood द्वारा मूल्यांकित हुआ। इसे नमूना डेटा के रूप में चिह्नित किया गया है।',
        ),
      );
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  };

  const needsOnboarding = !profile || !profile.onboardingCompleted;

  return (
    <div className="vyora-workspace" id="vyora-demo-workspace">
      {loading && (
        <p className="vyora-alert vyora-alert-neutral" role="status">
          {L(language, 'Syncing with the VYORA API…', 'VYORA API से सिंक हो रहा है…')}
        </p>
      )}
      {busy && !loading && (
        <p className="vyora-alert vyora-alert-neutral" role="status">
          {L(language, 'Saving to server…', 'सर्वर पर सेव हो रहा है…')}
        </p>
      )}
      {notice && !error && (
        <p className="vyora-alert vyora-alert-ok" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="vyora-alert vyora-alert-warn" role="alert">
          {error}{' '}
          <button type="button" className="vyora-text-link" onClick={() => void refreshFromServer(activeField?.id)}>
            {L(language, 'Retry', 'फिर कोशिश करें')}
          </button>
        </p>
      )}

      {!loading && needsOnboarding && (
        <OnboardingFlow profile={profile} onSaveProfile={handleSaveProfile} />
      )}

      {!loading && !needsOnboarding && profile && (
        <>
          <section className="vyora-card vyora-welcome-bar" aria-label={L(language, 'Your profile', 'आपकी प्रोफ़ाइल')}>
            <div>
              <p className="vyora-heading-xs">{L(language, 'Farmer profile', 'किसान प्रोफ़ाइल')}</p>
              <p className="vyora-welcome-line">
                {L(language, 'Welcome,', 'नमस्ते,')} <strong>{profile.displayName}</strong> ·{' '}
                {profile.district}, {profile.state} ·{' '}
                {profile.primaryCrops.map((c) => cropOptionLabel(c, language)).join(', ')}
                {profile.farmingExperienceYears !== null
                  ? ` · ${L(language, `${profile.farmingExperienceYears} yr experience`, `${profile.farmingExperienceYears} वर्ष अनुभव`)}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              className="vyora-btn vyora-btn-secondary"
              onClick={() => setShowProfileEdit((prev) => !prev)}
              aria-expanded={showProfileEdit}
            >
              {showProfileEdit ? L(language, 'Close profile edit', 'प्रोफ़ाइल संपादन बंद करें') : L(language, 'Edit profile', 'प्रोफ़ाइल बदलें')}
            </button>
          </section>

          {showProfileEdit && (
            <ProfileSettingsPanel
              profile={profile}
              onSaveProfile={handleSaveProfile}
              onClose={() => setShowProfileEdit(false)}
            />
          )}

          <FarmFieldPanel
            farms={store.farms}
            fields={store.fields}
            selectedFieldId={activeField?.id ?? ''}
            profileState={profile.state}
            profileDistrict={profile.district}
            onSelectField={setSelectedFieldId}
            onCreateField={handleCreateField}
            onUpdateField={handleUpdateField}
            onUpdateFarm={handleUpdateFarm}
            onResetDemo={() => void handleResetDemo()}
          />

          {activeField && (
            <>
              <FieldContextSummary
                farm={activeFarm}
                field={activeField}
                observationCount={fieldObservations.length}
              />

              <div className="vyora-workspace-grid">
                {activeField.crop === 'Maize' ? (
                  <FieldScoutForm
                    key={`${activeField.id}-${scoutFormResetKey}`}
                    fieldName={activeField.name}
                    onSubmitObservation={handleAddObservation}
                  />
                ) : (
                  <section className="vyora-card">
                    <h2 className="vyora-heading-sm">{L(language, 'Field observation', 'खेत का अवलोकन')}</h2>
                    <p className="vyora-muted-text">
                      {L(
                        language,
                        `Blood v1 observation guides and assessment rules are calibrated for maize only. You can keep records for ${fieldCropLabel(activeField.crop, language)} fields, but automated assessment is not available for this crop yet.`,
                        `Blood v1 के अवलोकन और मूल्यांकन नियम केवल मक्का के लिए तैयार हैं। ${fieldCropLabel(activeField.crop, language)} खेतों का रिकॉर्ड रखा जा सकता है, लेकिन इस फसल के लिए स्वचालित मूल्यांकन अभी उपलब्ध नहीं है।`,
                      )}
                    </p>
                  </section>
                )}

                {latestObservation && assessment ? (
                  <EvidenceAssessmentPanel
                    observation={latestObservation}
                    assessment={assessment}
                  />
                ) : (
                  <section className="vyora-card">
                    <h2 className="vyora-heading-sm">{L(language, 'Evidence-Based Assessment', 'प्रमाण-आधारित मूल्यांकन')}</h2>
                    <p className="vyora-muted-text">
                      {activeField.crop !== 'Maize'
                        ? L(
                            language,
                            'Blood v1 automated assessment is currently calibrated for maize only. No assessment is generated for this plot.',
                            'Blood v1 का स्वचालित मूल्यांकन अभी केवल मक्का के लिए तैयार है। इस प्लॉट के लिए कोई मूल्यांकन नहीं बनाया जाता।',
                          )
                        : latestObservation
                          ? L(
                              language,
                              'This observation has no persisted Blood assessment yet.',
                              'इस अवलोकन का अभी कोई सेव किया गया Blood मूल्यांकन नहीं है।',
                            )
                          : L(
                              language,
                              `No field observation recorded yet for ${activeField.name}. Record what you see in the field form to get a Blood assessment.`,
                              `${activeField.name} के लिए अभी कोई खेत अवलोकन दर्ज नहीं है। Blood मूल्यांकन के लिए फ़ॉर्म में जो दिखे वह दर्ज करें।`,
                            )}
                    </p>
                  </section>
                )}
              </div>

              {latestObservation && rootZoneLayers.length > 0 && (
                <RootZoneCrossSection
                  observation={latestObservation}
                  layers={rootZoneLayers}
                />
              )}

              <PlantBlackBox
                key={activeField.id}
                field={activeField}
                api={client}
                observations={activeApiHistory?.observations || []}
                assessments={activeApiHistory?.assessments || []}
                onChanged={() => refreshFromServer(activeField.id)}
              />

              <FieldPhotographs
                photographs={derived.photographs.filter((photo) => photo.fieldId === activeField.id)}
                resolveUrl={(url) => client.resolveUrl(url)}
                onRefresh={() => void refreshFromServer(activeField.id)}
              />

              <FieldHistoryTimeline
                field={activeField}
                entries={fieldHistory}
                diffSummary={historyDiff}
                onAddFollowUp={handleAddFollowUp}
              />
            </>
          )}
        </>
      )}
    </div>
  );
};
