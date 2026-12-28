export interface ApiFarm {
  id: string;
  ownerId: string;
  name: string;
  district: string;
  state: string;
  areaHectares: number | null;
  createdAt: string;
}

export interface ApiField {
  id: string;
  ownerId: string;
  farmId: string;
  name: string;
  crop: string;
  season: string;
  areaHectares: number;
  areaValue: number | null;
  areaUnit: 'hectare' | 'acre';
  sowingDate: string | null;
  soilDescription: string;
  soilDescriptionSource: string;
  soilLabAvailable: boolean;
  soilLabSummary: string | null;
  createdAt: string;
}

export interface ApiProfile {
  userId: string;
  displayName: string;
  language: 'en' | 'hi';
  state: string;
  district: string;
  primaryCrops: string[];
  farmingExperienceYears: number | null;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileInput {
  displayName?: string;
  language?: 'en' | 'hi';
  state?: string;
  district?: string;
  primaryCrops?: string[];
  farmingExperienceYears?: number | null;
  onboardingCompleted?: boolean;
}

export interface ApiPhotograph {
  id: string;
  observationId: string;
  fieldId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  note: string;
  capturedAt: string;
  createdAt: string;
  url: string | null;
}

export interface ApiObservation {
  id: string;
  ownerId: string;
  fieldId: string;
  recordedAt: string;
  cropStage: string;
  symptoms: string[];
  standingWater: boolean;
  standingWaterHours: number | null;
  waterContext: string;
  soilTestAvailable: boolean;
  soilTestNotes: string;
  notes: string;
  photos: ApiPhotograph[];
  createdAt: string;
}

export interface ApiAssessmentHypothesis {
  id?: string;
  rank: number;
  title: string;
  rationale: string;
  supportingEvidence: string;
  contradictingEvidence: string;
  missingEvidence: string;
}

export interface ApiAssessmentEvidence {
  id?: string;
  kind: string;
  text: string;
  epistemicClass: string;
}

export interface ApiAssessment {
  id: string;
  ownerId: string;
  observationId: string;
  fieldId: string;
  engineVersion: string;
  version: number;
  valid: boolean;
  epistemicClass: string;
  primaryHypothesis: string;
  supportingEvidence: string;
  contradictingEvidence: string;
  missingEvidence: string;
  recommendation: string;
  rawResult: Record<string, unknown>;
  hypotheses: ApiAssessmentHypothesis[];
  evidence: ApiAssessmentEvidence[];
  missingInformation: string[];
  recommendations: string[];
  createdAt: string;
}

export interface ApiHistory {
  field: ApiField;
  observations: ApiObservation[];
  assessments: ApiAssessment[];
  events: { id: string; kind: string; entityId: string; recordedAt: string; payload: Record<string, unknown> }[];
  interventions: Record<string, unknown>[];
  followUps: Record<string, unknown>[];
  photographs: ApiPhotograph[];
  comparisons: Record<string, unknown>[];
}

export type ApiProvenance = 'observed' | 'farmer_reported' | 'measured' | 'inferred' | 'illustrative' | 'missing';
export type ApiTimelineFilter =
  | 'all'
  | 'observations'
  | 'assessments'
  | 'photographs'
  | 'interventions'
  | 'crop_stages'
  | 'follow_ups';

export interface ApiTimelineEvent {
  id: string;
  ownerId: string;
  fieldId: string;
  eventType: string;
  eventAt: string;
  recordedAt: string;
  createdAt: string;
  sourceRecordId: string | null;
  kind: string;
  provenance: ApiProvenance;
  data: Record<string, unknown>;
}

export interface ApiTimeline {
  items: ApiTimelineEvent[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export type ApiCropStageId =
  | 'land_preparation'
  | 'sowing'
  | 'germination'
  | 'vegetative_growth'
  | 'tasseling'
  | 'silking'
  | 'grain_filling'
  | 'maturity'
  | 'harvest';

export interface ApiStageRecord {
  id: string;
  ownerId: string;
  fieldId: string;
  cropCycleId: string;
  stage: ApiCropStageId;
  observedOn: string;
  recordedAt: string;
  provenance: ApiProvenance;
  notes: string;
  supersedesStageId: string | null;
  createdAt: string;
  isCorrection: boolean;
}

export interface ApiCropCycle {
  id: string;
  ownerId: string;
  fieldId: string;
  crop: string;
  season: string;
  stage: string;
  sowingDate: string | null;
  harvestDate: string | null;
  harvestQuantity: number | null;
  harvestUnit: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  stageHistory: ApiStageRecord[];
  currentStage: {
    id: string;
    stage: ApiCropStageId;
    observedOn: string;
    recordedAt: string;
    provenance: ApiProvenance;
    notes: string;
  } | null;
  missing: {
    sowingDate: boolean;
    cropStage: boolean;
    harvestDate: boolean;
    harvestQuantity: boolean;
    cropCycleNotes: boolean;
  };
}

export type ApiInterventionType = 'irrigation' | 'drainage' | 'fertilizer' | 'crop_protection' | 'weeding' | 'other';

export interface ApiIntervention {
  id: string;
  ownerId: string;
  fieldId: string;
  cropCycleId: string | null;
  type: ApiInterventionType;
  date: string;
  recordedAt: string;
  createdAt: string;
  description: string;
  title: string;
  details: string;
  notes: string;
  product: string | null;
  quantity: number | null;
  unit: string | null;
  actionTaken: string;
  provenance: ApiProvenance;
}

export type ApiFollowUpStatus = 'pending' | 'completed' | 'cancelled';

export interface ApiFollowUp {
  id: string;
  ownerId: string;
  fieldId: string;
  observationId: string | null;
  assessmentId: string | null;
  cropCycleId: string | null;
  recordedAt: string;
  createdAt: string;
  dueDate: string | null;
  reason: string;
  title: string;
  details: string;
  notes: string;
  status: ApiFollowUpStatus;
  completedAt: string | null;
  outcomeNotes: string;
  symptomsObserved: string[];
  standingWaterObserved: boolean | null;
  measuredFollowUp: string;
  provenance: ApiProvenance;
  isOverdue: boolean;
}

export interface ApiBloodItemChange {
  item: string;
  status: 'new' | 'persistent' | 'no_longer_reported' | string;
  provenance: ApiProvenance;
}

export interface ApiBloodMissing {
  code: string;
  provenance: ApiProvenance;
}

export interface ApiBloodChange {
  code: string;
  detail: string;
}

export interface ApiComparisonResult {
  valid: boolean;
  engine_version: string;
  meaningful: boolean;
  not_meaningful_reason: string;
  earlier_id: string;
  later_id: string;
  symptom_changes: ApiBloodItemChange[];
  standing_water_status: string;
  soil_test_status: string;
  crop_stage_changed: boolean;
  summary: string[];
  missing_information: ApiBloodMissing[];
  cautions: string[];
}

export interface ApiComparisonResponse {
  comparison: ApiComparisonResult;
  earlier: ApiObservation;
  later: ApiObservation;
}

export interface ApiEvolutionResult {
  valid: boolean;
  engine_version: string;
  meaningful: boolean;
  not_meaningful_reason: string;
  previous_assessment_id: string;
  current_assessment_id: string;
  previous_version: number;
  current_version: number;
  hypothesis_changes: ApiBloodItemChange[];
  evidence_changes: ApiBloodItemChange[];
  missing_information_changes: ApiBloodItemChange[];
  recommendation_changes: ApiBloodItemChange[];
  engine_version_changed: boolean;
  primary_hypothesis_changed: boolean;
  summary: string[];
  cautions: string[];
}

export interface ApiAssessmentSummary {
  id: string;
  observationId: string;
  version: number;
  engineVersion: string;
  createdAt: string;
  epistemicClass: string;
  primaryHypothesis: string;
  hypotheses: ApiAssessmentHypothesis[];
  evidence: ApiAssessmentEvidence[];
  missingInformation: string[];
  recommendations: string[];
}

export interface ApiEvolutionResponse {
  current: ApiAssessmentSummary;
  previous: ApiAssessmentSummary | null;
  evolution: ApiEvolutionResult;
}

export interface ApiFieldIntelligence {
  field: ApiField;
  cropCycle: ApiCropCycle | null;
  counts: {
    observations: number;
    assessments: number;
    photographs: number;
    interventions: number;
    followUps: number;
    pendingFollowUps: number;
    overdueFollowUps: number;
  };
  latestObservation: ApiObservation | null;
  latestAssessment: ApiAssessmentSummary | null;
  pendingFollowUps: ApiFollowUp[];
  known: ApiBloodMissing[];
  intelligence: {
    valid: boolean;
    engine_version: string;
    changes: ApiBloodChange[];
    missing_information: ApiBloodMissing[];
    cautions: string[];
  };
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type TokenProvider = () => Promise<string | null> | string | null;

const DEFAULT_BASE_URL = 'http://127.0.0.1:8787';

export function resolveApiBaseUrl(override?: string): string {
  if (override) return override.replace(/\/+$/, '');
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

export class VyoraApiClient {
  baseUrl: string;
  retries: number;
  private tokenProvider?: TokenProvider;

  constructor(baseUrl?: string, retries = 2, tokenProvider?: TokenProvider) {
    this.baseUrl = resolveApiBaseUrl(baseUrl);
    this.retries = retries;
    this.tokenProvider = tokenProvider;
  }

  setTokenProvider(tokenProvider?: TokenProvider): void {
    this.tokenProvider = tokenProvider;
  }

  private async buildAuthHeaders(): Promise<Record<string, string>> {
    if (!this.tokenProvider) return {};
    try {
      const token = await this.tokenProvider();
      return token ? { Authorization: `Bearer ${token}` } : {};
    } catch (err) {
      const status = typeof (err as { status?: unknown })?.status === 'number'
        ? Number((err as { status: number }).status)
        : 401;
      const code = typeof (err as { code?: unknown })?.code === 'string'
        ? String((err as { code: string }).code)
        : 'AUTH_REQUIRED';
      throw new ApiError(status, code, err instanceof Error ? err.message : 'Authentication required');
    }
  }

  private async parseErrorResponse(res: Response): Promise<ApiError> {
    const payload = await res.json().catch(() => null);
    const err = payload?.error;
    return new ApiError(
      res.status,
      err?.code || 'HTTP_ERROR',
      err?.message || `Request failed with status ${res.status}`,
      err?.details
    );
  }

  private async request<T>(method: string, path: string, body?: unknown, retryable = false): Promise<T> {
    let lastError: unknown;
    const attempts = retryable ? this.retries + 1 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const authHeaders = await this.buildAuthHeaders();
        const res = await fetch(`${this.baseUrl}${path}`, {
          method,
          headers: {
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...authHeaders
          },
          body: body !== undefined ? JSON.stringify(body) : undefined
        });
        if (!res.ok) throw await this.parseErrorResponse(res);
        return (await res.json()) as T;
      } catch (err) {
        lastError = err;
        const isAuthError = err instanceof ApiError && (err.status === 401 || err.code.startsWith('AUTH') || err.code === 'SESSION_EXPIRED');
        if (isAuthError) throw err;
        const isNetwork = !(err instanceof ApiError);
        const isRetryableStatus = err instanceof ApiError && err.status >= 500;
        if (attempt + 1 < attempts && (isNetwork || isRetryableStatus)) {
          await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
          continue;
        }
        if (err instanceof ApiError) throw err;
        throw new ApiError(0, 'NETWORK_ERROR', `Could not reach VYORA API at ${this.baseUrl}: ${(err as Error).message}`);
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Request failed');
  }

  resolveUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    if (/^(https?:|data:|blob:)/i.test(url)) return url;
    return `${this.baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  getProfile(): Promise<{ profile: ApiProfile | null }> {
    return this.request('GET', '/api/v1/profile', undefined, true);
  }

  saveProfile(input: ProfileInput): Promise<{ profile: ApiProfile }> {
    return this.request('PUT', '/api/v1/profile', input);
  }

  listFarms(): Promise<{ items: ApiFarm[]; total: number }> {
    return this.request('GET', '/api/v1/farms', undefined, true);
  }

  createFarm(input: { name: string; district: string; state?: string; areaHectares?: number | null }): Promise<ApiFarm> {
    return this.request('POST', '/api/v1/farms', input);
  }

  updateFarm(
    id: string,
    input: { name?: string; district?: string; state?: string; areaHectares?: number | null }
  ): Promise<ApiFarm> {
    return this.request('PATCH', `/api/v1/farms/${encodeURIComponent(id)}`, input);
  }

  listFields(farmId?: string): Promise<{ items: ApiField[] }> {
    const qs = farmId ? `?farmId=${encodeURIComponent(farmId)}` : '';
    return this.request('GET', `/api/v1/fields${qs}`, undefined, true);
  }

  createField(input: {
    farmId: string;
    name: string;
    crop?: string;
    season?: string;
    stage?: string;
    areaHectares?: number;
    areaValue?: number;
    areaUnit?: 'hectare' | 'acre';
    sowingDate?: string | null;
    soilDescription?: string;
    soilDescriptionSource?: string;
    soilLabAvailable?: boolean;
    soilLabSummary?: string | null;
  }): Promise<ApiField> {
    return this.request('POST', '/api/v1/fields', input);
  }

  updateField(
    id: string,
    input: {
      name?: string;
      crop?: string;
      season?: string;
      stage?: string;
      areaValue?: number;
      areaUnit?: 'hectare' | 'acre';
      sowingDate?: string | null;
      soilDescription?: string;
      soilDescriptionSource?: string;
      soilLabAvailable?: boolean;
      soilLabSummary?: string | null;
    }
  ): Promise<ApiField> {
    return this.request('PATCH', `/api/v1/fields/${encodeURIComponent(id)}`, input);
  }

  getField(id: string): Promise<ApiField> {
    return this.request('GET', `/api/v1/fields/${encodeURIComponent(id)}`, undefined, true);
  }

  createObservation(input: {
    fieldId: string;
    recordedAt?: string;
    cropStage: string;
    symptoms: string[];
    standingWater: boolean;
    standingWaterHours?: number;
    waterContext: string;
    soilTestAvailable: boolean;
    soilTestNotes?: string;
    notes: string;
  }): Promise<ApiObservation> {
    return this.request('POST', '/api/v1/observations', input);
  }

  assessObservation(observationId: string): Promise<ApiAssessment> {
    return this.request('POST', `/api/v1/observations/${encodeURIComponent(observationId)}/assess`);
  }

  getFieldHistory(fieldId: string): Promise<ApiHistory> {
    return this.request('GET', `/api/v1/fields/${encodeURIComponent(fieldId)}/history`, undefined, true);
  }

  getAssessment(id: string): Promise<ApiAssessment> {
    return this.request('GET', `/api/v1/assessments/${encodeURIComponent(id)}`, undefined, true);
  }

  createFollowUp(
    fieldId: string,
    input: {
      kind: 'follow_up' | 'intervention';
      title: string;
      details: string;
      standingWaterObserved: boolean;
      symptomsObserved: string[];
      actionTaken?: string;
      measuredFollowUp?: string;
    }
  ): Promise<Record<string, unknown>> {
    return this.request('POST', `/api/v1/fields/${encodeURIComponent(fieldId)}/follow-ups`, input);
  }

  async uploadObservationPhoto(observationId: string, file: File | Blob): Promise<ApiPhotograph> {
    const fileName = typeof (file as File).name === 'string' && (file as File).name ? (file as File).name : 'photo';
    let authHeaders: Record<string, string>;
    try {
      authHeaders = await this.buildAuthHeaders();
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication required');
    }
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api/v1/observations/${encodeURIComponent(observationId)}/photos`, {
        method: 'POST',
        headers: {
          ...authHeaders,
          'content-type': file.type || 'application/octet-stream',
          'x-file-name': encodeURIComponent(fileName)
        },
        body: file
      });
    } catch (err) {
      throw new ApiError(0, 'NETWORK_ERROR', `Could not reach VYORA API at ${this.baseUrl}: ${(err as Error).message}`);
    }
    if (!res.ok) throw await this.parseErrorResponse(res);
    return (await res.json()) as ApiPhotograph;
  }

  listObservationPhotos(observationId: string): Promise<{ items: ApiPhotograph[] }> {
    return this.request('GET', `/api/v1/observations/${encodeURIComponent(observationId)}/photos`, undefined, true);
  }

  getPhotographUrl(photographId: string): Promise<{ id: string; url: string; expiresInSeconds: number }> {
    return this.request('GET', `/api/v1/photographs/${encodeURIComponent(photographId)}/url`, undefined, true);
  }

  getTimeline(
    fieldId: string,
    options: { filter?: ApiTimelineFilter; limit?: number; offset?: number } = {}
  ): Promise<ApiTimeline> {
    const params = new URLSearchParams();
    if (options.filter) params.set('filter', options.filter);
    if (options.limit !== undefined) params.set('limit', String(options.limit));
    if (options.offset !== undefined) params.set('offset', String(options.offset));
    const qs = params.toString();
    return this.request('GET', `/api/v1/fields/${encodeURIComponent(fieldId)}/timeline${qs ? `?${qs}` : ''}`, undefined, true);
  }

  getFieldIntelligence(fieldId: string): Promise<ApiFieldIntelligence> {
    return this.request('GET', `/api/v1/fields/${encodeURIComponent(fieldId)}/intelligence`, undefined, true);
  }

  getCropCycle(fieldId: string): Promise<ApiCropCycle> {
    return this.request('GET', `/api/v1/fields/${encodeURIComponent(fieldId)}/crop-cycle`, undefined, true);
  }

  updateCropCycle(
    fieldId: string,
    input: {
      crop?: string;
      season?: string;
      sowingDate?: string | null;
      harvestDate?: string | null;
      harvestQuantity?: number | null;
      harvestUnit?: string | null;
      notes?: string;
    }
  ): Promise<ApiCropCycle> {
    return this.request('PATCH', `/api/v1/fields/${encodeURIComponent(fieldId)}/crop-cycle`, input);
  }

  recordCropStage(
    fieldId: string,
    input: {
      stage: ApiCropStageId;
      observedOn?: string;
      notes?: string;
      provenance?: 'observed' | 'farmer_reported' | 'measured';
      correctsStageId?: string;
    }
  ): Promise<ApiStageRecord> {
    return this.request('POST', `/api/v1/fields/${encodeURIComponent(fieldId)}/crop-stages`, input);
  }

  listInterventions(fieldId: string): Promise<{ items: ApiIntervention[] }> {
    return this.request('GET', `/api/v1/fields/${encodeURIComponent(fieldId)}/interventions`, undefined, true);
  }

  createIntervention(
    fieldId: string,
    input: {
      type: ApiInterventionType;
      date?: string;
      description: string;
      product?: string;
      quantity?: number | null;
      unit?: string;
      notes?: string;
      cropCycleId?: string;
    }
  ): Promise<ApiIntervention> {
    return this.request('POST', `/api/v1/fields/${encodeURIComponent(fieldId)}/interventions`, input);
  }

  listFollowUps(fieldId: string): Promise<{ items: ApiFollowUp[] }> {
    return this.request('GET', `/api/v1/fields/${encodeURIComponent(fieldId)}/follow-ups`, undefined, true);
  }

  createScheduledFollowUp(
    fieldId: string,
    input: {
      reason: string;
      dueDate: string;
      notes?: string;
      observationId?: string;
      assessmentId?: string;
    }
  ): Promise<ApiFollowUp> {
    return this.request('POST', `/api/v1/fields/${encodeURIComponent(fieldId)}/follow-ups`, input);
  }

  updateFollowUp(
    followUpId: string,
    input: { status?: ApiFollowUpStatus; dueDate?: string | null; outcomeNotes?: string | null }
  ): Promise<ApiFollowUp> {
    return this.request('PATCH', `/api/v1/follow-ups/${encodeURIComponent(followUpId)}`, input);
  }

  compareObservations(observationId: string, otherObservationId: string): Promise<ApiComparisonResponse> {
    return this.request(
      'GET',
      `/api/v1/observations/${encodeURIComponent(observationId)}/comparison/${encodeURIComponent(otherObservationId)}`,
      undefined,
      true
    );
  }

  getAssessmentEvolution(assessmentId: string): Promise<ApiEvolutionResponse> {
    return this.request('GET', `/api/v1/assessments/${encodeURIComponent(assessmentId)}/evolution`, undefined, true);
  }
}
