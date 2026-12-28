import type {
  ApiCropStageId,
  ApiInterventionType,
  ApiProvenance,
  ApiTimelineFilter,
} from '../../data/apiClient';
import { CROP_STAGE_IDS, SYMPTOM_IDS } from '../../i18n';
import {
  L,
  cropStageLabel,
  symptomLabel,
  tagLabel,
  translateBloodText,
  type Language,
} from '../../i18n';
import type { CropStageId, EpistemicTag, SymptomId } from '../../domain/models';

export const CROP_STAGE_RECORD_IDS: ApiCropStageId[] = [
  'land_preparation',
  'sowing',
  'germination',
  'vegetative_growth',
  'tasseling',
  'silking',
  'grain_filling',
  'maturity',
  'harvest',
];

const CROP_STAGE_RECORD_LABELS: Record<ApiCropStageId, { en: string; hi: string }> = {
  land_preparation: { en: 'Land preparation', hi: 'खेत की तैयारी' },
  sowing: { en: 'Sowing / transplanting', hi: 'बुवाई / रोपाई' },
  germination: { en: 'Germination', hi: 'अंकुरण' },
  vegetative_growth: { en: 'Vegetative growth', hi: 'वानस्पतिक वृद्धि' },
  tasseling: { en: 'Tasseling', hi: 'भुट्टा / मंजरी निकलना' },
  silking: { en: 'Silking', hi: 'रेशम निकलना' },
  grain_filling: { en: 'Grain filling', hi: 'दाना भरना' },
  maturity: { en: 'Maturity', hi: 'पकना' },
  harvest: { en: 'Harvest', hi: 'कटाई' },
};

export function cropStageRecordLabel(id: string, language: Language): string {
  const item = CROP_STAGE_RECORD_LABELS[id as ApiCropStageId];
  if (!item) return id;
  return language === 'hi' ? item.hi : item.en;
}

export const INTERVENTION_TYPE_IDS: ApiInterventionType[] = [
  'irrigation',
  'drainage',
  'fertilizer',
  'crop_protection',
  'weeding',
  'other',
];

const INTERVENTION_LABELS: Record<ApiInterventionType, { en: string; hi: string }> = {
  irrigation: { en: 'Irrigation', hi: 'सिंचाई' },
  drainage: { en: 'Drainage', hi: 'पानी की निकासी' },
  fertilizer: { en: 'Fertilizer', hi: 'खाद / उर्वरक' },
  crop_protection: { en: 'Crop protection', hi: 'फसल सुरक्षा' },
  weeding: { en: 'Weeding', hi: 'निराई-गुड़ाई' },
  other: { en: 'Other', hi: 'अन्य' },
};

export function interventionTypeLabel(id: string, language: Language): string {
  const item = INTERVENTION_LABELS[id as ApiInterventionType];
  if (!item) return id;
  return language === 'hi' ? item.hi : item.en;
}

const PROVENANCE_TAGS: Record<ApiProvenance, EpistemicTag> = {
  observed: 'Observed',
  farmer_reported: 'Farmer-reported',
  measured: 'Measured',
  inferred: 'Inferred',
  illustrative: 'Illustrative',
  missing: 'Missing',
};

export function provenanceLabel(provenance: string, language: Language): string {
  const tag = PROVENANCE_TAGS[provenance as ApiProvenance] || 'Farmer-reported';
  return tagLabel(tag, language);
}

const TIMELINE_FILTERS: { id: ApiTimelineFilter; en: string; hi: string }[] = [
  { id: 'all', en: 'All', hi: 'सभी' },
  { id: 'observations', en: 'Observations', hi: 'अवलोकन' },
  { id: 'assessments', en: 'Assessments', hi: 'मूल्यांकन' },
  { id: 'photographs', en: 'Photographs', hi: 'फ़ोटो' },
  { id: 'interventions', en: 'Interventions', hi: 'खेत के कार्य' },
  { id: 'crop_stages', en: 'Crop stages', hi: 'फसल की अवस्थाएँ' },
  { id: 'follow_ups', en: 'Follow-ups', hi: 'फ़ॉलो-अप' },
];

export function timelineFilterLabel(id: ApiTimelineFilter, language: Language): string {
  const item = TIMELINE_FILTERS.find((f) => f.id === id);
  return item ? (language === 'hi' ? item.hi : item.en) : id;
}

export { TIMELINE_FILTERS };

const TIMELINE_EVENT_LABELS: Record<string, { en: string; hi: string }> = {
  field_created: { en: 'Field created', hi: 'खेत जोड़ा गया' },
  field_info_updated: { en: 'Field information updated', hi: 'खेत की जानकारी बदली गई' },
  crop_planted: { en: 'Crop planted', hi: 'फसल बोई गई' },
  crop_stage_recorded: { en: 'Crop stage recorded', hi: 'फसल की अवस्था दर्ज' },
  observation_submitted: { en: 'Observation submitted', hi: 'अवलोकन दर्ज हुआ' },
  photograph_uploaded: { en: 'Photograph uploaded', hi: 'फ़ोटो अपलोड हुई' },
  assessment_generated: { en: 'Assessment generated', hi: 'मूल्यांकन बना' },
  assessment_updated: { en: 'Assessment updated', hi: 'मूल्यांकन अपडेट हुआ' },
  assessment_superseded: { en: 'Assessment superseded', hi: 'पुराना मूल्यांकन बदला गया' },
  intervention_recorded: { en: 'Intervention recorded', hi: 'खेत का कार्य दर्ज हुआ' },
  follow_up_scheduled: { en: 'Follow-up scheduled', hi: 'फ़ॉलो-अप तय हुआ' },
  follow_up_completed: { en: 'Follow-up completed', hi: 'फ़ॉलो-अप पूरा हुआ' },
  follow_up_cancelled: { en: 'Follow-up cancelled', hi: 'फ़ॉलो-अप रद्द हुआ' },
  harvest_recorded: { en: 'Harvest recorded', hi: 'कटाई दर्ज हुई' },
};

export function timelineEventLabel(type: string, language: Language): string {
  const item = TIMELINE_EVENT_LABELS[type];
  if (!item) return type;
  return language === 'hi' ? item.hi : item.en;
}

export function bloodItemLabel(value: string, language: Language): string {
  if ((SYMPTOM_IDS as string[]).includes(value)) {
    return symptomLabel(value as SymptomId, language);
  }
  if ((CROP_STAGE_IDS as string[]).includes(value)) {
    return cropStageLabel(value as CropStageId, language);
  }
  return translateM5Text(value, language);
}

export function comparisonStatusLabel(status: string, language: Language): string {
  switch (status) {
    case 'new':
      return L(language, 'New', 'नया');
    case 'persistent':
      return L(language, 'Persistent / reported in both', 'दोनों बार बताया गया');
    case 'no_longer_reported':
      return L(language, 'Not reported in latest observation', 'नवीनतम अवलोकन में नहीं बताया गया');
    case 'unchanged':
      return L(language, 'Unchanged', 'कोई बदलाव नहीं');
    case 'missing':
      return L(language, 'Missing / not recorded', 'जानकारी नहीं / दर्ज नहीं');
    default:
      return status;
  }
}

export function evolutionStatusLabel(status: string, language: Language): string {
  switch (status) {
    case 'new':
      return L(language, 'New in selected version', 'चुने गए संस्करण में नया');
    case 'persistent':
      return L(language, 'Present in both versions', 'दोनों संस्करणों में मौजूद');
    case 'no_longer_reported':
      return L(language, 'Not listed in selected version', 'चुने गए संस्करण में सूचीबद्ध नहीं');
    default:
      return status;
  }
}

const MISSING_LABELS: Record<string, { en: string; hi: string }> = {
  observations: { en: 'No field observation recorded yet', hi: 'अभी कोई खेत अवलोकन दर्ज नहीं है' },
  previous_observation: { en: 'No earlier observation to compare', hi: 'तुलना के लिए पहले का कोई अवलोकन नहीं' },
  sowing_date: { en: 'Sowing / transplanting date', hi: 'बुवाई / रोपाई की तारीख' },
  crop_stage_record: { en: 'Recorded crop stage', hi: 'दर्ज फसल अवस्था' },
  harvest_date: { en: 'Harvest date', hi: 'कटाई की तारीख' },
  soil_description: { en: 'Soil description', hi: 'मिट्टी का विवरण' },
  soil_lab: { en: 'Soil laboratory report', hi: 'मिट्टी प्रयोगशाला रिपोर्ट' },
  assessment: { en: 'Blood assessment', hi: 'Blood मूल्यांकन' },
  assessment_not_recorded_for_every_observation: {
    en: 'Assessment not saved for every observation',
    hi: 'हर अवलोकन का मूल्यांकन सेव नहीं है',
  },
  symptoms_not_recorded_either: {
    en: 'Symptoms were not recorded in either observation',
    hi: 'दोनों अवलोकनों में लक्षण दर्ज नहीं हैं',
  },
  symptom_checklist_empty_latest: {
    en: 'Latest observation symptom checklist is empty',
    hi: 'नवीनतम अवलोकन में लक्षण सूची खाली है',
  },
  symptom_checklist_empty_earlier: {
    en: 'Earlier observation symptom checklist is empty',
    hi: 'पहले के अवलोकन में लक्षण सूची खाली है',
  },
  soil_test_not_recorded_either: {
    en: 'Soil test was not recorded in either observation',
    hi: 'दोनों अवलोकनों में मिट्टी परीक्षण दर्ज नहीं है',
  },
  soil_test_not_recorded_later: {
    en: 'Soil test was not recorded in the latest observation',
    hi: 'नवीनतम अवलोकन में मिट्टी परीक्षण दर्ज नहीं है',
  },
  soil_test_not_recorded_earlier: {
    en: 'Soil test was not recorded in the earlier observation',
    hi: 'पहले के अवलोकन में मिट्टी परीक्षण दर्ज नहीं है',
  },
  field_identity: { en: 'Field name and location', hi: 'खेत का नाम और स्थान' },
  crop_cycle: { en: 'Crop cycle', hi: 'फसल चक्र' },
  latest_observation: { en: 'Latest observation', hi: 'नवीनतम अवलोकन' },
  latest_assessment: { en: 'Latest Blood assessment', hi: 'नवीनतम Blood मूल्यांकन' },
  interventions: { en: 'Farmer-recorded interventions', hi: 'किसान द्वारा दर्ज खेत के कार्य' },
  crop_stage: { en: 'Recorded crop stage', hi: 'दर्ज फसल अवस्था' },
};

export function informationCodeLabel(code: string, language: Language): string {
  const item = MISSING_LABELS[code];
  if (!item) return code;
  return language === 'hi' ? item.hi : item.en;
}

/** Presentation-only Hindi for Blood's longitudinal strings (English is authoritative). */
export function translateM5Text(text: string, language: Language): string {
  if (language !== 'hi' || !text) return text;
  const exact: Record<string, string> = {
    'Observations belong to different fields; direct comparison is not meaningful.':
      'ये अवलोकन अलग-अलग खेतों के हैं; सीधी तुलना का अर्थ नहीं है।',
    'Choose two different observations to compare.':
      'तुलना के लिए दो अलग-अलग अवलोकन चुनें।',
    'Both observations must be identified before comparison.':
      'तुलना से पहले दोनों अवलोकन पहचाने जाने चाहिए।',
    'The reported symptom checklist is unchanged between the two observations.':
      'दोनों अवलोकनों में बताए गए लक्षणों की सूची नहीं बदली है।',
    'Standing water was newly reported in the later observation.':
      'बाद के अवलोकन में खड़े पानी की नई सूचना मिली।',
    'Standing water was not reported in the later observation.':
      'बाद के अवलोकन में खड़े पानी की सूचना नहीं मिली; इसका अर्थ यह नहीं कि समस्या पूरी तरह हल हो गई।',
    'Standing water was reported in both observations.':
      'दोनों अवलोकनों में खड़ा पानी बताया गया।',
    'The recorded observation crop stage changed between the two records.':
      'दोनों रिकॉर्ड के बीच अवलोकन में दर्ज फसल अवस्था बदली है।',
    'Comparison shows reported differences between two records only; it does not establish cause, treatment effect, or crop-wide status.':
      'यह तुलना केवल दोनों रिकॉर्ड में बताए गए अंतर दिखाती है; यह कारण, इलाज का असर या पूरे खेत की स्थिति साबित नहीं करती।',
    'Records are not compatible enough for a meaningful comparison.':
      'ये रिकॉर्ड सार्थक तुलना के लिए पर्याप्त रूप से मेल नहीं खाते।',
    'No earlier assessment version exists for this observation.':
      'इस अवलोकन का पहले का कोई मूल्यांकन संस्करण मौजूद नहीं है।',
    'Choose a later assessment version to compare against its previous version.':
      'पिछले संस्करण से तुलना के लिए बाद का मूल्यांकन संस्करण चुनें।',
    'The primary ranked hypothesis differs between the previous and selected assessment versions.':
      'पिछले और चुने गए मूल्यांकन संस्करण में पहली प्रमुख परिकल्पना अलग है।',
    'The primary ranked hypothesis is unchanged between the two versions.':
      'दोनों संस्करणों में पहली प्रमुख परिकल्पना नहीं बदली है।',
    'The Blood engine version changed between the two assessments.':
      'दोनों मूल्यांकनों के बीच Blood इंजन संस्करण बदला है।',
    'Both versions are deterministic rule rankings from Blood; they are not diagnoses or calibrated probabilities.':
      'दोनों संस्करण Blood के तय नियमों से बनी क्रमबद्ध परिकल्पनाएँ हैं; ये निदान या मापी गई संभावनाएँ नहीं हैं।',
    'An item not reported in the later version means the engine did not list it there, not that the underlying condition is proven absent.':
      'बाद के संस्करण में कोई बात न दिखने का अर्थ है कि इंजन ने उसे वहाँ सूचीबद्ध नहीं किया, न कि वह समस्या नहीं है।',
    'Historical assessment versions are preserved; no earlier version is available for this selection.':
      'पुराने मूल्यांकन संस्करण सुरक्षित रहते हैं; इस चयन के लिए पहले का कोई संस्करण उपलब्ध नहीं है।',
    'No field observations have been recorded yet.':
      'अभी तक खेत का कोई अवलोकन दर्ज नहीं हुआ है।',
    'First field observation recorded; no earlier observation is available to compare.':
      'यह खेत का पहला अवलोकन है; तुलना के लिए पहले का कोई अवलोकन नहीं है।',
    'The reported symptom checklist did not change between the latest two observations.':
      'हाल के दो अवलोकनों में बताए गए लक्षणों की सूची नहीं बदली।',
    'Standing water was newly reported in the latest observation.':
      'नवीनतम अवलोकन में खड़े पानी की नई सूचना मिली।',
    'Standing water was not reported in the latest observation.':
      'नवीनतम अवलोकन में खड़े पानी की सूचना नहीं मिली; इससे यह साबित नहीं होता कि वह पूरी तरह हल हो गया।',
    'Standing water was reported in both latest observations.':
      'हाल के दोनों अवलोकनों में खड़ा पानी बताया गया।',
    'The crop stage recorded on the observation changed between the latest two observations.':
      'हाल के दो अवलोकनों के बीच दर्ज फसल अवस्था बदली है।',
    'The latest observation has multiple assessment versions; earlier versions remain preserved.':
      'नवीनतम अवलोकन के कई मूल्यांकन संस्करण हैं; पुराने संस्करण सुरक्षित हैं।',
    'This summary aggregates real records deterministically. Timing and co-occurrence do not establish that an intervention caused a change.':
      'यह सार वास्तविक रिकॉर्ड को तय नियमों से जोड़ता है। समय और साथ होने से यह साबित नहीं होता कि किसी कार्य से बदलाव आया।',
    'Full plant and root physiology is not measured by these records; missing information is listed explicitly rather than inferred.':
      'इन रिकॉर्ड से पूरी पौध और जड़ की स्थिति नहीं मापी जाती; कम जानकारी को अनुमान लगाने के बजाय साफ़-साफ़ सूचीबद्ध किया गया है।',
  };
  if (exact[text]) return exact[text];

  const patterns: { re: RegExp; hi: (m: RegExpMatchArray) => string }[] = [
    {
      re: /^New symptom\(s\) reported in the later observation: (\d+)\.$/,
      hi: (m) => `बाद के अवलोकन में नए लक्षण बताए गए: ${m[1]}।`,
    },
    {
      re: /^(\d+) previously reported symptom\(s\) were not reported in the later observation; this does not prove they resolved\.$/,
      hi: (m) => `पहले बताए गए ${m[1]} लक्षण बाद के अवलोकन में नहीं बताए गए; इससे यह साबित नहीं होता कि वे ठीक हो गए।`,
    },
    {
      re: /^New symptom\(s\) reported in the latest observation: (\d+)\.$/,
      hi: (m) => `नवीनतम अवलोकन में नए लक्षण बताए गए: ${m[1]}।`,
    },
    {
      re: /^Previously reported symptom\(s\) not reported in the latest observation: (\d+)\.$/,
      hi: (m) => `पहले बताए गए ${m[1]} लक्षण नवीनतम अवलोकन में नहीं बताए गए।`,
    },
    {
      re: /^Farmer-recorded field interventions are present: (\d+)\.$/,
      hi: (m) => `किसान द्वारा दर्ज खेत के कार्य मौजूद हैं: ${m[1]}।`,
    },
    {
      re: /^Follow-ups are still pending: (\d+)\.$/,
      hi: (m) => `फ़ॉलो-अप अभी बाकी हैं: ${m[1]}।`,
    },
    {
      re: /^Pending follow-ups past their due date: (\d+)\.$/,
      hi: (m) => `तारीख निकल चुके बाकी फ़ॉलो-अप: ${m[1]}।`,
    },
    {
      re: /^Blood assessments recorded for this field: (\d+)\.$/,
      hi: (m) => `इस खेत के लिए दर्ज Blood मूल्यांकन: ${m[1]}।`,
    },
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern.re);
    if (match) return pattern.hi(match);
  }
  return translateBloodText(text, language);
}
