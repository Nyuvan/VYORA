export type EpistemicTag =
  | 'Observed'
  | 'Farmer-reported'
  | 'Measured'
  | 'Inferred'
  | 'Illustrative'
  | 'Missing';

export type CropStageId =
  | 'VE_V2'
  | 'V4_V6'
  | 'V8_V12'
  | 'VT_R1'
  | 'R2_R5';

export type SymptomId =
  | 'lower_leaf_yellowing'
  | 'upper_leaf_banding'
  | 'leaf_spots_lesions'
  | 'whorl_feeding_frass'
  | 'wilting_wet_soil'
  | 'patchy_stunting';

export type WaterContextId =
  | 'heavy_rain_poor_drainage'
  | 'furrow_flood_irrigation'
  | 'rainfed_dry_spell'
  | 'normal_moisture';

export interface PhotoReference {
  id: string;
  fileName: string;
  mimeType: string;
  /** Local object/data preview URL stored only in browser context; never sent externally. */
  previewDataUrl?: string;
  capturedAt: string;
  note: string;
}

export interface FarmRecord {
  id: string;
  name: string;
  district: string;
  state: string;
  areaHectares?: number | null;
  isSample: boolean;
  createdAt: string;
}

export interface FieldRecord {
  id: string;
  farmId: string;
  name: string;
  crop: string;
  season: 'Kharif' | 'Rabi' | 'Spring';
  areaHectares: number;
  areaValue?: number;
  areaUnit?: 'hectare' | 'acre';
  sowingDate?: string | null;
  soilDescription: string;
  soilDescriptionSource: 'Farmer-reported' | 'Measured';
  soilLabAvailable: boolean;
  soilLabSummary?: string;
  isSample: boolean;
  createdAt: string;
}

export interface FieldObservation {
  id: string;
  fieldId: string;
  recordedAt: string;
  cropStage: CropStageId;
  symptoms: SymptomId[];
  standingWater: boolean;
  standingWaterHours?: number;
  waterContext: WaterContextId;
  soilTestAvailable: boolean;
  soilTestNotes?: string;
  notes: string;
  photos: PhotoReference[];
  isSample: boolean;
}

export type HistoryEntryKind = 'observation' | 'intervention' | 'follow_up';

export interface FieldHistoryEntry {
  id: string;
  fieldId: string;
  recordedAt: string;
  kind: HistoryEntryKind;
  title: string;
  details: string;
  observationId?: string;
  standingWaterObserved?: boolean;
  symptomsObserved?: SymptomId[];
  actionTaken?: string;
  measuredFollowUp?: string;
  isSample: boolean;
}

export interface EvidenceItem {
  id: string;
  text: string;
  tag: EpistemicTag;
}

export interface AssessmentHypothesis {
  id: string;
  title: string;
  priority: 'Primary investigation' | 'Secondary differential' | 'Watch item';
  tag: 'Inferred';
  rationale: string;
  supportingSignals: string[];
  contradictingOrMissing: string[];
}

export interface FieldAssessment {
  observationId: string;
  generatedAt: string;
  engineMode: string;
  priorityDisclaimer: string;
  prescriptiveGuardrail: string;
  observedAndReported: EvidenceItem[];
  measuredEvidence: EvidenceItem[];
  missingEvidence: EvidenceItem[];
  hypotheses: AssessmentHypothesis[];
  conservativeNextInvestigations: string[];
}

export interface RootZoneLayer {
  id: 'canopy' | 'surface' | 'topsoil' | 'subsoil';
  label: string;
  depthLabel: string;
  tag: EpistemicTag;
  headline: string;
  detail: string;
  epistemicWarning: string;
}

export interface HistoryDiffSummary {
  latestEntryId: string;
  previousEntryId?: string;
  whatChanged: string[];
  whatRemainsUnknown: string[];
  causalCaution: string;
}

export interface VyoraLocalStoreState {
  schemaVersion: 1;
  farms: FarmRecord[];
  fields: FieldRecord[];
  observations: FieldObservation[];
  history: FieldHistoryEntry[];
}

export const CROP_STAGE_LABELS: Record<CropStageId, string> = {
  VE_V2: 'VE–V2 (Emergence / 2-leaf)',
  V4_V6: 'V4–V6 (Early vegetative / knee-high)',
  V8_V12: 'V8–V12 (Rapid stem elongation)',
  VT_R1: 'VT–R1 (Tasseling / silking)',
  R2_R5: 'R2–R5 (Grain fill / dent)',
};

export const SYMPTOM_LABELS: Record<SymptomId, string> = {
  lower_leaf_yellowing: 'Yellowing on lower/older leaves',
  upper_leaf_banding: 'Pale/yellow bands on young whorl leaves',
  leaf_spots_lesions: 'Leaf spots, streaks, or dead lesions',
  whorl_feeding_frass: 'Ragged whorl leaves or insect frass',
  wilting_wet_soil: 'Wilting or drooping even in wet soil',
  patchy_stunting: 'Uneven stunted patches in field',
};

export const SYMPTOM_LABELS_HI: Record<SymptomId, string> = {
  lower_leaf_yellowing: 'नीचे की पुरानी पत्तियों का पीला पड़ना',
  upper_leaf_banding: 'ऊपर की नई पत्तियों पर हल्की पीली पट्टियाँ',
  leaf_spots_lesions: 'पत्तियों पर धब्बे, लकीरें या सूखे घाव',
  whorl_feeding_frass: 'घुंघरू/भीतरी पत्तियों का कटा-फटा होना या कीड़े का मल',
  wilting_wet_soil: 'गीली मिट्टी में भी पौधा मुरझाना',
  patchy_stunting: 'खेत में अलग-अलग जगह पौधों का छोटा/कमज़ोर रहना',
};

export const WATER_CONTEXT_LABELS: Record<WaterContextId, string> = {
  heavy_rain_poor_drainage: 'Heavy rain with slow drainage',
  furrow_flood_irrigation: 'Recent furrow / flood irrigation',
  rainfed_dry_spell: 'Rainfed dry spell (>7 days no rain)',
  normal_moisture: 'Moist, well-drained soil surface',
};
