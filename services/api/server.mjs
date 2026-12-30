import http from 'node:http';
import { URL } from 'node:url';
import { z } from 'zod';
import {
  invokeBloodAssessment,
  invokeBloodComparison,
  invokeBloodEvolution,
  invokeBloodIntelligence,
  BloodRuntimeError
} from './bloodRunner.mjs';
import { FileStore } from './fileStore.mjs';
import { PgStore } from './pgStore.mjs';
import { ConfigError, PHOTO_MAX_BYTES, resolveConfig } from './config.mjs';
import {
  AuthError,
  authenticateWithEnv,
  createDevAuthenticator,
  createSupabaseAuthenticator
} from './auth.mjs';
import {
  LocalFileStorage,
  StorageError,
  SupabaseStorage,
  sanitizeFileName,
  validatePhotoInput
} from './storage.mjs';

const areaUnitSchema = z.enum(['hectare', 'acre']);
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD').refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Expected a valid calendar date');

const farmSchema = z.object({
  name: z.string().trim().min(1).max(200),
  district: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(80).optional(),
  areaHectares: z.number().min(0).max(100000).nullable().optional()
});

const farmUpdateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  district: z.string().trim().min(1).max(120).optional(),
  state: z.string().trim().min(1).max(80).optional(),
  areaHectares: z.number().min(0).max(100000).nullable().optional()
}).refine((data) => Object.keys(data).length > 0, { message: 'At least one farm field is required' });

const fieldSchema = z.object({
  farmId: z.string().min(1),
  name: z.string().trim().min(1).max(200),
  crop: z.string().trim().min(1).max(80).optional(),
  season: z.string().trim().min(1).max(40).optional(),
  stage: z.string().trim().min(1).max(80).optional(),
  areaHectares: z.number().min(0).max(100000).optional(),
  areaValue: z.number().min(0).max(100000).optional(),
  areaUnit: areaUnitSchema.optional(),
  sowingDate: isoDateSchema.nullable().optional(),
  soilDescription: z.string().max(2000).optional(),
  soilDescriptionSource: z.enum(['Farmer-reported', 'Measured']).optional(),
  soilLabAvailable: z.boolean().optional(),
  soilLabSummary: z.string().max(2000).nullable().optional()
});

const fieldUpdateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  crop: z.string().trim().min(1).max(80).optional(),
  season: z.string().trim().min(1).max(40).optional(),
  stage: z.string().trim().min(1).max(80).optional(),
  areaHectares: z.number().min(0).max(100000).optional(),
  areaValue: z.number().min(0).max(100000).optional(),
  areaUnit: areaUnitSchema.optional(),
  sowingDate: isoDateSchema.nullable().optional(),
  soilDescription: z.string().max(2000).optional(),
  soilDescriptionSource: z.enum(['Farmer-reported', 'Measured']).optional(),
  soilLabAvailable: z.boolean().optional(),
  soilLabSummary: z.string().max(2000).nullable().optional()
}).refine((data) => Object.keys(data).length > 0, { message: 'At least one field property is required' });

const profilePatchSchema = z.object({
  displayName: z.string().trim().max(120).optional(),
  language: z.enum(['en', 'hi']).optional(),
  state: z.string().trim().max(80).optional(),
  district: z.string().trim().max(120).optional(),
  primaryCrops: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
  farmingExperienceYears: z.number().int().min(0).max(100).nullable().optional(),
  onboardingCompleted: z.boolean().optional()
});

const observationSchema = z.object({
  fieldId: z.string().min(1),
  recordedAt: z.string().datetime().optional(),
  cropStage: z.string().trim().min(1).max(120),
  symptoms: z.array(z.string().min(1).max(120)).max(50).optional(),
  standingWater: z.boolean().optional(),
  standingWaterHours: z.number().int().min(0).max(10000).nullable().optional(),
  waterContext: z.string().trim().max(120).optional(),
  soilTestAvailable: z.boolean().optional(),
  soilTestNotes: z.string().max(4000).optional(),
  notes: z.string().max(4000).optional()
});

const interventionTypeSchema = z.enum(['irrigation', 'drainage', 'fertilizer', 'crop_protection', 'weeding', 'other']);
const cropStageSchema = z.enum([
  'land_preparation', 'sowing', 'germination', 'vegetative_growth',
  'tasseling', 'silking', 'grain_filling', 'maturity', 'harvest'
]);

const followUpSchema = z.object({
  kind: z.enum(['follow_up', 'intervention']).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  reason: z.string().trim().min(1).max(500).optional(),
  details: z.string().max(4000).optional(),
  notes: z.string().max(4000).optional(),
  observationId: z.string().min(1).optional(),
  assessmentId: z.string().min(1).optional(),
  cropCycleId: z.string().min(1).optional(),
  recordedAt: z.string().datetime().optional(),
  dueDate: isoDateSchema.optional(),
  status: z.enum(['pending', 'completed', 'cancelled']).optional(),
  completedAt: z.string().datetime().optional(),
  outcomeNotes: z.string().max(4000).optional(),
  interventionType: interventionTypeSchema.optional(),
  date: isoDateSchema.optional(),
  product: z.string().trim().max(200).optional(),
  quantity: z.number().min(0).max(1000000000).nullable().optional(),
  unit: z.string().trim().max(40).optional(),
  symptomsObserved: z.array(z.string().min(1).max(120)).max(50).optional(),
  standingWaterObserved: z.boolean().nullable().optional(),
  actionTaken: z.string().max(2000).optional(),
  measuredFollowUp: z.string().max(2000).optional()
}).refine((data) => Boolean(data.title || data.reason), { message: 'title or reason is required' });

const interventionSchema = z.object({
  type: interventionTypeSchema.optional(),
  interventionType: interventionTypeSchema.optional(),
  date: isoDateSchema.optional(),
  recordedAt: z.string().datetime().optional(),
  description: z.string().trim().min(1).max(500).optional(),
  title: z.string().trim().min(1).max(500).optional(),
  product: z.string().trim().max(200).nullable().optional(),
  quantity: z.number().min(0).max(1000000000).nullable().optional(),
  unit: z.string().trim().max(40).nullable().optional(),
  notes: z.string().max(4000).optional(),
  details: z.string().max(4000).optional(),
  cropCycleId: z.string().min(1).optional()
}).refine((data) => Boolean(data.type || data.interventionType) && Boolean(data.description || data.title), {
  message: 'type and description are required'
});

const cropStageRecordSchema = z.object({
  stage: cropStageSchema,
  observedOn: isoDateSchema.optional(),
  notes: z.string().max(2000).optional(),
  provenance: z.enum(['observed', 'farmer_reported', 'measured']).optional(),
  correctsStageId: z.string().min(1).optional()
});

const cropCycleUpdateSchema = z.object({
  crop: z.string().trim().min(1).max(80).optional(),
  season: z.string().trim().min(1).max(40).optional(),
  sowingDate: isoDateSchema.nullable().optional(),
  harvestDate: isoDateSchema.nullable().optional(),
  harvestQuantity: z.number().min(0).max(1000000000).nullable().optional(),
  harvestUnit: z.string().trim().max(40).nullable().optional(),
  notes: z.string().max(4000).optional()
}).refine((data) => Object.keys(data).length > 0, { message: 'At least one crop-cycle field is required' });

const followUpUpdateSchema = z.object({
  status: z.enum(['pending', 'completed', 'cancelled']).optional(),
  dueDate: isoDateSchema.nullable().optional(),
  outcomeNotes: z.string().max(4000).nullable().optional()
}).refine((data) => Object.keys(data).length > 0, { message: 'At least one follow-up field is required' });

const timelineFilterSchema = z.enum(['all', 'observations', 'assessments', 'photographs', 'interventions', 'crop_stages', 'follow_ups']);

export const engineVersionFallback = 'vyora-bihar-maize-v1';
const PHOTO_NOTE = 'Field photograph stored privately; visual record only, not analyzed by AI and never proof of underground status.';
const SIGNED_URL_TTL_SECONDS = 600;

const ACRE_TO_HECTARE = 0.40468564224;

function toHectares(value, unit) {
  const factor = unit === 'acre' ? ACRE_TO_HECTARE : 1;
  return Math.round(value * factor * 10000) / 10000;
}

function normalizeNewFieldAreas(data) {
  if (data.areaValue !== undefined) {
    const areaUnit = data.areaUnit || 'hectare';
    return { ...data, areaUnit, areaValue: data.areaValue, areaHectares: toHectares(data.areaValue, areaUnit) };
  }
  if (data.areaHectares !== undefined) {
    return { ...data, areaUnit: 'hectare', areaValue: data.areaHectares, areaHectares: data.areaHectares };
  }
  return data;
}

function normalizeFieldUpdateAreas(data, existing) {
  const hasNewStyle = data.areaValue !== undefined || data.areaUnit !== undefined;
  const hasLegacy = data.areaHectares !== undefined;
  if (!hasNewStyle && !hasLegacy) return data;
  if (hasNewStyle) {
    const areaValue = data.areaValue !== undefined ? data.areaValue : existing.areaValue ?? existing.areaHectares ?? 0;
    const areaUnit = data.areaUnit || existing.areaUnit || 'hectare';
    return { ...data, areaValue, areaUnit, areaHectares: toHectares(areaValue, areaUnit) };
  }
  return { ...data, areaUnit: 'hectare', areaValue: data.areaHectares, areaHectares: data.areaHectares };
}

function profileValidationError(profile) {
  const missing = [];
  if (!profile.displayName || profile.displayName.trim().length < 2) missing.push('displayName');
  if (!profile.state || profile.state.trim().length < 2) missing.push('state');
  if (!profile.district || profile.district.trim().length < 2) missing.push('district');
  if (!Array.isArray(profile.primaryCrops) || profile.primaryCrops.length === 0) missing.push('primaryCrops');
  if (missing.length === 0) return null;
  return missing;
}

export async function defaultAuthenticate(req) {
  return authenticateWithEnv(process.env, req);
}

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    ...extraHeaders
  });
  res.end(payload);
}

function sendError(res, status, code, message, details) {
  sendJson(res, status, { error: { code, message, ...(details ? { details } : {}) } });
}

function sendBuffer(res, status, buffer, headers = {}) {
  res.writeHead(status, {
    'content-length': buffer.length,
    'cache-control': 'private, no-store',
    ...headers
  });
  res.end(buffer);
}

async function readBody(req, maxBytes) {
  const declared = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new StorageError('Request body too large', 413, 'PAYLOAD_TOO_LARGE');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new StorageError('Request body too large', 413, 'PAYLOAD_TOO_LARGE');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req) {
  const buffer = await readBody(req, 1024 * 1024);
  if (buffer.length === 0) return {};
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { status: 400, code: 'INVALID_JSON' });
  }
}

function zodDetails(err) {
  return err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

function isAllowedOrigin(origin, config) {
  if (!origin) return false;
  if (config.corsOrigins.includes(origin)) return true;
  if (config.production) return false;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

function isDatabaseUnavailable(err) {
  const connectionCodes = new Set([
    'ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EHOSTUNREACH', 'ECONNRESET',
    '57P01', '57P02', '57P03', '08000', '08001', '08003', '08004', '08006', '08007',
    '28P01', '3D000'
  ]);
  if (err && connectionCodes.has(err.code)) return true;
  const message = String(err?.message || '');
  return message.includes('timeout exceeded when trying to connect') || message.includes('Connection terminated');
}

function publicPhoto(photo, url) {
  return {
    id: photo.id,
    observationId: photo.observationId,
    fieldId: photo.fieldId,
    fileName: photo.fileName,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    note: photo.note || PHOTO_NOTE,
    capturedAt: photo.capturedAt,
    createdAt: photo.createdAt,
    url
  };
}

export function createVyoraServer(options = {}) {
  const config = options.config || resolveConfig(process.env);
  if (config.production && config.authMode !== 'supabase') {
    throw new ConfigError('Production requires VYORA_AUTH_MODE=supabase');
  }
  const store = options.store || (
    config.databaseUrl
      ? new PgStore(config.databaseUrl)
      : new FileStore(config.storePath)
  );
  const authenticate = options.authenticate || (
    config.authMode === 'supabase'
      ? createSupabaseAuthenticator({ supabaseUrl: config.supabaseUrl, supabaseAnonKey: config.supabaseAnonKey })
      : createDevAuthenticator(config.devUserId)
  );
  const storage = options.storage || (
    config.storageMode === 'supabase'
      ? new SupabaseStorage({
          supabaseUrl: config.supabaseUrl,
          serviceRoleKey: config.supabaseServiceRoleKey,
          bucket: config.storageBucket
        })
      : new LocalFileStorage({ uploadDir: config.uploadDir })
  );
  const runBlood = options.runBlood || invokeBloodAssessment;
  const runBloodComparison = options.runBloodComparison || invokeBloodComparison;
  const runBloodEvolution = options.runBloodEvolution || invokeBloodEvolution;
  const runBloodIntelligence = options.runBloodIntelligence || invokeBloodIntelligence;

  async function photoUrl(ownerId, photo) {
    if (storage.type === 'local') {
      return `/api/v1/photographs/${encodeURIComponent(photo.id)}/content`;
    }
    try {
      return await storage.createSignedUrl(photo.storagePath, SIGNED_URL_TTL_SECONDS);
    } catch (err) {
      console.error('Could not sign photo URL:', err.message);
      return null;
    }
  }

  async function enrichPhotos(ownerId, photos) {
    return Promise.all((photos || []).map(async (photo) => publicPhoto(photo, await photoUrl(ownerId, photo))));
  }

  async function enrichHistory(ownerId, history) {
    if (!history) return null;
    const photographs = await enrichPhotos(ownerId, history.photographs || []);
    const byObservation = new Map();
    for (const photo of photographs) {
      if (!byObservation.has(photo.observationId)) byObservation.set(photo.observationId, []);
      byObservation.get(photo.observationId).push(photo);
    }
    const observations = (history.observations || []).map((obs) => ({
      ...obs,
      photos: byObservation.get(obs.id) || []
    }));
    return { ...history, observations, photographs };
  }

  async function enrichObservation(ownerId, observation) {
    if (!observation) return null;
    return { ...observation, photos: await enrichPhotos(ownerId, observation.photos || []) };
  }

  async function enrichTimeline(ownerId, timeline) {
    if (!timeline) return null;
    const items = await Promise.all(timeline.items.map(async (item) => {
      if (item.eventType !== 'photograph_uploaded') return item;
      const photoId = item.data?.photographId;
      if (!photoId) return item;
      const photo = await store.getPhotograph(ownerId, photoId);
      if (!photo) return item;
      return { ...item, data: { ...item.data, url: await photoUrl(ownerId, photo) } };
    }));
    return { ...timeline, items };
  }

  function observationSummary(obs) {
    if (!obs) return null;
    return {
      id: obs.id,
      fieldId: obs.fieldId,
      recordedAt: obs.recordedAt,
      cropStage: obs.cropStage,
      symptoms: obs.symptoms || [],
      standingWater: Boolean(obs.standingWater),
      standingWaterHours: obs.standingWaterHours ?? null,
      waterContext: obs.waterContext || '',
      soilTestAvailable: Boolean(obs.soilTestAvailable),
      soilTestNotes: obs.soilTestNotes || '',
      notes: obs.notes || ''
    };
  }

  function assessmentSummary(a) {
    if (!a) return null;
    return {
      id: a.id,
      observationId: a.observationId,
      version: a.version,
      engineVersion: a.engineVersion,
      createdAt: a.createdAt ?? a.created_at,
      epistemicClass: a.epistemicClass ?? a.epistemic_class ?? '',
      primaryHypothesis: a.primaryHypothesis ?? a.primary_hypothesis ?? '',
      hypotheses: (a.hypotheses || []).map((h) => ({
        rank: h.rank,
        title: h.title,
        rationale: h.rationale || '',
        supportingEvidence: h.supportingEvidence ?? h.supporting_evidence ?? '',
        contradictingEvidence: h.contradictingEvidence ?? h.contradicting_evidence ?? '',
        missingEvidence: h.missingEvidence ?? h.missing_evidence ?? ''
      })),
      evidence: (a.evidence || []).map((e) => ({ kind: e.kind, text: e.text, epistemicClass: e.epistemicClass ?? e.epistemic_class ?? '' })),
      missingInformation: a.missingInformation || a.rawResult?.missing_information || [],
      recommendations: a.recommendations || a.rawResult?.recommendations || []
    };
  }

  function between(a, b) {
    const ta = new Date(a).getTime();
    const tb = new Date(b).getTime();
    const sa = String(a);
    const sb = String(b);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta < tb ? -1 : 1;
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }

  async function buildFieldIntelligence(ownerId, fieldId) {
    const history = await store.getFieldHistory(ownerId, fieldId);
    if (!history) return null;
    const cropCycle = await store.getCropCycle(ownerId, fieldId);
    const observations = [...(history.observations || [])].sort(
      (a, b) => between(a.recordedAt, b.recordedAt) || between(a.createdAt || a.recordedAt, b.createdAt || b.recordedAt) || String(a.id).localeCompare(String(b.id))
    );
    const assessments = [...(history.assessments || [])];
    const latest = observations[observations.length - 1] || null;
    const previous = observations[observations.length - 2] || null;
    const latestAssessments = latest
      ? assessments
          .filter((a) => a.observationId === latest.id)
          .sort((a, b) => (a.version || 0) - (b.version || 0) || between(a.createdAt || a.created_at, b.createdAt || b.created_at) || String(a.id).localeCompare(String(b.id)))
      : [];
    const latestAssessment = latestAssessments[latestAssessments.length - 1] || null;
    const followUps = history.followUps || [];
    const pendingFollowUps = followUps.filter((f) => f.status === 'pending');
    const today = new Date().toISOString().slice(0, 10);
    const overdueFollowUps = pendingFollowUps.filter((f) => f.dueDate && String(f.dueDate).slice(0, 10) < today);
    const interventions = history.interventions || [];
    const observationIdsWithAssessment = new Set(assessments.map((a) => a.observationId));
    const observationsWithAssessment = observations.filter((o) => observationIdsWithAssessment.has(o.id)).length;
    const latestStageRecord = cropCycle?.currentStage || null;
    const facts = {
      field_id: history.field.id,
      observation_count: observations.length,
      assessment_count: assessments.length,
      latest_observation_id: latest?.id || '',
      latest_observation_at: latest ? String(latest.recordedAt) : '',
      previous_observation_id: previous?.id || '',
      latest_stage: latest?.cropStage || '',
      previous_stage: previous?.cropStage || '',
      latest_symptoms: latest?.symptoms || [],
      previous_symptoms: previous?.symptoms || [],
      latest_standing_water: Boolean(latest?.standingWater),
      previous_standing_water: Boolean(previous?.standingWater),
      has_previous_observation: Boolean(previous),
      interventions_count: interventions.length,
      pending_follow_ups: pendingFollowUps.length,
      overdue_follow_ups: overdueFollowUps.length,
      has_sowing_date: Boolean(cropCycle?.sowingDate),
      has_stage_record: Boolean(latestStageRecord),
      has_harvest_date: Boolean(cropCycle?.harvestDate),
      has_soil_description: Boolean((history.field.soilDescription || '').trim()),
      has_soil_lab: Boolean(history.field.soilLabAvailable),
      observations_with_assessment: observationsWithAssessment,
      latest_assessment_version: latestAssessment?.version || 0
    };
    const intelligence = runBloodIntelligence(facts);
    const known = [
      { code: 'field_identity', provenance: 'farmer_reported' },
      { code: 'crop_cycle', provenance: 'farmer_reported' }
    ];
    if (facts.has_sowing_date) known.push({ code: 'sowing_date', provenance: 'farmer_reported' });
    if (facts.has_soil_description) known.push({ code: 'soil_description', provenance: facts.has_soil_lab ? 'measured' : 'farmer_reported' });
    if (facts.has_soil_lab) known.push({ code: 'soil_lab', provenance: 'measured' });
    if (facts.has_harvest_date) known.push({ code: 'harvest_date', provenance: 'farmer_reported' });
    if (latest) known.push({ code: 'latest_observation', provenance: 'observed' });
    if (latestStageRecord) known.push({ code: 'crop_stage', provenance: latestStageRecord.provenance || 'farmer_reported' });
    if (latestAssessment) known.push({ code: 'latest_assessment', provenance: 'inferred' });
    if (interventions.length > 0) known.push({ code: 'interventions', provenance: 'farmer_reported' });
    return {
      field: history.field,
      cropCycle,
      counts: {
        observations: observations.length,
        assessments: assessments.length,
        photographs: (history.photographs || []).length,
        interventions: interventions.length,
        followUps: followUps.length,
        pendingFollowUps: pendingFollowUps.length,
        overdueFollowUps: overdueFollowUps.length
      },
      latestObservation: latest ? await enrichObservation(ownerId, latest) : null,
      latestAssessment: assessmentSummary(latestAssessment),
      pendingFollowUps,
      known,
      intelligence
    };
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (isAllowedOrigin(origin, config)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-headers', 'content-type, authorization, x-file-name');
      res.setHeader('access-control-allow-methods', 'GET,POST,PUT,PATCH,OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname.replace(/\/+$/, '') || '/';

      if (req.method === 'GET' && pathname === '/health') {
        let health;
        try {
          health = await store.healthCheck();
        } catch (err) {
          console.error('Health check failed:', err.message);
          sendJson(res, 503, {
            ok: false,
            service: 'vyora-api',
            database: store.type === 'postgres' ? 'unavailable' : 'file',
            storage: storage.type
          });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          service: 'vyora-api',
          database: store.type === 'postgres' ? 'ok' : 'file',
          storage: storage.type,
          auth: config.authMode,
          ...(store.type === 'postgres' && health && typeof health === 'object' ? { databaseTls: health } : {}),
          ...(process.env.RENDER_GIT_COMMIT ? { commit: process.env.RENDER_GIT_COMMIT.slice(0, 7) } : {})
        });
        return;
      }

      if (!pathname.startsWith('/api/v1/')) {
        sendError(res, 404, 'NOT_FOUND', 'Route not found');
        return;
      }

      let ownerId;
      try {
        ownerId = await authenticate(req);
      } catch (err) {
        if (err instanceof AuthError || err.name === 'AuthError') {
          sendError(res, err.status || 401, err.code || 'UNAUTHORIZED', err.message || 'Unauthorized');
          return;
        }
        sendError(res, 401, 'UNAUTHORIZED', 'Authentication failed');
        return;
      }

      if (pathname === '/api/v1/profile') {
        if (req.method === 'GET') {
          sendJson(res, 200, { profile: await store.getProfile(ownerId) });
          return;
        }
        if (req.method === 'PUT' || req.method === 'PATCH') {
          const body = await readJsonBody(req);
          const parsed = profilePatchSchema.safeParse(body);
          if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid profile input', zodDetails(parsed.error));
          const existing = await store.getProfile(ownerId);
          const base = existing || {
            displayName: '',
            language: 'en',
            state: '',
            district: '',
            primaryCrops: [],
            farmingExperienceYears: null,
            onboardingCompleted: false
          };
          const merged = { ...base };
          for (const [key, value] of Object.entries(parsed.data)) {
            if (value !== undefined) merged[key] = value;
          }
          if (merged.onboardingCompleted) {
            const missing = profileValidationError(merged);
            if (missing) {
              return sendError(
                res,
                400,
                'PROFILE_INCOMPLETE',
                'Complete display name, state, district and at least one primary crop before finishing onboarding.',
                missing.map((field) => ({ path: field, message: 'Required' }))
              );
            }
          }
          const saved = await store.saveProfile(ownerId, merged);
          sendJson(res, 200, { profile: saved });
          return;
        }
      }

      if (req.method === 'POST' && pathname === '/api/v1/farms') {
        const body = await readJsonBody(req);
        const parsed = farmSchema.safeParse(body);
        if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid farm input', zodDetails(parsed.error));
        const farm = await store.createFarm(ownerId, parsed.data);
        sendJson(res, 201, farm);
        return;
      }

      let m = pathname.match(/^\/api\/v1\/farms\/([^/]+)$/);
      if (req.method === 'PATCH' && m) {
        const body = await readJsonBody(req);
        const parsed = farmUpdateSchema.safeParse(body);
        if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid farm update', zodDetails(parsed.error));
        const updated = await store.updateFarm(ownerId, decodeURIComponent(m[1]), parsed.data);
        if (!updated) return sendError(res, 404, 'NOT_FOUND', 'Farm not found');
        sendJson(res, 200, updated);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/v1/farms') {
        const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 100)));
        const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
        const all = await store.listFarms(ownerId);
        sendJson(res, 200, { items: all.slice(offset, offset + limit), limit, offset, total: all.length });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/v1/fields') {
        const body = await readJsonBody(req);
        const parsed = fieldSchema.safeParse(body);
        if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid field input', zodDetails(parsed.error));
        const field = await store.createField(ownerId, normalizeNewFieldAreas(parsed.data));
        if (!field) return sendError(res, 404, 'NOT_FOUND', 'Farm not found');
        sendJson(res, 201, field);
        return;
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)$/);
      if (req.method === 'PATCH' && m) {
        const fieldId = decodeURIComponent(m[1]);
        const existing = await store.getField(ownerId, fieldId);
        if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
        const body = await readJsonBody(req);
        const parsed = fieldUpdateSchema.safeParse(body);
        if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid field update', zodDetails(parsed.error));
        const updated = await store.updateField(ownerId, fieldId, normalizeFieldUpdateAreas(parsed.data, existing));
        if (!updated) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
        sendJson(res, 200, updated);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/v1/fields') {
        const farmId = url.searchParams.get('farmId') || undefined;
        const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 200)));
        const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
        const fields = await store.listFields(ownerId, farmId);
        sendJson(res, 200, { items: fields.slice(offset, offset + limit), total: fields.length });
        return;
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)$/);
      if (req.method === 'GET' && m) {
        const field = await store.getField(ownerId, decodeURIComponent(m[1]));
        if (!field) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
        sendJson(res, 200, field);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/v1/observations') {
        const body = await readJsonBody(req);
        const parsed = observationSchema.safeParse(body);
        if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid observation input', zodDetails(parsed.error));
        const observation = await store.createObservation(ownerId, parsed.data);
        if (!observation) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
        sendJson(res, 201, await enrichObservation(ownerId, observation));
        return;
      }

      m = pathname.match(/^\/api\/v1\/observations\/([^/]+)\/photos$/);
      if (m) {
        const observationId = decodeURIComponent(m[1]);
        const observation = await store.getObservation(ownerId, observationId);
        if (!observation) return sendError(res, 404, 'NOT_FOUND', 'Observation not found');
        if (req.method === 'GET') {
          sendJson(res, 200, { items: await enrichPhotos(ownerId, observation.photos || []) });
          return;
        }
        if (req.method === 'POST') {
          const declared = Number(req.headers['content-length'] || 0);
          if (Number.isFinite(declared) && declared > PHOTO_MAX_BYTES) {
            return sendError(res, 413, 'PHOTO_TOO_LARGE', `Photo exceeds ${PHOTO_MAX_BYTES} byte limit`);
          }
          const buffer = await readBody(req, PHOTO_MAX_BYTES);
          const mimeType = validatePhotoInput({ mimeType: req.headers['content-type'], buffer });
          let fileName = 'photo';
          const headerName = req.headers['x-file-name'];
          if (typeof headerName === 'string' && headerName.length > 0) {
            try {
              fileName = decodeURIComponent(headerName);
            } catch {
              fileName = headerName;
            }
          }
          fileName = sanitizeFileName(fileName);
          let stored;
          try {
            stored = await storage.upload({ ownerId, observationId, mimeType, buffer });
            const photo = await store.addPhotograph(ownerId, observationId, {
              fileName,
              mimeType,
              storagePath: stored.storagePath,
              storageBucket: stored.storageBucket,
              sizeBytes: buffer.length,
              note: PHOTO_NOTE
            });
            if (!photo) {
              await storage.remove(stored.storagePath);
              return sendError(res, 404, 'NOT_FOUND', 'Observation not found');
            }
            sendJson(res, 201, publicPhoto(photo, await photoUrl(ownerId, photo)));
            return;
          } catch (err) {
            if (stored && !(err instanceof StorageError)) {
              await storage.remove(stored.storagePath);
            }
            throw err;
          }
        }
      }

      m = pathname.match(/^\/api\/v1\/photographs\/([^/]+)\/url$/);
      if (req.method === 'GET' && m) {
        const photo = await store.getPhotograph(ownerId, decodeURIComponent(m[1]));
        if (!photo) return sendError(res, 404, 'NOT_FOUND', 'Photograph not found');
        const signed = storage.type === 'local'
          ? `/api/v1/photographs/${encodeURIComponent(photo.id)}/content`
          : await storage.createSignedUrl(photo.storagePath, SIGNED_URL_TTL_SECONDS);
        sendJson(res, 200, { id: photo.id, url: signed, expiresInSeconds: SIGNED_URL_TTL_SECONDS });
        return;
      }

      m = pathname.match(/^\/api\/v1\/photographs\/([^/]+)\/content$/);
      if (req.method === 'GET' && m) {
        const photo = await store.getPhotograph(ownerId, decodeURIComponent(m[1]));
        if (!photo) return sendError(res, 404, 'NOT_FOUND', 'Photograph not found');
        if (storage.type !== 'local') {
          return sendError(res, 404, 'NOT_FOUND', 'Use the signed photograph URL');
        }
        const bytes = storage.read(photo.storagePath);
        sendBuffer(res, 200, bytes, { 'content-type': photo.mimeType });
        return;
      }

      m = pathname.match(/^\/api\/v1\/observations\/([^/]+)\/assess$/);
      if (req.method === 'POST' && m) {
        const observation = await store.getObservation(ownerId, decodeURIComponent(m[1]));
        if (!observation) return sendError(res, 404, 'NOT_FOUND', 'Observation not found');
        let result;
        try {
          const field = await store.getField(ownerId, observation.fieldId);
          result = runBlood(observation, field || {});
        } catch (err) {
          if (err instanceof BloodRuntimeError || err.name === 'BloodRuntimeError') {
            return sendError(res, 502, 'BLOOD_RUNTIME_ERROR', err.message);
          }
          throw err;
        }
        if (!result.valid) {
          return sendJson(res, 422, {
            error: {
              code: 'INVALID_OBSERVATION',
              message: result.error || 'Blood assessment rejected observation',
              details: result
            }
          });
        }
        const assessment = await store.saveAssessment(ownerId, observation, result);
        if (!assessment) return sendError(res, 404, 'NOT_FOUND', 'Observation not found');
        sendJson(res, 201, assessment);
        return;
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)\/history$/);
      if (req.method === 'GET' && m) {
        const history = await store.getFieldHistory(ownerId, decodeURIComponent(m[1]));
        if (!history) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
        sendJson(res, 200, await enrichHistory(ownerId, history));
        return;
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)\/timeline$/);
      if (req.method === 'GET' && m) {
        const filterParsed = timelineFilterSchema.safeParse(url.searchParams.get('filter') || 'all');
        if (!filterParsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid timeline filter');
        const limit = Math.max(1, Math.min(100, Math.floor(Number(url.searchParams.get('limit') || 20)) || 20));
        const offset = Math.max(0, Math.floor(Number(url.searchParams.get('offset') || 0)) || 0);
        const timeline = await store.getTimeline(ownerId, decodeURIComponent(m[1]), { filter: filterParsed.data, limit, offset });
        if (!timeline) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
        sendJson(res, 200, await enrichTimeline(ownerId, timeline));
        return;
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)\/intelligence$/);
      if (req.method === 'GET' && m) {
        let payload;
        try {
          payload = await buildFieldIntelligence(ownerId, decodeURIComponent(m[1]));
        } catch (err) {
          if (err instanceof BloodRuntimeError || err.name === 'BloodRuntimeError') {
            return sendError(res, 502, 'BLOOD_RUNTIME_ERROR', err.message);
          }
          throw err;
        }
        if (!payload) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
        sendJson(res, 200, payload);
        return;
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)\/crop-cycle$/);
      if (m) {
        const fieldId = decodeURIComponent(m[1]);
        if (req.method === 'GET') {
          const cycle = await store.getCropCycle(ownerId, fieldId);
          if (!cycle) return sendError(res, 404, 'NOT_FOUND', 'Field or crop cycle not found');
          sendJson(res, 200, cycle);
          return;
        }
        if (req.method === 'PATCH') {
          const body = await readJsonBody(req);
          const parsed = cropCycleUpdateSchema.safeParse(body);
          if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid crop-cycle update', zodDetails(parsed.error));
          const existing = await store.getCropCycle(ownerId, fieldId);
          if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Field or crop cycle not found');
          const sowingDate = Object.prototype.hasOwnProperty.call(parsed.data, 'sowingDate') ? parsed.data.sowingDate : existing.sowingDate;
          const harvestDate = Object.prototype.hasOwnProperty.call(parsed.data, 'harvestDate') ? parsed.data.harvestDate : existing.harvestDate;
          if (sowingDate && harvestDate && harvestDate < sowingDate) {
            return sendError(res, 400, 'VALIDATION_ERROR', 'Harvest date cannot be before sowing date', [
              { path: 'harvestDate', message: 'Harvest date must be on or after sowing date' }
            ]);
          }
          const updated = await store.updateCropCycle(ownerId, fieldId, parsed.data);
          if (!updated) return sendError(res, 404, 'NOT_FOUND', 'Field or crop cycle not found');
          sendJson(res, 200, updated);
          return;
        }
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)\/crop-stages$/);
      if (req.method === 'POST' && m) {
        const body = await readJsonBody(req);
        const parsed = cropStageRecordSchema.safeParse(body);
        if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid crop stage input', zodDetails(parsed.error));
        const stage = await store.recordCropStage(ownerId, decodeURIComponent(m[1]), parsed.data);
        if (!stage) return sendError(res, 404, 'NOT_FOUND', 'Field, crop cycle, or stage correction target not found');
        sendJson(res, 201, stage);
        return;
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)\/interventions$/);
      if (m) {
        const fieldId = decodeURIComponent(m[1]);
        if (req.method === 'GET') {
          const items = await store.listInterventions(ownerId, fieldId);
          if (!items) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
          sendJson(res, 200, { items });
          return;
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const parsed = interventionSchema.safeParse(body);
          if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid intervention input', zodDetails(parsed.error));
          const created = await store.createIntervention(ownerId, fieldId, parsed.data);
          if (!created) return sendError(res, 404, 'NOT_FOUND', 'Field or crop cycle not found');
          sendJson(res, 201, created);
          return;
        }
      }

      m = pathname.match(/^\/api\/v1\/fields\/([^/]+)\/follow-ups$/);
      if (m) {
        const fieldId = decodeURIComponent(m[1]);
        if (req.method === 'GET') {
          const items = await store.listFollowUps(ownerId, fieldId);
          if (!items) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
          sendJson(res, 200, { items });
          return;
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const parsed = followUpSchema.safeParse(body);
          if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid follow-up input', zodDetails(parsed.error));
          const created = await store.createFollowUp(ownerId, fieldId, parsed.data);
          if (!created) return sendError(res, 404, 'NOT_FOUND', 'Field not found');
          sendJson(res, 201, created);
          return;
        }
      }

      m = pathname.match(/^\/api\/v1\/follow-ups\/([^/]+)$/);
      if (req.method === 'PATCH' && m) {
        const body = await readJsonBody(req);
        const parsed = followUpUpdateSchema.safeParse(body);
        if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid follow-up update', zodDetails(parsed.error));
        const updated = await store.updateFollowUp(ownerId, decodeURIComponent(m[1]), parsed.data);
        if (!updated) return sendError(res, 404, 'NOT_FOUND', 'Follow-up not found');
        sendJson(res, 200, updated);
        return;
      }

      m = pathname.match(/^\/api\/v1\/observations\/([^/]+)\/comparison\/([^/]+)$/);
      if (req.method === 'GET' && m) {
        const first = await store.getObservation(ownerId, decodeURIComponent(m[1]));
        const second = await store.getObservation(ownerId, decodeURIComponent(m[2]));
        if (!first || !second) return sendError(res, 404, 'NOT_FOUND', 'Observation not found');
        const [earlierRaw, laterRaw] = [
          [first, second].sort((a, b) =>
            between(a.recordedAt, b.recordedAt)
            || between(a.createdAt, b.createdAt)
            || String(a.id).localeCompare(String(b.id))
          )
        ][0];
        let comparison;
        try {
          comparison = runBloodComparison({
            same_field: earlierRaw.fieldId === laterRaw.fieldId,
            earlier_id: earlierRaw.id,
            later_id: laterRaw.id,
            earlier_recorded_at: String(earlierRaw.recordedAt),
            later_recorded_at: String(laterRaw.recordedAt),
            earlier_stage: earlierRaw.cropStage || '',
            later_stage: laterRaw.cropStage || '',
            earlier_symptoms: earlierRaw.symptoms || [],
            later_symptoms: laterRaw.symptoms || [],
            earlier_standing_water: Boolean(earlierRaw.standingWater),
            later_standing_water: Boolean(laterRaw.standingWater),
            earlier_soil_test: Boolean(earlierRaw.soilTestAvailable),
            later_soil_test: Boolean(laterRaw.soilTestAvailable)
          });
        } catch (err) {
          if (err instanceof BloodRuntimeError || err.name === 'BloodRuntimeError') {
            return sendError(res, 502, 'BLOOD_RUNTIME_ERROR', err.message);
          }
          throw err;
        }
        sendJson(res, 200, {
          comparison,
          earlier: await enrichObservation(ownerId, earlierRaw),
          later: await enrichObservation(ownerId, laterRaw)
        });
        return;
      }

      m = pathname.match(/^\/api\/v1\/assessments\/([^/]+)\/evolution$/);
      if (req.method === 'GET' && m) {
        const current = await store.getAssessment(ownerId, decodeURIComponent(m[1]));
        if (!current) return sendError(res, 404, 'NOT_FOUND', 'Assessment not found');
        const versions = (await store.listObservationAssessments(ownerId, current.observationId)) || [current];
        const ordered = [...versions].sort(
          (a, b) => between(a.createdAt || a.created_at, b.createdAt || b.created_at)
            || (a.version || 0) - (b.version || 0)
            || String(a.id).localeCompare(String(b.id))
        );
        const idx = ordered.findIndex((v) => v.id === current.id);
        const previous = idx > 0 ? ordered[idx - 1] : null;
        const titles = (a) => (a?.hypotheses || []).map((h) => h.title);
        const evidenceText = (a) => (a?.evidence || []).map((e) => e.text);
        const missing = (a) => (a?.missingInformation || a?.rawResult?.missing_information || []).map((mItem) => String(mItem));
        const recs = (a) => (a?.recommendations || a?.rawResult?.recommendations || []).map((r) => String(r));
        let evolution;
        try {
          evolution = runBloodEvolution({
            has_previous: Boolean(previous),
            previous_assessment_id: previous?.id || '',
            current_assessment_id: current.id,
            previous_version: previous?.version || 0,
            current_version: current.version || 0,
            previous_engine_version: previous?.engineVersion || previous?.engine_version || '',
            current_engine_version: current.engineVersion || current.engine_version || '',
            previous_primary_hypothesis: previous?.primaryHypothesis || previous?.primary_hypothesis || '',
            current_primary_hypothesis: current.primaryHypothesis || current.primary_hypothesis || '',
            previous_hypotheses: titles(previous),
            current_hypotheses: titles(current),
            previous_evidence: evidenceText(previous),
            current_evidence: evidenceText(current),
            previous_missing: missing(previous),
            current_missing: missing(current),
            previous_recommendations: recs(previous),
            current_recommendations: recs(current)
          });
        } catch (err) {
          if (err instanceof BloodRuntimeError || err.name === 'BloodRuntimeError') {
            return sendError(res, 502, 'BLOOD_RUNTIME_ERROR', err.message);
          }
          throw err;
        }
        sendJson(res, 200, {
          current: assessmentSummary(current),
          previous: previous ? assessmentSummary(previous) : null,
          evolution
        });
        return;
      }

      m = pathname.match(/^\/api\/v1\/assessments\/([^/]+)$/);
      if (req.method === 'GET' && m) {
        const assessment = await store.getAssessment(ownerId, decodeURIComponent(m[1]));
        if (!assessment) return sendError(res, 404, 'NOT_FOUND', 'Assessment not found');
        sendJson(res, 200, assessment);
        return;
      }

      sendError(res, 404, 'NOT_FOUND', 'Route not found');
    } catch (err) {
      if (err && err.status) {
        const fallbackCode = err.status === 413 ? 'PAYLOAD_TOO_LARGE' : err.status === 503 ? 'SERVICE_UNAVAILABLE' : 'BAD_REQUEST';
        sendError(res, err.status, err.code || fallbackCode, err.message);
        return;
      }
      if (isDatabaseUnavailable(err)) {
        console.error('Database unavailable:', err.message);
        sendError(res, 503, 'DATABASE_UNAVAILABLE', 'Database is unavailable');
        return;
      }
      if (err && err.code === '23503') {
        sendError(res, 409, 'CONFLICT', 'Referenced record does not exist');
        return;
      }
      if (err && err.code === '22P02') {
        sendError(res, 404, 'NOT_FOUND', 'Record not found');
        return;
      }
      console.error('Unhandled API error:', err);
      sendError(res, 500, 'INTERNAL_ERROR', 'Internal server error');
    }
  });

  return { server, store, storage, config };
}

const isMain = process.argv[1] && new URL(import.meta.url).pathname === process.argv[1];
if (isMain) {
  try {
    const { server, config } = createVyoraServer();
    server.listen(config.port, config.host, () => {
      console.log(`VYORA API listening on http://${config.host}:${config.port}`);
    });
  } catch (err) {
    console.error(`VYORA API failed to start: ${err.message}`);
    process.exit(1);
  }
}
