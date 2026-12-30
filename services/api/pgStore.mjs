import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Keep SQL DATE columns as YYYY-MM-DD strings instead of timezone-shifting JS Dates.
pg.types.setTypeParser(1082, (value) => value);

const INTERVENTION_TYPES = new Set(['irrigation', 'drainage', 'fertilizer', 'crop_protection', 'weeding', 'other']);
const PROVENANCE_VALUES = new Set(['observed', 'farmer_reported', 'measured', 'inferred', 'illustrative', 'missing']);

function todayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function isOverdue(row) {
  const status = row.status || 'pending';
  const dueDate = row.dueDate || row.due_date || null;
  if (status !== 'pending' || !dueDate) return false;
  const dateStr = typeof dueDate === 'string' ? dueDate.slice(0, 10) : new Date(dueDate).toISOString().slice(0, 10);
  return dateStr < todayUtcDate();
}

function mapFarm(r) {
  return {
    id: r.id,
    ownerId: r.owner_id,
    name: r.name,
    district: r.district,
    state: r.state,
    areaHectares: r.area_hectares === null || r.area_hectares === undefined ? null : Number(r.area_hectares),
    createdAt: r.created_at
  };
}
function mapField(r) {
  return {
    id: r.id,
    ownerId: r.owner_id,
    farmId: r.farm_id,
    name: r.name,
    crop: r.crop,
    season: r.season,
    areaHectares: Number(r.area_hectares),
    areaValue: r.area_value === null || r.area_value === undefined ? null : Number(r.area_value),
    areaUnit: r.area_unit || 'hectare',
    sowingDate: r.sowing_date || null,
    soilDescription: r.soil_description,
    soilDescriptionSource: r.soil_description_source,
    soilLabAvailable: r.soil_lab_available,
    soilLabSummary: r.soil_lab_summary || null,
    createdAt: r.created_at
  };
}
function mapObservation(r) {
  return {
    id: r.id,
    ownerId: r.owner_id,
    fieldId: r.field_id,
    recordedAt: r.recorded_at,
    cropStage: r.crop_stage,
    symptoms: r.symptoms || [],
    standingWater: r.standing_water,
    standingWaterHours: r.standing_water_hours,
    waterContext: r.water_context,
    soilTestAvailable: r.soil_test_available,
    soilTestNotes: r.soil_test_notes || '',
    notes: r.notes || '',
    photos: r.photos || [],
    createdAt: r.created_at
  };
}
function mapAssessment(r) {
  return {
    id: r.id,
    ownerId: r.owner_id,
    observationId: r.observation_id,
    fieldId: r.field_id,
    engineVersion: r.engine_version,
    version: r.version,
    valid: r.valid,
    epistemicClass: r.epistemic_class,
    primaryHypothesis: r.primary_hypothesis,
    supportingEvidence: r.supporting_evidence,
    contradictingEvidence: r.contradicting_evidence,
    missingEvidence: r.missing_evidence,
    recommendation: r.recommendation,
    rawResult: r.raw_result,
    createdAt: r.created_at
  };
}
function mapProfile(r) {
  return {
    userId: r.user_id,
    displayName: r.display_name || '',
    language: r.language === 'hi' ? 'hi' : 'en',
    state: r.state || '',
    district: r.district || '',
    primaryCrops: Array.isArray(r.primary_crops) ? r.primary_crops : [],
    farmingExperienceYears: r.farming_experience_years === null || r.farming_experience_years === undefined
      ? null
      : Number(r.farming_experience_years),
    onboardingCompleted: Boolean(r.onboarding_completed),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}
function mapPhotograph(r) {
  return {
    id: r.id,
    ownerId: r.owner_id,
    observationId: r.observation_id,
    fieldId: r.field_id,
    fileName: r.file_name,
    mimeType: r.mime_type,
    storagePath: r.storage_path,
    storageBucket: r.storage_bucket,
    sizeBytes: Number(r.size_bytes || 0),
    note: r.note || '',
    capturedAt: r.captured_at,
    createdAt: r.created_at || r.captured_at
  };
}
function mapIntervention(r) {
  const description = r.description ?? r.title ?? '';
  const notes = r.notes ?? r.details ?? '';
  const type = INTERVENTION_TYPES.has(r.intervention_type || r.type) ? (r.intervention_type || r.type) : 'other';
  const recordedAt = r.recorded_at;
  return {
    id: r.id,
    ownerId: r.owner_id,
    fieldId: r.field_id,
    cropCycleId: r.crop_cycle_id || null,
    type,
    date: r.date || String(recordedAt instanceof Date ? recordedAt.toISOString() : recordedAt).slice(0, 10),
    recordedAt,
    createdAt: r.created_at || recordedAt,
    description,
    title: description,
    details: notes,
    notes,
    product: r.product || null,
    quantity: r.quantity === null || r.quantity === undefined ? null : Number(r.quantity),
    unit: r.unit || null,
    actionTaken: r.action_taken || '',
    provenance: 'farmer_reported'
  };
}
function mapFollowUp(r) {
  const reason = r.reason || r.title || '';
  const mapped = {
    id: r.id,
    ownerId: r.owner_id,
    fieldId: r.field_id,
    observationId: r.observation_id || null,
    assessmentId: r.assessment_id || null,
    cropCycleId: r.crop_cycle_id || null,
    recordedAt: r.recorded_at,
    createdAt: r.created_at || r.recorded_at,
    dueDate: r.due_date || null,
    reason,
    title: reason,
    details: r.details || '',
    notes: r.outcome_notes || r.details || '',
    status: ['pending', 'completed', 'cancelled'].includes(r.status) ? r.status : 'pending',
    completedAt: r.completed_at || null,
    outcomeNotes: r.outcome_notes || '',
    symptomsObserved: r.symptoms_observed || [],
    standingWaterObserved: r.standing_water_observed ?? null,
    measuredFollowUp: r.measured_follow_up || '',
    provenance: 'farmer_reported'
  };
  mapped.isOverdue = isOverdue(mapped);
  return mapped;
}
function mapStage(r) {
  return {
    id: r.id,
    ownerId: r.owner_id,
    fieldId: r.field_id,
    cropCycleId: r.crop_cycle_id,
    stage: r.stage,
    observedOn: r.observed_on,
    recordedAt: r.recorded_at,
    provenance: PROVENANCE_VALUES.has(r.provenance) ? r.provenance : 'farmer_reported',
    notes: r.notes || '',
    supersedesStageId: r.supersedes_stage_id || null,
    createdAt: r.created_at || r.recorded_at,
    isCorrection: Boolean(r.supersedes_stage_id)
  };
}
function mapEvent(r) {
  const recordedAt = r.recorded_at;
  const createdAt = r.created_at || r.recorded_at;
  return {
    id: r.id,
    ownerId: r.owner_id,
    fieldId: r.field_id,
    kind: r.kind,
    eventType: r.event_type || r.kind,
    eventAt: recordedAt,
    recordedAt,
    createdAt,
    sourceRecordId: r.source_record_id || r.entity_id || null,
    entityId: r.entity_id,
    provenance: PROVENANCE_VALUES.has(r.provenance) ? r.provenance : 'farmer_reported',
    data: r.payload || {},
    payload: r.payload || {}
  };
}

function buildCropCycle(cycleRow, historyRows) {
  const history = historyRows.map(mapStage);
  const supersededIds = new Set(history.map((s) => s.supersedesStageId).filter(Boolean));
  const active = history.filter((s) => !supersededIds.has(s.id));
  const current = active.length > 0 ? active[active.length - 1] : null;
  return {
    id: cycleRow.id,
    ownerId: cycleRow.owner_id,
    fieldId: cycleRow.field_id,
    crop: cycleRow.crop,
    season: cycleRow.season,
    stage: current ? current.stage : cycleRow.stage,
    sowingDate: cycleRow.sowing_date || null,
    harvestDate: cycleRow.harvest_date || null,
    harvestQuantity: cycleRow.harvest_quantity === null || cycleRow.harvest_quantity === undefined ? null : Number(cycleRow.harvest_quantity),
    harvestUnit: cycleRow.harvest_unit || null,
    notes: cycleRow.notes || '',
    createdAt: cycleRow.created_at,
    updatedAt: cycleRow.updated_at || cycleRow.created_at,
    stageHistory: history,
    currentStage: current ? {
      id: current.id,
      stage: current.stage,
      observedOn: current.observedOn,
      recordedAt: current.recordedAt,
      provenance: current.provenance,
      notes: current.notes
    } : null,
    missing: {
      sowingDate: !cycleRow.sowing_date,
      cropStage: !current,
      harvestDate: !cycleRow.harvest_date,
      harvestQuantity: cycleRow.harvest_quantity === null || cycleRow.harvest_quantity === undefined,
      cropCycleNotes: !(cycleRow.notes || '').trim()
    }
  };
}

const TIMELINE_FILTERS = {
  observations: ['observation_submitted'],
  assessments: ['assessment_generated', 'assessment_updated', 'assessment_superseded'],
  photographs: ['photograph_uploaded'],
  interventions: ['intervention_recorded'],
  crop_stages: ['crop_stage_recorded'],
  follow_ups: ['follow_up_scheduled', 'follow_up_completed', 'follow_up_cancelled']
};

const REPO_SUPABASE_CA = path.resolve(__dirname, '../../deploy/supabase-root-2021-ca.pem');

function findSupabaseCa() {
  return [process.env.DATABASE_SSL_ROOT_CERT, '/opt/supabase/ca.pem', REPO_SUPABASE_CA]
    .filter(Boolean)
    .find((candidate) => fs.existsSync(candidate));
}

export function withSupabaseTls(connectionString, caPath = findSupabaseCa()) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    return connectionString;
  }
  const host = url.hostname;
  const isSupabase = host === 'supabase.co' || host.endsWith('.supabase.co') || host.endsWith('.supabase.com');
  if (!isSupabase || !caPath) return connectionString;
  let secured = connectionString;
  if (!url.searchParams.has('sslmode')) {
    secured += `${secured.includes('?') ? '&' : '?'}sslmode=verify-full`;
  }
  if (!url.searchParams.has('sslrootcert')) {
    secured += `${secured.includes('?') ? '&' : '?'}sslrootcert=${encodeURIComponent(caPath)}`;
  }
  return secured;
}

export class PgStore {
  constructor(connectionString) {
    this.type = 'postgres';
    this.pool = new Pool({ connectionString: withSupabaseTls(connectionString), max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 });
    this.pool.on('error', (err) => {
      console.error('PostgreSQL idle client error:', err.message);
    });
  }

  async close() {
    await this.pool.end();
  }

  async healthCheck() {
    const client = await this.pool.connect();
    try {
      await client.query('select 1');
      const stream = client.connection && client.connection.stream;
      return {
        encrypted: stream?.encrypted === true,
        authorized: stream?.authorized === true
      };
    } finally {
      client.release();
    }
  }

  async insertEvent(client, { ownerId, fieldId, recordedAt = null, kind, eventType, entityId = null, sourceRecordId = null, provenance = 'farmer_reported', payload = {}, createdAt = null }) {
    const { rows } = await client.query(
      `insert into historical_events (owner_id, field_id, recorded_at, created_at, kind, event_type, entity_id, source_record_id, provenance, payload)
       values ($1,$2,coalesce($3::timestamptz, now()),coalesce($4::timestamptz, now()),$5,$6,$7,$8,$9,$10::jsonb) returning *`,
      [
        ownerId,
        fieldId,
        recordedAt,
        createdAt,
        kind,
        eventType,
        entityId,
        sourceRecordId,
        provenance,
        JSON.stringify(payload)
      ]
    );
    return rows[0];
  }

  async getProfile(ownerId) {
    const { rows } = await this.pool.query(`select * from profiles where user_id = $1`, [ownerId]);
    return rows[0] ? mapProfile(rows[0]) : null;
  }

  async saveProfile(ownerId, profile) {
    const { rows } = await this.pool.query(
      `insert into profiles (user_id, display_name, language, state, district, primary_crops, farming_experience_years, onboarding_completed, updated_at)
       values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,now())
       on conflict (user_id) do update set
         display_name = excluded.display_name,
         language = excluded.language,
         state = excluded.state,
         district = excluded.district,
         primary_crops = excluded.primary_crops,
         farming_experience_years = excluded.farming_experience_years,
         onboarding_completed = excluded.onboarding_completed,
         updated_at = now()
       returning *`,
      [
        ownerId,
        profile.displayName || '',
        profile.language === 'hi' ? 'hi' : 'en',
        profile.state || '',
        profile.district || '',
        JSON.stringify(profile.primaryCrops || []),
        profile.farmingExperienceYears ?? null,
        Boolean(profile.onboardingCompleted)
      ]
    );
    return mapProfile(rows[0]);
  }

  async createFarm(ownerId, input) {
    const { rows } = await this.pool.query(
      `insert into farms (owner_id, name, district, state, area_hectares) values ($1,$2,$3,$4,$5) returning *`,
      [ownerId, input.name, input.district, input.state || 'Bihar', input.areaHectares ?? null]
    );
    return mapFarm(rows[0]);
  }

  async updateFarm(ownerId, farmId, input) {
    const { rows } = await this.pool.query(
      `update farms set
         name = coalesce($3, name),
         district = coalesce($4, district),
         state = coalesce($5, state),
         area_hectares = case when $6::boolean then $7::numeric else area_hectares end
       where id = $1 and owner_id = $2
       returning *`,
      [
        farmId,
        ownerId,
        input.name ?? null,
        input.district ?? null,
        input.state ?? null,
        Object.prototype.hasOwnProperty.call(input, 'areaHectares'),
        input.areaHectares ?? null
      ]
    );
    return rows[0] ? mapFarm(rows[0]) : null;
  }

  async listFarms(ownerId) {
    const { rows } = await this.pool.query(
      `select * from farms where owner_id = $1 order by created_at asc, id asc`,
      [ownerId]
    );
    return rows.map(mapFarm);
  }

  async createField(ownerId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const farm = await client.query(`select id from farms where id=$1 and owner_id=$2`, [input.farmId, ownerId]);
      if (farm.rows.length === 0) {
        await client.query('rollback');
        return null;
      }
      const { rows } = await client.query(
        `insert into fields (owner_id, farm_id, name, crop, season, area_hectares, area_value, area_unit, sowing_date, soil_description, soil_description_source, soil_lab_available, soil_lab_summary)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
        [
          ownerId,
          input.farmId,
          input.name,
          input.crop || 'Maize',
          input.season || 'Kharif',
          input.areaHectares ?? 0,
          input.areaValue ?? input.areaHectares ?? 0,
          input.areaUnit || 'hectare',
          input.sowingDate || null,
          input.soilDescription || '',
          input.soilDescriptionSource || 'Farmer-reported',
          Boolean(input.soilLabAvailable),
          input.soilLabSummary || null
        ]
      );
      const field = mapField(rows[0]);
      const cycleRes = await client.query(
        `insert into crop_cycles (owner_id, field_id, crop, season, stage, sowing_date) values ($1,$2,$3,$4,$5,$6) returning *`,
        [ownerId, field.id, field.crop, field.season, input.stage || 'V6', input.sowingDate || null]
      );
      const cycle = cycleRes.rows[0];
      const created = await this.insertEvent(client, {
        ownerId,
        fieldId: field.id,
        kind: 'field_created',
        eventType: 'field_created',
        entityId: field.id,
        sourceRecordId: field.id,
        provenance: 'farmer_reported',
        payload: { name: field.name, farmId: field.farmId }
      });
      await this.insertEvent(client, {
        ownerId,
        fieldId: field.id,
        recordedAt: created.recorded_at,
        createdAt: created.created_at,
        kind: 'crop_planted',
        eventType: 'crop_planted',
        entityId: cycle.id,
        sourceRecordId: cycle.id,
        provenance: 'farmer_reported',
        payload: { crop: cycle.crop, season: cycle.season, sowingDate: cycle.sowing_date || null }
      });
      await client.query('commit');
      return field;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async updateField(ownerId, fieldId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const { rows } = await client.query(
        `update fields set
           name = coalesce($3, name),
           crop = coalesce($4, crop),
           season = coalesce($5, season),
           area_hectares = case when $6::boolean then $7::numeric else area_hectares end,
           area_value = case when $8::boolean then $9::numeric else area_value end,
           area_unit = coalesce($10, area_unit),
           sowing_date = case when $11::boolean then $12::date else sowing_date end,
           soil_description = coalesce($13, soil_description),
           soil_description_source = coalesce($14, soil_description_source),
           soil_lab_available = coalesce($15, soil_lab_available),
           soil_lab_summary = case when $16::boolean then $17 else soil_lab_summary end
         where id = $1 and owner_id = $2
         returning *`,
        [
          fieldId,
          ownerId,
          input.name ?? null,
          input.crop ?? null,
          input.season ?? null,
          Object.prototype.hasOwnProperty.call(input, 'areaHectares'),
          input.areaHectares ?? null,
          Object.prototype.hasOwnProperty.call(input, 'areaValue'),
          input.areaValue ?? null,
          input.areaUnit ?? null,
          Object.prototype.hasOwnProperty.call(input, 'sowingDate'),
          input.sowingDate ?? null,
          input.soilDescription ?? null,
          input.soilDescriptionSource ?? null,
          input.soilLabAvailable ?? null,
          Object.prototype.hasOwnProperty.call(input, 'soilLabSummary'),
          input.soilLabSummary ?? null
        ]
      );
      if (!rows[0]) {
        await client.query('rollback');
        return null;
      }
      const field = mapField(rows[0]);
      await client.query(
        `update crop_cycles set crop = $2, season = $3, sowing_date = $4, updated_at = now()
         where field_id = $1 and owner_id = $5`,
        [field.id, field.crop, field.season, field.sowingDate, ownerId]
      );
      const changed = Object.keys(input).filter((k) => input[k] !== undefined);
      if (changed.length > 0) {
        await this.insertEvent(client, {
          ownerId,
          fieldId: field.id,
          kind: 'field_updated',
          eventType: 'field_info_updated',
          entityId: field.id,
          sourceRecordId: field.id,
          provenance: 'farmer_reported',
          payload: { changedFields: changed }
        });
      }
      await client.query('commit');
      return field;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async getField(ownerId, fieldId) {
    const { rows } = await this.pool.query(
      `select * from fields where id = $1 and owner_id = $2`,
      [fieldId, ownerId]
    );
    return rows[0] ? mapField(rows[0]) : null;
  }

  async listFields(ownerId, farmId) {
    const { rows } = farmId
      ? await this.pool.query(
          `select * from fields where owner_id = $1 and farm_id = $2 order by created_at asc, id asc`,
          [ownerId, farmId]
        )
      : await this.pool.query(
          `select * from fields where owner_id = $1 order by created_at asc, id asc`,
          [ownerId]
        );
    return rows.map(mapField);
  }

  async getCropCycle(ownerId, fieldId) {
    const fieldRes = await this.pool.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
    if (!fieldRes.rows[0]) return null;
    const cycleRes = await this.pool.query(
      `select * from crop_cycles where field_id=$1 and owner_id=$2 order by created_at asc, id asc limit 1`,
      [fieldId, ownerId]
    );
    if (!cycleRes.rows[0]) return null;
    const historyRes = await this.pool.query(
      `select * from crop_stage_history where field_id=$1 and owner_id=$2 order by observed_on asc, recorded_at asc, id asc`,
      [fieldId, ownerId]
    );
    return buildCropCycle(cycleRes.rows[0], historyRes.rows);
  }

  async recordCropStage(ownerId, fieldId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const fieldRes = await client.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
      if (!fieldRes.rows[0]) {
        await client.query('rollback');
        return null;
      }
      const cycleRes = await client.query(
        `select * from crop_cycles where field_id=$1 and owner_id=$2 order by created_at asc, id asc limit 1 for update`,
        [fieldId, ownerId]
      );
      if (!cycleRes.rows[0]) {
        await client.query('rollback');
        return null;
      }
      const cycle = cycleRes.rows[0];
      if (input.correctsStageId) {
        const target = await client.query(
          `select id from crop_stage_history where id=$1 and owner_id=$2 and field_id=$3`,
          [input.correctsStageId, ownerId, fieldId]
        );
        if (!target.rows[0]) {
          await client.query('rollback');
          return null;
        }
      }
      const observedOn = input.observedOn || todayUtcDate();
      const provenance = PROVENANCE_VALUES.has(input.provenance) ? input.provenance : 'farmer_reported';
      const { rows } = await client.query(
        `insert into crop_stage_history (owner_id, field_id, crop_cycle_id, stage, observed_on, recorded_at, provenance, notes, supersedes_stage_id)
         values ($1,$2,$3,$4,$5,coalesce($6::timestamptz, now()),$7,$8,$9) returning *`,
        [
          ownerId,
          fieldId,
          cycle.id,
          input.stage,
          observedOn,
          input.recordedAt || (input.observedOn ? `${input.observedOn}T12:00:00.000Z` : null),
          provenance,
          input.notes || '',
          input.correctsStageId || null
        ]
      );
      const stage = mapStage(rows[0]);
      await client.query(`update crop_cycles set stage = $3, updated_at = now() where id = $1 and owner_id = $2`, [cycle.id, ownerId, stage.stage]);
      await this.insertEvent(client, {
        ownerId,
        fieldId,
        recordedAt: stage.recordedAt,
        createdAt: stage.createdAt,
        kind: 'crop_stage',
        eventType: 'crop_stage_recorded',
        entityId: stage.id,
        sourceRecordId: stage.id,
        provenance: stage.provenance,
        payload: {
          stageRecordId: stage.id,
          stage: stage.stage,
          observedOn: stage.observedOn,
          notes: stage.notes,
          supersedesStageId: stage.supersedesStageId,
          isCorrection: stage.isCorrection
        }
      });
      await client.query('commit');
      return stage;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async updateCropCycle(ownerId, fieldId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const fieldRes = await client.query(`select * from fields where id=$1 and owner_id=$2 for update`, [fieldId, ownerId]);
      if (!fieldRes.rows[0]) {
        await client.query('rollback');
        return null;
      }
      const cycleRes = await client.query(
        `select * from crop_cycles where field_id=$1 and owner_id=$2 order by created_at asc, id asc limit 1 for update`,
        [fieldId, ownerId]
      );
      if (!cycleRes.rows[0]) {
        await client.query('rollback');
        return null;
      }
      const cycle = cycleRes.rows[0];
      const has = (key) => Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined;
      const newCrop = has('crop') ? input.crop : cycle.crop;
      const newSeason = has('season') ? input.season : cycle.season;
      const newSowing = has('sowingDate') ? input.sowingDate : cycle.sowing_date;
      const newHarvestDate = has('harvestDate') ? input.harvestDate : cycle.harvest_date;
      const newHarvestQuantity = has('harvestQuantity') ? input.harvestQuantity : cycle.harvest_quantity;
      const newHarvestUnit = has('harvestUnit') ? input.harvestUnit : cycle.harvest_unit;
      const newNotes = has('notes') ? input.notes : cycle.notes;
      const changed = ['crop', 'season', 'sowingDate', 'harvestDate', 'harvestQuantity', 'harvestUnit', 'notes'].filter(has);
      if (changed.length === 0) {
        await client.query('commit');
        return this.getCropCycle(ownerId, fieldId);
      }
      await client.query(
        `update crop_cycles set crop=$3, season=$4, sowing_date=$5, harvest_date=$6, harvest_quantity=$7, harvest_unit=$8, notes=$9, updated_at=now()
         where id=$1 and owner_id=$2`,
        [cycle.id, ownerId, newCrop, newSeason, newSowing || null, newHarvestDate || null, newHarvestQuantity ?? null, newHarvestUnit || null, newNotes || '']
      );
      await client.query(
        `update fields set crop=$3, season=$4, sowing_date=$5 where id=$1 and owner_id=$2`,
        [fieldId, ownerId, newCrop, newSeason, newSowing || null]
      );
      const plantingChanged = has('crop') || has('sowingDate');
      const harvestChanged = has('harvestDate') || has('harvestQuantity') || has('harvestUnit');
      const metaChanged = has('season') || has('notes');
      const nowRes = await client.query('select now() as now');
      const now = nowRes.rows[0].now;
      if (plantingChanged) {
        await this.insertEvent(client, {
          ownerId,
          fieldId,
          recordedAt: now,
          createdAt: now,
          kind: 'crop_planted',
          eventType: 'crop_planted',
          entityId: cycle.id,
          sourceRecordId: cycle.id,
          provenance: 'farmer_reported',
          payload: { crop: newCrop, season: newSeason, sowingDate: newSowing || null }
        });
      }
      if (harvestChanged) {
        await this.insertEvent(client, {
          ownerId,
          fieldId,
          recordedAt: now,
          createdAt: now,
          kind: 'harvest',
          eventType: 'harvest_recorded',
          entityId: cycle.id,
          sourceRecordId: cycle.id,
          provenance: 'farmer_reported',
          payload: {
            harvestDate: newHarvestDate || null,
            harvestQuantity: newHarvestQuantity ?? null,
            harvestUnit: newHarvestUnit || null
          }
        });
      }
      if (metaChanged) {
        await this.insertEvent(client, {
          ownerId,
          fieldId,
          recordedAt: now,
          createdAt: now,
          kind: 'field_updated',
          eventType: 'field_info_updated',
          entityId: cycle.id,
          sourceRecordId: cycle.id,
          provenance: 'farmer_reported',
          payload: { changedFields: changed.filter((k) => k === 'season' || k === 'notes') }
        });
      }
      await client.query('commit');
      return this.getCropCycle(ownerId, fieldId);
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async listInterventions(ownerId, fieldId) {
    const fieldRes = await this.pool.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
    if (!fieldRes.rows[0]) return null;
    const { rows } = await this.pool.query(
      `select * from interventions where field_id=$1 and owner_id=$2 order by recorded_at desc, created_at desc, id desc`,
      [fieldId, ownerId]
    );
    return rows.map(mapIntervention);
  }

  async createIntervention(ownerId, fieldId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const fieldRes = await client.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
      if (!fieldRes.rows[0]) {
        await client.query('rollback');
        return null;
      }
      const cycleRes = await client.query(
        `select id from crop_cycles where field_id=$1 and owner_id=$2 order by created_at asc, id asc limit 1`,
        [fieldId, ownerId]
      );
      let cropCycleId = cycleRes.rows[0]?.id || null;
      if (input.cropCycleId) {
        const owned = await client.query(
          `select id from crop_cycles where id=$1 and owner_id=$2 and field_id=$3`,
          [input.cropCycleId, ownerId, fieldId]
        );
        if (!owned.rows[0]) {
          await client.query('rollback');
          return null;
        }
        cropCycleId = owned.rows[0].id;
      }
      const description = input.description || input.title || '';
      const notes = input.notes ?? input.details ?? '';
      const type = INTERVENTION_TYPES.has(input.type || input.interventionType) ? (input.type || input.interventionType) : 'other';
      const recordedAtInput = input.recordedAt || (input.date ? `${input.date}T00:00:00.000Z` : null);
      const inserted = await client.query(
        `insert into interventions (owner_id, field_id, recorded_at, kind, intervention_type, title, details, notes, product, quantity, unit, action_taken, crop_cycle_id)
         values ($1,$2,coalesce($3::timestamptz, now()),'intervention',$4,$5,$6,$7,$8,$9,$10,$11,$12) returning *`,
        [
          ownerId,
          fieldId,
          recordedAtInput,
          type,
          description,
          notes,
          notes,
          input.product || null,
          input.quantity ?? null,
          input.unit || null,
          input.actionTaken || '',
          cropCycleId
        ]
      );
      const row = inserted.rows[0];
      const intervention = mapIntervention(row);
      await this.insertEvent(client, {
        ownerId,
        fieldId,
        recordedAt: row.recorded_at,
        createdAt: row.created_at,
        kind: 'intervention',
        eventType: 'intervention_recorded',
        entityId: row.id,
        sourceRecordId: row.id,
        provenance: 'farmer_reported',
        payload: {
          interventionId: row.id,
          interventionType: intervention.type,
          date: intervention.date,
          description: intervention.description
        }
      });
      await client.query('commit');
      return intervention;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async createFollowUp(ownerId, fieldId, input) {
    if (input.kind === 'intervention') {
      return this.createIntervention(ownerId, fieldId, {
        type: input.interventionType,
        date: input.date,
        recordedAt: input.recordedAt,
        description: input.title,
        details: input.details,
        notes: input.notes,
        product: input.product,
        quantity: input.quantity,
        unit: input.unit,
        actionTaken: input.actionTaken
      });
    }
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const fieldRes = await client.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
      if (!fieldRes.rows[0]) {
        await client.query('rollback');
        return null;
      }
      const recordedAtInput = input.recordedAt || null;
      const nowRes = await client.query('select now() as now');
      const now = nowRes.rows[0].now;
      const recordedAt = recordedAtInput || now;
      const reason = input.reason || input.title || '';
      const notes = input.notes ?? input.details ?? '';
      const status = input.status || (input.dueDate ? 'pending' : 'completed');
      const dueDate = input.dueDate || (status === 'completed' ? new Date(recordedAt).toISOString().slice(0, 10) : null);
      const completedAt = status === 'completed' ? (input.completedAt || recordedAt) : null;
      const outcomeNotes = input.outcomeNotes || (status === 'completed' ? (input.measuredFollowUp || '') : '');
      const cycleRes = await client.query(
        `select id from crop_cycles where field_id=$1 and owner_id=$2 order by created_at asc, id asc limit 1`,
        [fieldId, ownerId]
      );
      const { rows } = await client.query(
        `insert into follow_ups (owner_id, field_id, observation_id, assessment_id, crop_cycle_id, recorded_at, due_date, reason, title, details, status, completed_at, outcome_notes, symptoms_observed, standing_water_observed, measured_follow_up)
         values ($1,$2,$3,$4,$5,coalesce($6::timestamptz, now()),$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16) returning *`,
        [
          ownerId,
          fieldId,
          input.observationId || null,
          input.assessmentId || null,
          cycleRes.rows[0]?.id || null,
          recordedAtInput,
          dueDate,
          reason,
          reason,
          notes,
          status,
          completedAt,
          outcomeNotes,
          JSON.stringify(input.symptomsObserved || []),
          input.standingWaterObserved ?? null,
          input.measuredFollowUp || ''
        ]
      );
      const row = rows[0];
      const followUp = mapFollowUp(row);
      await this.insertEvent(client, {
        ownerId,
        fieldId,
        recordedAt: row.recorded_at,
        createdAt: row.created_at,
        kind: 'follow_up',
        eventType: status === 'pending' ? 'follow_up_scheduled' : 'follow_up_completed',
        entityId: row.id,
        sourceRecordId: row.id,
        provenance: 'farmer_reported',
        payload: {
          followUpId: row.id,
          dueDate: followUp.dueDate,
          reason: followUp.reason,
          status: followUp.status,
          observationId: followUp.observationId,
          assessmentId: followUp.assessmentId
        }
      });
      await client.query('commit');
      return followUp;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async listFollowUps(ownerId, fieldId) {
    const fieldRes = await this.pool.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
    if (!fieldRes.rows[0]) return null;
    const { rows } = await this.pool.query(
      `select * from follow_ups where field_id=$1 and owner_id=$2 order by recorded_at desc, created_at desc, id desc`,
      [fieldId, ownerId]
    );
    return rows.map(mapFollowUp);
  }

  async updateFollowUp(ownerId, followUpId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const existing = await client.query(`select * from follow_ups where id=$1 and owner_id=$2 for update`, [followUpId, ownerId]);
      if (!existing.rows[0]) {
        await client.query('rollback');
        return null;
      }
      const row = existing.rows[0];
      const previousStatus = row.status || 'pending';
      if (input.status !== undefined && previousStatus !== 'pending' && input.status !== previousStatus) {
        await client.query('rollback');
        throw Object.assign(new Error('Follow-up is already closed'), { status: 409, code: 'FOLLOW_UP_CLOSED' });
      }
      const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
      const newStatus = input.status !== undefined ? input.status : previousStatus;
      const newDueDate = has('dueDate') ? (input.dueDate ?? row.due_date) : row.due_date;
      const newOutcome = has('outcomeNotes') ? (input.outcomeNotes ?? '') : (row.outcome_notes || '');
      let completedAt = row.completed_at;
      if (input.status === 'completed') completedAt = completedAt || new Date().toISOString();
      else if (input.status === 'cancelled') completedAt = null;
      const { rows } = await client.query(
        `update follow_ups set due_date=$3, outcome_notes=$4, status=$5, completed_at=$6 where id=$1 and owner_id=$2 returning *`,
        [followUpId, ownerId, newDueDate, newOutcome, newStatus, completedAt]
      );
      const updatedRow = rows[0];
      const followUp = mapFollowUp(updatedRow);
      if (input.status !== undefined && input.status !== previousStatus) {
        const now = new Date();
        await this.insertEvent(client, {
          ownerId,
          fieldId: updatedRow.field_id,
          recordedAt: now,
          createdAt: now,
          kind: 'follow_up',
          eventType: input.status === 'completed' ? 'follow_up_completed' : 'follow_up_cancelled',
          entityId: updatedRow.id,
          sourceRecordId: updatedRow.id,
          provenance: 'farmer_reported',
          payload: {
            followUpId: updatedRow.id,
            dueDate: followUp.dueDate || null,
            status: followUp.status,
            outcomeNotes: followUp.outcomeNotes || ''
          }
        });
      }
      await client.query('commit');
      return followUp;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async photosForObservation(client, ownerId, observationId) {
    const { rows } = await client.query(
      `select * from photographs where owner_id=$1 and observation_id=$2 order by captured_at asc, id asc`,
      [ownerId, observationId]
    );
    return rows.map(mapPhotograph);
  }

  async listObservations(ownerId, fieldId) {
    const fieldRes = await this.pool.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
    if (!fieldRes.rows[0]) return null;
    const [obsRes, photoRes] = await Promise.all([
      this.pool.query(`select * from observations where field_id=$1 and owner_id=$2 order by recorded_at asc, created_at asc, id asc`, [fieldId, ownerId]),
      this.pool.query(`select * from photographs where field_id=$1 and owner_id=$2 order by captured_at asc, id asc`, [fieldId, ownerId])
    ]);
    const photos = photoRes.rows.map(mapPhotograph);
    return obsRes.rows.map((row) => {
      const obs = mapObservation(row);
      return { ...obs, photos: photos.filter((p) => p.observationId === obs.id) };
    });
  }

  async createObservation(ownerId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const field = await client.query(`select id from fields where id=$1 and owner_id=$2`, [input.fieldId, ownerId]);
      if (field.rows.length === 0) {
        await client.query('rollback');
        return null;
      }
      const { rows } = await client.query(
        `insert into observations (owner_id, field_id, recorded_at, crop_stage, symptoms, standing_water, standing_water_hours, water_context, soil_test_available, soil_test_notes, notes, photos)
         values ($1,$2,coalesce($3::timestamptz, now()),$4,$5::jsonb,$6,$7,$8,$9,$10,$11,'[]'::jsonb) returning *`,
        [
          ownerId,
          input.fieldId,
          input.recordedAt || null,
          input.cropStage,
          JSON.stringify(input.symptoms || []),
          Boolean(input.standingWater),
          input.standingWaterHours ?? null,
          input.waterContext || 'normal_moisture',
          Boolean(input.soilTestAvailable),
          input.soilTestNotes || '',
          input.notes || ''
        ]
      );
      const observation = mapObservation(rows[0]);
      await this.insertEvent(client, {
        ownerId,
        fieldId: observation.fieldId,
        recordedAt: observation.recordedAt,
        kind: 'observation',
        eventType: 'observation_submitted',
        entityId: observation.id,
        sourceRecordId: observation.id,
        provenance: 'observed',
        payload: {
          observationId: observation.id,
          cropStage: observation.cropStage,
          symptoms: observation.symptoms,
          standingWater: observation.standingWater
        }
      });
      await client.query('commit');
      return { ...observation, photos: [] };
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async getObservation(ownerId, observationId) {
    const { rows } = await this.pool.query(
      `select * from observations where id = $1 and owner_id = $2`,
      [observationId, ownerId]
    );
    if (!rows[0]) return null;
    const photos = await this.photosForObservation(this.pool, ownerId, observationId);
    return { ...mapObservation(rows[0]), photos };
  }

  async addPhotograph(ownerId, observationId, input) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const obs = await client.query(
        `select o.id, o.field_id from observations o
         join fields f on f.id = o.field_id and f.owner_id = o.owner_id
         where o.id = $1 and o.owner_id = $2 for update of o`,
        [observationId, ownerId]
      );
      if (obs.rows.length === 0) {
        await client.query('rollback');
        return null;
      }
      const { rows } = await client.query(
        `insert into photographs (owner_id, observation_id, field_id, file_name, mime_type, storage_path, storage_bucket, size_bytes, note, captured_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10::timestamptz, now())) returning *`,
        [
          ownerId,
          observationId,
          obs.rows[0].field_id,
          input.fileName,
          input.mimeType,
          input.storagePath,
          input.storageBucket,
          input.sizeBytes,
          input.note || '',
          input.capturedAt || null
        ]
      );
      const photo = mapPhotograph(rows[0]);
      await this.insertEvent(client, {
        ownerId,
        fieldId: photo.fieldId,
        recordedAt: photo.capturedAt,
        createdAt: photo.createdAt,
        kind: 'photograph',
        eventType: 'photograph_uploaded',
        entityId: photo.id,
        sourceRecordId: photo.id,
        provenance: 'observed',
        payload: {
          photographId: photo.id,
          observationId: photo.observationId,
          fileName: photo.fileName,
          mimeType: photo.mimeType,
          sizeBytes: photo.sizeBytes
        }
      });
      await client.query('commit');
      return photo;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async getPhotograph(ownerId, photographId) {
    const { rows } = await this.pool.query(
      `select * from photographs where id = $1 and owner_id = $2`,
      [photographId, ownerId]
    );
    return rows[0] ? mapPhotograph(rows[0]) : null;
  }

  async hydrateAssessment(client, row) {
    const [hyps, ev] = await Promise.all([
      client.query(`select * from diagnostic_hypotheses where assessment_id=$1 and owner_id=$2 order by rank asc, id asc`, [row.id, row.owner_id]),
      client.query(`select * from evidence where assessment_id=$1 and owner_id=$2 order by kind asc, text asc, id asc`, [row.id, row.owner_id])
    ]);
    const a = mapAssessment(row);
    return {
      ...a,
      hypotheses: hyps.rows.map((h) => ({
        id: h.id,
        rank: h.rank,
        title: h.title,
        rationale: h.rationale,
        supportingEvidence: h.supporting_evidence,
        contradictingEvidence: h.contradicting_evidence,
        missingEvidence: h.missing_evidence
      })),
      evidence: ev.rows.map((e) => ({
        id: e.id,
        kind: e.kind,
        text: e.text,
        epistemicClass: e.epistemic_class
      })),
      missingInformation: a.rawResult?.missing_information || [],
      recommendations: a.rawResult?.recommendations || []
    };
  }

  async saveAssessment(ownerId, observation, result) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const obs = await client.query(`select * from observations where id=$1 and owner_id=$2 for update`, [observation.id, ownerId]);
      if (obs.rows.length === 0) {
        await client.query('rollback');
        return null;
      }
      const engineVersion = result.engine_version || 'unknown';
      const versionRes = await client.query(
        `select coalesce(max(version),0)+1 as next from assessments where observation_id=$1 and engine_version=$2 and owner_id=$3`,
        [observation.id, engineVersion, ownerId]
      );
      const version = Number(versionRes.rows[0].next);
      const prevRes = version > 1
        ? await client.query(
            `select id from assessments where observation_id=$1 and engine_version=$2 and version=$3 and owner_id=$4`,
            [observation.id, engineVersion, version - 1, ownerId]
          )
        : { rows: [] };
      const { rows } = await client.query(
        `insert into assessments (owner_id, observation_id, field_id, engine_version, version, valid, epistemic_class, primary_hypothesis, supporting_evidence, contradicting_evidence, missing_evidence, recommendation, raw_result)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb) returning *`,
        [
          ownerId,
          observation.id,
          observation.fieldId,
          engineVersion,
          version,
          Boolean(result.valid),
          result.epistemic_class || '',
          result.primary_hypothesis || '',
          result.supporting_evidence || '',
          result.contradicting_evidence || '',
          result.missing_evidence || '',
          result.recommendation || '',
          JSON.stringify(result)
        ]
      );
      const assessment = rows[0];
      for (const h of result.hypotheses || []) {
        await client.query(
          `insert into diagnostic_hypotheses (owner_id, assessment_id, rank, title, rationale, supporting_evidence, contradicting_evidence, missing_evidence)
           values ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [ownerId, assessment.id, h.rank, h.title, h.rationale || '', h.supporting_evidence || '', h.contradicting_evidence || '', h.missing_evidence || '']
        );
      }
      for (const e of result.evidence || []) {
        await client.query(
          `insert into evidence (owner_id, assessment_id, kind, text, epistemic_class) values ($1,$2,$3,$4,$5)`,
          [ownerId, assessment.id, e.kind, e.text, e.epistemic_class]
        );
      }
      const previousId = prevRes.rows[0]?.id || null;
      await this.insertEvent(client, {
        ownerId,
        fieldId: observation.fieldId,
        recordedAt: assessment.created_at,
        createdAt: assessment.created_at,
        kind: 'assessment',
        eventType: version === 1 ? 'assessment_generated' : 'assessment_updated',
        entityId: assessment.id,
        sourceRecordId: assessment.id,
        provenance: 'inferred',
        payload: {
          assessmentId: assessment.id,
          observationId: observation.id,
          engineVersion,
          version,
          primaryHypothesis: result.primary_hypothesis || '',
          supersedesAssessmentId: previousId
        }
      });
      if (previousId) {
        await this.insertEvent(client, {
          ownerId,
          fieldId: observation.fieldId,
          recordedAt: assessment.created_at,
          createdAt: assessment.created_at,
          kind: 'assessment',
          eventType: 'assessment_superseded',
          entityId: previousId,
          sourceRecordId: previousId,
          provenance: 'inferred',
          payload: {
            assessmentId: assessment.id,
            supersededAssessmentId: previousId,
            engineVersion,
            version
          }
        });
      }
      const hydrated = await this.hydrateAssessment(client, assessment);
      await client.query('commit');
      return hydrated;
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }

  async getAssessment(ownerId, assessmentId) {
    const { rows } = await this.pool.query(
      `select * from assessments where id=$1 and owner_id=$2`,
      [assessmentId, ownerId]
    );
    if (!rows[0]) return null;
    return this.hydrateAssessment(this.pool, rows[0]);
  }

  async listAssessments(ownerId, fieldId) {
    const fieldRes = await this.pool.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
    if (!fieldRes.rows[0]) return null;
    const { rows } = await this.pool.query(
      `select * from assessments where field_id=$1 and owner_id=$2 order by created_at asc, id asc`,
      [fieldId, ownerId]
    );
    const out = [];
    for (const row of rows) out.push(await this.hydrateAssessment(this.pool, row));
    return out;
  }

  async listObservationAssessments(ownerId, observationId) {
    const obs = await this.pool.query(`select id from observations where id=$1 and owner_id=$2`, [observationId, ownerId]);
    if (!obs.rows[0]) return null;
    const { rows } = await this.pool.query(
      `select * from assessments where observation_id=$1 and owner_id=$2 order by version asc, created_at asc, id asc`,
      [observationId, ownerId]
    );
    const out = [];
    for (const row of rows) out.push(await this.hydrateAssessment(this.pool, row));
    return out;
  }

  async getTimeline(ownerId, fieldId, { filter = 'all', limit = 20, offset = 0 } = {}) {
    const fieldRes = await this.pool.query(`select id from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
    if (!fieldRes.rows[0]) return null;
    const eventTypes = TIMELINE_FILTERS[filter] || null;
    const params = [ownerId, fieldId];
    let where = `owner_id=$1 and field_id=$2`;
    if (eventTypes) {
      params.push(eventTypes);
      where += ` and event_type = any($3::text[])`;
    }
    const countRes = await this.pool.query(`select count(*)::int as total from historical_events where ${where}`, params);
    const total = countRes.rows[0].total;
    const pageParams = [...params, limit, offset];
    const { rows } = await this.pool.query(
      `select * from historical_events where ${where}
       order by recorded_at desc, created_at desc, id desc
       limit $${params.length + 1} offset $${params.length + 2}`,
      pageParams
    );
    const items = rows.map((row) => {
      const event = mapEvent(row);
      return {
        id: event.id,
        ownerId: event.ownerId,
        fieldId: event.fieldId,
        eventType: event.eventType,
        eventAt: event.recordedAt,
        recordedAt: event.recordedAt,
        createdAt: event.createdAt,
        sourceRecordId: event.sourceRecordId,
        kind: event.kind,
        provenance: event.provenance,
        data: event.data
      };
    });
    return {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total
    };
  }

  async getFieldHistory(ownerId, fieldId) {
    const fieldRes = await this.pool.query(`select * from fields where id=$1 and owner_id=$2`, [fieldId, ownerId]);
    if (!fieldRes.rows[0]) return null;
    const [obsRes, assessRes, eventRes, intRes, fuRes, photoRes] = await Promise.all([
      this.pool.query(`select * from observations where field_id=$1 and owner_id=$2 order by recorded_at asc, created_at asc, id asc`, [fieldId, ownerId]),
      this.pool.query(`select * from assessments where field_id=$1 and owner_id=$2 order by created_at asc, id asc`, [fieldId, ownerId]),
      this.pool.query(`select * from historical_events where field_id=$1 and owner_id=$2 order by recorded_at desc, created_at desc, id desc`, [fieldId, ownerId]),
      this.pool.query(`select * from interventions where field_id=$1 and owner_id=$2 order by recorded_at desc, created_at desc, id desc`, [fieldId, ownerId]),
      this.pool.query(`select * from follow_ups where field_id=$1 and owner_id=$2 order by recorded_at desc, created_at desc, id desc`, [fieldId, ownerId]),
      this.pool.query(`select * from photographs where owner_id=$1 and field_id=$2 order by captured_at asc, id asc`, [ownerId, fieldId])
    ]);
    const photographs = photoRes.rows.map(mapPhotograph);
    const observations = obsRes.rows.map((row) => {
      const obs = mapObservation(row);
      return { ...obs, photos: photographs.filter((p) => p.observationId === obs.id) };
    });
    const assessments = [];
    for (const row of assessRes.rows) assessments.push(await this.hydrateAssessment(this.pool, row));
    const comparisons = observations.slice(1).map((curr, idx) => {
      const prev = observations[idx];
      return {
        fromObservationId: prev.id,
        toObservationId: curr.id,
        fromRecordedAt: prev.recordedAt,
        toRecordedAt: curr.recordedAt,
        symptomChange: {
          added: curr.symptoms.filter((s) => !prev.symptoms.includes(s)),
          removed: prev.symptoms.filter((s) => !curr.symptoms.includes(s))
        },
        standingWaterChanged: prev.standingWater !== curr.standingWater,
        cropStageChanged: prev.cropStage !== curr.cropStage
      };
    });
    return {
      field: mapField(fieldRes.rows[0]),
      observations,
      assessments,
      events: eventRes.rows.map(mapEvent),
      interventions: intRes.rows.map(mapIntervention),
      followUps: fuRes.rows.map(mapFollowUp),
      photographs,
      comparisons
    };
  }
}
