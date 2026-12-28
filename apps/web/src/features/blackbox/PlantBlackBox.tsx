import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  type ApiAssessment,
  type ApiComparisonResponse,
  type ApiCropCycle,
  type ApiEvolutionResponse,
  type ApiField,
  type ApiFieldIntelligence,
  type ApiFollowUp,
  type ApiIntervention,
  type ApiInterventionType,
  type ApiObservation,
  type ApiTimeline,
  type ApiTimelineFilter,
  type VyoraApiClient,
} from '../../data/apiClient';
import {
  L,
  cropStageLabel,
  fieldCropLabel,
  formatDate,
  formatDateTime,
  seasonLabel,
  symptomLabel,
  useLanguage,
  type Language,
} from '../../i18n';
import type { CropStageId, SymptomId } from '../../domain/models';
import {
  CROP_STAGE_RECORD_IDS,
  INTERVENTION_TYPE_IDS,
  TIMELINE_FILTERS,
  bloodItemLabel,
  comparisonStatusLabel,
  cropStageRecordLabel,
  evolutionStatusLabel,
  informationCodeLabel,
  interventionTypeLabel,
  provenanceLabel,
  timelineEventLabel,
  translateM5Text,
} from './blackboxI18n';

const TIMELINE_PAGE_SIZE = 8;

type TabId = 'overview' | 'timeline' | 'compare' | 'evolution' | 'actions';

const TABS: { id: TabId; en: string; hi: string }[] = [
  { id: 'overview', en: 'Overview', hi: 'सारांश' },
  { id: 'timeline', en: 'Timeline', hi: 'समय-क्रम' },
  { id: 'compare', en: 'Compare observations', hi: 'अवलोकन तुलना' },
  { id: 'evolution', en: 'Assessment evolution', hi: 'मूल्यांकन का बदलाव' },
  { id: 'actions', en: 'Record & follow-ups', hi: 'दर्ज करें और फ़ॉलो-अप' },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultDueIso(): string {
  const date = new Date();
  date.setDate(date.getDate() + 3);
  return date.toISOString().slice(0, 10);
}

function shortId(id: string | null | undefined): string {
  if (!id) return '—';
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}

function panelErrorMessage(err: unknown, language: Language): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return L(
        language,
        `Could not reach the VYORA API (${err.code}).`,
        `VYORA API से संपर्क नहीं हो पाया (${err.code})।`
      );
    }
    if (err.status === 404) {
      return L(language, 'That record was not found on the server.', 'वह रिकॉर्ड सर्वर पर नहीं मिला।');
    }
    if (err.code === 'VALIDATION_ERROR') {
      return L(language, 'The server rejected some entered details. Check the values and try again.', 'सर्वर ने कुछ भरी गई जानकारी स्वीकार नहीं की। जानकारी जाँचें और फिर कोशिश करें।');
    }
    if (err.code === 'FOLLOW_UP_CLOSED') {
      return L(language, 'This follow-up is already closed and cannot be reopened.', 'यह फ़ॉलो-अप बंद हो चुका है और इसे फिर से खोला नहीं जा सकता।');
    }
    return L(language, `Server error: ${err.message} (${err.code})`, `सर्वर त्रुटि: ${err.message} (${err.code})`);
  }
  return err instanceof Error ? err.message : L(language, 'Unexpected error', 'अनपेक्षित त्रुटि');
}

function stageValueLabel(stage: string, language: Language): string {
  if ((['VE_V2', 'V4_V6', 'V8_V12', 'VT_R1', 'R2_R5'] as string[]).includes(stage)) {
    return cropStageLabel(stage as CropStageId, language);
  }
  return translateM5Text(stage, language);
}

function symptomsText(symptoms: string[], language: Language): string {
  if (!symptoms || symptoms.length === 0) {
    return L(language, 'No symptoms reported', 'कोई लक्षण नहीं बताए गए');
  }
  return symptoms.map((s) => symptomLabel(s as SymptomId, language)).join(', ');
}

interface PlantBlackBoxProps {
  field: Pick<ApiField, 'id' | 'name' | 'crop' | 'season'>;
  api: VyoraApiClient;
  observations: ApiObservation[];
  assessments: ApiAssessment[];
  onChanged: () => Promise<void> | void;
}

export const PlantBlackBox: React.FC<PlantBlackBoxProps> = ({
  field,
  api,
  observations,
  assessments,
  onChanged,
}) => {
  const { language } = useLanguage();
  const [tab, setTab] = useState<TabId>('overview');
  const [coreLoading, setCoreLoading] = useState(true);
  const [intelligence, setIntelligence] = useState<ApiFieldIntelligence | null>(null);
  const [cropCycle, setCropCycle] = useState<ApiCropCycle | null>(null);
  const [followUps, setFollowUps] = useState<ApiFollowUp[]>([]);
  const [interventions, setInterventions] = useState<ApiIntervention[]>([]);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelNotice, setPanelNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [localRefresh, setLocalRefresh] = useState(0);
  const fieldIdRef = useRef(field.id);
  const historySignatureRef = useRef(`${observations.length}:${assessments.length}`);

  const [filter, setFilter] = useState<ApiTimelineFilter>('all');
  const [page, setPage] = useState(0);
  const [timeline, setTimeline] = useState<ApiTimeline | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState<string | null>(null);

  const [compareFirst, setCompareFirst] = useState('');
  const [compareSecond, setCompareSecond] = useState('');
  const [comparison, setComparison] = useState<ApiComparisonResponse | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  const [evolutionId, setEvolutionId] = useState('');
  const [evolution, setEvolution] = useState<ApiEvolutionResponse | null>(null);
  const [evolutionLoading, setEvolutionLoading] = useState(false);
  const [evolutionError, setEvolutionError] = useState<string | null>(null);

  const [stageForm, setStageForm] = useState({
    stage: 'vegetative_growth',
    observedOn: todayIso(),
    notes: '',
    correctsStageId: '',
  });
  const [cycleForm, setCycleForm] = useState({
    crop: '',
    sowingDate: '',
    harvestDate: '',
    harvestQuantity: '',
    harvestUnit: '',
    notes: '',
  });
  const [interventionForm, setInterventionForm] = useState({
    type: 'irrigation' as ApiInterventionType,
    date: todayIso(),
    description: '',
    product: '',
    quantity: '',
    unit: '',
    notes: '',
  });
  const [followUpForm, setFollowUpForm] = useState({
    reason: '',
    dueDate: defaultDueIso(),
    observationId: '',
    notes: '',
  });
  const [outcomeDrafts, setOutcomeDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (fieldIdRef.current !== field.id) {
      fieldIdRef.current = field.id;
      setTab('overview');
      setFilter('all');
      setPage(0);
      setTimeline(null);
      setIntelligence(null);
      setCropCycle(null);
      setFollowUps([]);
      setInterventions([]);
      setCompareFirst('');
      setCompareSecond('');
      setComparison(null);
      setEvolutionId('');
      setEvolution(null);
      setPanelError(null);
      setPanelNotice(null);
      setStageForm({ stage: 'vegetative_growth', observedOn: todayIso(), notes: '', correctsStageId: '' });
      setInterventionForm({ type: 'irrigation', date: todayIso(), description: '', product: '', quantity: '', unit: '', notes: '' });
      setFollowUpForm({ reason: '', dueDate: defaultDueIso(), observationId: '', notes: '' });
      setOutcomeDrafts({});
    }
  }, [field.id]);

  useEffect(() => {
    const next = `${observations.length}:${assessments.length}`;
    if (historySignatureRef.current === next) return;
    historySignatureRef.current = next;
    setLocalRefresh((n) => n + 1);
  }, [observations.length, assessments.length]);

  const loadCore = useCallback(async () => {
    setCoreLoading(true);
    try {
      const [intel, cycle, fuRes, intRes] = await Promise.all([
        api.getFieldIntelligence(field.id),
        api.getCropCycle(field.id),
        api.listFollowUps(field.id),
        api.listInterventions(field.id),
      ]);
      setIntelligence(intel);
      setCropCycle(cycle);
      setFollowUps(fuRes.items);
      setInterventions(intRes.items);
    } catch (err) {
      setPanelError(panelErrorMessage(err, language));
    } finally {
      setCoreLoading(false);
    }
  }, [api, field.id, language]);

  useEffect(() => {
    setPanelError(null);
    void loadCore();
  }, [loadCore, localRefresh]);

  useEffect(() => {
    if (!cropCycle) return;
    setCycleForm({
      crop: cropCycle.crop || '',
      sowingDate: cropCycle.sowingDate || '',
      harvestDate: cropCycle.harvestDate || '',
      harvestQuantity: cropCycle.harvestQuantity === null ? '' : String(cropCycle.harvestQuantity),
      harvestUnit: cropCycle.harvestUnit || '',
      notes: cropCycle.notes || '',
    });
  }, [cropCycle]);

  useEffect(() => {
    let active = true;
    setTimelineLoading(true);
    setTimelineError(null);
    api
      .getTimeline(field.id, { filter, limit: TIMELINE_PAGE_SIZE, offset: page * TIMELINE_PAGE_SIZE })
      .then((res) => {
        if (active) setTimeline(res);
      })
      .catch((err) => {
        if (active) setTimelineError(panelErrorMessage(err, language));
      })
      .finally(() => {
        if (active) setTimelineLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, field.id, filter, page, localRefresh, language]);

  const observationsChronological = useMemo(() => {
    return [...observations].sort((a, b) => {
      const diff = new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime();
      if (diff !== 0) return diff;
      const createdDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (createdDiff !== 0) return createdDiff;
      return a.id.localeCompare(b.id);
    });
  }, [observations]);

  const assessmentsLatestFirst = useMemo(() => {
    return [...assessments].sort((a, b) => {
      const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (diff !== 0) return diff;
      return (b.version || 0) - (a.version || 0);
    });
  }, [assessments]);

  useEffect(() => {
    const ids = observationsChronological.map((o) => o.id);
    setCompareFirst((prev) => {
      if (prev && ids.includes(prev)) return prev;
      return ids.length >= 2 ? ids[ids.length - 2] : ids[0] || '';
    });
    setCompareSecond((prev) => {
      if (prev && ids.includes(prev)) return prev;
      return ids.length >= 2 ? ids[ids.length - 1] : '';
    });
  }, [observationsChronological]);

  useEffect(() => {
    if (assessmentsLatestFirst.length === 0) {
      setEvolutionId('');
      setEvolution(null);
      return;
    }
    setEvolutionId((prev) => {
      if (prev && assessmentsLatestFirst.some((a) => a.id === prev)) return prev;
      return assessmentsLatestFirst[0].id;
    });
  }, [assessmentsLatestFirst]);

  useEffect(() => {
    if (!compareFirst || !compareSecond) {
      setComparison(null);
      return;
    }
    if (compareFirst === compareSecond) {
      setComparison(null);
      setCompareError(L(language, 'Choose two different observations to compare.', 'तुलना के लिए दो अलग-अलग अवलोकन चुनें।'));
      return;
    }
    let active = true;
    setCompareLoading(true);
    setCompareError(null);
    api
      .compareObservations(compareFirst, compareSecond)
      .then((res) => {
        if (active) setComparison(res);
      })
      .catch((err) => {
        if (active) {
          setComparison(null);
          setCompareError(panelErrorMessage(err, language));
        }
      })
      .finally(() => {
        if (active) setCompareLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, compareFirst, compareSecond, localRefresh, language]);

  useEffect(() => {
    if (!evolutionId) {
      setEvolution(null);
      return;
    }
    let active = true;
    setEvolutionLoading(true);
    setEvolutionError(null);
    api
      .getAssessmentEvolution(evolutionId)
      .then((res) => {
        if (active) setEvolution(res);
      })
      .catch((err) => {
        if (active) {
          setEvolution(null);
          setEvolutionError(panelErrorMessage(err, language));
        }
      })
      .finally(() => {
        if (active) setEvolutionLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, evolutionId, localRefresh, language]);

  const afterMutation = useCallback(
    async (notice: string) => {
      await onChanged();
      setLocalRefresh((n) => n + 1);
      setPanelNotice(notice);
    },
    [onChanged]
  );

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyAction(label);
    setPanelError(null);
    setPanelNotice(null);
    try {
      await fn();
    } catch (err) {
      setPanelError(panelErrorMessage(err, language));
    } finally {
      setBusyAction(null);
    }
  };

  const submitStage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!stageForm.stage) return;
    await runAction('stage', async () => {
      await api.recordCropStage(field.id, {
        stage: stageForm.stage as ApiCropCycle['stageHistory'][number]['stage'],
        observedOn: stageForm.observedOn || undefined,
        notes: stageForm.notes.trim() || undefined,
        correctsStageId: stageForm.correctsStageId || undefined,
      });
      setStageForm({ stage: stageForm.stage, observedOn: todayIso(), notes: '', correctsStageId: '' });
      await afterMutation(
        stageForm.correctsStageId
          ? L(language, 'Stage correction saved. Earlier stage records remain preserved.', 'अवस्था सुधार सेव हुआ। पहले के अवस्था रिकॉर्ड सुरक्षित हैं।')
          : L(language, 'Crop stage recorded.', 'फसल की अवस्था दर्ज हुई।')
      );
    });
  };

  const submitCycle = async (event: React.FormEvent) => {
    event.preventDefault();
    const quantityText = cycleForm.harvestQuantity.trim();
    let quantity: number | null = null;
    if (quantityText) {
      const parsed = Number(quantityText);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setPanelError(L(language, 'Harvest quantity must be a non-negative number.', 'कटाई की मात्रा शून्य या उससे ज़्यादा संख्या होनी चाहिए।'));
        return;
      }
      quantity = parsed;
    }
    await runAction('cycle', async () => {
      await api.updateCropCycle(field.id, {
        crop: cycleForm.crop.trim() || undefined,
        sowingDate: cycleForm.sowingDate || null,
        harvestDate: cycleForm.harvestDate || null,
        harvestQuantity: quantity,
        harvestUnit: cycleForm.harvestUnit.trim() || null,
        notes: cycleForm.notes,
      });
      await afterMutation(L(language, 'Crop cycle and harvest details saved.', 'फसल चक्र और कटाई का विवरण सेव हुआ।'));
    });
  };

  const submitIntervention = async (event: React.FormEvent) => {
    event.preventDefault();
    if (interventionForm.description.trim().length < 2) {
      setPanelError(L(language, 'Describe what was done (at least 2 characters).', 'क्या किया गया, इसका विवरण लिखें (कम से कम 2 अक्षर)।'));
      return;
    }
    const qtyText = interventionForm.quantity.trim();
    let quantity: number | null = null;
    if (qtyText) {
      const parsed = Number(qtyText);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setPanelError(L(language, 'Quantity must be a non-negative number.', 'मात्रा शून्य या उससे ज़्यादा संख्या होनी चाहिए।'));
        return;
      }
      quantity = parsed;
    }
    await runAction('intervention', async () => {
      await api.createIntervention(field.id, {
        type: interventionForm.type,
        date: interventionForm.date || undefined,
        description: interventionForm.description.trim(),
        product: interventionForm.product.trim() || undefined,
        quantity,
        unit: interventionForm.unit.trim() || undefined,
        notes: interventionForm.notes.trim() || undefined,
      });
      setInterventionForm({ type: interventionForm.type, date: todayIso(), description: '', product: '', quantity: '', unit: '', notes: '' });
      await afterMutation(L(language, 'Intervention recorded as farmer-reported.', 'खेत का कार्य किसान द्वारा बताए अनुसार दर्ज हुआ।'));
    });
  };

  const submitFollowUp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (followUpForm.reason.trim().length < 2) {
      setPanelError(L(language, 'Write a short reason for the follow-up.', 'फ़ॉलो-अप का छोटा कारण लिखें।'));
      return;
    }
    if (!followUpForm.dueDate) {
      setPanelError(L(language, 'Choose a due date for the follow-up.', 'फ़ॉलो-अप की तारीख चुनें।'));
      return;
    }
    await runAction('followup', async () => {
      await api.createScheduledFollowUp(field.id, {
        reason: followUpForm.reason.trim(),
        dueDate: followUpForm.dueDate,
        notes: followUpForm.notes.trim() || undefined,
        observationId: followUpForm.observationId || undefined,
      });
      setFollowUpForm({ reason: '', dueDate: defaultDueIso(), observationId: '', notes: '' });
      await afterMutation(L(language, 'Follow-up scheduled.', 'फ़ॉलो-अप तय हुआ।'));
    });
  };

  const completeFollowUp = async (item: ApiFollowUp) => {
    await runAction(`complete-${item.id}`, async () => {
      await api.updateFollowUp(item.id, {
        status: 'completed',
        outcomeNotes: (outcomeDrafts[item.id] || '').trim() || null,
      });
      setOutcomeDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      await afterMutation(L(language, 'Follow-up marked completed with outcome.', 'फ़ॉलो-अप परिणाम के साथ पूरा दर्ज हुआ।'));
    });
  };

  const cancelFollowUp = async (item: ApiFollowUp) => {
    await runAction(`cancel-${item.id}`, async () => {
      await api.updateFollowUp(item.id, { status: 'cancelled' });
      await afterMutation(L(language, 'Follow-up cancelled.', 'फ़ॉलो-अप रद्द हुआ।'));
    });
  };

  const timelineDescription = (item: ApiTimeline['items'][number]): React.ReactNode => {
    const d = item.data || {};
    switch (item.eventType) {
      case 'field_created':
        return `${String(d.name || field.name)} · ${fieldCropLabel(field.crop, language)}`;
      case 'crop_planted':
        return `${fieldCropLabel(String(d.crop || field.crop), language)} · ${seasonLabel(String(d.season || field.season), language)}${d.sowingDate ? ` · ${L(language, 'Sown', 'बुवाई')} ${formatDate(String(d.sowingDate), language)}` : ''}`;
      case 'crop_stage_recorded':
        return (
          <>
            <strong>{cropStageRecordLabel(String(d.stage || ''), language)}</strong>
            {d.observedOn ? ` · ${L(language, 'Seen on', 'देखा गया')} ${formatDate(String(d.observedOn), language)}` : ''}
            {d.isCorrection ? ` · ${L(language, 'Correction (earlier records preserved)', 'सुधार (पुराने रिकॉर्ड सुरक्षित)')}` : ''}
            {d.notes ? ` · ${String(d.notes)}` : ''}
          </>
        );
      case 'observation_submitted':
        return (
          <>
            {stageValueLabel(String(d.cropStage || ''), language)} ·{' '}
            {symptomsText((d.symptoms as string[]) || [], language)} ·{' '}
            {d.standingWater ? L(language, 'standing water reported', 'खड़ा पानी बताया गया') : L(language, 'no standing water reported', 'खड़ा पानी नहीं बताया गया')}
          </>
        );
      case 'photograph_uploaded':
        return (
          <>
            {String(d.fileName || L(language, 'Photograph', 'फ़ोटो'))}
            {typeof d.url === 'string' && d.url ? (
              <span className="vyora-bb-inline-photo">
                <img
                  src={api.resolveUrl(String(d.url)) || ''}
                  alt={L(language, `Field photograph ${String(d.fileName || '')}`, `खेत की फ़ोटो ${String(d.fileName || '')}`)}
                  loading="lazy"
                />
              </span>
            ) : null}
          </>
        );
      case 'assessment_generated':
      case 'assessment_updated':
      case 'assessment_superseded':
        return (
          <>
            {d.engineVersion ? `Blood ${String(d.engineVersion)} · ` : ''}
            {d.version ? `v${String(d.version)}` : ''}
            {d.primaryHypothesis ? ` · ${translateM5Text(String(d.primaryHypothesis), language)}` : ''}
            {item.eventType === 'assessment_superseded' && d.supersededAssessmentId
              ? ` · ${L(language, 'replaced earlier version', 'पहले का संस्करण बदला')}`
              : ''}
          </>
        );
      case 'intervention_recorded':
        return (
          <>
            <strong>{interventionTypeLabel(String(d.interventionType || 'other'), language)}</strong>
            {d.date ? ` · ${formatDate(String(d.date), language)}` : ''}
            {d.description ? ` · ${String(d.description)}` : ''}
          </>
        );
      case 'follow_up_scheduled':
      case 'follow_up_completed':
      case 'follow_up_cancelled':
        return (
          <>
            {String(d.reason || L(language, 'Follow-up', 'फ़ॉलो-अप'))}
            {d.dueDate ? ` · ${L(language, 'Due', 'तारीख')} ${formatDate(String(d.dueDate), language)}` : ''}
            {d.outcomeNotes ? ` · ${L(language, 'Outcome', 'परिणाम')}: ${String(d.outcomeNotes)}` : ''}
          </>
        );
      case 'harvest_recorded':
        return (
          <>
            {d.harvestDate ? `${L(language, 'Harvested', 'कटाई')} ${formatDate(String(d.harvestDate), language)}` : L(language, 'Harvest details updated', 'कटाई का विवरण बदला')}
            {d.harvestQuantity !== null && d.harvestQuantity !== undefined
              ? ` · ${String(d.harvestQuantity)} ${String(d.harvestUnit || '')}`
              : ''}
          </>
        );
      case 'field_info_updated':
        return `${L(language, 'Changed:', 'बदला:')} ${((d.changedFields as string[]) || []).join(', ')}`;
      default:
        return JSON.stringify(d);
    }
  };

  const pendingFollowUps = followUps.filter((f) => f.status === 'pending');
  const completedFollowUps = followUps.filter((f) => f.status === 'completed');
  const cancelledFollowUps = followUps.filter((f) => f.status === 'cancelled');
  const recentInterventions = interventions.slice(0, 3);
  const totalPages = timeline ? Math.max(1, Math.ceil(timeline.total / TIMELINE_PAGE_SIZE)) : 1;
  const currentStageLabel = cropCycle?.currentStage
    ? cropStageRecordLabel(cropCycle.currentStage.stage, language)
    : L(language, 'Not recorded yet', 'अभी दर्ज नहीं');
  const latestObservation = observationsChronological[observationsChronological.length - 1];
  const summary = intelligence?.intelligence;

  return (
    <section className="vyora-card vyora-bb" id="vyora-plant-black-box" aria-labelledby="vyora-bb-title">
      <div className="vyora-panel-header">
        <div>
          <p className="vyora-heading-xs">{L(language, 'Plant Black Box', 'प्लांट ब्लैक बॉक्स')}</p>
          <h2 id="vyora-bb-title" className="vyora-heading-md">
            {L(language, 'Field intelligence record', 'खेत का बुद्धिमान रिकॉर्ड')}: {field.name}
          </h2>
          <p className="vyora-muted-text">
            {L(
              language,
              'A chronological record of what was observed, recorded, assessed and still missing. Observed and measured facts stay separate from inferred assessments, and timing alone never proves cause.',
              'जो देखा गया, दर्ज हुआ, मूल्यांकन हुआ और जो अभी कम है — सबका समय-क्रम रिकॉर्ड। देखे और मापे गए तथ्य अनुमानित मूल्यांकन से अलग रहते हैं, और केवल समय से कारण साबित नहीं होता।'
            )}
          </p>
          <div className="vyora-badge-group vyora-bb-badges">
            <span className="vyora-badge vyora-badge-neutral">
              {fieldCropLabel(field.crop, language)} · {seasonLabel(field.season, language)}
            </span>
            <span className="vyora-badge vyora-badge-local">
              {L(language, 'Stage', 'अवस्था')}: {currentStageLabel}
            </span>
            <span className={`vyora-badge ${(summary?.missing_information || []).length > 0 ? 'vyora-badge-sample' : 'vyora-badge-neutral'}`}>
              {L(language, 'Missing items', 'कम जानकारी')}: {summary?.missing_information?.length ?? '…'}
            </span>
            {pendingFollowUps.length > 0 && (
              <span className="vyora-badge vyora-badge-sample">
                {L(language, 'Pending follow-ups', 'बाकी फ़ॉलो-अप')}: {pendingFollowUps.length}
              </span>
            )}
          </div>
        </div>
        <button type="button" className="vyora-btn vyora-btn-ghost" onClick={() => void loadCore()}>
          {L(language, 'Refresh record', 'रिकॉर्ड रीफ़्रेश करें')}
        </button>
      </div>

      {panelNotice && (
        <p className="vyora-alert vyora-alert-ok" role="status">
          {panelNotice}
        </p>
      )}
      {panelError && (
        <p className="vyora-alert vyora-alert-warn" role="alert">
          {panelError}
        </p>
      )}
      {coreLoading && !intelligence && (
        <p className="vyora-alert vyora-alert-neutral" role="status">
          {L(language, 'Loading field record…', 'खेत का रिकॉर्ड लोड हो रहा है…')}
        </p>
      )}

      <div className="vyora-bb-tabs" role="tablist" aria-label={L(language, 'Plant Black Box sections', 'प्लांट ब्लैक बॉक्स अनुभाग')}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`vyora-bb-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`vyora-bb-panel-${item.id}`}
            className={`vyora-bb-tab ${tab === item.id ? 'is-active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {language === 'hi' ? item.hi : item.en}
          </button>
        ))}
      </div>

      <div
        id={`vyora-bb-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`vyora-bb-tab-${tab}`}
        className="vyora-bb-panel"
      >
        {tab === 'overview' && (
          <div className="vyora-stack">
            <div className="vyora-bb-stats" aria-label={L(language, 'Record counts', 'रिकॉर्ड की गिनती')}>
              <div className="vyora-bb-stat">
                <span>{L(language, 'Observations', 'अवलोकन')}</span>
                <strong>{intelligence?.counts.observations ?? observations.length}</strong>
              </div>
              <div className="vyora-bb-stat">
                <span>{L(language, 'Assessments', 'मूल्यांकन')}</span>
                <strong>{intelligence?.counts.assessments ?? assessments.length}</strong>
              </div>
              <div className="vyora-bb-stat">
                <span>{L(language, 'Interventions', 'खेत के कार्य')}</span>
                <strong>{interventions.length}</strong>
              </div>
              <div className="vyora-bb-stat">
                <span>{L(language, 'Pending follow-ups', 'बाकी फ़ॉलो-अप')}</span>
                <strong>{pendingFollowUps.length}</strong>
              </div>
              <div className="vyora-bb-stat">
                <span>{L(language, 'Photographs', 'फ़ोटो')}</span>
                <strong>{intelligence?.counts.photographs ?? 0}</strong>
              </div>
            </div>

            {intelligence && summary && (
              <section className="vyora-bb-section" aria-labelledby="vyora-bb-summary-title">
                <h3 id="vyora-bb-summary-title" className="vyora-heading-sm">
                  {L(language, 'Deterministic field summary', 'तय नियमों से खेत का सार')}
                </h3>
                <p className="vyora-helper-text">
                  Blood {summary.engine_version} · {L(language, 'aggregated from saved records only', 'केवल सेव किए गए रिकॉर्ड से बना')}
                </p>
                <div className="vyora-bb-grid">
                  <div className="vyora-bb-subcard">
                    <h4 className="vyora-heading-xs">{L(language, 'Changes over time', 'समय के साथ बदलाव')}</h4>
                    {summary.changes.length === 0 ? (
                      <p className="vyora-muted-text">{L(language, 'No changes recorded yet.', 'अभी कोई बदलाव दर्ज नहीं।')}</p>
                    ) : (
                      <ul className="vyora-bb-list">
                        {summary.changes.map((change) => (
                          <li key={change.code}>{translateM5Text(change.detail, language)}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="vyora-bb-subcard">
                    <h4 className="vyora-heading-xs">{L(language, 'Important missing information', 'ज़रूरी कम जानकारी')}</h4>
                    {summary.missing_information.length === 0 ? (
                      <p className="vyora-muted-text">{L(language, 'No missing items listed.', 'कोई कमी सूचीबद्ध नहीं।')}</p>
                    ) : (
                      <ul className="vyora-bb-chip-list">
                        {summary.missing_information.map((item) => (
                          <li key={item.code} className="vyora-bb-missing-chip">
                            {informationCodeLabel(item.code, language)}
                            <span className="vyora-tag vyora-tag-missing">{provenanceLabel(item.provenance, language)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                {summary.cautions.length > 0 && (
                  <ul className="vyora-bb-cautions">
                    {summary.cautions.map((caution) => (
                      <li key={caution}>{translateM5Text(caution, language)}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <div className="vyora-bb-grid">
              <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-crop-title">
                <h3 id="vyora-bb-crop-title" className="vyora-heading-xs">{L(language, 'Crop cycle & lifecycle', 'फसल चक्र और जीवन-क्रम')}</h3>
                <dl className="vyora-bb-facts">
                  <div><dt>{L(language, 'Crop', 'फसल')}</dt><dd>{fieldCropLabel(cropCycle?.crop || field.crop, language)} · {seasonLabel(cropCycle?.season || field.season, language)}</dd></div>
                  <div><dt>{L(language, 'Sowing / transplanting', 'बुवाई / रोपाई')}</dt><dd>{cropCycle?.sowingDate ? formatDate(cropCycle.sowingDate, language) : L(language, 'Not recorded', 'दर्ज नहीं')}</dd></div>
                  <div><dt>{L(language, 'Current recorded stage', 'वर्तमान दर्ज अवस्था')}</dt><dd>{currentStageLabel}{cropCycle?.currentStage ? ` · ${formatDate(cropCycle.currentStage.observedOn, language)}` : ''}</dd></div>
                  <div><dt>{L(language, 'Stage records', 'अवस्था रिकॉर्ड')}</dt><dd>{cropCycle?.stageHistory.length ?? 0}</dd></div>
                  <div><dt>{L(language, 'Harvest', 'कटाई')}</dt><dd>{cropCycle?.harvestDate ? formatDate(cropCycle.harvestDate, language) : L(language, 'Not recorded', 'दर्ज नहीं')}</dd></div>
                  <div><dt>{L(language, 'Harvest quantity', 'कटाई की मात्रा')}</dt><dd>{cropCycle && cropCycle.harvestQuantity !== null ? `${cropCycle.harvestQuantity} ${cropCycle.harvestUnit || ''}` : L(language, 'Not recorded', 'दर्ज नहीं')}</dd></div>
                  <div><dt>{L(language, 'Cycle notes', 'फसल चक्र नोट')}</dt><dd>{cropCycle?.notes || L(language, 'Not recorded', 'दर्ज नहीं')}</dd></div>
                </dl>
                <p className="vyora-helper-text">
                  {L(language, 'Stage is shown only when recorded by a person; elapsed days alone never infer a stage.', 'अवस्था तभी दिखती है जब किसी व्यक्ति ने दर्ज की हो; केवल बीते दिनों से अवस्था अनुमानित नहीं की जाती।')}
                </p>
                <button type="button" className="vyora-btn vyora-btn-secondary" onClick={() => setTab('actions')}>
                  {L(language, 'Record stage or harvest', 'अवस्था या कटाई दर्ज करें')}
                </button>
              </section>

              <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-known-title">
                <h3 id="vyora-bb-known-title" className="vyora-heading-xs">{L(language, 'Known vs missing', 'ज्ञात बनाम कम जानकारी')}</h3>
                <p className="vyora-muted-text">{L(language, 'Known information', 'ज्ञात जानकारी')}</p>
                <ul className="vyora-bb-chip-list">
                  {(intelligence?.known || []).map((item) => (
                    <li key={item.code} className="vyora-bb-known-chip">
                      {informationCodeLabel(item.code, language)}
                      <span className="vyora-tag vyora-tag-reported">{provenanceLabel(item.provenance, language)}</span>
                    </li>
                  ))}
                </ul>
                <p className="vyora-muted-text">{L(language, 'Not yet recorded', 'अभी दर्ज नहीं')}</p>
                {(summary?.missing_information || []).length === 0 ? (
                  <p className="vyora-muted-text">{L(language, 'No missing items listed.', 'कोई कमी सूचीबद्ध नहीं।')}</p>
                ) : (
                  <ul className="vyora-bb-chip-list">
                    {(summary?.missing_information || []).map((item) => (
                      <li key={item.code} className="vyora-bb-missing-chip">
                        {informationCodeLabel(item.code, language)}
                        <span className="vyora-tag vyora-tag-missing">{provenanceLabel(item.provenance, language)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-latest-obs-title">
                <h3 id="vyora-bb-latest-obs-title" className="vyora-heading-xs">{L(language, 'Latest observation', 'नवीनतम अवलोकन')}</h3>
                {intelligence?.latestObservation ? (
                  <>
                    <p className="vyora-muted-text">
                      {formatDateTime(intelligence.latestObservation.recordedAt, language)} ·{' '}
                      {stageValueLabel(intelligence.latestObservation.cropStage, language)}
                    </p>
                    <p><strong>{L(language, 'Symptoms', 'लक्षण')}:</strong> {symptomsText(intelligence.latestObservation.symptoms, language)}</p>
                    <p className="vyora-muted-text">
                      {intelligence.latestObservation.standingWater
                        ? L(language, 'Standing water reported', 'खड़ा पानी बताया गया')
                        : L(language, 'No standing water reported', 'खड़ा पानी नहीं बताया गया')}
                      {intelligence.latestObservation.standingWaterHours !== null
                        ? ` · ${intelligence.latestObservation.standingWaterHours} ${L(language, 'hours', 'घंटे')}`
                        : ''}
                      {' · '}
                      {intelligence.latestObservation.soilTestAvailable
                        ? L(language, 'Soil test marked available', 'मिट्टी परीक्षण उपलब्ध बताया गया')
                        : L(language, 'Soil test not recorded', 'मिट्टी परीक्षण दर्ज नहीं')}
                    </p>
                    {intelligence.latestObservation.notes && <p className="vyora-muted-text">{intelligence.latestObservation.notes}</p>}
                    <button type="button" className="vyora-btn vyora-btn-secondary" onClick={() => setTab('compare')}>
                      {L(language, 'Compare observations', 'अवलोकनों की तुलना करें')}
                    </button>
                  </>
                ) : (
                  <p className="vyora-muted-text">
                    {L(language, 'No field observation has been recorded yet. Use the field observation form above to add what you actually see.', 'अभी खेत का कोई अवलोकन दर्ज नहीं है। जो वास्तव में दिखे वह ऊपर दिए अवलोकन फ़ॉर्म में दर्ज करें।')}
                  </p>
                )}
              </section>

              <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-latest-assess-title">
                <h3 id="vyora-bb-latest-assess-title" className="vyora-heading-xs">{L(language, 'Latest Blood assessment', 'नवीनतम Blood मूल्यांकन')}</h3>
                {intelligence?.latestAssessment ? (
                  <>
                    <p className="vyora-muted-text">
                      {intelligence.latestAssessment.engineVersion} · v{intelligence.latestAssessment.version} ·{' '}
                      {formatDateTime(intelligence.latestAssessment.createdAt, language)}
                    </p>
                    <p><strong>{translateM5Text(intelligence.latestAssessment.primaryHypothesis, language)}</strong></p>
                    <ul className="vyora-bb-list">
                      {intelligence.latestAssessment.hypotheses.slice(0, 3).map((h) => (
                        <li key={`${h.rank}-${h.title}`}>
                          {h.rank}. {translateM5Text(h.title, language)}
                        </li>
                      ))}
                    </ul>
                    {intelligence.latestAssessment.recommendations.length > 0 && (
                      <>
                        <p className="vyora-muted-text"><strong>{L(language, 'Suggested next checks', 'आगे जाँच के सुझाव')}</strong></p>
                        <ul className="vyora-bb-list">
                          {intelligence.latestAssessment.recommendations.map((r) => (
                            <li key={r}>{translateM5Text(r, language)}</li>
                          ))}
                        </ul>
                      </>
                    )}
                    <button type="button" className="vyora-btn vyora-btn-secondary" onClick={() => setTab('evolution')}>
                      {L(language, 'View assessment evolution', 'मूल्यांकन का बदलाव देखें')}
                    </button>
                  </>
                ) : (
                  <p className="vyora-muted-text">
                    {latestObservation
                      ? L(language, 'This observation has no saved Blood assessment yet.', 'इस अवलोकन का अभी कोई सेव Blood मूल्यांकन नहीं है।')
                      : L(language, 'No assessment exists until an observation is recorded and assessed.', 'जब तक अवलोकन दर्ज और मूल्यांकित न हो, कोई मूल्यांकन नहीं होता।')}
                  </p>
                )}
              </section>
            </div>

            {(pendingFollowUps.length > 0 || completedFollowUps.length > 0) && (
              <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-pending-title">
                <div className="vyora-bb-subhead">
                  <h3 id="vyora-bb-pending-title" className="vyora-heading-xs">{L(language, 'Upcoming & overdue follow-ups', 'आगामी और तारीख निकले फ़ॉलो-अप')}</h3>
                  <button type="button" className="vyora-btn vyora-btn-ghost" onClick={() => setTab('actions')}>
                    {L(language, 'Manage follow-ups', 'फ़ॉलो-अप देखें')}
                  </button>
                </div>
                {pendingFollowUps.length === 0 ? (
                  <p className="vyora-muted-text">{L(language, 'No pending follow-ups. Completed follow-ups remain in the timeline.', 'कोई बाकी फ़ॉलो-अप नहीं। पूरे हुए फ़ॉलो-अप समय-क्रम में रहते हैं।')}</p>
                ) : (
                  <ul className="vyora-bb-list">
                    {pendingFollowUps.map((f) => (
                      <li key={f.id}>
                        <strong>{f.reason}</strong> · {L(language, 'due', 'तारीख')} {f.dueDate ? formatDate(f.dueDate, language) : '—'}{' '}
                        <span className={`vyora-tag ${f.isOverdue ? 'vyora-tag-missing' : 'vyora-tag-reported'}`}>
                          {f.isOverdue ? L(language, 'Overdue', 'तारीख निकल गई') : L(language, 'Pending', 'बाकी')}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}

        {tab === 'timeline' && (
          <div className="vyora-stack">
            <div className="vyora-bb-filter-row" role="group" aria-label={L(language, 'Timeline filters', 'समय-क्रम फ़िल्टर')}>
              {TIMELINE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`vyora-bb-filter ${filter === f.id ? 'is-active' : ''}`}
                  aria-pressed={filter === f.id}
                  onClick={() => {
                    setFilter(f.id);
                    setPage(0);
                  }}
                >
                  {language === 'hi' ? f.hi : f.en}
                </button>
              ))}
            </div>
            {timelineLoading && !timeline && (
              <p className="vyora-alert vyora-alert-neutral" role="status">{L(language, 'Loading timeline…', 'समय-क्रम लोड हो रहा है…')}</p>
            )}
            {timelineError && (
              <p className="vyora-alert vyora-alert-warn" role="alert">{timelineError}</p>
            )}
            {timeline && timeline.items.length === 0 && (
              <p className="vyora-muted-text">
                {L(language, 'No records match this filter yet. Records appear here as they are saved; the history is append-only.', 'इस फ़िल्टर से मेल खाता कोई रिकॉर्ड अभी नहीं है। सेव होते ही रिकॉर्ड यहाँ दिखते हैं; इतिहास बाद में बदला नहीं जाता।')}
              </p>
            )}
            {timeline && timeline.items.length > 0 && (
              <ol className="vyora-bb-timeline">
                {timeline.items.map((item) => (
                  <li key={item.id} className="vyora-bb-timeline-item">
                    <div className="vyora-bb-timeline-head">
                      <div className="vyora-bb-timeline-title">
                        <span className="vyora-bb-timeline-dot" aria-hidden="true" />
                        <strong>{timelineEventLabel(item.eventType, language)}</strong>
                        <span className="vyora-tag vyora-tag-reported">{provenanceLabel(item.provenance, language)}</span>
                      </div>
                      <time className="vyora-helper-text" dateTime={item.eventAt}>{formatDateTime(item.eventAt, language)}</time>
                    </div>
                    <div className="vyora-bb-timeline-body">{timelineDescription(item)}</div>
                    <div className="vyora-bb-timeline-foot">
                      {item.sourceRecordId && (
                        <span className="vyora-helper-text">{L(language, 'Source record', 'स्रोत रिकॉर्ड')}: {shortId(item.sourceRecordId)}</span>
                      )}
                      {(item.eventType === 'observation_submitted' || item.eventType === 'assessment_generated' || item.eventType === 'assessment_updated') && (
                        <button
                          type="button"
                          className="vyora-text-link"
                          onClick={() => setTab(item.eventType === 'observation_submitted' ? 'compare' : 'evolution')}
                        >
                          {item.eventType === 'observation_submitted'
                            ? L(language, 'Open comparison', 'तुलना खोलें')
                            : L(language, 'Open evolution', 'बदलाव खोलें')}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {timeline && timeline.total > 0 && (
              <div className="vyora-bb-pagination">
                <button type="button" className="vyora-btn vyora-btn-secondary" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                  {L(language, 'Previous page', 'पिछला पृष्ठ')}
                </button>
                <span className="vyora-helper-text">
                  {L(language, `Page ${page + 1} of ${totalPages} · ${timeline.total} record(s)`, `पृष्ठ ${page + 1} / ${totalPages} · ${timeline.total} रिकॉर्ड`)}
                </span>
                <button type="button" className="vyora-btn vyora-btn-secondary" disabled={!timeline.hasMore} onClick={() => setPage((p) => p + 1)}>
                  {L(language, 'Next page', 'अगला पृष्ठ')}
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'compare' && (
          <div className="vyora-stack">
            {observationsChronological.length === 0 && (
              <p className="vyora-muted-text">
                {L(language, 'No observations to compare yet. Record a field observation first; comparison uses only saved observations from this field.', 'तुलना के लिए अभी कोई अवलोकन नहीं। पहले खेत का अवलोकन दर्ज करें; तुलना इसी खेत के सेव अवलोकनों से होती है।')}
              </p>
            )}
            {observationsChronological.length === 1 && (
              <div className="vyora-alert vyora-alert-neutral" role="note">
                {L(
                  language,
                  `Only one observation is recorded (${formatDateTime(observationsChronological[0].recordedAt, language)}, ${stageValueLabel(observationsChronological[0].cropStage, language)}). A comparison needs two observations from the same field; nothing is inferred from a single record.`,
                  `अभी केवल एक अवलोकन दर्ज है (${formatDateTime(observationsChronological[0].recordedAt, language)}, ${stageValueLabel(observationsChronological[0].cropStage, language)})। तुलना के लिए उसी खेत के दो अवलोकन चाहिए; एक रिकॉर्ड से कोई अनुमान नहीं लगाया जाता।`
                )}
              </div>
            )}
            {observationsChronological.length >= 2 && (
              <>
                <div className="vyora-form-grid">
                  <div className="vyora-field-group">
                    <label className="vyora-label" htmlFor="vyora-bb-compare-first">{L(language, 'Observation to compare', 'तुलना का पहला अवलोकन')}</label>
                    <select id="vyora-bb-compare-first" className="vyora-input" value={compareFirst} onChange={(e) => setCompareFirst(e.target.value)}>
                      {observationsChronological.map((o) => (
                        <option key={o.id} value={o.id}>
                          {formatDateTime(o.recordedAt, language)} · {stageValueLabel(o.cropStage, language)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="vyora-field-group">
                    <label className="vyora-label" htmlFor="vyora-bb-compare-second">{L(language, 'Observation to compare against', 'तुलना का दूसरा अवलोकन')}</label>
                    <select id="vyora-bb-compare-second" className="vyora-input" value={compareSecond} onChange={(e) => setCompareSecond(e.target.value)}>
                      {observationsChronological.map((o) => (
                        <option key={o.id} value={o.id}>
                          {formatDateTime(o.recordedAt, language)} · {stageValueLabel(o.cropStage, language)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {compareLoading && <p className="vyora-alert vyora-alert-neutral" role="status">{L(language, 'Comparing observations with Blood…', 'Blood से अवलोकनों की तुलना हो रही है…')}</p>}
                {compareError && <p className="vyora-alert vyora-alert-warn" role="alert">{compareError}</p>}
                {comparison && (
                  <section className="vyora-bb-result" aria-labelledby="vyora-bb-compare-result-title">
                    <h3 id="vyora-bb-compare-result-title" className="vyora-heading-sm">
                      {L(language, 'Comparison result', 'तुलना का परिणाम')}
                    </h3>
                    <p className="vyora-helper-text">
                      Blood {comparison.comparison.engine_version} · {L(language, 'rule-based interpretation of saved records', 'सेव रिकॉर्ड पर तय नियमों से व्याख्या')}
                    </p>
                    {!comparison.comparison.meaningful ? (
                      <>
                        <p className="vyora-alert vyora-alert-warn" role="status">
                          {translateM5Text(comparison.comparison.not_meaningful_reason, language) ||
                            L(language, 'These records are not compatible enough for a meaningful comparison.', 'ये रिकॉर्ड सार्थक तुलना के लिए पर्याप्त रूप से मेल नहीं खाते।')}
                        </p>
                        {comparison.comparison.cautions.map((c) => (
                          <p key={c} className="vyora-helper-text">{translateM5Text(c, language)}</p>
                        ))}
                      </>
                    ) : (
                      <>
                        <div className="vyora-bb-compare-meta">
                          <div className="vyora-bb-subcard">
                            <h4 className="vyora-heading-xs">{L(language, 'Earlier record', 'पहले का रिकॉर्ड')}</h4>
                            <p>{formatDateTime(comparison.earlier.recordedAt, language)}</p>
                            <p className="vyora-helper-text">
                              {stageValueLabel(comparison.earlier.cropStage, language)} · {L(language, 'Source', 'स्रोत')}: {shortId(comparison.earlier.id)}
                            </p>
                            <p><strong>{L(language, 'Symptoms', 'लक्षण')}:</strong> {symptomsText(comparison.earlier.symptoms, language)}</p>
                            <p className="vyora-helper-text">
                              {L(language, 'Standing water', 'खड़ा पानी')}: {comparison.earlier.standingWater ? L(language, 'reported', 'बताया गया') : L(language, 'not reported', 'नहीं बताया')}
                            </p>
                          </div>
                          <div className="vyora-bb-subcard">
                            <h4 className="vyora-heading-xs">{L(language, 'Later record', 'बाद का रिकॉर्ड')}</h4>
                            <p>{formatDateTime(comparison.later.recordedAt, language)}</p>
                            <p className="vyora-helper-text">
                              {stageValueLabel(comparison.later.cropStage, language)} · {L(language, 'Source', 'स्रोत')}: {shortId(comparison.later.id)}
                            </p>
                            <p><strong>{L(language, 'Symptoms', 'लक्षण')}:</strong> {symptomsText(comparison.later.symptoms, language)}</p>
                            <p className="vyora-helper-text">
                              {L(language, 'Standing water', 'खड़ा पानी')}: {comparison.later.standingWater ? L(language, 'reported', 'बताया गया') : L(language, 'not reported', 'नहीं बताया')}
                            </p>
                          </div>
                        </div>

                        <ul className="vyora-bb-list">
                          {comparison.comparison.summary.map((line) => (
                            <li key={line}>{translateM5Text(line, language)}</li>
                          ))}
                        </ul>

                        <h4 className="vyora-heading-xs">{L(language, 'Symptom and evidence changes', 'लक्षण और प्रमाण में बदलाव')}</h4>
                        {comparison.comparison.symptom_changes.length === 0 ? (
                          <p className="vyora-muted-text">{L(language, 'No symptom differences were reported between these two observations.', 'इन दोनों अवलोकनों में लक्षणों का कोई अंतर नहीं बताया गया।')}</p>
                        ) : (
                          <ul className="vyora-bb-change-list">
                            {comparison.comparison.symptom_changes.map((change) => (
                              <li key={`${change.item}-${change.status}`} className={`vyora-bb-change is-${change.status}`}>
                                <span>{bloodItemLabel(change.item, language)}</span>
                                <span className="vyora-tag vyora-tag-reported">{comparisonStatusLabel(change.status, language)}</span>
                                <span className="vyora-tag vyora-tag-measured">{provenanceLabel(change.provenance, language)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <ul className="vyora-bb-list">
                          <li>
                            {L(language, 'Standing water', 'खड़ा पानी')}:{' '}
                            {comparisonStatusLabel(comparison.comparison.standing_water_status, language)}
                          </li>
                          <li>
                            {L(language, 'Soil test evidence', 'मिट्टी परीक्षण प्रमाण')}:{' '}
                            {comparison.comparison.soil_test_status === 'new'
                              ? L(language, 'Newly recorded in later observation', 'बाद के अवलोकन में नया दर्ज')
                              : comparison.comparison.soil_test_status === 'persistent'
                                ? L(language, 'Recorded in both observations', 'दोनों अवलोकनों में दर्ज')
                                : comparison.comparison.soil_test_status === 'no_longer_reported'
                                  ? L(language, 'Not recorded in later observation', 'बाद के अवलोकन में दर्ज नहीं')
                                  : L(language, 'Not recorded in either observation', 'किसी भी अवलोकन में दर्ज नहीं')}
                          </li>
                          <li>
                            {L(language, 'Crop stage', 'फसल अवस्था')}:{' '}
                            {comparison.comparison.crop_stage_changed
                              ? L(language, 'Recorded stage changed between the two observations', 'दोनों अवलोकनों में दर्ज अवस्था बदली')
                              : L(language, 'Recorded stage unchanged', 'दर्ज अवस्था नहीं बदली')}
                          </li>
                        </ul>
                        {comparison.comparison.symptom_changes.some((c) => c.status === 'no_longer_reported') && (
                          <p className="vyora-alert vyora-alert-neutral" role="note">
                            {L(language, '“Not reported in latest observation” means the symptom was not listed in the later record. It does not prove the problem resolved.', '“नवीनतम अवलोकन में नहीं बताया गया” का अर्थ है कि बाद के रिकॉर्ड में वह लक्षण सूचीबद्ध नहीं था। इससे यह साबित नहीं होता कि समस्या ठीक हो गई।')}
                          </p>
                        )}
                        {comparison.comparison.missing_information.length > 0 && (
                          <>
                            <h4 className="vyora-heading-xs">{L(language, 'Missing information in this comparison', 'इस तुलना में कम जानकारी')}</h4>
                            <ul className="vyora-bb-chip-list">
                              {comparison.comparison.missing_information.map((m) => (
                                <li key={m.code} className="vyora-bb-missing-chip">
                                  {informationCodeLabel(m.code, language)}
                                  <span className="vyora-tag vyora-tag-missing">{provenanceLabel(m.provenance, language)}</span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                        <ul className="vyora-bb-cautions">
                          {comparison.comparison.cautions.map((c) => (
                            <li key={c}>{translateM5Text(c, language)}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'evolution' && (
          <div className="vyora-stack">
            {assessmentsLatestFirst.length === 0 ? (
              <p className="vyora-muted-text">
                {L(language, 'No Blood assessment versions recorded yet. Assessment evolution appears after an observation receives a Blood assessment.', 'अभी Blood मूल्यांकन का कोई संस्करण दर्ज नहीं है। किसी अवलोकन का Blood मूल्यांकन होने पर मूल्यांकन का बदलाव यहाँ दिखेगा।')}
              </p>
            ) : (
              <>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-evolution-select">{L(language, 'Assessment version to inspect', 'देखने के लिए मूल्यांकन संस्करण')}</label>
                  <select id="vyora-bb-evolution-select" className="vyora-input" value={evolutionId} onChange={(e) => setEvolutionId(e.target.value)}>
                    {assessmentsLatestFirst.map((a) => (
                      <option key={a.id} value={a.id}>
                        v{a.version} · {a.engineVersion} · {formatDateTime(a.createdAt, language)} · {translateM5Text(a.primaryHypothesis, language)}
                      </option>
                    ))}
                  </select>
                </div>
                {evolutionLoading && <p className="vyora-alert vyora-alert-neutral" role="status">{L(language, 'Loading assessment evolution…', 'मूल्यांकन का बदलाव लोड हो रहा है…')}</p>}
                {evolutionError && <p className="vyora-alert vyora-alert-warn" role="alert">{evolutionError}</p>}
                {evolution && (
                  <section className="vyora-bb-result" aria-labelledby="vyora-bb-evolution-title">
                    <h3 id="vyora-bb-evolution-title" className="vyora-heading-sm">{L(language, 'Assessment evolution', 'मूल्यांकन का बदलाव')}</h3>
                    <p className="vyora-helper-text">
                      Blood {evolution.evolution.engine_version} · {L(language, 'historical versions remain preserved', 'पुराने संस्करण सुरक्षित रहते हैं')}
                    </p>
                    <div className="vyora-bb-compare-meta">
                      <div className="vyora-bb-subcard">
                        <h4 className="vyora-heading-xs">{L(language, 'Selected version', 'चुना गया संस्करण')}</h4>
                        <p>v{evolution.current.version} · {evolution.current.engineVersion}</p>
                        <p className="vyora-helper-text">{formatDateTime(evolution.current.createdAt, language)}</p>
                        <p><strong>{translateM5Text(evolution.current.primaryHypothesis, language)}</strong></p>
                        <p className="vyora-helper-text">{L(language, 'Source assessment', 'स्रोत मूल्यांकन')}: {shortId(evolution.current.id)}</p>
                      </div>
                      <div className="vyora-bb-subcard">
                        <h4 className="vyora-heading-xs">{L(language, 'Previous version', 'पिछला संस्करण')}</h4>
                        {evolution.previous ? (
                          <>
                            <p>v{evolution.previous.version} · {evolution.previous.engineVersion}</p>
                            <p className="vyora-helper-text">{formatDateTime(evolution.previous.createdAt, language)}</p>
                            <p><strong>{translateM5Text(evolution.previous.primaryHypothesis, language)}</strong></p>
                            <p className="vyora-helper-text">{L(language, 'Source assessment', 'स्रोत मूल्यांकन')}: {shortId(evolution.previous.id)}</p>
                          </>
                        ) : (
                          <p className="vyora-muted-text">{L(language, 'No earlier version exists for this observation; this is the first saved assessment.', 'इस अवलोकन का पहले का कोई संस्करण नहीं है; यह पहला सेव मूल्यांकन है।')}</p>
                        )}
                      </div>
                    </div>
                    {!evolution.evolution.meaningful ? (
                      <>
                        <p className="vyora-alert vyora-alert-neutral" role="note">
                          {translateM5Text(evolution.evolution.not_meaningful_reason, language) || L(language, 'No earlier assessment version is available to compare.', 'तुलना के लिए पहले का कोई मूल्यांकन संस्करण उपलब्ध नहीं है।')}
                        </p>
                        {evolution.evolution.cautions.map((c) => (
                          <p key={c} className="vyora-helper-text">{translateM5Text(c, language)}</p>
                        ))}
                        <p className="vyora-muted-text">
                          {L(language, 'Current evidence and suggested checks', 'वर्तमान प्रमाण और सुझाई गई जाँच')}: {evolution.current.evidence.length} {L(language, 'evidence item(s)', 'प्रमाण')} · {evolution.current.recommendations.length} {L(language, 'suggestion(s)', 'सुझाव')}
                        </p>
                        <ul className="vyora-bb-list">
                          {evolution.current.recommendations.map((r) => <li key={r}>{translateM5Text(r, language)}</li>)}
                        </ul>
                      </>
                    ) : (
                      <>
                        <ul className="vyora-bb-list">
                          {evolution.evolution.summary.map((line) => (
                            <li key={line}>{translateM5Text(line, language)}</li>
                          ))}
                        </ul>
                        <div className="vyora-badge-group">
                          <span className={`vyora-tag ${evolution.evolution.primary_hypothesis_changed ? 'vyora-tag-measured' : 'vyora-tag-reported'}`}>
                            {L(language, 'Primary hypothesis', 'मुख्य परिकल्पना')}: {evolution.evolution.primary_hypothesis_changed ? L(language, 'changed', 'बदली') : L(language, 'unchanged', 'नहीं बदली')}
                          </span>
                          <span className={`vyora-tag ${evolution.evolution.engine_version_changed ? 'vyora-tag-measured' : 'vyora-tag-reported'}`}>
                            {L(language, 'Engine version', 'इंजन संस्करण')}: {evolution.evolution.engine_version_changed ? L(language, 'changed', 'बदला') : L(language, 'unchanged', 'नहीं बदला')}
                          </span>
                        </div>
                        {(
                          [
                            { key: 'hypotheses', title: L(language, 'Ranked hypotheses', 'क्रमबद्ध परिकल्पनाएँ'), items: evolution.evolution.hypothesis_changes },
                            { key: 'evidence', title: L(language, 'Evidence', 'प्रमाण'), items: evolution.evolution.evidence_changes },
                            { key: 'missing', title: L(language, 'Missing information', 'कम जानकारी'), items: evolution.evolution.missing_information_changes },
                            { key: 'recommendations', title: L(language, 'Suggested next checks', 'आगे जाँच के सुझाव'), items: evolution.evolution.recommendation_changes },
                          ] as const
                        ).map((section) => (
                          <div key={section.key}>
                            <h4 className="vyora-heading-xs">{section.title}</h4>
                            {section.items.length === 0 ? (
                              <p className="vyora-muted-text">{L(language, 'No differences recorded in this category.', 'इस श्रेणी में कोई अंतर दर्ज नहीं।')}</p>
                            ) : (
                              <ul className="vyora-bb-change-list">
                                {section.items.map((item) => (
                                  <li key={`${section.key}-${item.item}-${item.status}`} className={`vyora-bb-change is-${item.status}`}>
                                    <span>{bloodItemLabel(item.item, language)}</span>
                                    <span className="vyora-tag vyora-tag-reported">{evolutionStatusLabel(item.status, language)}</span>
                                    <span className="vyora-tag vyora-tag-measured">{provenanceLabel(item.provenance, language)}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                        <ul className="vyora-bb-cautions">
                          {evolution.evolution.cautions.map((c) => (
                            <li key={c}>{translateM5Text(c, language)}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'actions' && (
          <div className="vyora-stack">
            {busyAction && <p className="vyora-alert vyora-alert-neutral" role="status">{L(language, 'Saving record…', 'रिकॉर्ड सेव हो रहा है…')}</p>}

            <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-stage-form-title">
              <h3 id="vyora-bb-stage-form-title" className="vyora-heading-sm">{L(language, 'Record crop stage', 'फसल की अवस्था दर्ज करें')}</h3>
              <form className="vyora-form-grid" onSubmit={submitStage}>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-stage-select">{L(language, 'Stage seen in field', 'खेत में दिखी अवस्था')}</label>
                  <select
                    id="vyora-bb-stage-select"
                    className="vyora-input"
                    value={stageForm.stage}
                    onChange={(e) => setStageForm((prev) => ({ ...prev, stage: e.target.value }))}
                  >
                    {CROP_STAGE_RECORD_IDS.map((s) => (
                      <option key={s} value={s}>{cropStageRecordLabel(s, language)}</option>
                    ))}
                  </select>
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-stage-date">{L(language, 'Date observed', 'देखने की तारीख')}</label>
                  <input
                    id="vyora-bb-stage-date"
                    type="date"
                    className="vyora-input"
                    value={stageForm.observedOn}
                    onChange={(e) => setStageForm((prev) => ({ ...prev, observedOn: e.target.value }))}
                  />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-stage-notes">{L(language, 'Stage notes (optional)', 'अवस्था नोट (वैकल्पिक)')}</label>
                  <input
                    id="vyora-bb-stage-notes"
                    className="vyora-input"
                    value={stageForm.notes}
                    onChange={(e) => setStageForm((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder={L(language, 'What did you see?', 'आपने क्या देखा?')}
                  />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-stage-correct">{L(language, 'Correction: replaces this earlier stage record', 'सुधार: इस पुराने अवस्था रिकॉर्ड की जगह लेगा')}</label>
                  <select
                    id="vyora-bb-stage-correct"
                    className="vyora-input"
                    value={stageForm.correctsStageId}
                    onChange={(e) => setStageForm((prev) => ({ ...prev, correctsStageId: e.target.value }))}
                  >
                    <option value="">{L(language, 'Not a correction — add new stage record', 'सुधार नहीं — नया अवस्था रिकॉर्ड जोड़ें')}</option>
                    {(cropCycle?.stageHistory || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {cropStageRecordLabel(s.stage, language)} · {formatDate(s.observedOn, language)} {s.isCorrection ? `· ${L(language, 'correction', 'सुधार')}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="vyora-span-full vyora-button-row">
                  <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busyAction !== null}>
                    {busyAction === 'stage' ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save crop stage', 'अवस्था सेव करें')}
                  </button>
                  <span className="vyora-helper-text">{L(language, 'Corrections are added as a new record; earlier history is never overwritten.', 'सुधार नए रिकॉर्ड के रूप में जुड़ते हैं; पुराना इतिहास कभी नहीं मिटाया जाता।')}</span>
                </div>
              </form>
            </section>

            <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-cycle-form-title">
              <h3 id="vyora-bb-cycle-form-title" className="vyora-heading-sm">{L(language, 'Crop cycle, harvest & notes', 'फसल चक्र, कटाई और नोट')}</h3>
              <form className="vyora-form-grid" onSubmit={submitCycle}>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-cycle-crop">{L(language, 'Crop', 'फसल')}</label>
                  <input id="vyora-bb-cycle-crop" className="vyora-input" value={cycleForm.crop} onChange={(e) => setCycleForm((prev) => ({ ...prev, crop: e.target.value }))} />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-cycle-sowing">{L(language, 'Sowing / transplanting date', 'बुवाई / रोपाई की तारीख')}</label>
                  <input id="vyora-bb-cycle-sowing" type="date" className="vyora-input" value={cycleForm.sowingDate} onChange={(e) => setCycleForm((prev) => ({ ...prev, sowingDate: e.target.value }))} />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-cycle-harvest">{L(language, 'Harvest date', 'कटाई की तारीख')}</label>
                  <input id="vyora-bb-cycle-harvest" type="date" className="vyora-input" value={cycleForm.harvestDate} onChange={(e) => setCycleForm((prev) => ({ ...prev, harvestDate: e.target.value }))} />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-cycle-qty">{L(language, 'Harvest quantity', 'कटाई की मात्रा')}</label>
                  <div className="vyora-bb-inline-fields">
                    <input id="vyora-bb-cycle-qty" type="number" min="0" step="any" className="vyora-input" value={cycleForm.harvestQuantity} onChange={(e) => setCycleForm((prev) => ({ ...prev, harvestQuantity: e.target.value }))} placeholder={L(language, 'e.g. 18', 'जैसे 18')} />
                    <input aria-label={L(language, 'Harvest unit', 'कटाई इकाई')} className="vyora-input" value={cycleForm.harvestUnit} onChange={(e) => setCycleForm((prev) => ({ ...prev, harvestUnit: e.target.value }))} placeholder={L(language, 'quintal / kg', 'क्विंटल / किग्रा')} />
                  </div>
                </div>
                <div className="vyora-field-group vyora-span-full">
                  <label className="vyora-label" htmlFor="vyora-bb-cycle-notes">{L(language, 'Crop-cycle notes', 'फसल चक्र नोट')}</label>
                  <textarea id="vyora-bb-cycle-notes" className="vyora-input" rows={2} value={cycleForm.notes} onChange={(e) => setCycleForm((prev) => ({ ...prev, notes: e.target.value }))} />
                </div>
                <div className="vyora-span-full vyora-button-row">
                  <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busyAction !== null}>
                    {busyAction === 'cycle' ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save crop cycle', 'फसल चक्र सेव करें')}
                  </button>
                </div>
              </form>
            </section>

            <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-intervention-form-title">
              <h3 id="vyora-bb-intervention-form-title" className="vyora-heading-sm">{L(language, 'Record intervention (what you actually did)', 'खेत का कार्य दर्ज करें (जो वास्तव में किया)')}</h3>
              <p className="vyora-helper-text">
                {L(language, 'VYORA does not prescribe treatments. This records only the farmer’s own action and never proves it caused a later change.', 'VYORA कोई इलाज नहीं बताता। यह केवल किसान द्वारा किए गए कार्य का रिकॉर्ड है और बाद के बदलाव का कारण साबित नहीं करता।')}
              </p>
              <form className="vyora-form-grid" onSubmit={submitIntervention}>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-intervention-type">{L(language, 'Intervention type', 'कार्य का प्रकार')}</label>
                  <select
                    id="vyora-bb-intervention-type"
                    className="vyora-input"
                    value={interventionForm.type}
                    onChange={(e) => setInterventionForm((prev) => ({ ...prev, type: e.target.value as ApiInterventionType }))}
                  >
                    {INTERVENTION_TYPE_IDS.map((t) => (
                      <option key={t} value={t}>{interventionTypeLabel(t, language)}</option>
                    ))}
                  </select>
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-intervention-date">{L(language, 'Date', 'तारीख')}</label>
                  <input id="vyora-bb-intervention-date" type="date" className="vyora-input" value={interventionForm.date} onChange={(e) => setInterventionForm((prev) => ({ ...prev, date: e.target.value }))} />
                </div>
                <div className="vyora-field-group vyora-span-full">
                  <label className="vyora-label" htmlFor="vyora-bb-intervention-desc">{L(language, 'Description', 'विवरण')}</label>
                  <input
                    id="vyora-bb-intervention-desc"
                    className="vyora-input"
                    value={interventionForm.description}
                    onChange={(e) => setInterventionForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder={L(language, 'e.g. Opened eastern drain outlet', 'जैसे पूर्वी नाली का रास्ता खोला')}
                  />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-intervention-product">{L(language, 'Product (if used)', 'उत्पाद (अगर इस्तेमाल किया)')}</label>
                  <input id="vyora-bb-intervention-product" className="vyora-input" value={interventionForm.product} onChange={(e) => setInterventionForm((prev) => ({ ...prev, product: e.target.value }))} />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-intervention-qty">{L(language, 'Quantity and unit (if known)', 'मात्रा और इकाई (अगर पता है)')}</label>
                  <div className="vyora-bb-inline-fields">
                    <input id="vyora-bb-intervention-qty" type="number" min="0" step="any" className="vyora-input" value={interventionForm.quantity} onChange={(e) => setInterventionForm((prev) => ({ ...prev, quantity: e.target.value }))} />
                    <input aria-label={L(language, 'Quantity unit', 'मात्रा की इकाई')} className="vyora-input" value={interventionForm.unit} onChange={(e) => setInterventionForm((prev) => ({ ...prev, unit: e.target.value }))} placeholder={L(language, 'kg / litre', 'किग्रा / लीटर')} />
                  </div>
                </div>
                <div className="vyora-field-group vyora-span-full">
                  <label className="vyora-label" htmlFor="vyora-bb-intervention-notes">{L(language, 'Notes (optional)', 'नोट (वैकल्पिक)')}</label>
                  <textarea id="vyora-bb-intervention-notes" className="vyora-input" rows={2} value={interventionForm.notes} onChange={(e) => setInterventionForm((prev) => ({ ...prev, notes: e.target.value }))} />
                </div>
                <div className="vyora-span-full vyora-button-row">
                  <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busyAction !== null}>
                    {busyAction === 'intervention' ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Save intervention', 'कार्य सेव करें')}
                  </button>
                </div>
              </form>
              {recentInterventions.length > 0 && (
                <>
                  <h4 className="vyora-heading-xs">{L(language, 'Recently recorded interventions', 'हाल में दर्ज खेत के कार्य')}</h4>
                  <ul className="vyora-bb-list">
                    {recentInterventions.map((item) => (
                      <li key={item.id}>
                        <strong>{interventionTypeLabel(item.type, language)}</strong> · {formatDate(item.date, language)} · {item.description}
                        {item.product ? ` · ${item.product}` : ''}{item.quantity !== null ? ` · ${item.quantity} ${item.unit || ''}` : ''}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-followup-form-title">
              <h3 id="vyora-bb-followup-form-title" className="vyora-heading-sm">{L(language, 'Schedule follow-up', 'फ़ॉलो-अप तय करें')}</h3>
              <form className="vyora-form-grid" onSubmit={submitFollowUp}>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-followup-reason">{L(language, 'Reason to check again', 'फिर जाँचने का कारण')}</label>
                  <input
                    id="vyora-bb-followup-reason"
                    className="vyora-input"
                    value={followUpForm.reason}
                    onChange={(e) => setFollowUpForm((prev) => ({ ...prev, reason: e.target.value }))}
                    placeholder={L(language, 'e.g. Recheck lower leaf yellowing', 'जैसे नीचे की पत्तियों का पीलापन फिर देखें')}
                  />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-followup-due">{L(language, 'Due date', 'तारीख')}</label>
                  <input id="vyora-bb-followup-due" type="date" className="vyora-input" value={followUpForm.dueDate} onChange={(e) => setFollowUpForm((prev) => ({ ...prev, dueDate: e.target.value }))} />
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-followup-obs">{L(language, 'Linked observation (optional)', 'जुड़ा अवलोकन (वैकल्पिक)')}</label>
                  <select id="vyora-bb-followup-obs" className="vyora-input" value={followUpForm.observationId} onChange={(e) => setFollowUpForm((prev) => ({ ...prev, observationId: e.target.value }))}>
                    <option value="">{L(language, 'None', 'कोई नहीं')}</option>
                    {observationsChronological.map((o) => (
                      <option key={o.id} value={o.id}>
                        {formatDateTime(o.recordedAt, language)} · {stageValueLabel(o.cropStage, language)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="vyora-field-group">
                  <label className="vyora-label" htmlFor="vyora-bb-followup-notes">{L(language, 'Notes (optional)', 'नोट (वैकल्पिक)')}</label>
                  <input id="vyora-bb-followup-notes" className="vyora-input" value={followUpForm.notes} onChange={(e) => setFollowUpForm((prev) => ({ ...prev, notes: e.target.value }))} />
                </div>
                <div className="vyora-span-full vyora-button-row">
                  <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busyAction !== null}>
                    {busyAction === 'followup' ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Schedule follow-up', 'फ़ॉलो-अप तय करें')}
                  </button>
                </div>
              </form>
            </section>

            <section className="vyora-bb-subcard" aria-labelledby="vyora-bb-followups-list-title">
              <h3 id="vyora-bb-followups-list-title" className="vyora-heading-sm">{L(language, 'Follow-ups: pending, overdue & completed', 'फ़ॉलो-अप: बाकी, तारीख निकले और पूरे हुए')}</h3>
              {followUps.length === 0 && (
                <p className="vyora-muted-text">{L(language, 'No follow-ups scheduled yet. Schedule one when a check is needed; overdue follow-ups are shown here and in the overview.', 'अभी कोई फ़ॉलो-अप तय नहीं है। जब जाँच ज़रूरी हो तब तय करें; तारीख निकले फ़ॉलो-अप यहाँ और सारांश में दिखते हैं।')}</p>
              )}
              {[
                { key: 'pending', title: L(language, 'Open follow-ups', 'खुले फ़ॉलो-अप'), items: pendingFollowUps },
                { key: 'completed', title: L(language, 'Completed follow-ups', 'पूरे हुए फ़ॉलो-अप'), items: completedFollowUps },
                { key: 'cancelled', title: L(language, 'Cancelled follow-ups', 'रद्द फ़ॉलो-अप'), items: cancelledFollowUps },
              ].map((group) => group.items.length === 0 ? null : (
                <div key={group.key}>
                  <h4 className="vyora-heading-xs">{group.title} ({group.items.length})</h4>
                  <ul className="vyora-bb-followup-list">
                    {group.items.map((item) => (
                      <li key={item.id} className={`vyora-bb-followup-item ${item.isOverdue ? 'is-overdue' : ''}`}>
                        <div className="vyora-bb-followup-head">
                          <strong>{item.reason}</strong>
                          <div className="vyora-badge-group">
                            <span className={`vyora-tag ${item.status === 'pending' ? (item.isOverdue ? 'vyora-tag-missing' : 'vyora-tag-reported') : item.status === 'completed' ? 'vyora-tag-measured' : 'vyora-tag-missing'}`}>
                              {item.status === 'pending'
                                ? item.isOverdue
                                  ? L(language, 'Overdue', 'तारीख निकल गई')
                                  : L(language, 'Pending', 'बाकी')
                                : item.status === 'completed'
                                  ? L(language, 'Completed', 'पूरा हुआ')
                                  : L(language, 'Cancelled', 'रद्द')}
                            </span>
                            <span className="vyora-tag vyora-tag-reported">{provenanceLabel(item.provenance, language)}</span>
                          </div>
                        </div>
                        <p className="vyora-helper-text">
                          {L(language, 'Due', 'तारीख')}: {item.dueDate ? formatDate(item.dueDate, language) : '—'}
                          {item.observationId ? ` · ${L(language, 'Observation', 'अवलोकन')}: ${shortId(item.observationId)}` : ''}
                          {item.completedAt ? ` · ${L(language, 'Completed', 'पूरा हुआ')}: ${formatDateTime(item.completedAt, language)}` : ''}
                        </p>
                        {item.details && <p className="vyora-muted-text">{item.details}</p>}
                        {item.outcomeNotes && (
                          <p><strong>{L(language, 'Outcome', 'परिणाम')}:</strong> {item.outcomeNotes}</p>
                        )}
                        {item.status === 'pending' && (
                          <div className="vyora-bb-followup-actions">
                            <label className="vyora-label" htmlFor={`vyora-bb-outcome-${item.id}`}>
                              {L(language, 'Outcome notes when completed (optional)', 'पूरा होने पर परिणाम नोट (वैकल्पिक)')}
                            </label>
                            <textarea
                              id={`vyora-bb-outcome-${item.id}`}
                              className="vyora-input"
                              rows={2}
                              value={outcomeDrafts[item.id] || ''}
                              onChange={(e) => setOutcomeDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                              placeholder={L(language, 'What did you see when you checked?', 'जाँच के समय क्या दिखा?')}
                            />
                            <div className="vyora-button-row">
                              <button
                                type="button"
                                className="vyora-btn vyora-btn-primary"
                                disabled={busyAction !== null}
                                onClick={() => void completeFollowUp(item)}
                              >
                                {busyAction === `complete-${item.id}` ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Mark completed', 'पूरा दर्ज करें')}
                              </button>
                              <button
                                type="button"
                                className="vyora-btn vyora-btn-secondary"
                                disabled={busyAction !== null}
                                onClick={() => void cancelFollowUp(item)}
                              >
                                {busyAction === `cancel-${item.id}` ? L(language, 'Saving…', 'सेव हो रहा है…') : L(language, 'Cancel follow-up', 'फ़ॉलो-अप रद्द करें')}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          </div>
        )}
      </div>
    </section>
  );
};
